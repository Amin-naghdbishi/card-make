import { ThemeDefinition } from '../types';
import { minimalFrontNormalHtml, minimalBackHtml } from './templates';

const css = `/* THEME: MINIMAL DARK - Clean Charcoal Minimalist Flashcard */
.card {
  background-color: #2B2B2E !important;
  color: #F4F4F5 !important;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
  margin: 0 !important;
  padding: 0 !important;
  display: flex !important;
  flex-direction: column !important;
  justify-content: flex-start !important;
  align-items: stretch !important;
  min-height: 100vh !important;
  width: 100% !important;
  box-sizing: border-box !important;
  text-align: left !important;
}

.nightMode .card, .nightMode.card {
  background-color: #2B2B2E !important;
  color: #F4F4F5 !important;
}

.minimal-card-wrapper {
  width: 100% !important;
  max-width: 100% !important;
  margin: 0 !important;
  padding: 0 !important;
  flex: 1 !important;
  display: flex !important;
  flex-direction: column !important;
  box-sizing: border-box !important;
  background-color: #2B2B2E !important;
}

.minimal-card {
  width: 100% !important;
  max-width: 100% !important;
  background-color: #2B2B2E !important;
  border: none !important;
  border-radius: 0 !important;
  padding: 24px 28px !important;
  margin: 0 !important;
  box-sizing: border-box !important;
  box-shadow: none !important;
  flex: 1 !important;
  display: flex !important;
  flex-direction: column !important;
}

/* FRONT: CENTERED DISTRACTION-FREE HERO */
.minimal-front-card {
  justify-content: center !important;
  align-items: center !important;
  padding: 40px 24px !important;
  text-align: center !important;
}

.minimal-front-hero {
  width: 100% !important;
  max-width: 460px !important;
  margin: 0 auto !important;
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  text-align: center !important;
}

.minimal-front-prompt,
.minimal-spelling-sentence {
  margin: 0 !important;
  font-size: clamp(28px, 5.5vw, 38px) !important;
  font-weight: 700 !important;
  color: #FFFFFF !important;
  line-height: 1.3 !important;
  letter-spacing: -0.02em !important;
  text-align: center !important;
  word-break: break-word !important;
  overflow-wrap: break-word !important;
}

.minimal-front-subtitle {
  margin: 12px 0 0 0 !important;
  font-size: 15px !important;
  font-weight: 400 !important;
  color: #A1A1AA !important;
  line-height: 1.5 !important;
  text-align: center !important;
  max-width: 420px !important;
}

.minimal-front-audio-row,
.minimal-audio-row {
  display: flex !important;
  flex-wrap: wrap !important;
  justify-content: center !important;
  align-items: center !important;
  gap: 28px !important;
  margin-top: 22px !important;
  margin-bottom: 0 !important;
  padding: 0 !important;
  background-color: transparent !important;
  border: none !important;
}

.minimal-speaker-group,
.minimal-audio-group {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 8px !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  color: #8E929B !important;
}

/* FRONT SPELLING INPUT & BLUE PILL BUTTON */
.minimal-spelling-area,
.spelling-interactive-area {
  width: 100% !important;
  max-width: 420px !important;
  margin: 30px auto 0 auto !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 14px !important;
  touch-action: auto !important;
  pointer-events: auto !important;
}

.spelling-input,
.minimal-input,
.minimal-pill-input {
  width: 100% !important;
  box-sizing: border-box !important;
  padding: 13px 20px !important;
  font-family: inherit !important;
  font-size: 15px !important;
  font-weight: 500 !important;
  border: 1.5px solid #4A4A52 !important;
  border-radius: 9999px !important;
  background-color: #232326 !important;
  color: #F4F4F5 !important;
  outline: none !important;
  box-shadow: none !important;
  -webkit-user-select: text !important;
  -moz-user-select: text !important;
  user-select: text !important;
  -webkit-touch-callout: default !important;
  touch-action: manipulation !important;
  pointer-events: auto !important;
  cursor: text !important;
}

.spelling-input::placeholder,
.minimal-input::placeholder,
.minimal-pill-input::placeholder {
  color: #8E929B !important;
  opacity: 1 !important;
}

.spelling-input:focus,
.minimal-input:focus,
.minimal-pill-input:focus {
  border-color: #3B82F6 !important;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.25) !important;
}

.spelling-check-btn,
.minimal-btn,
.minimal-pill-btn {
  width: 100% !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 8px !important;
  background-color: #3B82F6 !important;
  color: #FFFFFF !important;
  font-weight: 600 !important;
  font-size: 15px !important;
  padding: 13px 22px !important;
  border: none !important;
  border-radius: 9999px !important;
  cursor: pointer !important;
  transition: opacity 0.15s, background-color 0.15s !important;
  box-shadow: none !important;
}

.spelling-check-btn:hover,
.minimal-btn:hover,
.minimal-pill-btn:hover {
  background-color: #2563EB !important;
}

.spelling-result {
  width: 100% !important;
  max-width: 420px !important;
  margin: 14px auto 0 auto !important;
  border-radius: 14px !important;
  padding: 12px 16px !important;
  font-size: 14px !important;
  text-align: center !important;
}

.spelling-result.is-correct {
  background-color: rgba(16, 185, 129, 0.14) !important;
  border: 1px solid rgba(52, 211, 153, 0.35) !important;
  color: #A7F3D0 !important;
}

.spelling-result.is-incorrect {
  background-color: rgba(239, 68, 68, 0.14) !important;
  border: 1px solid rgba(248, 113, 113, 0.35) !important;
  color: #FECACA !important;
}

.spelling-result.is-empty {
  background-color: rgba(245, 158, 11, 0.14) !important;
  border: 1px solid rgba(251, 191, 36, 0.35) !important;
  color: #FDE68A !important;
}

.spelling-success-badge { font-weight: 700 !important; color: #34D399 !important; }
.spelling-word-reveal { font-size: 16px !important; font-weight: 700 !important; color: #34D399 !important; }
.spelling-error-badge { font-weight: 700 !important; color: #F87171 !important; }
.spelling-compare-box { font-weight: 500 !important; color: #F4F4F5 !important; }
.spelling-user-typed { color: #FCA5A5 !important; }
.spelling-mistake { text-decoration: line-through !important; font-weight: 600 !important; }
.spelling-correct-ans { color: #34D399 !important; }
.spelling-exact { font-weight: 700 !important; }

/* BACK: 2-COLUMN WORD + IMAGE HERO */
.minimal-back-hero {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 20px !important;
  padding-bottom: 22px !important;
}

.minimal-word-col {
  flex: 1 !important;
  min-width: 0 !important;
}

.minimal-word {
  margin: 0 0 4px 0 !important;
  font-size: clamp(30px, 5.5vw, 40px) !important;
  font-weight: 800 !important;
  color: #FFFFFF !important;
  line-height: 1.15 !important;
  letter-spacing: -0.02em !important;
  word-break: break-word !important;
  overflow-wrap: break-word !important;
}

.minimal-phonetic {
  font-size: clamp(18px, 3vw, 22px) !important;
  font-weight: 400 !important;
  color: #8E929B !important;
  font-family: 'Charis SIL', 'Doulos SIL', 'DejaVu Sans', serif !important;
  font-style: normal !important;
  line-height: 1.3 !important;
}

.minimal-pos {
  display: inline-block !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  text-transform: lowercase !important;
  letter-spacing: 0.4px !important;
  color: #8E929B !important;
  margin-top: 6px !important;
  background-color: transparent !important;
  border: none !important;
  padding: 0 !important;
}

.minimal-image-frame {
  flex-shrink: 0 !important;
  width: 112px !important;
  height: 112px !important;
  padding: 6px !important;
  border-radius: 16px !important;
  border: 1.5px solid #45454C !important;
  background-color: #252528 !important;
  box-sizing: border-box !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
}

.minimal-image-frame:empty {
  display: none !important;
}

.card-illustration, img.card-illustration {
  width: 100% !important;
  height: 100% !important;
  max-width: 100% !important;
  max-height: 100% !important;
  object-fit: cover !important;
  border-radius: 11px !important;
  border: none !important;
  margin: 0 !important;
  display: block !important;
}

/* BACK: CLEAN HAIRLINE-SEPARATED ROWS */
.minimal-divider {
  border: 0 !important;
  height: 1px !important;
  background-color: #3F3F45 !important;
  margin: 0 !important;
  width: 100% !important;
}

.minimal-rows-list {
  display: flex !important;
  flex-direction: column !important;
  width: 100% !important;
}

.minimal-row {
  display: flex !important;
  align-items: center !important;
  gap: 16px !important;
  padding: 16px 0 !important;
  border-top: 1px solid #3F3F45 !important;
  background-color: transparent !important;
  border-left: none !important;
  border-right: none !important;
  border-bottom: none !important;
  border-radius: 0 !important;
  margin: 0 !important;
}

.minimal-row-first {
  border-top: 1px solid #3F3F45 !important;
}

.minimal-row-icon {
  width: 28px !important;
  height: 28px !important;
  flex-shrink: 0 !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
}

.minimal-row-icon svg {
  width: 22px !important;
  height: 22px !important;
  display: block !important;
}

.minimal-row-content {
  flex: 1 !important;
  min-width: 0 !important;
}

.minimal-row-audio {
  flex-shrink: 0 !important;
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
}

.minimal-row-audio:empty {
  display: none !important;
}

.minimal-meaning-block,
.minimal-definition-block,
.minimal-example-block,
.minimal-mnemonic-block {
  margin: 0 !important;
  background-color: transparent !important;
}

.minimal-meaning-text {
  margin: 0 !important;
  font-size: 20px !important;
  font-weight: 600 !important;
  color: #F4F4F5 !important;
  line-height: 1.5 !important;
  direction: rtl !important;
  text-align: left !important;
  font-family: 'Vazirmatn', Tahoma, sans-serif !important;
}

.minimal-definition-text {
  margin: 0 !important;
  font-size: 15px !important;
  font-weight: 400 !important;
  color: #E4E4E7 !important;
  line-height: 1.5 !important;
  text-align: left !important;
}

.minimal-example {
  margin: 0 !important;
  font-size: 15px !important;
  font-weight: 400 !important;
  color: #F4F4F5 !important;
  line-height: 1.5 !important;
  text-align: left !important;
}

.minimal-translation {
  margin: 4px 0 0 0 !important;
  font-size: 13px !important;
  font-weight: 400 !important;
  color: #A1A1AA !important;
  direction: rtl !important;
  text-align: right !important;
  font-family: 'Vazirmatn', Tahoma, sans-serif !important;
  line-height: 1.5 !important;
}

.minimal-translation:empty {
  display: none !important;
}

.minimal-mnemonic {
  margin: 0 !important;
  font-size: 14px !important;
  font-weight: 400 !important;
  color: #D4D4D8 !important;
  line-height: 1.5 !important;
  font-family: 'Vazirmatn', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
  text-align: start !important;
}

.minimal-mnemonic-block.custom-card-block {
  margin-top: 14px !important;
  padding: 12px 14px !important;
  border: 1px solid #3F3F45 !important;
  border-radius: 10px !important;
  background-color: #232326 !important;
}

.minimal-mnemonic-label {
  font-size: 11px !important;
  font-weight: 700 !important;
  color: #A1A1AA !important;
  text-transform: uppercase !important;
  margin-bottom: 4px !important;
}

/* CLEAN SPEAKER AUDIO BUTTONS (ANKI REPLAY & PREVIEW) */
.replay-button,
.play-button,
a.replay-button,
.comic-audio-btn {
  background-color: transparent !important;
  border: 1px solid rgba(255, 255, 255, 0.16) !important;
  color: #8E929B !important;
  font-weight: 600 !important;
  padding: 3px !important;
  cursor: pointer !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  font-size: 12px !important;
  text-decoration: none !important;
  border-radius: 4px !important;
  transition: color 0.15s, background-color 0.15s, transform 0.15s !important;
}

.replay-button:hover,
.play-button:hover,
a.replay-button:hover,
.comic-audio-btn:hover {
  background-color: rgba(255, 255, 255, 0.08) !important;
  color: #FFFFFF !important;
}

.replay-button svg,
a.replay-button svg {
  width: 14px !important;
  height: 14px !important;
  fill: #8E929B !important;
  transition: fill 0.15s !important;
}

.replay-button:hover svg,
a.replay-button:hover svg {
  fill: #FFFFFF !important;
}

/* Suppress unwanted generic/uncontained Anki default audio replay buttons */
#qa > .replay-button:not(.comic-audio-btn):not([class*="audio"]),
#qa > a.replay-button:not(.comic-audio-btn):not([class*="audio"]),
.card > a.replay-button:first-child:not([class*="audio"]) {
  display: none !important;
}
`;

export const minimalDarkTheme: ThemeDefinition = {
  id: 'minimal-dark',
  name: 'Minimal (Dark)',
  description: 'Clean matte charcoal minimalist flashcard with centered prompt and structured icon rows.',
  frontHtml: minimalFrontNormalHtml,
  backHtml: minimalBackHtml,
  css,
};
