import fs from 'fs';
import path from 'path';
import { CustomNoteTypeTheme } from '../src/types';
import { buildCustomAnkiModelName } from '../src/utils/customNoteTypeThemes';

export function getCustomNoteTypesFilePath(): string {
  if (process.env.FLASHCARD_GENERATOR_CUSTOM_THEMES_FILE) {
    return process.env.FLASHCARD_GENERATOR_CUSTOM_THEMES_FILE;
  }

  if (process.env.FLASHCARD_GENERATOR_CONFIG_FILE) {
    return path.join(path.dirname(process.env.FLASHCARD_GENERATOR_CONFIG_FILE), 'custom-note-types.json');
  }

  const configHome =
    process.env.XDG_CONFIG_HOME ||
    (process.env.HOME ? path.join(process.env.HOME, '.config') : null);
  if (configHome) {
    const appConfigDir = path.join(configHome, 'flashcard-generator');
    try {
      if (!fs.existsSync(appConfigDir)) {
        fs.mkdirSync(appConfigDir, { recursive: true });
      }
      return path.join(appConfigDir, 'custom-note-types.json');
    } catch (e) {
      console.warn('Could not access XDG config dir for custom-note-types:', e);
    }
  }

  return path.join(process.cwd(), 'custom-note-types.json');
}

export function loadCustomNoteTypeThemes(): CustomNoteTypeTheme[] {
  const filePath = getCustomNoteTypesFilePath();
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    if (parsed && Array.isArray(parsed.themes)) {
      return parsed.themes;
    }
    return [];
  } catch (err) {
    console.warn('Could not load custom-note-types.json:', err);
    return [];
  }
}

export function saveCustomNoteTypeThemes(themes: CustomNoteTypeTheme[]): void {
  const filePath = getCustomNoteTypesFilePath();
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify({ themes }, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save custom-note-types.json:', err);
    throw err;
  }
}

export function upsertCustomNoteTypeTheme(theme: CustomNoteTypeTheme): {
  theme: CustomNoteTypeTheme;
  themes: CustomNoteTypeTheme[];
} {
  const existing = loadCustomNoteTypeThemes();
  const now = new Date().toISOString();
  const cleanName = (theme.name || 'Untitled Theme').trim() || 'Untitled Theme';

  const normalized: CustomNoteTypeTheme = {
    ...theme,
    name: cleanName,
    baseTheme: theme.baseTheme === 'minimal-dark' ? 'minimal-dark' : 'minimal-light',
    ankiModelName: buildCustomAnkiModelName(cleanName),
    frontBlocks: Array.isArray(theme.frontBlocks) ? theme.frontBlocks : [],
    backBlocks: Array.isArray(theme.backBlocks) ? theme.backBlocks : [],
    createdAt: theme.createdAt || now,
    updatedAt: now,
  };

  const idx = existing.findIndex((t) => t.id === normalized.id);
  let nextThemes: CustomNoteTypeTheme[];
  if (idx >= 0) {
    nextThemes = existing.map((t, i) => (i === idx ? normalized : t));
  } else {
    nextThemes = [...existing, normalized];
  }

  saveCustomNoteTypeThemes(nextThemes);
  return { theme: normalized, themes: nextThemes };
}

export function deleteCustomNoteTypeTheme(id: string): CustomNoteTypeTheme[] {
  const existing = loadCustomNoteTypeThemes();
  const nextThemes = existing.filter((t) => t.id !== id);
  saveCustomNoteTypeThemes(nextThemes);
  return nextThemes;
}

export function findCustomNoteTypeTheme(modelNameOrId?: string): CustomNoteTypeTheme | undefined {
  if (!modelNameOrId) return undefined;
  const target = modelNameOrId.trim().toLowerCase();
  if (!target) return undefined;
  const themes = loadCustomNoteTypeThemes();
  return themes.find(
    (t) =>
      t.id.toLowerCase() === target ||
      t.name.toLowerCase() === target ||
      t.ankiModelName.toLowerCase() === target ||
      `${t.ankiModelName} (normal)`.toLowerCase() === target ||
      `${t.ankiModelName} (spelling)`.toLowerCase() === target
  );
}
