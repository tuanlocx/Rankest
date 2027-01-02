-- Rate Đi Bạn — lược đồ Supabase (Postgres + RLS + RPC)
-- Chạy trong Supabase SQL Editor hoặc `supabase db push`.
-- Toàn bộ đọc/ghi đi qua hàm SECURITY DEFINER; bảng không mở truy cập trực tiếp.

/* -------------------------------------------------------------------------- */
/*  Bảng                                                                       */
/* -------------------------------------------------------------------------- */

create table if not exists public.characters (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  description text not null check (char_length(description) between 1 and 280),
  image_url text not null check (char_length(image_url) between 1 and 2048),
  category text check (
    category is null
    or category in ('Điện ảnh', 'Âm nhạc', 'Thể thao', 'Người nổi tiếng', 'Học đường', 'Đời thường')
  ),
  status text not null default 'active' check (status in ('active', 'hidden')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_characters_status_created
  on public.characters (status, created_at desc, id desc);
create index if not exists idx_characters_category
  on public.characters (category);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  voter_id uuid not null references auth.users (id) on delete cascade,
  appearance numeric(3, 1) not null
    check (appearance >= 1 and appearance <= 10 and appearance * 2 = trunc(appearance * 2)),
  personality numeric(3, 1) not null
    check (personality >= 1 and personality <= 10 and personality * 2 = trunc(personality * 2)),
  iq numeric(3, 1) not null
    check (iq >= 1 and iq <= 10 and iq * 2 = trunc(iq * 2)),
  eq numeric(3, 1) not null
    check (eq >= 1 and eq <= 10 and eq * 2 = trunc(eq * 2)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (character_id, voter_id)
);

create index if not exists idx_votes_character
  on public.votes (character_id);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (char_length(reason) between 4 and 300),
  created_at timestamptz not null default now()
);

create index if not exists idx_reports_character_created
  on public.reports (character_id, created_at desc);
create index if not exists idx_reports_dedupe
  on public.reports (reporter_id, character_id, created_at desc);

/* -------------------------------------------------------------------------- */
/*  RLS: chặn truy cập trực tiếp; mọi thao tác qua RPC bên dưới                 */
/* -------------------------------------------------------------------------- */

alter table public.characters enable row level security;
alter table public.votes enable row level security;
alter table public.reports enable row level security;

revoke all on table public.characters from anon, authenticated;
revoke all on table public.votes from anon, authenticated;
revoke all on table public.reports from anon, authenticated;

/* -------------------------------------------------------------------------- */
/*  Hàm nội bộ dựng DTO                                                        */
/* -------------------------------------------------------------------------- */

create or replace function public._character_summary_json(c public.characters, p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'description', c.description,
    'imageUrl', c.image_url,
    'category', c.category,
    'status', c.status,
    'createdAt', floor(extract(epoch from c.created_at) * 1000)::bigint,
    'votes', coalesce(s.votes, 0),
    'appearance', s.appearance,
    'personality', s.personality,
    'iq', s.iq,
    'eq', s.eq,
    'ovr', s.ovr,
    'hasVoted', exists (
      select 1
      from public.votes mv
      where mv.character_id = c.id and mv.voter_id = p_uid
    )
  )
  from (
    select
      count(*)::int as votes,
      round(avg(v.appearance), 2) as appearance,
      round(avg(v.personality), 2) as personality,
      round(avg(v.iq), 2) as iq,
      round(avg(v.eq), 2) as eq,
      round((avg(v.appearance) + avg(v.personality) + avg(v.iq) + avg(v.eq)) / 4.0, 2) as ovr
    from public.votes v
    where v.character_id = c.id
  ) s;
$$;

create or replace function public._character_detail_json(c public.characters, p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public._character_summary_json(c, p_uid) || jsonb_build_object(
    'userVote',
    (
      select jsonb_build_object(
        'appearance', v.appearance,
        'personality', v.personality,
        'iq', v.iq,
        'eq', v.eq,
        'createdAt', floor(extract(epoch from v.created_at) * 1000)::bigint,
        'updatedAt', floor(extract(epoch from v.updated_at) * 1000)::bigint
      )
      from public.votes v
      where v.character_id = c.id and v.voter_id = p_uid
    )
  );
$$;

/* -------------------------------------------------------------------------- */
/*  Danh sách nhân vật (mới nhất trước, con trỏ base64url {t,i})               */
/* -------------------------------------------------------------------------- */

create or replace function public.list_characters(
  p_q text default null,
  p_category text default null,
  p_filter text default 'all',
  p_limit integer default 12,
  p_cursor text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_filter text := coalesce(nullif(p_filter, ''), 'all');
  v_limit integer := coalesce(p_limit, 12);
  v_cursor_at timestamptz;
  v_cursor_id uuid;
  v_cursor_json jsonb;
  v_b64 text;
  v_total bigint;
  v_count integer := 0;
  v_items jsonb := '[]'::jsonb;
  v_next text;
  v_row public.characters%rowtype;
  v_last public.characters%rowtype;
begin
  if v_uid is null then
    raise exception using errcode = '28000', message = 'Phiên đăng nhập không hợp lệ.';
  end if;
  if v_limit < 1 or v_limit > 60 then
    raise exception using errcode = 'P0001', message = 'Giới hạn phải nằm trong khoảng 1-60.';
  end if;
  if v_filter not in ('all', 'voted', 'unvoted') then
    raise exception using errcode = 'P0001', message = 'Bộ lọc không hợp lệ.';
  end if;
  if p_q is not null and char_length(p_q) > 80 then
    raise exception using errcode = 'P0001', message = 'Từ khóa tìm kiếm quá dài.';
  end if;
  if p_category is not null and p_category not in (
    'Điện ảnh', 'Âm nhạc', 'Thể thao', 'Người nổi tiếng', 'Học đường', 'Đời thường'
  ) then
    raise exception using errcode = 'P0001', message = 'Danh mục không hợp lệ.';
  end if;

  if p_cursor is not null and p_cursor <> '' then
    begin
      v_b64 := translate(p_cursor, '-_', '+/');
      v_b64 := v_b64 || repeat('=', (4 - (char_length(v_b64) % 4)) % 4);
      v_cursor_json := convert_from(decode(v_b64, 'base64'), 'UTF8')::jsonb;
      v_cursor_at := to_timestamp((v_cursor_json ->> 't')::double precision / 1000000.0);
      v_cursor_id := (v_cursor_json ->> 'i')::uuid;
      if v_cursor_at is null or v_cursor_id is null then
        raise exception using errcode = 'P0001', message = 'Con trỏ phân trang không hợp lệ.';
      end if;
    exception when others then
      raise exception using errcode = 'P0001', message = 'Con trỏ phân trang không hợp lệ.';
    end;
  end if;

  select count(*)
  into v_total
  from public.characters c
  where c.status = 'active'
    and (p_category is null or c.category = p_category)
    and (
      p_q is null
      or strpos(lower(c.name), lower(p_q)) > 0
      or strpos(lower(c.description), lower(p_q)) > 0
    )
    and (
      v_filter = 'all'
      or (v_filter = 'voted' and exists (
        select 1 from public.votes v where v.character_id = c.id and v.voter_id = v_uid
      ))
      or (v_filter = 'unvoted' and not exists (
        select 1 from public.votes v where v.character_id = c.id and v.voter_id = v_uid
      ))
    );

  for v_row in
    select c.*
    from public.characters c
    where c.status = 'active'
      and (p_category is null or c.category = p_category)
      and (
        p_q is null
        or strpos(lower(c.name), lower(p_q)) > 0
        or strpos(lower(c.description), lower(p_q)) > 0
      )
      and (
        v_filter = 'all'
        or (v_filter = 'voted' and exists (
          select 1 from public.votes v where v.character_id = c.id and v.voter_id = v_uid
        ))
        or (v_filter = 'unvoted' and not exists (
          select 1 from public.votes v where v.character_id = c.id and v.voter_id = v_uid
        ))
      )
      and (
        v_cursor_at is null
        or c.created_at < v_cursor_at
        or (c.created_at = v_cursor_at and c.id < v_cursor_id)
      )
    order by c.created_at desc, c.id desc
    limit v_limit + 1
  loop
    v_count := v_count + 1;
    if v_count <= v_limit then
      v_items := v_items || jsonb_build_array(public._character_summary_json(v_row, v_uid));
      v_last := v_row;
    end if;
  end loop;

  if v_count > v_limit then
    v_cursor_json := jsonb_build_object(
      't', floor(extract(epoch from v_last.created_at) * 1000000)::bigint,
      'i', v_last.id::text
    );
    v_b64 := encode(convert_to(v_cursor_json::text, 'UTF8'), 'base64');
    v_next := rtrim(translate(v_b64, E'+/\n', '-_'), '=');
  end if;

  return jsonb_build_object(
    'items', v_items,
    'nextCursor', v_next,
    'total', v_total
  );
end;
$$;

/* -------------------------------------------------------------------------- */
/*  Chi tiết nhân vật                                                          */
/* -------------------------------------------------------------------------- */

create or replace function public.get_character(p_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_character public.characters%rowtype;
begin
  if v_uid is null then
    raise exception using errcode = '28000', message = 'Phiên đăng nhập không hợp lệ.';
  end if;

  select c.*
  into v_character
  from public.characters c
  where c.id::text = lower(coalesce(p_id, ''))
    and c.status = 'active';

  if not found then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy nhân vật.';
  end if;

  return public._character_detail_json(v_character, v_uid);
end;
$$;

/* -------------------------------------------------------------------------- */
/*  Bảng xếp hạng                                                              */
/* -------------------------------------------------------------------------- */

create or replace function public.get_leaderboard(
  p_metric text default 'ovr',
  p_min_votes integer default 3,
  p_category text default null,
  p_q text default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_metric text := coalesce(nullif(p_metric, ''), 'ovr');
  v_min_votes integer := coalesce(p_min_votes, 3);
  v_limit integer := coalesce(p_limit, 50);
  v_rank integer := 0;
  v_entry jsonb;
  v_items jsonb := '[]'::jsonb;
  v_rec record;
begin
  if v_uid is null then
    raise exception using errcode = '28000', message = 'Phiên đăng nhập không hợp lệ.';
  end if;
  if v_metric not in ('ovr', 'appearance', 'personality', 'iq', 'eq') then
    raise exception using errcode = 'P0001', message = 'Chỉ số xếp hạng không hợp lệ.';
  end if;
  if v_min_votes < 0 or v_min_votes > 1000 then
    raise exception using errcode = 'P0001', message = 'Số phiếu tối thiểu không hợp lệ.';
  end if;
  if v_limit < 1 or v_limit > 100 then
    raise exception using errcode = 'P0001', message = 'Giới hạn phải nằm trong khoảng 1-100.';
  end if;
  if p_q is not null and char_length(p_q) > 80 then
    raise exception using errcode = 'P0001', message = 'Từ khóa tìm kiếm quá dài.';
  end if;
  if p_category is not null and p_category not in (
    'Điện ảnh', 'Âm nhạc', 'Thể thao', 'Người nổi tiếng', 'Học đường', 'Đời thường'
  ) then
    raise exception using errcode = 'P0001', message = 'Danh mục không hợp lệ.';
  end if;

  for v_rec in
    select
      c as c,
      s.votes,
      case v_metric
        when 'appearance' then round(s.avg_app, 2)
        when 'personality' then round(s.avg_per, 2)
        when 'iq' then round(s.avg_iq, 2)
        when 'eq' then round(s.avg_eq, 2)
        else case
          when s.votes > 0 then
            round((s.avg_app + s.avg_per + s.avg_iq + s.avg_eq) / 4.0, 2)
          else null
        end
      end as score
    from public.characters c
    left join lateral (
      select
        count(*)::int as votes,
        avg(v.appearance) as avg_app,
        avg(v.personality) as avg_per,
        avg(v.iq) as avg_iq,
        avg(v.eq) as avg_eq
      from public.votes v
      where v.character_id = c.id
    ) s on true
    where c.status = 'active'
      and (p_category is null or c.category = p_category)
      and (
        p_q is null
        or strpos(lower(c.name), lower(p_q)) > 0
        or strpos(lower(c.description), lower(p_q)) > 0
      )
      and s.votes >= v_min_votes
    order by score desc nulls last, s.votes desc, c.created_at desc, c.id asc
    limit v_limit
  loop
    if v_rec.score is not null then
      v_rank := v_rank + 1;
      v_entry := public._character_summary_json(v_rec.c, v_uid)
        || jsonb_build_object('rank', v_rank);
    else
      v_entry := public._character_summary_json(v_rec.c, v_uid)
        || jsonb_build_object('rank', null);
    end if;
    v_items := v_items || jsonb_build_array(v_entry);
  end loop;

  return jsonb_build_object(
    'metric', v_metric,
    'minVotes', v_min_votes,
    'items', v_items
  );
end;
$$;

/* -------------------------------------------------------------------------- */
/*  Chấm điểm / cập nhật phiếu                                                 */
/* -------------------------------------------------------------------------- */

create or replace function public.vote_character(
  p_character_id text,
  p_appearance numeric,
  p_personality numeric,
  p_iq numeric,
  p_eq numeric
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_character public.characters%rowtype;
  v_updated boolean;
begin
  if v_uid is null then
    raise exception using errcode = '28000', message = 'Phiên đăng nhập không hợp lệ.';
  end if;

  if p_appearance is null or p_personality is null or p_iq is null or p_eq is null then
    raise exception using errcode = 'P0001', message = 'Vui lòng chấm đủ 4 chỉ số.';
  end if;
  if p_appearance < 1 or p_appearance > 10
    or p_personality < 1 or p_personality > 10
    or p_iq < 1 or p_iq > 10
    or p_eq < 1 or p_eq > 10
    or p_appearance * 2 <> trunc(p_appearance * 2)
    or p_personality * 2 <> trunc(p_personality * 2)
    or p_iq * 2 <> trunc(p_iq * 2)
    or p_eq * 2 <> trunc(p_eq * 2)
  then
    raise exception using errcode = 'P0001', message = 'Điểm phải từ 1 đến 10 theo bước 0.5.';
  end if;

  select c.*
  into v_character
  from public.characters c
  where c.id::text = lower(coalesce(p_character_id, ''))
    and c.status = 'active';

  if not found then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy nhân vật.';
  end if;

  v_updated := exists (
    select 1
    from public.votes v
    where v.character_id = v_character.id and v.voter_id = v_uid
  );

  insert into public.votes (
    character_id, voter_id, appearance, personality, iq, eq
  )
  values (
    v_character.id, v_uid, p_appearance, p_personality, p_iq, p_eq
  )
  on conflict (character_id, voter_id) do update
  set
    appearance = excluded.appearance,
    personality = excluded.personality,
    iq = excluded.iq,
    eq = excluded.eq,
    updated_at = now();

  return jsonb_build_object(
    'character', public._character_detail_json(v_character, v_uid),
    'updated', v_updated
  );
end;
$$;

/* -------------------------------------------------------------------------- */
/*  Đề cử nhân vật                                                             */
/* -------------------------------------------------------------------------- */

create or replace function public.create_character(
  p_name text,
  p_description text,
  p_image_url text,
  p_category text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_description text := btrim(coalesce(p_description, ''));
  v_image_url text := btrim(coalesce(p_image_url, ''));
  v_category text := nullif(btrim(coalesce(p_category, '')), '');
  v_character public.characters%rowtype;
begin
  if v_uid is null then
    raise exception using errcode = '28000', message = 'Phiên đăng nhập không hợp lệ.';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 60 then
    raise exception using errcode = 'P0001', message = 'Tên nhân vật cần từ 2 đến 60 ký tự.';
  end if;
  if char_length(v_description) < 1 or char_length(v_description) > 280 then
    raise exception using errcode = 'P0001', message = 'Mô tả cần từ 1 đến 280 ký tự.';
  end if;
  if char_length(v_image_url) < 1 or char_length(v_image_url) > 2048
    or v_image_url !~* '^https?://'
  then
    raise exception using errcode = 'P0001', message = 'URL ảnh không hợp lệ.';
  end if;
  if v_category is not null and v_category not in (
    'Điện ảnh', 'Âm nhạc', 'Thể thao', 'Người nổi tiếng', 'Học đường', 'Đời thường'
  ) then
    raise exception using errcode = 'P0001', message = 'Danh mục không hợp lệ.';
  end if;

  insert into public.characters (name, description, image_url, category, created_by)
  values (v_name, v_description, v_image_url, v_category, v_uid)
  returning * into v_character;

  return public._character_detail_json(v_character, v_uid);
end;
$$;

/* -------------------------------------------------------------------------- */
/*  Báo cáo nội dung (gộp báo cáo trùng trong 24 giờ)                         */
/* -------------------------------------------------------------------------- */

create or replace function public.report_character(
  p_character_id text,
  p_reason text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_reason text := btrim(coalesce(p_reason, ''));
  v_character_id uuid;
begin
  if v_uid is null then
    raise exception using errcode = '28000', message = 'Phiên đăng nhập không hợp lệ.';
  end if;
  if char_length(v_reason) < 4 or char_length(v_reason) > 300 then
    raise exception using errcode = 'P0001', message = 'Nội dung báo cáo cần từ 4 đến 300 ký tự.';
  end if;

  select c.id
  into v_character_id
  from public.characters c
  where c.id::text = lower(coalesce(p_character_id, ''))
    and c.status = 'active';

  if not found then
    raise exception using errcode = 'P0002', message = 'Không tìm thấy nhân vật.';
  end if;

  if exists (
    select 1
    from public.reports r
    where r.character_id = v_character_id
      and r.reporter_id = v_uid
      and r.created_at > now() - interval '24 hours'
  ) then
    return jsonb_build_object('ok', true);
  end if;

  insert into public.reports (character_id, reporter_id, reason)
  values (v_character_id, v_uid, v_reason);

  return jsonb_build_object('ok', true);
end;
$$;

/* -------------------------------------------------------------------------- */
/*  Quyền thực thi                                                             */
/* -------------------------------------------------------------------------- */

revoke all on function public._character_summary_json(public.characters, uuid) from public, anon, authenticated;
revoke all on function public._character_detail_json(public.characters, uuid) from public, anon, authenticated;

revoke all on function public.list_characters(text, text, text, integer, text) from public, anon;
grant execute on function public.list_characters(text, text, text, integer, text) to authenticated;

revoke all on function public.get_character(text) from public, anon;
grant execute on function public.get_character(text) to authenticated;

revoke all on function public.get_leaderboard(text, integer, text, text, integer) from public, anon;
grant execute on function public.get_leaderboard(text, integer, text, text, integer) to authenticated;

revoke all on function public.vote_character(text, numeric, numeric, numeric, numeric) from public, anon;
grant execute on function public.vote_character(text, numeric, numeric, numeric, numeric) to authenticated;

revoke all on function public.create_character(text, text, text, text) from public, anon;
grant execute on function public.create_character(text, text, text, text) to authenticated;

revoke all on function public.report_character(text, text) from public, anon;
grant execute on function public.report_character(text, text) to authenticated;

notify pgrst, 'reload schema';
