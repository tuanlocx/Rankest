import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

interface RefreshContextValue {
  /** Tăng lên mỗi khi có lượt vote / đề cử mới để các trang đang mở tải lại dữ liệu. */
  version: number;
  refresh: () => void;
}

const RefreshContext = createContext<RefreshContextValue | null>(null);

export function RefreshProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((current) => current + 1), []);
  const value = useMemo(() => ({ version, refresh }), [version, refresh]);

  return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>;
}

export function useRefresh(): RefreshContextValue {
  const context = useContext(RefreshContext);
  if (!context) throw new Error('useRefresh phải được dùng bên trong RefreshProvider.');
  return context;
}
