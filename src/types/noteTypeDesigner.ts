export type DesignerBaseTheme = 'minimal-light' | 'minimal-dark';

export type DesignerBlockType = 'word' | 'image' | 'normal' | 'question';

export type DesignerFieldBinding =
  | 'none'
  | 'meaningFa'
  | 'definitionEn'
  | 'example'
  | 'translationFa'
  | 'mnemonic';

export interface DesignerBlockStyle {
  fontFamily?: string;
  fontSize?: number;
  textColor?: string;
  highlightColor?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  textAlign?: 'left' | 'center' | 'right';
  dir?: 'auto' | 'ltr' | 'rtl';
  padding?: number;
}

export interface DesignerBlock {
  id: string;
  type: DesignerBlockType;
  side: 'front' | 'back';
  order: number;
  rowGroup?: string;
  width?: string;
  minHeight?: number;
  marginTop?: number;
  marginBottom?: number;
  offsetX?: number;
  align?: 'left' | 'center' | 'right';

  // Word block data
  wordText?: string;
  phoneticText?: string;
  phoneticFontSize?: number;
  phoneticColor?: string;
  showPhonetic?: boolean;

  // Image block data
  imageBase64?: string;
  imageFileName?: string;
  imageFit?: 'cover' | 'contain';

  // Normal block data
  htmlContent?: string;
  placeholder?: string;
  fieldBinding?: DesignerFieldBinding;

  // Question block data
  questionSentence?: string;
  questionPrompt?: string;
  correctAnswer?: string;
  inputPlaceholder?: string;
  checkButtonText?: string;

  style: DesignerBlockStyle;
}

export interface CustomNoteTypeTheme {
  id: string;
  name: string;
  baseTheme: DesignerBaseTheme;
  ankiModelName: string;
  cardBackgroundColor?: string;
  cardBorderColor?: string;
  cardPadding?: number;
  frontBlocks: DesignerBlock[];
  backBlocks: DesignerBlock[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomBlockRuntimeValue {
  htmlContent?: string;
  questionSentence?: string;
  questionPrompt?: string;
  correctAnswer?: string;
  wordText?: string;
  phoneticText?: string;
  imageBase64?: string;
  imageFileName?: string;
}
