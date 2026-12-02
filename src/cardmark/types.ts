export type CardMarkLang = string;

export type CardMarkContentKind = 'legacy' | 'markdown' | 'html' | 'svg' | 'mixed';

export interface CardMarkMarkdownContent {
  type: 'markdown';
  content: string;
}

export interface CardMarkHtmlContent {
  type: 'html';
  html: string;
  css?: string;
}

export interface CardMarkSvgContent {
  type: 'svg';
  content: string;
}

export type CardMarkMixedBlock =
  | CardMarkMarkdownContent
  | CardMarkHtmlContent
  | CardMarkSvgContent;

export interface CardMarkMixedContent {
  type: 'mixed';
  blocks: CardMarkMixedBlock[];
}

export type CardMarkContentObject =
  | CardMarkMarkdownContent
  | CardMarkHtmlContent
  | CardMarkSvgContent
  | CardMarkMixedContent;

export type CardMarkValue = string | CardMarkContentObject;

export interface CardMarkInlineText {
  type: 'text';
  text: string;
}

export interface CardMarkInlineBold {
  type: 'bold';
  children: CardMarkInline[];
}

export interface CardMarkInlineItalic {
  type: 'italic';
  children: CardMarkInline[];
}

export interface CardMarkInlineStrike {
  type: 'strike';
  children: CardMarkInline[];
}

export interface CardMarkInlineCode {
  type: 'code';
  text: string;
}

export interface CardMarkInlineSay {
  type: 'say';
  key: string;
  text: string;
  voice: string;
  lang: string;
  speed: number;
}

export interface CardMarkInlineExistingAudio {
  type: 'audio';
  ref: string;
  fileName: string;
}

export interface CardMarkInlineBlank {
  type: 'blank';
  index: number;
  order?: number;
  acceptedAnswers: string[];
  raw: string;
}

export interface CardMarkInlineImage {
  type: 'image';
  alt: string;
  src: string;
}

export type CardMarkInline =
  | CardMarkInlineText
  | CardMarkInlineBold
  | CardMarkInlineItalic
  | CardMarkInlineStrike
  | CardMarkInlineCode
  | CardMarkInlineSay
  | CardMarkInlineExistingAudio
  | CardMarkInlineBlank
  | CardMarkInlineImage;

export interface CardMarkHeadingBlock {
  id: string;
  type: 'heading';
  level: 1 | 2 | 3;
  inlines: CardMarkInline[];
}

export interface CardMarkParagraphBlock {
  id: string;
  type: 'paragraph';
  inlines: CardMarkInline[];
}

export interface CardMarkExampleBlock {
  id: string;
  type: 'example';
  inlines: CardMarkInline[];
}

export interface CardMarkQuoteBlock {
  id: string;
  type: 'quote';
  inlines: CardMarkInline[];
}

export interface CardMarkListBlock {
  id: string;
  type: 'list';
  ordered: boolean;
  items: CardMarkInline[][];
}

export interface CardMarkTableBlock {
  id: string;
  type: 'table';
  headers: CardMarkInline[][];
  rows: CardMarkInline[][][];
}

export interface CardMarkImageBlock {
  id: string;
  type: 'image';
  alt: string;
  src: string;
}

export interface CardMarkDividerBlock {
  id: string;
  type: 'divider';
}

export type CardMarkBlock =
  | CardMarkHeadingBlock
  | CardMarkParagraphBlock
  | CardMarkExampleBlock
  | CardMarkQuoteBlock
  | CardMarkListBlock
  | CardMarkTableBlock
  | CardMarkImageBlock
  | CardMarkDividerBlock;

export interface CardMarkSayDirective {
  key: string;
  text: string;
  voice: string;
  lang: string;
  speed: number;
}

export interface CardMarkImageRef {
  alt: string;
  src: string;
}

export interface CardMarkAudioRef {
  ref: string;
  fileName: string;
}

export interface CardMarkBlankInfo {
  index: number;
  order?: number;
  acceptedAnswers: string[];
  raw: string;
}

export interface CardMarkParseError {
  cardIndex?: number;
  field?: 'json' | 'deck' | 'cards' | 'q' | 'a' | 'tags';
  line?: number;
  message: string;
}

export interface CardMarkDocument {
  kind: CardMarkContentKind;
  source: CardMarkValue;
  blocks: CardMarkBlock[];
  v2Content?: CardMarkContentObject;
  v2MixedBlockDocs?: Array<CardMarkDocument | null>;
  sayDirectives: CardMarkSayDirective[];
  images: CardMarkImageRef[];
  existingAudios: CardMarkAudioRef[];
  blanks: CardMarkBlankInfo[];
  errors: CardMarkParseError[];
}

export interface CardMarkCardInput {
  q: CardMarkValue;
  a: CardMarkValue;
  tags?: string[];
  deck?: string;
}

export interface CardMarkParsedCard {
  index: number;
  deck?: string;
  tags: string[];
  q: CardMarkValue;
  a: CardMarkValue;
  qDoc: CardMarkDocument;
  aDoc: CardMarkDocument;
  sayDirectives: CardMarkSayDirective[];
  images: CardMarkImageRef[];
  existingAudios: CardMarkAudioRef[];
  cardKey: string;
  errors: CardMarkParseError[];
}

export interface CardMarkBatchParseResult {
  valid: boolean;
  deck: string;
  cards: CardMarkParsedCard[];
  allSayDirectives: CardMarkSayDirective[];
  allImages: CardMarkImageRef[];
  allExistingAudios: CardMarkAudioRef[];
  errors: CardMarkParseError[];
}

export interface CardMarkResolvedAudioAsset {
  fileName: string;
  base64?: string;
  mimeType?: string;
  voice?: string;
  speed?: number;
  text?: string;
  error?: string;
}

export interface CardMarkResolvedImageAsset {
  src: string;
  fileName: string;
  base64?: string;
  dataUri?: string;
  mimeType?: string;
  error?: string;
}

export interface CardMarkPreviewItem {
  index: number;
  deck: string;
  tags: string[];
  q: CardMarkValue;
  a: CardMarkValue;
  cardKey: string;
  frontHtml: string;
  backHtml: string;
  sayDirectives: CardMarkSayDirective[];
  images: CardMarkImageRef[];
  existingAudios: CardMarkAudioRef[];
  audioAssets: Record<string, CardMarkResolvedAudioAsset>;
  imageAssets: Record<string, CardMarkResolvedImageAsset>;
  errors: CardMarkParseError[];
}

export interface CardMarkManagedCard {
  id: string;
  index: number;
  deck: string;
  tags: string[];
  q: CardMarkValue;
  a: CardMarkValue;
  cardKey: string;
  status: 'idle' | 'processing' | 'created' | 'duplicate' | 'error' | 'edited';
  noteId?: number;
  cardIds?: number[];
  error?: string;
  isDirty?: boolean;
  frontHtml?: string;
  backHtml?: string;
  audioAssets?: Record<string, CardMarkResolvedAudioAsset>;
  imageAssets?: Record<string, CardMarkResolvedImageAsset>;
  parseErrors?: CardMarkParseError[];
}
