import { useEffect, useRef, useState } from 'react';

interface TurnstileApi {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  remove: (widgetId: string) => void;
  reset: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loaderPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no-window'));
  if (window.turnstile) return Promise.resolve();
  if (loaderPromise) return loaderPromise;

  loaderPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-turnstile-script]');
    const script = existing ?? document.createElement('script');
    const handleLoad = () => {
      if (window.turnstile) resolve();
      else reject(new Error('turnstile-unavailable'));
    };
    const handleError = () => reject(new Error('turnstile-load-failed'));

    script.addEventListener('load', handleLoad, { once: true });
    script.addEventListener('error', handleError, { once: true });

    if (!existing) {
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.turnstileScript = 'true';
      document.head.appendChild(script);
    }
  }).catch((error: unknown) => {
    loaderPromise = null;
    throw error;
  });

  return loaderPromise;
}

interface TurnstileWidgetProps {
  siteKey: string;
  onToken: (token: string) => void;
  /** Tăng giá trị này để xóa widget cũ và lấy token mới (sau khi gửi thất bại). */
  resetKey?: number;
  className?: string;
}

/** Widget Cloudflare Turnstile (chỉ mount khi cấu hình VITE_TURNSTILE_SITE_KEY). */
export function TurnstileWidget({ siteKey, onToken, resetKey = 0, className }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let widgetId: string | null = null;
    setLoadError(false);

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        containerRef.current.innerHTML = '';
        widgetId = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'light',
          language: 'vi',
          callback: (token: string) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(''),
          'error-callback': () => onTokenRef.current(''),
        });
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) {
        try {
          window.turnstile.remove(widgetId);
        } catch {
          // Widget có thể đã bị gỡ cùng script.
        }
      }
    };
  }, [siteKey, resetKey]);

  return (
    <div className={className}>
      <div ref={containerRef} className="min-h-[65px]" />
      {loadError && (
        <p role="alert" className="text-[13px] leading-relaxed text-muted">
          Không tải được xác minh chống spam. Kiểm tra kết nối rồi tải lại trang.
        </p>
      )}
    </div>
  );
}
