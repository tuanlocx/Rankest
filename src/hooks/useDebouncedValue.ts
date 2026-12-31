import { useEffect, useState } from 'react';

/** Trì hoãn cập nhật giá trị (dùng cho ô tìm kiếm) để giảm số request. */
export function useDebouncedValue<T>(value: T, delay = 280): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
