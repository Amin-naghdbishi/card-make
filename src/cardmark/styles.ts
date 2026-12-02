export const CARDMARK_MINIMAL_DARK_CSS = `/* THEME: CARDMARK MINIMAL DARK - Generic Minimal Charcoal Anki Design */
@import url('https://fonts.googleapis.com/css2?family=Charis+SIL:ital,wght@0,400;0,700;1,400;1,700&family=Vazirmatn:wght@300;400;500;600;700;800&display=swap');

@font-face {
  font-family: 'Charis SIL';
  src: url('_CharisSIL-Regular.woff2') format('woff2'),
       url('/fonts/CharisSIL-Regular.woff2') format('woff2');
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: 'Charis SIL';
  src: url('_CharisSIL-Bold.woff2') format('woff2'),
       url('/fonts/CharisSIL-Bold.woff2') format('woff2');
  font-weight: 700;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: 'Vazirmatn';
  src: url('_Vazirmatn-Regular.woff2') format('woff2'),
       url('/fonts/Vazirmatn-Regular.woff2') format('woff2');
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: 'Vazirmatn';
  src: url('_Vazirmatn-Bold.woff2') format('woff2'),
       url('/fonts/Vazirmatn-Bold.woff2') format('woff2');
  font-weight: 700;
  font-style: normal;
  font-display: swap;
}

.card,
.nightMode .card,
.nightMode.card {
  background-color: #2B2B2E !important;
  color: #F4F4F5 !important;
  font-family: 'Vazirmatn', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
  margin: 0 !important;
  padding: 0 !important;
  min-height: 100vh !important;
  width: 100% !important;
  box-sizing: border-box !important;
  text-align: start !important;
}

.cm-card-wrapper {
  width: 100% !important;
  min-height: 100% !important;
  background-color: #2B2B2E !important;
  color: #F4F4F5 !important;
  padding: 26px 28px !important;
  box-sizing: border-box !important;
  font-family: 'Vazirmatn', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
}

.cm-card {
  width: 100% !important;
  max-width: 720px !important;
  margin: 0 auto !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 16px !important;
}

.cm-side-content {
  display: flex !important;
  flex-direction: column !important;
  gap: 14px !important;
}

.cm-heading {
  margin: 4px 0 2px 0 !important;
  color: #FFFFFF !important;
  font-weight: 800 !important;
  line-height: 1.25 !important;
  letter-spacing: -0.02em !important;
}

.cm-heading-1 { font-size: clamp(26px, 5vw, 36px) !important; }
.cm-heading-2 {
  font-size: clamp(18px, 3vw, 22px) !important;
  font-weight: 700 !important;
  color: #F4F4F5 !important;
  padding-bottom: 6px !important;
  border-bottom: 1px solid #3F3F45 !important;
}
.cm-heading-3 { font-size: clamp(15px, 2.5vw, 17px) !important; font-weight: 600 !important; color: #D4D4D8 !important; }

.cm-paragraph {
  margin: 0 !important;
  font-size: 16px !important;
  line-height: 1.7 !important;
  color: #F4F4F5 !important;
  word-break: break-word !important;
  overflow-wrap: break-word !important;
}

.cm-bold {
  font-weight: 700 !important;
  color: #FFFFFF !important;
}

.cm-heading-1 .cm-bold {
  letter-spacing: -0.02em !important;
}

.cm-italic {
  font-style: italic !important;
  color: #E4E4E7 !important;
}

.cm-strike {
  text-decoration: line-through !important;
  color: #A1A1AA !important;
}

.cm-code {
  font-family: 'Charis SIL', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
  font-size: 0.9em !important;
  padding: 2px 6px !important;
  border-radius: 5px !important;
  background-color: #202024 !important;
  border: 1px solid #3F3F46 !important;
  color: #E4E4E7 !important;
  direction: ltr !important;
  unicode-bidi: isolate !important;
}

.cm-example {
  margin: 2px 0 !important;
  padding: 12px 16px !important;
  background-color: #232326 !important;
  border: 1px solid #38383E !important;
  border-inline-start: 3px solid #A855F7 !important;
  border-radius: 10px !important;
  font-size: 15px !important;
  line-height: 1.65 !important;
  color: #F4F4F5 !important;
}

.cm-quote {
  margin: 2px 0 !important;
  padding: 12px 16px !important;
  background-color: rgba(251, 146, 60, 0.08) !important;
  border: 1px solid rgba(251, 146, 60, 0.25) !important;
  border-inline-start: 3px solid #FB923C !important;
  border-radius: 10px !important;
  font-size: 14.5px !important;
  line-height: 1.65 !important;
  color: #FFEDD5 !important;
}

.cm-list {
  margin: 2px 0 !important;
  padding-inline-start: 22px !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 6px !important;
  font-size: 15px !important;
  line-height: 1.65 !important;
  color: #E4E4E7 !important;
}

.cm-list-item {
  padding-inline-start: 4px !important;
}

.cm-divider {
  border: 0 !important;
  height: 1px !important;
  background-color: #3F3F45 !important;
  margin: 6px 0 !important;
  width: 100% !important;
}

.cm-qa-divider {
  margin: 10px 0 !important;
  background-color: #4B4B53 !important;
}

.cm-table-wrap {
  width: 100% !important;
  overflow-x: auto !important;
  border: 1px solid #3F3F45 !important;
  border-radius: 10px !important;
  background-color: #232326 !important;
}

.cm-table {
  width: 100% !important;
  border-collapse: collapse !important;
  font-size: 14px !important;
  text-align: start !important;
}

.cm-table th {
  background-color: #202023 !important;
  color: #FFFFFF !important;
  font-weight: 700 !important;
  padding: 10px 14px !important;
  border-bottom: 1px solid #3F3F45 !important;
}

.cm-table td {
  padding: 9px 14px !important;
  color: #E4E4E7 !important;
  border-top: 1px solid #323237 !important;
}

.cm-image-figure {
  margin: 4px 0 !important;
  padding: 8px !important;
  border: 1.5px solid #45454C !important;
  border-radius: 14px !important;
  background-color: #252528 !important;
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  gap: 8px !important;
}

.cm-image {
  max-width: 100% !important;
  max-height: 280px !important;
  object-fit: contain !important;
  border-radius: 10px !important;
  display: block !important;
}

.cm-image-caption {
  font-size: 12.5px !important;
  color: #A1A1AA !important;
  text-align: center !important;
}

.cm-image-missing {
  padding: 10px 14px !important;
  border: 1px dashed #52525B !important;
  border-radius: 8px !important;
  background-color: #232326 !important;
  color: #A1A1AA !important;
  font-size: 12.5px !important;
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
}

/* Inline & Block Audio (Piper [[say]] + @[file]) */
.cm-say-inline {
  display: inline-flex !important;
  align-items: center !important;
  gap: 5px !important;
  padding: 1px 6px !important;
  border-radius: 6px !important;
  background-color: rgba(59, 130, 246, 0.1) !important;
  border: 1px solid rgba(96, 165, 250, 0.25) !important;
  vertical-align: baseline !important;
}

.cm-say-text {
  color: #FFFFFF !important;
}

.cm-audio-btn,
.replay-button,
a.replay-button {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 4px !important;
  background-color: rgba(59, 130, 246, 0.16) !important;
  border: 1px solid rgba(96, 165, 250, 0.35) !important;
  color: #93C5FD !important;
  border-radius: 9999px !important;
  padding: 3px !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
  text-decoration: none !important;
  transition: background-color 0.15s, color 0.15s !important;
}

.cm-audio-btn:hover,
.replay-button:hover,
a.replay-button:hover {
  background-color: rgba(59, 130, 246, 0.3) !important;
  color: #FFFFFF !important;
}

.cm-audio-btn.is-playing {
  background-color: #2563EB !important;
  color: #FFFFFF !important;
  border-color: #60A5FA !important;
}

.replay-button svg,
a.replay-button svg {
  width: 12px !important;
  height: 12px !important;
  fill: currentColor !important;
}

/* Interactive Blanks */
.cm-blank-slot {
  display: inline-flex !important;
  align-items: center !important;
  gap: 4px !important;
  vertical-align: middle !important;
  margin: 2px 3px !important;
}

.cm-blank-order {
  font-size: 11px !important;
  font-weight: 700 !important;
  color: #93C5FD !important;
  background-color: rgba(59, 130, 246, 0.16) !important;
  border: 1px solid rgba(96, 165, 250, 0.35) !important;
  border-radius: 4px !important;
  padding: 1px 5px !important;
}

.cm-blank-input {
  min-width: 110px !important;
  max-width: 200px !important;
  padding: 4px 10px !important;
  font-family: inherit !important;
  font-size: 14px !important;
  font-weight: 600 !important;
  border-radius: 6px !important;
  border: 1.5px solid #52525B !important;
  background-color: #1F1F23 !important;
  color: #F4F4F5 !important;
  outline: none !important;
  text-align: center !important;
  -webkit-user-select: text !important;
  user-select: text !important;
  touch-action: manipulation !important;
}

.cm-blank-input:focus {
  border-color: #3B82F6 !important;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.25) !important;
}

.cm-blank-input.is-correct {
  border-color: #10B981 !important;
  background-color: rgba(16, 185, 129, 0.14) !important;
  color: #A7F3D0 !important;
}

.cm-blank-input.is-incorrect {
  border-color: #EF4444 !important;
  background-color: rgba(239, 68, 68, 0.14) !important;
  color: #FECACA !important;
}

.cm-blank-answer-tag {
  font-size: 12px !important;
  font-weight: 700 !important;
  color: #34D399 !important;
  padding: 2px 6px !important;
  border-radius: 4px !important;
  background-color: rgba(16, 185, 129, 0.12) !important;
}

.cm-blank-answer-tag:empty {
  display: none !important;
}

.cm-blank-controls {
  margin-top: 8px !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
  align-items: flex-start !important;
}

.cm-blank-actions {
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
  flex-wrap: wrap !important;
}

.cm-blank-check-btn {
  background-color: #3B82F6 !important;
  color: #FFFFFF !important;
  border: none !important;
  border-radius: 6px !important;
  padding: 8px 16px !important;
  font-family: inherit !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
}

.cm-blank-check-btn:hover {
  background-color: #2563EB !important;
}

.cm-blank-reveal-btn {
  background-color: #27272A !important;
  color: #D4D4D8 !important;
  border: 1px solid #3F3F46 !important;
  border-radius: 6px !important;
  padding: 8px 14px !important;
  font-family: inherit !important;
  font-size: 13px !important;
  font-weight: 500 !important;
  cursor: pointer !important;
}

.cm-blank-reveal-btn:hover {
  background-color: #3F3F46 !important;
  color: #FFFFFF !important;
}

.cm-blank-result {
  width: 100% !important;
  box-sizing: border-box !important;
  padding: 8px 12px !important;
  border-radius: 6px !important;
  font-size: 13px !important;
  font-weight: 500 !important;
}

.cm-blank-result:empty {
  display: none !important;
}

.cm-blank-result.is-correct {
  background-color: rgba(16, 185, 129, 0.14) !important;
  border: 1px solid rgba(52, 211, 153, 0.35) !important;
  color: #A7F3D0 !important;
}

.cm-blank-result.is-partial,
.cm-blank-result.is-incorrect {
  background-color: rgba(239, 68, 68, 0.14) !important;
  border: 1px solid rgba(248, 113, 113, 0.35) !important;
  color: #FECACA !important;
}

.cm-back-question {
  opacity: 0.92 !important;
}

/* CardMark 2.0 HTML / SVG / Mixed containers */
.cm-v2-side {
  width: 100% !important;
}

.cm-v2-html-block {
  width: 100%;
  box-sizing: border-box;
  overflow-x: auto;
}

.cm-v2-svg-block {
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  margin: 4px 0;
}

.cm-v2-svg-block svg {
  max-width: 100%;
  height: auto;
  display: block;
}

.cm-v2-md-block {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
`;

export const CARDMARK_INTERACTIVE_SCRIPT = `<script>
(function() {
  function normalizeAns(val) {
    return String(val || '').trim().replace(/\\s+/g, ' ').toLowerCase();
  }

  function decodeAnswers(attr) {
    if (!attr) return [];
    return attr.split('|||').map(function(s) { return s.trim(); }).filter(Boolean);
  }

  function evaluateScope(scopeEl, revealOnly) {
    if (!scopeEl) return;
    var inputs = scopeEl.querySelectorAll('.cm-blank-input');
    var resultBox = scopeEl.querySelector('.cm-blank-result');
    if (!inputs.length) return;

    var correctCount = 0;
    var details = [];

    for (var i = 0; i < inputs.length; i++) {
      var input = inputs[i];
      var expectedList = decodeAnswers(input.getAttribute('data-answers'));
      var userVal = normalizeAns(input.value);
      var slot = input.closest('.cm-blank-slot');
      var tag = slot ? slot.querySelector('.cm-blank-answer-tag') : null;
      var expectedDisplay = expectedList.join(' / ');

      if (revealOnly) {
        input.value = expectedList[0] || '';
        input.classList.remove('is-incorrect');
        input.classList.add('is-correct');
        if (tag) tag.textContent = expectedDisplay;
        correctCount++;
        continue;
      }

      var isMatch = expectedList.some(function(ans) {
        return normalizeAns(ans) === userVal;
      });

      if (isMatch) {
        correctCount++;
        input.classList.remove('is-incorrect');
        input.classList.add('is-correct');
        if (tag) tag.textContent = '';
      } else {
        input.classList.remove('is-correct');
        input.classList.add('is-incorrect');
        if (tag) tag.textContent = expectedDisplay;
        details.push(expectedDisplay);
      }
    }

    if (resultBox) {
      if (revealOnly) {
        resultBox.className = 'cm-blank-result is-correct';
        resultBox.textContent = 'Answers revealed.';
      } else if (correctCount === inputs.length) {
        resultBox.className = 'cm-blank-result is-correct';
        resultBox.textContent = 'Correct! (' + correctCount + '/' + inputs.length + ')';
      } else {
        resultBox.className = 'cm-blank-result is-incorrect';
        resultBox.textContent = correctCount + '/' + inputs.length + ' correct. Expected: ' + details.join(', ');
      }
    }
  }

  if (!window.__cmBlanksInitialized) {
    window.__cmBlanksInitialized = true;
    document.addEventListener('click', function(e) {
      var target = e.target;
      if (!target || !target.closest) return;
      var checkBtn = target.closest('.cm-blank-check-btn');
      if (checkBtn) {
        var scope = checkBtn.closest('.cm-side-content') || checkBtn.closest('.cm-card') || document;
        evaluateScope(scope, false);
        return;
      }
      var revealBtn = target.closest('.cm-blank-reveal-btn');
      if (revealBtn) {
        var scopeR = revealBtn.closest('.cm-side-content') || revealBtn.closest('.cm-card') || document;
        evaluateScope(scopeR, true);
      }
    });

    document.addEventListener('keydown', function(e) {
      if ((e.key === 'Enter' || e.keyCode === 13) && e.target && e.target.classList && e.target.classList.contains('cm-blank-input')) {
        e.preventDefault();
        var scope = e.target.closest('.cm-side-content') || e.target.closest('.cm-card') || document;
        evaluateScope(scope, false);
      }
    });
  }
})();
</script>`;
