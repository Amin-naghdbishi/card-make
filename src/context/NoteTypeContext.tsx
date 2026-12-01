import React, { createContext, useContext } from 'react';

interface NoteTypeContextValue {
  defaultNoteType: string;
  setDefaultNoteType: (noteType: string) => void;
}

const NoteTypeContext = createContext<NoteTypeContextValue | null>(null);

export const NoteTypeProvider: React.FC<{
  defaultNoteType: string;
  onChangeDefaultNoteType: (noteType: string) => void;
  children: React.ReactNode;
}> = ({ defaultNoteType, onChangeDefaultNoteType, children }) => {
  return (
    <NoteTypeContext.Provider
      value={{
        defaultNoteType,
        setDefaultNoteType: onChangeDefaultNoteType,
      }}
    >
      {children}
    </NoteTypeContext.Provider>
  );
};

export function useNoteTypeSettings(): NoteTypeContextValue {
  const ctx = useContext(NoteTypeContext);
  if (!ctx) {
    return {
      defaultNoteType: 'AI Vocabulary - Comic Pop (Dark) (Normal)',
      setDefaultNoteType: () => {},
    };
  }
  return ctx;
}
