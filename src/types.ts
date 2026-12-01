import type { CustomBlockRuntimeValue } from './types/noteTypeDesigner';
export * from './types/noteTypeDesigner';

export type CardType = 'normal' | 'spelling';

export interface CardAudioFile {
  fileName: string;
  fieldSoundTag: string;
  base64: string;
  label: string;
  voice: string;
  speed: number;
  durationSeconds?: number;
}

export interface CardData {
  word: string;
  phonetic: string;
  partOfSpeech: string;
  meaningFa: string;
  definitionEn?: string;
  example: string;
  translationFa: string;
  mnemonic: string;

  // Card type & Spelling specific
  cardType?: CardType;
  noteType?: string;
  modelName?: string;
  spellingSentence?: string; // Sentence with ______ for the target word

  // Smart Images
  imageBase64?: string;
  imageFileName?: string;
  imageAlt?: string;
  needsImage?: boolean;
  imageReason?: string;

  // Multi-audio files
  wordAudioUsNormalBase64?: string;
  wordAudioUsSlowBase64?: string;
  wordAudioUkNormalBase64?: string;
  wordAudioUkSlowBase64?: string;
  exampleAudioUsNormalBase64?: string;
  exampleAudioUsSlowBase64?: string;
  exampleAudioUkNormalBase64?: string;
  exampleAudioUkSlowBase64?: string;
  definitionAudioUsNormalBase64?: string;
  definitionAudioUsSlowBase64?: string;
  definitionAudioUkNormalBase64?: string;
  definitionAudioUkSlowBase64?: string;

  wordAudioUsNormalFileName?: string;
  wordAudioUsSlowFileName?: string;
  wordAudioUkNormalFileName?: string;
  wordAudioUkSlowFileName?: string;
  exampleAudioUsNormalFileName?: string;
  exampleAudioUsSlowFileName?: string;
  exampleAudioUkNormalFileName?: string;
  exampleAudioUkSlowFileName?: string;
  definitionAudioUsNormalFileName?: string;
  definitionAudioUsSlowFileName?: string;
  definitionAudioUkNormalFileName?: string;
  definitionAudioUkSlowFileName?: string;

  // Audio string fields for Anki tags and note fields
  wordAudioUsNormal?: string;
  wordAudioUsSlow?: string;
  wordAudioUkNormal?: string;
  wordAudioUkSlow?: string;
  exampleAudioUsNormal?: string;
  exampleAudioUsSlow?: string;
  exampleAudioUkNormal?: string;
  exampleAudioUkSlow?: string;
  definitionAudioUsNormal?: string;
  definitionAudioUsSlow?: string;
  definitionAudioUkNormal?: string;
  definitionAudioUkSlow?: string;

  // Primary / fallback audio
  wordAudioBase64?: string;
  exampleAudioBase64?: string;
  definitionAudioBase64?: string;
  wordAudioFileName?: string;
  exampleAudioFileName?: string;
  definitionAudioFileName?: string;

  needsPhoto?: boolean;

  // Array of all generated audio clips
  audioFiles?: CardAudioFile[];

  // Custom Theme-Aware Blocks/Boxes: Separate Collections for Front and Back
  frontCustomBlocks?: CustomCardBlock[];
  backCustomBlocks?: CustomCardBlock[];
  customBlocks?: CustomCardBlock[];

  // Note tags assigned in Anki
  tags?: string[];

  // Target Anki deck
  deck?: string;

  // Selected audio variants for this specific card
  audioSelection?: CardAudioSelection;

  // Text tracking to ensure audio is regenerated when text changes
  audioGeneratedForWord?: string;
  audioGeneratedForExample?: string;
  audioGeneratedForDefinition?: string;

  // Main Box Customizations (title, text color, background color)
  mainBoxStyles?: MainBoxCustomizations;

  // Custom Note Type Designer Theme ID and per-block runtime values
  customThemeId?: string;
  customThemeBlockValues?: Record<string, CustomBlockRuntimeValue>;
}

export interface CardAudioSelection {
  wordBr?: boolean;
  wordBrSlow?: boolean;
  wordAm?: boolean;
  wordAmSlow?: boolean;
  exampleBr?: boolean;
  exampleBrSlow?: boolean;
  exampleAm?: boolean;
  exampleAmSlow?: boolean;
  definitionBr?: boolean;
  definitionBrSlow?: boolean;
  definitionAm?: boolean;
  definitionAmSlow?: boolean;
  wordUkNormal?: boolean;
  wordUkSlow?: boolean;
  wordUsNormal?: boolean;
  wordUsSlow?: boolean;
  exampleUkNormal?: boolean;
  exampleUkSlow?: boolean;
  exampleUsNormal?: boolean;
  exampleUsSlow?: boolean;
  definitionUkNormal?: boolean;
  definitionUkSlow?: boolean;
  definitionUsNormal?: boolean;
  definitionUsSlow?: boolean;
}

export interface BoxCustomStyle {
  title?: string;
  textColor?: string;
  bgColor?: string;
  borderColor?: string;
}

export interface MainBoxCustomizations {
  meaning?: BoxCustomStyle;
  definition?: BoxCustomStyle;
  example?: BoxCustomStyle;
  mnemonic?: BoxCustomStyle;
}

export interface CustomCardBlock {
  id: string;
  title: string;
  content: string;
  color?: string; // Hex or theme color preset
  borderColor?: string;
  textColor?: string;
  dir?: 'rtl' | 'ltr' | 'auto';
  side: 'front' | 'back'; // Which side of the card this box appears on ('front' or 'back')
}

export function getFrontCustomBlocks(card?: Partial<CardData> | null): CustomCardBlock[] {
  if (!card) return [];
  if (Array.isArray(card.frontCustomBlocks) && card.frontCustomBlocks.length > 0) {
    return card.frontCustomBlocks.map((b) => ({ ...b, side: 'front' as const }));
  }
  if (Array.isArray(card.customBlocks) && card.customBlocks.length > 0) {
    return card.customBlocks.filter((b) => b.side === 'front').map((b) => ({ ...b, side: 'front' as const }));
  }
  return [];
}

export function getBackCustomBlocks(card?: Partial<CardData> | null): CustomCardBlock[] {
  if (!card) return [];
  if (Array.isArray(card.backCustomBlocks) && card.backCustomBlocks.length > 0) {
    return card.backCustomBlocks.map((b) => ({ ...b, side: 'back' as const }));
  }
  if (Array.isArray(card.customBlocks) && card.customBlocks.length > 0) {
    return card.customBlocks.filter((b) => b.side === 'back' || !b.side).map((b) => ({ ...b, side: 'back' as const }));
  }
  return [];
}

export function getAllCustomBlocks(card?: Partial<CardData> | null): CustomCardBlock[] {
  if (!card) return [];
  const front = getFrontCustomBlocks(card);
  const back = getBackCustomBlocks(card);
  return [...front, ...back];
}

export interface ManualOverrides {
  word?: string;
  phonetic?: string;
  partOfSpeech?: string;
  meaningFa?: string;
  definitionEn?: string;
  example?: string;
  translationFa?: string;
  mnemonic?: string;
  cardType?: CardType;
  spellingSentence?: string;
  imageBase64?: string;
  imageFileName?: string;
  needsPhoto?: boolean;
  tags?: string[];
  allowAi?: boolean;
  frontCustomBlocks?: CustomCardBlock[];
  backCustomBlocks?: CustomCardBlock[];
  customBlocks?: CustomCardBlock[];
  mainBoxStyles?: MainBoxCustomizations;
  modelName?: string;
  deck?: string;
  audioSelection?: CardAudioSelection;
  customThemeId?: string;
  customThemeBlockValues?: Record<string, CustomBlockRuntimeValue>;
}

export function isCardComplete(card?: Partial<CardData> | ManualOverrides | null): boolean {
  if (!card) return false;
  const word = (card as any).word;
  return Boolean(
    (!('word' in card) || (word && word.trim())) &&
    card.phonetic?.trim() &&
    card.partOfSpeech?.trim() &&
    card.meaningFa?.trim() &&
    card.definitionEn?.trim() &&
    card.example?.trim() &&
    card.translationFa?.trim() &&
    card.mnemonic?.trim()
  );
}

export type AppTheme = 'anki-light' | 'anki-dark' | 'system';
export type AccentColor = 'blue' | 'green' | 'purple' | 'orange' | 'pink' | 'red' | 'teal';

export type AIProvider = 'ollama' | 'gemini' | 'custom' | string;
export type TTSProvider = 'piper' | 'online' | 'custom' | string;

export type ThemeId =
  | 'comic-pop-light'
  | 'comic-pop-dark'
  | 'comic-quest-light'
  | 'comic-quest-dark'
  | 'comic-notebook-light'
  | 'comic-notebook-dark'
  | 'minimal-light'
  | 'minimal-dark'
  | 'botanical-light'
  | 'botanical-dark'
  // Legacy aliases
  | 'comic-manga-light'
  | 'comic-manga-dark'
  | 'comic-minimal-light'
  | 'comic-minimal-dark'
  | 'comic-dark'
  | 'comic-light';

export interface OllamaConfig {
  url: string;
  model: string;
  temperature: number;
  contextLength: number;
}

export interface GeminiConfig {
  apiKey: string;
  model: string;
  temperature: number;
}

export interface CustomAIProviderConfig {
  id: string;
  name: string;
  protocol: 'openai-compatible' | 'gemini' | 'ollama' | 'custom-rest';
  baseUrl: string;
  apiKey?: string;
  model: string;
  temperature: number;
  authType: 'bearer' | 'api-key-header' | 'query-param' | 'none';
  authHeaderName?: string;
  customHeaders?: Record<string, string>;
  customBodyParams?: Record<string, any>;
  responseJsonPath?: string;
}

export interface AIConfig {
  enabled?: boolean;
  provider: AIProvider;
  ollama: OllamaConfig;
  gemini: GeminiConfig;
  customProviders?: CustomAIProviderConfig[];
  activeCustomProviderId?: string;
  url?: string;
  model?: string;
  temperature?: number;
  contextLength?: number;
}

export interface CustomTTSProviderConfig {
  id: string;
  name: string;
  protocol: 'openai-speech' | 'elevenlabs' | 'google-translate' | 'piper-http' | 'custom-http';
  endpoint: string;
  apiKey?: string;
  voice: string;
  model?: string;
  audioFormat: 'mp3' | 'wav' | 'opus' | 'aac';
  authType: 'bearer' | 'api-key-header' | 'query-param' | 'none';
  authHeaderName?: string;
  httpMethod: 'POST' | 'GET';
  speedParamName?: string;
  speedFactorType?: 'multiplier' | 'length_scale';
  customHeaders?: Record<string, string>;
  customBodyParams?: Record<string, any>;
}

export interface TTSConfig {
  enabled?: boolean;
  provider: TTSProvider;
  engine?: TTSProvider; // backwards compatibility
  endpoint: string; // http://127.0.0.1:5000 (for Piper)
  americanVoice: string; // en_US-lessac-high
  britishVoice: string; // en_GB-cori-high
  normalSpeed: number; // 1.0
  slowSpeed: number; // 1.25 (higher = slower for Piper length scale)
  customProviders?: CustomTTSProviderConfig[];
  activeCustomProviderId?: string;

  // Independent audio generation flags
  generateWordSingle?: boolean;
  generateAmericanNormal: boolean;
  generateAmericanSlow: boolean;
  generateBritishNormal: boolean;
  generateBritishSlow: boolean;
  generateExampleUsNormal: boolean;
  generateExampleUsSlow: boolean;
  generateExampleUkNormal: boolean;
  generateExampleUkSlow: boolean;
  generateDefinitionUsNormal?: boolean;
  generateDefinitionUsSlow?: boolean;
  generateDefinitionUkNormal?: boolean;
  generateDefinitionUkSlow?: boolean;

  // Individual volume percentages (0-100, default 100)
  volumeWordUkNormal?: number;
  volumeWordUkSlow?: number;
  volumeWordUsNormal?: number;
  volumeWordUsSlow?: number;
  volumeExampleUkNormal?: number;
  volumeExampleUkSlow?: number;
  volumeExampleUsNormal?: number;
  volumeExampleUsSlow?: number;
  volumeDefinitionUkNormal?: number;
  volumeDefinitionUkSlow?: number;
  volumeDefinitionUsNormal?: number;
  volumeDefinitionUsSlow?: number;

  // Global Audio Speed Multiplier (0.70x - 1.30x, default 1.00x)
  audioSpeed?: number;

  // Independent speed (length_scale) for every audio variant
  speedAmericanNormal?: number; // default 1.00
  speedAmericanSlow?: number; // default 1.25
  speedBritishNormal?: number; // default 1.00
  speedBritishSlow?: number; // default 1.25
  speedExampleUsNormal?: number; // default 1.00
  speedExampleUsSlow?: number; // default 1.25
  speedExampleUkNormal?: number; // default 1.00
  speedExampleUkSlow?: number; // default 1.25
  speedDefinitionUsNormal?: number; // default 1.00
  speedDefinitionUsSlow?: number; // default 1.25
  speedDefinitionUkNormal?: number; // default 1.00
  speedDefinitionUkSlow?: number; // default 1.25

  // Legacy flat fields
  generateExampleUs?: boolean;
  generateExampleUk?: boolean;
  generateDefinitionUs?: boolean;
  generateDefinitionUk?: boolean;
  generateSlow?: boolean;
  generateBritish?: boolean;
  generateAmerican?: boolean;
  generateSlowExample?: boolean;
}

export interface DictionaryConfig {
  meaningFaSource: 'ai' | 'abadis' | 'freedict';
  definitionEnSource: 'ai' | 'freedict' | 'wiktionary';
  exampleSource: 'ai' | 'freedict';
  translationSource: 'ai';
  mnemonicSource: 'ai';
  enableFallback?: boolean;
}

export interface SmartImagesConfig {
  enabled: boolean;
  decisionProvider: 'main' | 'ollama' | 'gemini' | 'heuristic' | string;
  searchProvider: 'wikimedia' | 'google' | 'custom';
  customSearchUrl?: string;
  customSearchApiKey?: string;
  googleSearchApiKey?: string;
  googleSearchCx?: string;
}

export interface DefaultCardConfig {
  cardType: CardType;
  allowDuplicateWords: boolean;
}

export interface AnkiConfig {
  url?: string;
  endpoint?: string;
  defaultDeck?: string;
  deck?: string;
  noteType?: string;
  model?: string;
  autoSync?: boolean;
  tags?: string[];
}

export type AppLanguage = 'en' | 'fa';
export type AppDirection = 'ltr' | 'rtl';

export interface AIPromptsConfig {
  systemRole: string;
  meaningGeneration: string;
  definitionGeneration?: string;
  exampleGeneration: string;
  exampleTranslation: string;
  memoryHook: string;
  missingFieldCompletion: string;
  phoneticAndPos: string;
  smartImageDecision: string;
}

export interface AppSettings {
  ai: AIConfig;
  tts: TTSConfig;
  dictionary: DictionaryConfig;
  smartImages: SmartImagesConfig;
  defaultCard: DefaultCardConfig;
  anki: AnkiConfig;
  theme: ThemeId;
  activeCustomThemeId?: string;
  appTheme?: AppTheme;
  accentColor?: AccentColor;
  language?: AppLanguage;
  direction?: AppDirection;
  aiPrompts?: AIPromptsConfig;
}

export interface BatchFieldConfig {
  word: boolean;
  deck: boolean;
  phonetic: boolean;
  partOfSpeech: boolean;
  meaningFa: boolean;
  definitionEn?: boolean;
  example: boolean;
  translationFa: boolean;
  mnemonic: boolean;
}

export interface BatchItem {
  id: string;
  word: string;
  deck?: string;
  status: 'idle' | 'waiting' | 'checking_duplicate' | 'generating_ai' | 'generating_audio' | 'creating_anki' | 'retrying' | 'success' | 'error' | 'duplicate';
  cardData?: CardData;
  parsedFields?: Partial<CardData> & { needsPhoto?: boolean; cardType?: CardType; tags?: string[]; allowAi?: boolean };
  error?: string;
  noteId?: number;
  isDuplicate?: boolean;
  retryCount?: number;
  isEdited?: boolean;
}

export interface TaggedNoteFieldInspection {
  field: string;
  label: string;
  hasValue: boolean;
  value: string;
}

export interface TaggedNoteItem {
  noteId: number;
  word: string;
  tags: string[];
  modelName: string;
  fields: Record<string, string>;
  presentFields: string[];
  missingFields: string[];
  needsCompletion: boolean;
  status: 'idle' | 'waiting' | 'scanning' | 'generating_ai' | 'generating_audio' | 'updating_anki' | 'retrying' | 'success' | 'error' | 'skipped';
  error?: string;
  updatedCardData?: CardData;
  generatedFieldsSummary?: string[];
  retryCount?: number;
  isEdited?: boolean;
}

export interface StepLog {
  step: number;
  name: string;
  status: 'pending' | 'running' | 'success' | 'error' | 'skipped';
  message: string;
  details?: string;
  timestamp?: number;
}

export interface AnkiCardVerificationDetails {
  noteId: number;
  cardIds: number[];
  targetDeck: string;
  actualDeck: string;
  modelName: string;
  tags: string[];
  fields: Record<string, string>;
  cardsCount: number;
  cardsInfo: Array<{
    cardId: number;
    deckName: string;
    noteId: number;
    ord: number;
    queue: number;
    queueLabel: string;
    type: number;
    typeLabel: string;
    due: number;
    suspended: boolean;
  }>;
  deckMatched: boolean;
  isSuspended: boolean;
  isVerified: boolean;
  verificationMessage: string;
}

export interface DiagnosticsItem {
  name: string;
  status: 'ok' | 'error' | 'pending' | 'warning';
  message: string;
  details?: string;
  timestamp: string;
}

export interface DiagnosticsReport {
  system: DiagnosticsItem[];
  ai: DiagnosticsItem[];
  tts: DiagnosticsItem[];
  dictionary: DiagnosticsItem[];
  anki: DiagnosticsItem[];
  templates: DiagnosticsItem[];
  allPassed: boolean;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  description: string;
  frontHtml: string;
  backHtml: string;
  css: string;
}

export interface NormalizedAudioSelection {
  wordBr: boolean;
  wordBrSlow: boolean;
  wordAm: boolean;
  wordAmSlow: boolean;
  exampleBr: boolean;
  exampleBrSlow: boolean;
  exampleAm: boolean;
  exampleAmSlow: boolean;
  definitionBr: boolean;
  definitionBrSlow: boolean;
  definitionAm: boolean;
  definitionAmSlow: boolean;
}

export type AudioVariantKey = keyof NormalizedAudioSelection;

export function ttsConfigToAudioSelection(tts?: Partial<TTSConfig> | null): NormalizedAudioSelection {
  return {
    wordBr:
      typeof tts?.generateBritishNormal === 'boolean'
        ? tts.generateBritishNormal
        : Boolean(tts?.generateBritish),
    wordBrSlow: Boolean(tts?.generateBritishSlow),
    wordAm:
      typeof tts?.generateAmericanNormal === 'boolean'
        ? tts.generateAmericanNormal
        : tts?.generateAmerican !== false,
    wordAmSlow:
      typeof tts?.generateAmericanSlow === 'boolean'
        ? tts.generateAmericanSlow
        : tts?.generateSlow !== false,
    exampleBr:
      typeof tts?.generateExampleUkNormal === 'boolean'
        ? tts.generateExampleUkNormal
        : Boolean(tts?.generateExampleUk),
    exampleBrSlow: Boolean(tts?.generateExampleUkSlow),
    exampleAm:
      typeof tts?.generateExampleUsNormal === 'boolean'
        ? tts.generateExampleUsNormal
        : tts?.generateExampleUs !== false,
    exampleAmSlow:
      typeof tts?.generateExampleUsSlow === 'boolean'
        ? tts.generateExampleUsSlow
        : Boolean(tts?.generateSlowExample),
    definitionBr:
      typeof tts?.generateDefinitionUkNormal === 'boolean'
        ? tts.generateDefinitionUkNormal
        : Boolean(tts?.generateDefinitionUk),
    definitionBrSlow: Boolean(tts?.generateDefinitionUkSlow),
    definitionAm:
      typeof tts?.generateDefinitionUsNormal === 'boolean'
        ? tts.generateDefinitionUsNormal
        : tts?.generateDefinitionUs !== false,
    definitionAmSlow: Boolean(tts?.generateDefinitionUsSlow),
  };
}

export function normalizeCardAudioSelection(
  selection?: Partial<CardAudioSelection> | null,
  fallbackTts?: Partial<TTSConfig> | null
): NormalizedAudioSelection {
  const base = ttsConfigToAudioSelection(fallbackTts);
  if (!selection) return base;
  return {
    wordBr: selection.wordBr ?? selection.wordUkNormal ?? base.wordBr,
    wordBrSlow: selection.wordBrSlow ?? selection.wordUkSlow ?? base.wordBrSlow,
    wordAm: selection.wordAm ?? selection.wordUsNormal ?? base.wordAm,
    wordAmSlow: selection.wordAmSlow ?? selection.wordUsSlow ?? base.wordAmSlow,
    exampleBr: selection.exampleBr ?? selection.exampleUkNormal ?? base.exampleBr,
    exampleBrSlow: selection.exampleBrSlow ?? selection.exampleUkSlow ?? base.exampleBrSlow,
    exampleAm: selection.exampleAm ?? selection.exampleUsNormal ?? base.exampleAm,
    exampleAmSlow: selection.exampleAmSlow ?? selection.exampleUsSlow ?? base.exampleAmSlow,
    definitionBr: selection.definitionBr ?? selection.definitionUkNormal ?? base.definitionBr,
    definitionBrSlow: selection.definitionBrSlow ?? selection.definitionUkSlow ?? base.definitionBrSlow,
    definitionAm: selection.definitionAm ?? selection.definitionUsNormal ?? base.definitionAm,
    definitionAmSlow: selection.definitionAmSlow ?? selection.definitionUsSlow ?? base.definitionAmSlow,
  };
}

export function toFullCardAudioSelection(sel: NormalizedAudioSelection): CardAudioSelection {
  return {
    wordBr: sel.wordBr,
    wordBrSlow: sel.wordBrSlow,
    wordAm: sel.wordAm,
    wordAmSlow: sel.wordAmSlow,
    exampleBr: sel.exampleBr,
    exampleBrSlow: sel.exampleBrSlow,
    exampleAm: sel.exampleAm,
    exampleAmSlow: sel.exampleAmSlow,
    definitionBr: sel.definitionBr,
    definitionBrSlow: sel.definitionBrSlow,
    definitionAm: sel.definitionAm,
    definitionAmSlow: sel.definitionAmSlow,
    wordUkNormal: sel.wordBr,
    wordUkSlow: sel.wordBrSlow,
    wordUsNormal: sel.wordAm,
    wordUsSlow: sel.wordAmSlow,
    exampleUkNormal: sel.exampleBr,
    exampleUkSlow: sel.exampleBrSlow,
    exampleUsNormal: sel.exampleAm,
    exampleUsSlow: sel.exampleAmSlow,
    definitionUkNormal: sel.definitionBr,
    definitionUkSlow: sel.definitionBrSlow,
    definitionUsNormal: sel.definitionAm,
    definitionUsSlow: sel.definitionAmSlow,
  };
}

export function applyAudioVariantToggleToTts(
  tts: TTSConfig,
  variant: keyof CardAudioSelection,
  explicitValue?: boolean
): TTSConfig {
  const current = ttsConfigToAudioSelection(tts);
  let normalizedKey: AudioVariantKey;
  if (variant === 'wordBr' || variant === 'wordUkNormal') {
    normalizedKey = 'wordBr';
  } else if (variant === 'wordBrSlow' || variant === 'wordUkSlow') {
    normalizedKey = 'wordBrSlow';
  } else if (variant === 'wordAm' || variant === 'wordUsNormal') {
    normalizedKey = 'wordAm';
  } else if (variant === 'wordAmSlow' || variant === 'wordUsSlow') {
    normalizedKey = 'wordAmSlow';
  } else if (variant === 'exampleBr' || variant === 'exampleUkNormal') {
    normalizedKey = 'exampleBr';
  } else if (variant === 'exampleBrSlow' || variant === 'exampleUkSlow') {
    normalizedKey = 'exampleBrSlow';
  } else if (variant === 'exampleAm' || variant === 'exampleUsNormal') {
    normalizedKey = 'exampleAm';
  } else if (variant === 'exampleAmSlow' || variant === 'exampleUsSlow') {
    normalizedKey = 'exampleAmSlow';
  } else if (variant === 'definitionBr' || variant === 'definitionUkNormal') {
    normalizedKey = 'definitionBr';
  } else if (variant === 'definitionBrSlow' || variant === 'definitionUkSlow') {
    normalizedKey = 'definitionBrSlow';
  } else if (variant === 'definitionAm' || variant === 'definitionUsNormal') {
    normalizedKey = 'definitionAm';
  } else {
    normalizedKey = 'definitionAmSlow';
  }

  const nextSel: NormalizedAudioSelection = {
    ...current,
    [normalizedKey]: explicitValue !== undefined ? explicitValue : !current[normalizedKey],
  };

  return {
    ...tts,
    generateBritishNormal: nextSel.wordBr,
    generateBritishSlow: nextSel.wordBrSlow,
    generateAmericanNormal: nextSel.wordAm,
    generateAmericanSlow: nextSel.wordAmSlow,
    generateExampleUkNormal: nextSel.exampleBr,
    generateExampleUkSlow: nextSel.exampleBrSlow,
    generateExampleUsNormal: nextSel.exampleAm,
    generateExampleUsSlow: nextSel.exampleAmSlow,
    generateDefinitionUkNormal: nextSel.definitionBr,
    generateDefinitionUkSlow: nextSel.definitionBrSlow,
    generateDefinitionUsNormal: nextSel.definitionAm,
    generateDefinitionUsSlow: nextSel.definitionAmSlow,
    // Keep legacy fields synchronized identically to SettingsView
    generateBritish: nextSel.wordBr || nextSel.wordBrSlow,
    generateAmerican: nextSel.wordAm || nextSel.wordAmSlow,
    generateSlow: nextSel.wordAmSlow || nextSel.wordBrSlow,
    generateExampleUk: nextSel.exampleBr || nextSel.exampleBrSlow,
    generateExampleUs: nextSel.exampleAm || nextSel.exampleAmSlow,
    generateDefinitionUk: nextSel.definitionBr || nextSel.definitionBrSlow,
    generateDefinitionUs: nextSel.definitionAm || nextSel.definitionAmSlow,
    generateSlowExample: nextSel.exampleAmSlow,
  };
}

