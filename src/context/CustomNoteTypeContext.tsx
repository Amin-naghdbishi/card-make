import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CustomNoteTypeTheme } from '../types';
import {
  deleteCustomNoteType,
  fetchCustomNoteTypes,
  saveCustomNoteType,
} from '../services/api';

const LOCAL_STORAGE_KEY = 'flashcard_generator_custom_note_types_cache';

interface CustomNoteTypeContextValue {
  customThemes: CustomNoteTypeTheme[];
  loading: boolean;
  refreshCustomThemes: () => Promise<void>;
  saveCustomTheme: (theme: CustomNoteTypeTheme) => Promise<CustomNoteTypeTheme>;
  deleteCustomTheme: (id: string) => Promise<void>;
  findCustomTheme: (noteTypeOrId?: string) => CustomNoteTypeTheme | undefined;
}

const CustomNoteTypeContext = createContext<CustomNoteTypeContextValue>({
  customThemes: [],
  loading: false,
  refreshCustomThemes: async () => {},
  saveCustomTheme: async (theme) => theme,
  deleteCustomTheme: async () => {},
  findCustomTheme: () => undefined,
});

function writeCache(themes: CustomNoteTypeTheme[]) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(themes));
  } catch {}
}

function readCache(): CustomNoteTypeTheme[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const CustomNoteTypeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [customThemes, setCustomThemes] = useState<CustomNoteTypeTheme[]>(() => readCache());
  const [loading, setLoading] = useState<boolean>(true);

  const refreshCustomThemes = useCallback(async () => {
    try {
      const res = await fetchCustomNoteTypes();
      if (res.success && Array.isArray(res.themes)) {
        setCustomThemes(res.themes);
        writeCache(res.themes);
      }
    } catch (err) {
      console.warn('Failed to load custom note types:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCustomThemes();
  }, [refreshCustomThemes]);

  const saveCustomTheme = useCallback(async (theme: CustomNoteTypeTheme) => {
    const res = await saveCustomNoteType(theme);
    if (res.success && res.theme) {
      if (Array.isArray(res.themes)) {
        setCustomThemes(res.themes);
        writeCache(res.themes);
      } else {
        setCustomThemes((prev) => {
          const idx = prev.findIndex((t) => t.id === res.theme!.id);
          const next =
            idx >= 0
              ? prev.map((t, i) => (i === idx ? res.theme! : t))
              : [...prev, res.theme!];
          writeCache(next);
          return next;
        });
      }
      return res.theme;
    }
    throw new Error(res.error || 'Failed to save custom note type');
  }, []);

  const handleDeleteCustomTheme = useCallback(async (id: string) => {
    const res = await deleteCustomNoteType(id);
    if (res.success) {
      const next = Array.isArray(res.themes)
        ? res.themes
        : customThemes.filter((t) => t.id !== id);
      setCustomThemes(next);
      writeCache(next);
      return;
    }
    throw new Error(res.error || 'Failed to delete custom note type');
  }, [customThemes]);

  const findCustomTheme = useCallback(
    (noteTypeOrId?: string): CustomNoteTypeTheme | undefined => {
      if (!noteTypeOrId) return undefined;
      const target = noteTypeOrId.trim().toLowerCase();
      if (!target) return undefined;
      return customThemes.find(
        (t) =>
          t.id.toLowerCase() === target ||
          t.name.toLowerCase() === target ||
          t.ankiModelName.toLowerCase() === target ||
          `${t.ankiModelName} (normal)`.toLowerCase() === target ||
          `${t.ankiModelName} (spelling)`.toLowerCase() === target
      );
    },
    [customThemes]
  );

  return (
    <CustomNoteTypeContext.Provider
      value={{
        customThemes,
        loading,
        refreshCustomThemes,
        saveCustomTheme,
        deleteCustomTheme: handleDeleteCustomTheme,
        findCustomTheme,
      }}
    >
      {children}
    </CustomNoteTypeContext.Provider>
  );
};

export function useCustomNoteTypes(): CustomNoteTypeContextValue {
  return useContext(CustomNoteTypeContext);
}
