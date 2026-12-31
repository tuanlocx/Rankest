import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { CharacterDetailSheet } from '@/components/CharacterDetailSheet';

interface CharacterSheetContextValue {
  activeId: string | null;
  openCharacter: (id: string) => void;
  closeCharacter: () => void;
}

const CharacterSheetContext = createContext<CharacterSheetContextValue | null>(null);

/** Quản lý drawer chi tiết nhân vật dùng chung toàn app (bottom sheet mobile / side drawer desktop). */
export function CharacterSheetProvider({ children }: { children: ReactNode }) {
  const [activeId, setActiveId] = useState<string | null>(null);

  const openCharacter = useCallback((id: string) => setActiveId(id), []);
  const closeCharacter = useCallback(() => setActiveId(null), []);

  const value = useMemo(
    () => ({ activeId, openCharacter, closeCharacter }),
    [activeId, openCharacter, closeCharacter],
  );

  return (
    <CharacterSheetContext.Provider value={value}>
      {children}
      <CharacterDetailSheet characterId={activeId} onClose={closeCharacter} />
    </CharacterSheetContext.Provider>
  );
}

export function useCharacterSheet(): CharacterSheetContextValue {
  const context = useContext(CharacterSheetContext);
  if (!context) throw new Error('useCharacterSheet phải được dùng bên trong CharacterSheetProvider.');
  return context;
}
