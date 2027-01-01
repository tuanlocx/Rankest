import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  ApiError,
  createCharacter,
  getErrorMessage,
  uploadImage,
  type CharacterDetail,
} from '@/api/client';
import { CharacterImage } from '@/components/CharacterImage';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CameraIcon,
  CheckIcon,
  CloseIcon,
  EyeIcon,
  LinkIcon,
  RefreshIcon,
  UploadIcon,
} from '@/components/Icons';
import { TurnstileWidget } from '@/components/TurnstileWidget';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { compressImage, formatBytes } from '@/lib/image';
import { cn } from '@/lib/cn';
import { CATEGORIES, MAX_DESCRIPTION_LENGTH, type Category } from '@/shared/constants';
import {
  createCharacterSchema,
  isAllowedImageUrl,
  type ApiErrorDetail,
} from '@/shared/schemas';
import { useRefresh } from '@/state/RefreshContext';
import { useToast } from '@/state/ToastContext';

/* -------------------------------------------------------------------------- */
/*  Kiểu dữ liệu nội bộ                                                         */
/* -------------------------------------------------------------------------- */

type ImageSource = 'upload' | 'url';

type FieldName = 'name' | 'description' | 'imageUrl' | 'category' | 'turnstileToken' | 'form';
type FieldErrors = Partial<Record<FieldName, string>>;

interface StoredImage {
  url: string;
  key: string;
  size: number;
  contentType: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
}

type UploadState =
  | { status: 'idle' }
  | {
      status: 'working';
      stage: 'compressing' | 'uploading';
      previewUrl: string;
      originalBytes: number;
      compressedBytes: number | null;
      width: number | null;
      height: number | null;
    }
  | { status: 'done'; image: StoredImage; previewUrl: string }
  | { status: 'error'; message: string };

const FIELD_NAMES: readonly FieldName[] = [
  'name',
  'description',
  'imageUrl',
  'category',
  'turnstileToken',
  'form',
];

function isFieldName(value: unknown): value is FieldName {
  return typeof value === 'string' && (FIELD_NAMES as readonly string[]).includes(value);
}

/** Chuyển details[].path từ API (vd: "name", "imageUrl") thành lỗi theo từng trường. */
function errorsFromDetails(details: ApiErrorDetail[]): FieldErrors {
  const next: FieldErrors = {};
  for (const detail of details) {
    const key = detail.path.split('.')[0];
    if (isFieldName(key) && key !== 'form' && !next[key]) {
      next[key] = detail.message;
    }
  }
  return next;
}

/** URL http(s) hợp lệ để xem trước ngay khi người dùng đang gõ. */
function previewableUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return '';
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' || url.protocol === 'http:' ? trimmed : '';
  } catch {
    return '';
  }
}

const INPUT_BASE =
  'w-full rounded-[4px] border bg-haze px-4 text-base text-ink outline-none transition-colors duration-200 placeholder:text-muted/70 focus:bg-white focus-visible:outline-none';
const INPUT_NORMAL = 'border-line focus:border-ink';
const INPUT_ERROR = 'border-[#B42318] focus:border-[#B42318]';

/* -------------------------------------------------------------------------- */
/*  Xem trước thẻ nhân vật                                                     */
/* -------------------------------------------------------------------------- */

function CharacterPreview({
  name,
  description,
  category,
  imageUrl,
  compact = false,
}: {
  name: string;
  description: string;
  category: Category | '';
  imageUrl: string;
  compact?: boolean;
}) {
  const trimmedName = name.trim();
  const trimmedDescription = description.trim();

  return (
    <div className={cn('border border-line bg-haze', compact ? 'p-4' : 'p-4 md:p-5')}>
      {!compact && (
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Xem trước thẻ</p>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            <span aria-hidden="true" className="h-[6px] w-[6px] rounded-full bg-ink" />
            Trực tiếp
          </span>
        </div>
      )}

      <div
        className={cn(
          'relative mx-auto aspect-[3/4] w-full overflow-hidden rounded-[2px] bg-mist',
          compact ? 'max-w-[240px]' : 'max-w-[300px]',
        )}
      >
        <CharacterImage
          src={imageUrl || null}
          alt={trimmedName || 'Ảnh xem trước nhân vật'}
          eager={compact}
          fallback={
            <span className="px-4 text-center text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
              Ảnh 3:4
            </span>
          }
        />
      </div>

      <div className={cn('mx-auto mt-4', compact ? 'max-w-[240px]' : 'max-w-[300px]')}>
        <p className="text-[9.5px] font-semibold uppercase tracking-[0.15em] text-muted">
          {category || 'Chưa phân loại'}
        </p>
        <div className="mt-1.5 flex items-start justify-between gap-3">
          <h3
            className={cn(
              'min-w-0 break-words text-[24px] font-extrabold uppercase leading-[0.98] tracking-[-0.035em]',
              trimmedName ? 'text-ink' : 'text-muted/60',
            )}
          >
            {trimmedName || 'Tên nhân vật'}
          </h3>
          <div className="shrink-0 text-right">
            <p className="text-[30px] font-extrabold leading-[0.85] tracking-[-0.05em] tabular-nums text-muted">
              —
            </p>
            <p className="mt-1.5 text-[8.5px] font-bold uppercase tracking-[0.16em] text-muted">OVR</p>
          </div>
        </div>
        <p
          className={cn(
            'mt-3 break-words text-[13.5px] leading-[1.65]',
            trimmedDescription ? 'text-[#3d3d3f]' : 'text-muted/70',
          )}
        >
          {trimmedDescription || 'Mô tả ngắn về nhân vật sẽ xuất hiện ở đây.'}
        </p>
        <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[11px] font-medium text-muted">
          <span className="tabular-nums">0 lượt vote</span>
          <span>Chưa có điểm</span>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function SubmitPage() {
  const turnstileSiteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Category | ''>('');
  const [source, setSource] = useState<ImageSource>('upload');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [upload, setUpload] = useState<UploadState>({ status: 'idle' });

  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<CharacterDetail | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [urlTouched, setUrlTouched] = useState(false);

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const uploadAttemptRef = useRef(0);
  const objectUrlRef = useRef<string | null>(null);
  const formTopRef = useRef<HTMLDivElement>(null);
  const previewDialogRef = useRef<HTMLDivElement>(null);

  const { refresh } = useRefresh();
  const { showToast } = useToast();

  useLockBodyScroll(previewOpen);
  useEscapeKey(previewOpen, () => setPreviewOpen(false));

  // Đưa focus vào hộp thoại xem trước để bàn phím / trình đọc màn hình theo đúng ngữ cảnh.
  useEffect(() => {
    if (!previewOpen) return;
    const timer = window.setTimeout(() => previewDialogRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [previewOpen]);

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const replaceObjectUrl = useCallback(
    (nextUrl: string | null) => {
      revokeObjectUrl();
      objectUrlRef.current = nextUrl;
    },
    [revokeObjectUrl],
  );

  useEffect(
    () => () => {
      uploadAttemptRef.current += 1;
      revokeObjectUrl();
    },
    [revokeObjectUrl],
  );

  const clearFieldError = (field: FieldName) => {
    setErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  };

  /* ------------------------------ Chọn ảnh ------------------------------- */

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const attempt = uploadAttemptRef.current + 1;
    uploadAttemptRef.current = attempt;
    clearFieldError('imageUrl');
    setErrors((previous) => ({ ...previous, form: undefined, imageUrl: undefined }));

    if (!file.type.startsWith('image/')) {
      replaceObjectUrl(null);
      setUpload({ status: 'error', message: 'Vui lòng chọn một tệp ảnh (JPG, PNG hoặc WebP).' });
      return;
    }

    const sourceUrl = URL.createObjectURL(file);
    replaceObjectUrl(sourceUrl);
    setUpload({
      status: 'working',
      stage: 'compressing',
      previewUrl: sourceUrl,
      originalBytes: file.size,
      compressedBytes: null,
      width: null,
      height: null,
    });

    try {
      const compressed = await compressImage(file);
      if (attempt !== uploadAttemptRef.current) return;

      const compressedUrl = URL.createObjectURL(compressed.blob);
      replaceObjectUrl(compressedUrl);
      setUpload({
        status: 'working',
        stage: 'uploading',
        previewUrl: compressedUrl,
        originalBytes: compressed.originalBytes,
        compressedBytes: compressed.blob.size,
        width: compressed.width,
        height: compressed.height,
      });

      const uploaded = await uploadImage(compressed.blob, 'character.jpg');
      if (attempt !== uploadAttemptRef.current) return;

      setUpload({
        status: 'done',
        previewUrl: compressedUrl,
        image: {
          url: uploaded.url,
          key: uploaded.key,
          size: uploaded.size,
          contentType: uploaded.contentType,
          width: compressed.width,
          height: compressed.height,
          originalBytes: compressed.originalBytes,
          compressedBytes: compressed.blob.size,
        },
      });
    } catch (caught: unknown) {
      if (attempt !== uploadAttemptRef.current) return;
      replaceObjectUrl(null);
      setUpload({
        status: 'error',
        message: getErrorMessage(caught, 'Không thể tải ảnh lên. Vui lòng thử lại.'),
      });
    }
  };

  const handleRemoveImage = () => {
    uploadAttemptRef.current += 1;
    replaceObjectUrl(null);
    setUpload({ status: 'idle' });
    clearFieldError('imageUrl');
  };

  const handleSourceChange = (next: ImageSource) => {
    if (next === source) return;
    setSource(next);
    setUrlTouched(false);
    clearFieldError('imageUrl');
  };

  /* ----------------------------- Xem trước ------------------------------- */

  const previewUrl =
    source === 'upload'
      ? upload.status === 'done' || upload.status === 'working'
        ? upload.previewUrl
        : ''
      : previewableUrl(imageUrlInput);

  /* ------------------------------ Gửi form ------------------------------- */

  const focusFirstError = (next: FieldErrors) => {
    const order: FieldName[] = ['name', 'description', 'imageUrl', 'turnstileToken', 'form'];
    const firstKey = order.find((key) => next[key]);
    if (!firstKey) return;

    const targetId =
      firstKey === 'name'
        ? 'submit-name'
        : firstKey === 'description'
          ? 'submit-description'
          : firstKey === 'imageUrl'
            ? source === 'url'
              ? 'submit-image-url'
              : 'submit-image-upload'
            : firstKey === 'turnstileToken'
              ? 'submit-turnstile'
              : 'submit-error';

    window.setTimeout(() => {
      const element = document.getElementById(targetId);
      if (!element) return;
      element.scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        element.focus({ preventScroll: true });
      }
    }, 60);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitError(null);

    const resolvedImageUrl =
      source === 'upload' ? (upload.status === 'done' ? upload.image.url : '') : imageUrlInput.trim();

    const parsed = createCharacterSchema.safeParse({
      name,
      description,
      imageUrl: resolvedImageUrl,
      category: category || null,
      turnstileToken: turnstileSiteKey ? turnstileToken : undefined,
    });

    const nextErrors: FieldErrors = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (isFieldName(key) && key !== 'form' && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
    }

    // Counter hiển thị theo độ dài thực tế người dùng nhập → chặn luôn nếu vượt 280 ký tự.
    if (description.length > MAX_DESCRIPTION_LENGTH) {
      nextErrors.description = `Mô tả tối đa ${MAX_DESCRIPTION_LENGTH} ký tự.`;
    }

    // Thông báo rõ ràng hơn cho phần ảnh khi dùng chế độ tải ảnh lên.
    if (source === 'upload') {
      if (upload.status === 'done') {
        delete nextErrors.imageUrl;
      } else if (upload.status === 'working') {
        nextErrors.imageUrl = 'Ảnh đang được xử lý, vui lòng đợi trong giây lát.';
      } else if (upload.status === 'error') {
        nextErrors.imageUrl = upload.message;
      } else {
        nextErrors.imageUrl = 'Vui lòng tải ảnh nhân vật lên hoặc chuyển sang dùng URL ảnh.';
      }
    }

    if (turnstileSiteKey && !turnstileToken) {
      nextErrors.turnstileToken = 'Vui lòng hoàn tất bước xác minh chống spam.';
    }

    if (Object.keys(nextErrors).length > 0) {
      if (source === 'url' && nextErrors.imageUrl) setUrlTouched(true);
      setErrors(nextErrors);
      focusFirstError(nextErrors);
      return;
    }

    if (!parsed.success) {
      setSubmitError('Dữ liệu đề cử chưa hợp lệ. Vui lòng kiểm tra lại.');
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const response = await createCharacter(parsed.data);
      setCreated(response.character);
      refresh();
      showToast(`Đã thêm ${response.character.name} vào cộng đồng.`, 'success');
      window.requestAnimationFrame(() => {
        formTopRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
      });
    } catch (caught: unknown) {
      if (caught instanceof ApiError) {
        const mapped = errorsFromDetails(caught.details);
        if (Object.keys(mapped).length > 0) {
          setErrors(mapped);
          focusFirstError(mapped);
        }
        if (caught.code === 'TURNSTILE_FAILED' || caught.code === 'TURNSTILE_UNAVAILABLE') {
          setErrors((previous) => ({ ...previous, turnstileToken: caught.message }));
        } else if (caught.code === 'IMAGE_NOT_FOUND') {
          setErrors((previous) => ({ ...previous, imageUrl: caught.message }));
        } else if (Object.keys(mapped).length === 0) {
          setSubmitError(caught.message);
        }
        showToast(caught.message, 'error');
      } else {
        const message = getErrorMessage(caught, 'Không thể gửi đề cử. Vui lòng thử lại.');
        setSubmitError(message);
        showToast(message, 'error');
      }
      if (turnstileSiteKey) {
        setTurnstileToken('');
        setTurnstileResetKey((key) => key + 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForm = () => {
    uploadAttemptRef.current += 1;
    replaceObjectUrl(null);
    setCreated(null);
    setName('');
    setDescription('');
    setCategory('');
    setSource('upload');
    setImageUrlInput('');
    setUpload({ status: 'idle' });
    setUrlTouched(false);
    setErrors({});
    setSubmitError(null);
    setPreviewOpen(false);
    setTurnstileToken('');
    setTurnstileResetKey((key) => key + 1);
  };

  /* ------------------------------ Dữ liệu dẫn xuất ----------------------- */

  const descriptionOver = description.length > MAX_DESCRIPTION_LENGTH;
  const descriptionError = errors.description ?? (descriptionOver ? `Mô tả tối đa ${MAX_DESCRIPTION_LENGTH} ký tự.` : undefined);
  const nameError = errors.name;
  // Kiểm tra định dạng URL ngay khi người dùng rời ô nhập (hoặc sau lần gửi lỗi) để thông báo khớp với aria-invalid.
  const trimmedUrlInput = imageUrlInput.trim();
  const liveUrlError =
    source === 'url' && urlTouched && trimmedUrlInput.length > 0 && !isAllowedImageUrl(trimmedUrlInput)
      ? 'URL ảnh không hợp lệ'
      : undefined;
  const imageError = errors.imageUrl ?? liveUrlError;
  const turnstileError = errors.turnstileToken;

  const handleTurnstileToken = useCallback((token: string) => {
    setTurnstileToken(token);
    if (token) {
      setErrors((previous) => {
        if (!previous.turnstileToken) return previous;
        const next = { ...previous };
        delete next.turnstileToken;
        return next;
      });
    }
  }, []);

  /* --------------------------------- Render ------------------------------- */

  return (
    <div ref={formTopRef} className="scroll-mt-24">
      {/* ------------------------------ Page title ----------------------------- */}
      <section className="mx-auto max-w-[1320px] px-5 pt-7 sm:px-6 md:px-8 md:pt-12 lg:px-10">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-[6px] w-[6px] bg-ink" />
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Đề cử nhân vật</p>
        </div>
        <h1 className="mt-4 text-[46px] font-black uppercase leading-[0.9] tracking-[-0.045em] sm:text-[58px] md:text-[68px]">
          Đề cử.
        </h1>
        <p className="mt-4 max-w-2xl text-[15px] leading-[1.65] text-muted">
          Biết một người thú vị, có tài hoặc đơn giản là “đáng rate”? Gửi hồ sơ ngắn gọn để cộng đồng chấm điểm.
        </p>
      </section>

      {created ? (
        /* ------------------------------ SUCCESS ------------------------------ */
        <section className="mx-auto mt-8 max-w-[1320px] px-5 sm:px-6 md:mt-12 md:px-8 lg:px-10">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,360px)] lg:items-start lg:gap-12">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-ink px-3.5 py-2 text-[10.5px] font-bold uppercase leading-none tracking-[0.14em] text-white">
                <CheckIcon size={15} />
                Đã gửi đề cử
              </span>
              <h2 className="mt-5 text-balance text-[40px] font-black uppercase leading-[0.9] tracking-[-0.045em] sm:text-[52px] md:text-[64px]">
                Đã lên sóng.
              </h2>
              <p className="mt-5 max-w-xl text-[15px] leading-[1.7] text-muted">
                <strong className="font-semibold text-ink">{created.name}</strong> đã được thêm vào danh sách nhân vật.
                Nhân vật mới chưa có điểm — hãy là người đầu tiên chấm bốn chỉ số để đưa họ lên bảng xếp hạng.
              </p>

              <dl className="mt-7 grid max-w-xl grid-cols-2 gap-px overflow-hidden border border-line bg-line sm:grid-cols-3">
                <div className="bg-white px-4 py-3.5">
                  <dt className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">Trạng thái</dt>
                  <dd className="mt-1.5 text-[13.5px] font-semibold text-ink">Đang hiển thị</dd>
                </div>
                <div className="bg-white px-4 py-3.5">
                  <dt className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">Lượt vote</dt>
                  <dd className="mt-1.5 text-[13.5px] font-semibold tabular-nums text-ink">0 phiếu</dd>
                </div>
                <div className="col-span-2 bg-white px-4 py-3.5 sm:col-span-1">
                  <dt className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">Danh mục</dt>
                  <dd className="mt-1.5 truncate text-[13.5px] font-semibold text-ink">
                    {created.category ?? 'Chưa phân loại'}
                  </dd>
                </div>
              </dl>

              <div className="mt-8 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <Link
                  to={`/binh-chon?focus=${encodeURIComponent(created.id)}`}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-7 text-sm font-semibold text-white transition-colors duration-200 hover:bg-black"
                >
                  Bình chọn ngay
                  <ArrowRightIcon size={17} />
                </Link>
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="inline-flex h-12 items-center justify-center rounded-full border border-ink bg-white px-7 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-mist"
                >
                  Đề cử người khác
                </button>
              </div>

              <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
                <Link
                  to="/binh-chon?mode=grid"
                  className="inline-flex h-11 items-center gap-1.5 text-[13px] font-semibold text-ink underline decoration-line underline-offset-4 transition-colors hover:decoration-ink"
                >
                  Xem trong lưới khám phá
                  <ArrowUpRightIcon size={15} />
                </Link>
                <Link
                  to="/bang-xep-hang?mode=all"
                  className="inline-flex h-11 items-center gap-1.5 text-[13px] font-semibold text-ink underline decoration-line underline-offset-4 transition-colors hover:decoration-ink"
                >
                  Bảng xếp hạng tất cả
                  <ArrowUpRightIcon size={15} />
                </Link>
              </div>
            </div>

            <aside className="mx-auto w-full max-w-[340px] lg:mx-0 lg:justify-self-end">
              <CharacterPreview
                name={created.name}
                description={created.description}
                category={(created.category as Category | null) ?? ''}
                imageUrl={created.imageUrl}
                compact
              />
            </aside>
          </div>
        </section>
      ) : (
        /* -------------------------------- FORM ------------------------------- */
        <section className="mx-auto mt-8 max-w-[1320px] px-5 sm:px-6 md:mt-12 md:px-8 lg:px-10">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:items-start lg:gap-12 xl:gap-16">
            <form onSubmit={handleSubmit} noValidate aria-label="Form đề cử nhân vật">
              {/* 01 — Thông tin */}
              <section aria-labelledby="submit-section-info">
                <h2
                  id="submit-section-info"
                  className="mb-4 flex items-baseline gap-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-muted"
                >
                  <span className="tabular-nums text-ink">01</span>
                  Thông tin nhân vật
                </h2>

                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <label htmlFor="submit-name" className="text-[13px] font-semibold tracking-[-0.01em]">
                      Tên nhân vật <span className="ml-1 text-[11px] font-normal text-muted">Bắt buộc</span>
                    </label>
                    <span className="text-[11px] font-medium tabular-nums text-muted">{name.trim().length}/60</span>
                  </div>
                  <input
                    id="submit-name"
                    name="name"
                    type="text"
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      clearFieldError('name');
                    }}
                    maxLength={60}
                    autoComplete="off"
                    placeholder="VD: Minh Anh"
                    aria-invalid={nameError ? true : undefined}
                    aria-describedby={nameError ? 'submit-name-error' : undefined}
                    className={cn(INPUT_BASE, 'mt-2 h-12', nameError ? INPUT_ERROR : INPUT_NORMAL)}
                  />
                  {nameError && (
                    <p id="submit-name-error" role="alert" className="mt-2 text-[12.5px] font-medium leading-relaxed text-[#B42318]">
                      {nameError}
                    </p>
                  )}
                </div>

                <div className="mt-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <label htmlFor="submit-description" className="text-[13px] font-semibold tracking-[-0.01em]">
                      Mô tả ngắn <span className="ml-1 text-[11px] font-normal text-muted">Bắt buộc</span>
                    </label>
                    <span
                      aria-live="polite"
                      className={cn(
                        'text-[11px] font-semibold tabular-nums',
                        descriptionOver ? 'text-[#B42318]' : 'text-muted',
                      )}
                    >
                      {description.length}/{MAX_DESCRIPTION_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id="submit-description"
                    name="description"
                    value={description}
                    onChange={(event) => {
                      setDescription(event.target.value);
                      clearFieldError('description');
                    }}
                    rows={4}
                    placeholder="Điều gì khiến nhân vật này nổi bật? Một vài nét tính cách, thành tích hoặc câu chuyện thú vị..."
                    aria-invalid={descriptionError ? true : undefined}
                    aria-describedby={descriptionError ? 'submit-description-error' : 'submit-description-hint'}
                    className={cn(
                      INPUT_BASE,
                      'mt-2 resize-y py-3 leading-[1.6]',
                      descriptionError ? INPUT_ERROR : INPUT_NORMAL,
                    )}
                  />
                  {descriptionError ? (
                    <p
                      id="submit-description-error"
                      role="alert"
                      className="mt-2 text-[12.5px] font-medium leading-relaxed text-[#B42318]"
                    >
                      {descriptionError}
                    </p>
                  ) : (
                    <p id="submit-description-hint" className="mt-2 text-[11.5px] leading-relaxed text-muted">
                      Tối đa {MAX_DESCRIPTION_LENGTH} ký tự. Hãy viết trung thực và tôn trọng nhân vật.
                    </p>
                  )}
                </div>
              </section>

              {/* 02 — Hình ảnh */}
              <section aria-labelledby="submit-section-image" className="mt-9 border-t border-line pt-7">
                <h2
                  id="submit-section-image"
                  className="mb-4 flex items-baseline gap-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-muted"
                >
                  <span className="tabular-nums text-ink">02</span>
                  Hình ảnh
                  <span className="ml-auto text-[10px] font-medium normal-case tracking-normal text-muted">
                    Bắt buộc
                  </span>
                </h2>

                <div>
                  <div
                    role="group"
                    aria-label="Cách thêm ảnh"
                    className="inline-flex rounded-full bg-mist p-0.5"
                  >
                    <button
                      type="button"
                      aria-pressed={source === 'upload'}
                      onClick={() => handleSourceChange('upload')}
                      className={cn(
                        'h-11 rounded-full px-5 text-[13px] font-semibold transition-colors duration-200',
                        source === 'upload' ? 'bg-ink text-white' : 'text-muted hover:text-ink',
                      )}
                    >
                      Tải ảnh lên
                    </button>
                    <button
                      type="button"
                      aria-pressed={source === 'url'}
                      onClick={() => handleSourceChange('url')}
                      className={cn(
                        'h-11 rounded-full px-5 text-[13px] font-semibold transition-colors duration-200',
                        source === 'url' ? 'bg-ink text-white' : 'text-muted hover:text-ink',
                      )}
                    >
                      Dùng URL ảnh
                    </button>
                  </div>

                  {source === 'upload' ? (
                    <div id="submit-image-upload" className="mt-4">
                      <input
                        id="submit-image-gallery"
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        tabIndex={-1}
                        disabled={upload.status === 'working'}
                        onChange={(event) => {
                          void handleFileChange(event);
                        }}
                      />
                      <input
                        id="submit-image-camera"
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="sr-only"
                        tabIndex={-1}
                        disabled={upload.status === 'working'}
                        onChange={(event) => {
                          void handleFileChange(event);
                        }}
                      />

                      {(upload.status === 'idle' || upload.status === 'error') && (
                        <div
                          className={cn(
                            'border border-dashed bg-haze p-5 md:p-6',
                            imageError ? 'border-[#B42318]' : 'border-line',
                          )}
                        >
                          <p className="text-[14px] font-semibold leading-snug tracking-[-0.01em]">
                            Thêm ảnh chân dung tỷ lệ 3:4
                          </p>
                          <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-muted">
                            JPG, PNG hoặc WebP. Ảnh được nén tự động trên thiết bị trước khi tải lên — tối đa 3MB sau
                            nén.
                          </p>
                          <div className="mt-4 flex flex-wrap gap-2.5">
                            <label
                              htmlFor="submit-image-gallery"
                              className="inline-flex h-12 cursor-pointer select-none items-center justify-center gap-2 rounded-full bg-ink px-5 text-[13px] font-semibold text-white transition-colors duration-200 hover:bg-black has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink"
                            >
                              <UploadIcon size={17} />
                              Chọn từ thư viện
                            </label>
                            <label
                              htmlFor="submit-image-camera"
                              className="inline-flex h-12 cursor-pointer select-none items-center justify-center gap-2 rounded-full border border-ink bg-white px-5 text-[13px] font-semibold text-ink transition-colors duration-200 hover:bg-mist has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink"
                            >
                              <CameraIcon size={17} />
                              Chụp ảnh
                            </label>
                          </div>
                          {upload.status === 'error' && (
                            <p role="alert" className="mt-3 text-[12.5px] font-medium leading-relaxed text-[#B42318]">
                              {upload.message}
                            </p>
                          )}
                        </div>
                      )}

                      {upload.status === 'working' && (
                        <div className="flex items-center gap-4 border border-line bg-haze p-4">
                          <div className="aspect-[3/4] w-[64px] shrink-0 overflow-hidden rounded-[2px] bg-mist">
                            <CharacterImage src={upload.previewUrl} alt="" eager />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-2 text-[13.5px] font-semibold">
                              <RefreshIcon size={16} className="spin shrink-0" />
                              {upload.stage === 'compressing' ? 'Đang nén ảnh...' : 'Đang tải ảnh lên...'}
                            </p>
                            <p className="mt-1.5 text-[12px] leading-relaxed tabular-nums text-muted">
                              {upload.stage === 'compressing'
                                ? `Ảnh gốc ${formatBytes(upload.originalBytes)} · Đang tối ưu bằng Canvas`
                                : `${formatBytes(upload.originalBytes)} → ${formatBytes(upload.compressedBytes ?? 0)}${
                                    upload.width && upload.height ? ` · ${upload.width}×${upload.height}px` : ''
                                  }`}
                            </p>
                            <div className="mt-2.5 h-[3px] w-full overflow-hidden rounded-full bg-line">
                              <div
                                className={cn(
                                  'h-full rounded-full bg-ink transition-transform duration-500 ease-swift',
                                  upload.stage === 'compressing' ? 'w-1/3' : 'w-4/5',
                                )}
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {upload.status === 'done' && (
                        <div className="flex flex-col gap-4 border border-line bg-haze p-4 sm:flex-row sm:items-center">
                          <div className="aspect-[3/4] w-[76px] shrink-0 overflow-hidden rounded-[2px] bg-mist">
                            <CharacterImage src={upload.previewUrl} alt="Ảnh nhân vật đã tải lên" eager />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-2 text-[13.5px] font-semibold">
                              <CheckIcon size={16} className="shrink-0" />
                              Ảnh đã sẵn sàng
                            </p>
                            <p className="mt-1.5 text-[12px] leading-relaxed tabular-nums text-muted">
                              {formatBytes(upload.image.originalBytes)} → {formatBytes(upload.image.compressedBytes)} ·{' '}
                              {upload.image.width}×{upload.image.height}px · JPEG
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <label
                                htmlFor="submit-image-gallery"
                                className="inline-flex h-11 cursor-pointer select-none items-center justify-center rounded-full border border-ink bg-white px-4 text-[12.5px] font-semibold text-ink transition-colors duration-200 hover:bg-mist has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink"
                              >
                                Đổi ảnh khác
                              </label>
                              <label
                                htmlFor="submit-image-camera"
                                className="inline-flex h-11 cursor-pointer select-none items-center justify-center gap-1.5 rounded-full border border-line bg-white px-4 text-[12.5px] font-semibold text-ink transition-colors duration-200 hover:bg-mist has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink"
                              >
                                <CameraIcon size={15} />
                                Chụp lại
                              </label>
                              <button
                                type="button"
                                onClick={handleRemoveImage}
                                className="inline-flex h-11 items-center justify-center rounded-full px-4 text-[12.5px] font-semibold text-muted transition-colors duration-200 hover:bg-white hover:text-ink"
                              >
                                Xóa ảnh
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {imageError && upload.status !== 'error' && (
                        <p role="alert" className="mt-2 text-[12.5px] font-medium leading-relaxed text-[#B42318]">
                          {imageError}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="mt-4">
                      <label htmlFor="submit-image-url" className="text-[13px] font-semibold tracking-[-0.01em]">
                        URL ảnh công khai
                      </label>
                      <div className="relative mt-2">
                        <LinkIcon
                          size={18}
                          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
                        />
                        <input
                          id="submit-image-url"
                          name="imageUrl"
                          type="url"
                          inputMode="url"
                          value={imageUrlInput}
                          onChange={(event) => {
                            setImageUrlInput(event.target.value);
                            clearFieldError('imageUrl');
                          }}
                          onBlur={() => setUrlTouched(true)}
                          maxLength={2048}
                          autoComplete="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder="https://..."
                          aria-invalid={imageError ? true : undefined}
                          aria-describedby={imageError ? 'submit-image-url-error' : 'submit-image-url-hint'}
                          className={cn(INPUT_BASE, 'h-12 pl-11 pr-11', imageError ? INPUT_ERROR : INPUT_NORMAL)}
                        />
                        {imageUrlInput.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setImageUrlInput('');
                              setUrlTouched(false);
                              clearFieldError('imageUrl');
                              document.getElementById('submit-image-url')?.focus();
                            }}
                            aria-label="Xóa URL ảnh"
                            className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:text-ink"
                          >
                            <CloseIcon size={17} />
                          </button>
                        )}
                      </div>
                      {imageError ? (
                        <p
                          id="submit-image-url-error"
                          role="alert"
                          className="mt-2 text-[12.5px] font-medium leading-relaxed text-[#B42318]"
                        >
                          {imageError}
                        </p>
                      ) : (
                        <p id="submit-image-url-hint" className="mt-2 text-[11.5px] leading-relaxed text-muted">
                          Dán đường dẫn ảnh bắt đầu bằng http:// hoặc https://. Nên dùng ảnh chân dung tỷ lệ 3:4, tối
                          đa 2048 ký tự.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* 03 — Danh mục */}
              <section aria-labelledby="submit-section-category" className="mt-9 border-t border-line pt-7">
                <h2
                  id="submit-section-category"
                  className="mb-1 flex items-baseline gap-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-muted"
                >
                  <span className="tabular-nums text-ink">03</span>
                  Danh mục
                  <span className="ml-auto text-[10px] font-medium normal-case tracking-normal text-muted">
                    Không bắt buộc
                  </span>
                </h2>
                <p className="mb-3 text-[11.5px] leading-relaxed text-muted">
                  Chọn một danh mục phù hợp nhất. Chạm lại để bỏ chọn.
                </p>
                <div role="group" aria-label="Danh mục nhân vật" className="flex flex-wrap gap-2">
                  {CATEGORIES.map((item, index) => {
                    const active = category === item;
                    return (
                      <button
                        key={item}
                        id={index === 0 ? 'submit-category-0' : undefined}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setCategory(active ? '' : item)}
                        className={cn(
                          'flex h-11 items-center rounded-full border px-4 text-[13px] font-medium transition-colors duration-200',
                          active
                            ? 'border-ink bg-ink text-white'
                            : 'border-line bg-white text-ink hover:border-ink hover:bg-haze',
                        )}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Turnstile */}
              {turnstileSiteKey && (
                <div className="mt-9 border-t border-line pt-7">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Xác minh chống spam</p>
                  <div id="submit-turnstile" className="mt-3">
                    <TurnstileWidget
                      siteKey={turnstileSiteKey}
                      onToken={handleTurnstileToken}
                      resetKey={turnstileResetKey}
                    />
                  </div>
                  {turnstileError && (
                    <p role="alert" className="mt-2 text-[12.5px] font-medium leading-relaxed text-[#B42318]">
                      {turnstileError}
                    </p>
                  )}
                </div>
              )}

              {/* Lỗi chung */}
              {submitError && (
                <div
                  id="submit-error"
                  role="alert"
                  className="mt-8 border border-[#B42318] bg-haze px-4 py-3.5 text-[13px] font-medium leading-relaxed text-[#B42318]"
                >
                  {submitError}
                </div>
              )}

              {/* Hành động */}
              <div className="mt-8 flex items-center gap-2.5 border-t border-line pt-6">
                <button
                  type="button"
                  onClick={() => setPreviewOpen(true)}
                  className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full border border-ink bg-white px-5 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-mist lg:hidden"
                >
                  <EyeIcon size={17} />
                  Xem trước thẻ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-7 text-sm font-semibold text-white transition-colors duration-200 hover:bg-black disabled:opacity-60 lg:flex-none lg:min-w-[240px]"
                >
                  {submitting && <RefreshIcon size={17} className="spin" />}
                  {submitting ? 'Đang gửi đề cử...' : 'Gửi đề cử'}
                </button>
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                Nhân vật mới sẽ hiển thị ngay cho mọi người. Nội dung vi phạm có thể bị báo cáo và gỡ bỏ.
              </p>
            </form>

            {/* Xem trước trực tiếp trên desktop */}
            <aside className="hidden lg:sticky lg:top-[calc(var(--header-h)+env(safe-area-inset-top,0px)+24px)] lg:block">
              <CharacterPreview
                name={name}
                description={description}
                category={category}
                imageUrl={previewUrl}
              />
              <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                Đây là cách thẻ nhân vật xuất hiện với cộng đồng. Điểm OVR sẽ được tính ngay khi có lượt đánh giá
                đầu tiên và nhân vật đủ 3 phiếu để vào bảng Chính thức.
              </p>
            </aside>
          </div>
        </section>
      )}

      {/* Modal xem trước nhanh trên mobile/tablet */}
      {previewOpen &&
        !created &&
        createPortal(
          <div className="fixed inset-0 z-[75] flex items-end justify-center sm:items-center sm:p-5" role="presentation">
            <div
              aria-hidden="true"
              onClick={() => setPreviewOpen(false)}
              className="backdrop-enter absolute inset-0 bg-black/40"
            />
            <div
              ref={previewDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="Xem trước thẻ nhân vật"
              tabIndex={-1}
              className="page-enter relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[18px] bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.10)] outline-none sm:max-w-md sm:rounded-[8px] sm:shadow-[0_12px_40px_rgba(0,0,0,0.16)]"
            >
              <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-1 pt-1 sm:px-5 sm:pb-1.5 sm:pt-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Xem trước thẻ</p>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  aria-label="Đóng xem trước"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-mist"
                >
                  <CloseIcon size={22} />
                </button>
              </div>

              {/* Phần thẻ được cuộn độc lập; nút quay lại luôn cố định ở đáy hộp thoại. */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 sm:px-5">
                <CharacterPreview
                  name={name}
                  description={description}
                  category={category}
                  imageUrl={previewUrl}
                  compact
                />
              </div>

              <div className="shrink-0 border-t border-line bg-white px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 sm:px-5 sm:pb-4">
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="flex h-12 w-full items-center justify-center rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors duration-200 hover:bg-black"
                >
                  Quay lại chỉnh sửa
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
