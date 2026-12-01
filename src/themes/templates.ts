/**
 * Shared HTML templates for Anki Cards & Live Preview
 * Supports both Normal Flashcards and Interactive Spelling Cards
 * 
 * 8 Fully Supported Themes:
 * - Hero Pop (Light & Dark)
 * - Duo Quest (Light & Dark)
 * - Index Notebook (Light & Dark)
 * - Minimal (Light & Dark)
 */

export const spellingScript = `
<script>
function checkSpelling() {
  var input = document.getElementById('spelling-input') || document.getElementById('typeans');
  var result = document.getElementById('spelling-result');
  var targetEl = document.getElementById('spelling-target-word');
  var originalTarget = (targetEl ? (targetEl.innerText || targetEl.textContent) : '').trim();
  var target = originalTarget.toLowerCase();
  
  if (!input || !result || !target) return;
  
  var typed = input.value.trim();
  if (!typed) {
    result.className = 'spelling-result is-empty';
    result.innerHTML = '<span class="spelling-empty-msg">⚠️ Please type the word first!</span>';
    return;
  }
  
  if (typed.toLowerCase() === target) {
    result.className = 'spelling-result is-correct';
    result.innerHTML = '<span class="spelling-word-reveal">' + originalTarget + '</span>';
    input.classList.remove('has-error');
    input.classList.add('is-valid');
  } else {
    result.className = 'spelling-result is-incorrect';
    result.innerHTML = '<span class="spelling-word-reveal">' + originalTarget + '</span>';
    input.classList.add('has-error');
    input.classList.remove('is-valid');
  }
}

(function initSpelling() {
  function setupInput() {
    var input = document.getElementById('spelling-input') || document.getElementById('typeans');
    if (!input) return;
    
    // Support enter key on hardware and mobile virtual keyboards
    input.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.keyCode === 13) {
        e.preventDefault();
        checkSpelling();
      }
    });

    // Ensure virtual keyboard triggers on Android WebView
    input.addEventListener('focus', function() {
      if (navigator.virtualKeyboard && typeof navigator.virtualKeyboard.show === 'function') {
        try {
          navigator.virtualKeyboard.show();
        } catch (e) {}
      }
    });

    input.addEventListener('click', function() {
      input.focus();
      if (navigator.virtualKeyboard && typeof navigator.virtualKeyboard.show === 'function') {
        try {
          navigator.virtualKeyboard.show();
        } catch (e) {}
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupInput);
  } else {
    setupInput();
  }
  window.addEventListener('load', setupInput);
})();
</script>
`;

/**
 * 1. HERO POP TEMPLATES (Theme 1 - Comic Hero Cards)
 */
export const heroPopFrontNormalHtml = `
<div class="comic-card-wrapper theme-pop">
  <div class="comic-card">
    <div class="card-hero-header">
      <span class="hero-badge">💥 VOCABULARY</span>
      <span class="comic-badge badge-pos">{{PartOfSpeech}}</span>
    </div>

    {{CardImage}}

    <div class="comic-word-section">
      <div class="comic-title-row">
        <h1 class="comic-title">{{Word}}</h1>
      </div>
      <div class="comic-badges-row">
        <span class="comic-badge badge-ipa">{{Phonetic}}</span>
      </div>
    </div>

    <div class="comic-pronunciation-box">
      {{#WordAudioUsNormal}}<div class="audio-region region-us">
        <div class="audio-region-title">🇺🇸 American English</div>
        <div class="audio-buttons-row">
          <div class="audio-item"><span class="speed-label">Normal:</span> {{WordAudioUsNormal}}</div>
          {{#WordAudioUsSlow}}<div class="audio-item"><span class="speed-label">Slow:</span> {{WordAudioUsSlow}}</div>{{/WordAudioUsSlow}}
        </div>
      </div>{{/WordAudioUsNormal}}
      {{^WordAudioUsNormal}}{{#WordAudioUsSlow}}<div class="audio-region region-us">
        <div class="audio-region-title">🇺🇸 American English</div>
        <div class="audio-buttons-row">
          <div class="audio-item"><span class="speed-label">Slow:</span> {{WordAudioUsSlow}}</div>
        </div>
      </div>{{/WordAudioUsSlow}}{{/WordAudioUsNormal}}
      {{#WordAudioUkNormal}}<div class="audio-region region-uk">
        <div class="audio-region-title">🇬🇧 British English</div>
        <div class="audio-buttons-row">
          <div class="audio-item"><span class="speed-label">Normal:</span> {{WordAudioUkNormal}}</div>
          {{#WordAudioUkSlow}}<div class="audio-item"><span class="speed-label">Slow:</span> {{WordAudioUkSlow}}</div>{{/WordAudioUkSlow}}
        </div>
      </div>{{/WordAudioUkNormal}}
      {{^WordAudioUkNormal}}{{#WordAudioUkSlow}}<div class="audio-region region-uk">
        <div class="audio-region-title">🇬🇧 British English</div>
        <div class="audio-buttons-row">
          <div class="audio-item"><span class="speed-label">Slow:</span> {{WordAudioUkSlow}}</div>
        </div>
      </div>{{/WordAudioUkSlow}}{{/WordAudioUkNormal}}
      {{#WordAudio}}<div class="audio-region region-us">
        <div class="audio-region-title">🔊 Audio</div>
        <div class="audio-buttons-row">
          <div class="audio-item">{{WordAudio}}</div>
        </div>
      </div>{{/WordAudio}}
    </div>

    <div class="comic-hint-box">
      <span class="hint-label">💡 CONTEXT / EXAMPLE</span>
      <p class="comic-example-en">{{Example}}</p>
    </div>

    {{#CustomFrontSections}}
    {{CustomFrontSections}}
    {{/CustomFrontSections}}
  </div>
</div>
`;

export const heroPopFrontSpellingHtml = `
<div class="comic-card-wrapper theme-pop">
  <div class="comic-card spelling-card">
    <div class="card-hero-header">
      <span class="hero-badge badge-spelling">🎯 SPELLING CHALLENGE</span>
      <span class="comic-badge badge-pos">{{PartOfSpeech}}</span>
    </div>

    {{CardImage}}

    <!-- Hidden target for spelling comparison -->
    <div id="spelling-target-word" style="display: none;">{{Word}}</div>

    <div class="spelling-prompt-box">
      <div class="spelling-prompt-title">LISTEN & FILL IN THE MISSING WORD:</div>
      <div class="spelling-sentence">{{SpellingSentence}}</div>
    </div>

    <div class="comic-pronunciation-box">
      <div class="audio-region region-us">
        <div class="audio-region-title">🇺🇸 Audio Clues</div>
        <div class="audio-buttons-row">
          <div class="audio-item">{{#WordAudioUsNormal}}<span class="speed-label">Word:</span> {{WordAudioUsNormal}} {{/WordAudioUsNormal}}{{#WordAudioUsSlow}}{{WordAudioUsSlow}} {{/WordAudioUsSlow}}{{#WordAudio}}<span class="speed-label">Word:</span> {{WordAudio}}{{/WordAudio}}</div>
          <div class="audio-item">{{#ExampleAudioUsNormal}}<span class="speed-label">Sentence:</span> {{ExampleAudioUsNormal}} {{/ExampleAudioUsNormal}}{{#ExampleAudioUsSlow}}{{ExampleAudioUsSlow}} {{/ExampleAudioUsSlow}}{{#ExampleAudio}}<span class="speed-label">Sentence:</span> {{ExampleAudio}}{{/ExampleAudio}}</div>
        </div>
      </div>
    </div>

    <div class="spelling-interactive-area tappable">
      <input
        type="text"
        id="spelling-input"
        name="spelling_answer"
        class="spelling-input tappable"
        placeholder="Type the English spelling here..."
        autocomplete="off"
        autocorrect="off"
        autocapitalize="none"
        spellcheck="false"
        inputmode="text"
        enterkeyhint="done"
      />
      <button type="button" class="spelling-check-btn tappable" onclick="checkSpelling()">
        CHECK SPELLING
      </button>
    </div>

    <div id="spelling-result" class="spelling-result"></div>

    {{#CustomFrontSections}}
    {{CustomFrontSections}}
    {{/CustomFrontSections}}
  </div>
</div>
${spellingScript}
`;

export const heroPopBackHtml = `
<div class="comic-card-wrapper theme-pop">
  <div class="comic-card">
    <div class="card-hero-header">
      <span class="hero-badge">💥 VOCABULARY</span>
      <span class="comic-badge badge-pos">{{PartOfSpeech}}</span>
    </div>

    {{CardImage}}

    <div class="comic-word-section">
      <div class="comic-title-row">
        <h1 class="comic-title">{{Word}}</h1>
      </div>
      <div class="comic-badges-row">
        <span class="comic-badge badge-ipa">{{Phonetic}}</span>
      </div>
    </div>

    <div class="comic-pronunciation-box">
      {{#WordAudioUsNormal}}<div class="audio-region region-us">
        <div class="audio-region-title">🇺🇸 American English</div>
        <div class="audio-buttons-row">
          <div class="audio-item"><span class="speed-label">Normal:</span> {{WordAudioUsNormal}}</div>
          {{#WordAudioUsSlow}}<div class="audio-item"><span class="speed-label">Slow:</span> {{WordAudioUsSlow}}</div>{{/WordAudioUsSlow}}
        </div>
      </div>{{/WordAudioUsNormal}}
      {{^WordAudioUsNormal}}{{#WordAudioUsSlow}}<div class="audio-region region-us">
        <div class="audio-region-title">🇺🇸 American English</div>
        <div class="audio-buttons-row">
          <div class="audio-item"><span class="speed-label">Slow:</span> {{WordAudioUsSlow}}</div>
        </div>
      </div>{{/WordAudioUsSlow}}{{/WordAudioUsNormal}}
      {{#WordAudioUkNormal}}<div class="audio-region region-uk">
        <div class="audio-region-title">🇬🇧 British English</div>
        <div class="audio-buttons-row">
          <div class="audio-item"><span class="speed-label">Normal:</span> {{WordAudioUkNormal}}</div>
          {{#WordAudioUkSlow}}<div class="audio-item"><span class="speed-label">Slow:</span> {{WordAudioUkSlow}}</div>{{/WordAudioUkSlow}}
        </div>
      </div>{{/WordAudioUkNormal}}
      {{^WordAudioUkNormal}}{{#WordAudioUkSlow}}<div class="audio-region region-uk">
        <div class="audio-region-title">🇬🇧 British English</div>
        <div class="audio-buttons-row">
          <div class="audio-item"><span class="speed-label">Slow:</span> {{WordAudioUkSlow}}</div>
        </div>
      </div>{{/WordAudioUkSlow}}{{/WordAudioUkNormal}}
      {{#WordAudio}}<div class="audio-region region-us">
        <div class="audio-region-title">🔊 Audio</div>
        <div class="audio-buttons-row">
          <div class="audio-item">{{WordAudio}}</div>
        </div>
      </div>{{/WordAudio}}
    </div>

    <div class="comic-divider"></div>

    <div class="comic-meaning-box">
      <span class="box-label label-meaning">📖 PERSIAN MEANING</span>
      <p class="meaning-text" dir="rtl">{{Meaning}}</p>
    </div>

    {{#EnglishDefinition}}
    <div class="comic-definition-box">
      <div class="example-header">
        <span class="box-label label-definition">📖 ENGLISH DEFINITION</span>
        <div class="example-audio-group">
          {{#DefinitionAudioUsNormal}}<div class="example-audio-item"><span>🇺🇸</span> {{DefinitionAudioUsNormal}}</div>{{/DefinitionAudioUsNormal}}
          {{#DefinitionAudioUsSlow}}<div class="example-audio-item"><span>🇺🇸🐢</span> {{DefinitionAudioUsSlow}}</div>{{/DefinitionAudioUsSlow}}
          {{#DefinitionAudioUkNormal}}<div class="example-audio-item"><span>🇬🇧</span> {{DefinitionAudioUkNormal}}</div>{{/DefinitionAudioUkNormal}}
          {{#DefinitionAudioUkSlow}}<div class="example-audio-item"><span>🇬🇧🐢</span> {{DefinitionAudioUkSlow}}</div>{{/DefinitionAudioUkSlow}}
          {{#DefinitionAudio}}<div class="example-audio-item"><span>🔊</span> {{DefinitionAudio}}</div>{{/DefinitionAudio}}
        </div>
      </div>
      <p class="definition-text">{{EnglishDefinition}}</p>
    </div>
    {{/EnglishDefinition}}

    <div class="comic-example-box">
      <div class="example-header">
        <span class="box-label label-example">💬 EXAMPLE SENTENCE</span>
        <div class="example-audio-group">
          {{#ExampleAudioUsNormal}}<div class="example-audio-item"><span>🇺🇸</span> {{ExampleAudioUsNormal}}</div>{{/ExampleAudioUsNormal}}
          {{#ExampleAudioUkNormal}}<div class="example-audio-item"><span>🇬🇧</span> {{ExampleAudioUkNormal}}</div>{{/ExampleAudioUkNormal}}
          {{#ExampleAudio}}<div class="example-audio-item"><span>🔊</span> {{ExampleAudio}}</div>{{/ExampleAudio}}
        </div>
      </div>
      <p class="example-en">{{Example}}</p>
      <p class="example-fa" dir="rtl">{{Translation}}</p>
    </div>

    <div class="comic-mnemonic-box">
      <span class="box-label label-memory">🧠 MEMORY AID / MNEMONIC</span>
      <p class="mnemonic-text">{{Mnemonic}}</p>
    </div>

    {{#CustomBackSections}}
    {{CustomBackSections}}
    {{/CustomBackSections}}
    {{^CustomBackSections}}
    {{#CustomSections}}
    {{CustomSections}}
    {{/CustomSections}}
    {{/CustomBackSections}}

    {{#MainBoxStyles}}
    {{MainBoxStyles}}
    {{/MainBoxStyles}}
  </div>
</div>
`;

/**
 * 2. DUO QUEST TEMPLATES (Theme 2 - Playful Educational Gamified UX)
 */
export const duoQuestFrontNormalHtml = `
<div class="comic-card-wrapper theme-quest">
  <div class="quest-card">
    <div class="quest-top-bar">
      <div class="quest-level-pill">LEVEL 1 • {{PartOfSpeech}}</div>
      <div class="quest-points">★ 10 XP</div>
    </div>

    {{CardImage}}

    <div class="quest-hero">
      <h1 class="quest-word">{{Word}}</h1>
      <span class="quest-ipa">{{Phonetic}}</span>
    </div>

    <div class="quest-sound-dock">
      {{#WordAudioUsNormal}}<div class="sound-card us-card">
        <span class="dock-flag">🇺🇸 American</span>
        <div class="dock-actions">{{WordAudioUsNormal}} {{#WordAudioUsSlow}}{{WordAudioUsSlow}}{{/WordAudioUsSlow}}</div>
      </div>{{/WordAudioUsNormal}}
      {{^WordAudioUsNormal}}{{#WordAudioUsSlow}}<div class="sound-card us-card">
        <span class="dock-flag">🇺🇸 American</span>
        <div class="dock-actions">{{WordAudioUsSlow}}</div>
      </div>{{/WordAudioUsSlow}}{{/WordAudioUsNormal}}
      {{#WordAudioUkNormal}}<div class="sound-card uk-card">
        <span class="dock-flag">🇬🇧 British</span>
        <div class="dock-actions">{{WordAudioUkNormal}} {{#WordAudioUkSlow}}{{WordAudioUkSlow}}{{/WordAudioUkSlow}}</div>
      </div>{{/WordAudioUkNormal}}
      {{^WordAudioUkNormal}}{{#WordAudioUkSlow}}<div class="sound-card uk-card">
        <span class="dock-flag">🇬🇧 British</span>
        <div class="dock-actions">{{WordAudioUkSlow}}</div>
      </div>{{/WordAudioUkSlow}}{{/WordAudioUkNormal}}
      {{#WordAudio}}<div class="sound-card us-card">
        <span class="dock-flag">🔊 Audio</span>
        <div class="dock-actions">{{WordAudio}}</div>
      </div>{{/WordAudio}}
    </div>

    <div class="quest-example-card">
      <div class="example-quest-header">
        <span class="quest-tag">SENTENCE CHALLENGE</span>
      </div>
      <p class="quest-sentence">{{Example}}</p>
    </div>

    {{#CustomFrontSections}}
    {{CustomFrontSections}}
    {{/CustomFrontSections}}
  </div>
</div>
`;

export const duoQuestFrontSpellingHtml = `
<div class="comic-card-wrapper theme-quest">
  <div class="quest-card spelling-quest">
    <div class="quest-top-bar">
      <div class="quest-level-pill pill-spelling">SPELLING EXERCISE</div>
      <div class="quest-points">★ 20 XP</div>
    </div>

    {{CardImage}}

    <div id="spelling-target-word" style="display: none;">{{Word}}</div>

    <div class="quest-prompt-center">
      <div class="quest-instruction">Listen and type the missing word:</div>
      <div class="quest-fill-sentence">{{SpellingSentence}}</div>
    </div>

    <div class="quest-sound-dock-compact">
      <span class="sound-label">🔊 Pronunciation:</span>
      {{#WordAudioUsNormal}}{{WordAudioUsNormal}} {{/WordAudioUsNormal}}{{#WordAudioUsSlow}}{{WordAudioUsSlow}} {{/WordAudioUsSlow}}{{#ExampleAudioUsNormal}}{{ExampleAudioUsNormal}} {{/ExampleAudioUsNormal}}{{#ExampleAudioUsSlow}}{{ExampleAudioUsSlow}} {{/ExampleAudioUsSlow}}{{#WordAudio}}{{WordAudio}}{{/WordAudio}}
    </div>

    <div class="spelling-interactive-area tappable">
      <input
        type="text"
        id="spelling-input"
        name="spelling_answer"
        class="spelling-input quest-input tappable"
        placeholder="Type answer here..."
        autocomplete="off"
        autocorrect="off"
        autocapitalize="none"
        spellcheck="false"
        inputmode="text"
        enterkeyhint="done"
      />
      <button type="button" class="spelling-check-btn quest-btn tappable" onclick="checkSpelling()">CHECK ANSWER</button>
    </div>

    <div id="spelling-result" class="spelling-result"></div>

    {{#CustomFrontSections}}
    {{CustomFrontSections}}
    {{/CustomFrontSections}}
  </div>
</div>
${spellingScript}
`;

export const duoQuestBackHtml = `
<div class="comic-card-wrapper theme-quest">
  <div class="quest-card">
    <div class="quest-top-bar">
      <div class="quest-level-pill">LEVEL 1 • {{PartOfSpeech}}</div>
      <div class="quest-points">★ 10 XP</div>
    </div>

    {{CardImage}}

    <div class="quest-hero">
      <h1 class="quest-word">{{Word}}</h1>
      <span class="quest-ipa">{{Phonetic}}</span>
    </div>

    <div class="quest-sound-dock">
      {{#WordAudioUsNormal}}<div class="sound-card us-card">
        <span class="dock-flag">🇺🇸 American</span>
        <div class="dock-actions">{{WordAudioUsNormal}} {{#WordAudioUsSlow}}{{WordAudioUsSlow}}{{/WordAudioUsSlow}}</div>
      </div>{{/WordAudioUsNormal}}
      {{^WordAudioUsNormal}}{{#WordAudioUsSlow}}<div class="sound-card us-card">
        <span class="dock-flag">🇺🇸 American</span>
        <div class="dock-actions">{{WordAudioUsSlow}}</div>
      </div>{{/WordAudioUsSlow}}{{/WordAudioUsNormal}}
      {{#WordAudioUkNormal}}<div class="sound-card uk-card">
        <span class="dock-flag">🇬🇧 British</span>
        <div class="dock-actions">{{WordAudioUkNormal}} {{#WordAudioUkSlow}}{{WordAudioUkSlow}}{{/WordAudioUkSlow}}</div>
      </div>{{/WordAudioUkNormal}}
      {{^WordAudioUkNormal}}{{#WordAudioUkSlow}}<div class="sound-card uk-card">
        <span class="dock-flag">🇬🇧 British</span>
        <div class="dock-actions">{{WordAudioUkSlow}}</div>
      </div>{{/WordAudioUkSlow}}{{/WordAudioUkNormal}}
      {{#WordAudio}}<div class="sound-card us-card">
        <span class="dock-flag">🔊 Audio</span>
        <div class="dock-actions">{{WordAudio}}</div>
      </div>{{/WordAudio}}
    </div>

    <div class="quest-meaning-banner">
      <span class="meaning-quest-label">PERSIAN MEANING</span>
      <p class="quest-meaning-fa" dir="rtl">{{Meaning}}</p>
    </div>

    {{#EnglishDefinition}}
    <div class="quest-definition-card">
      <div class="example-quest-header">
        <span class="quest-tag-blue">ENGLISH DEFINITION</span>
        <div class="dock-actions">{{#DefinitionAudioUsNormal}}{{DefinitionAudioUsNormal}} {{/DefinitionAudioUsNormal}}{{#DefinitionAudioUsSlow}}{{DefinitionAudioUsSlow}} {{/DefinitionAudioUsSlow}}{{#DefinitionAudioUkNormal}}{{DefinitionAudioUkNormal}} {{/DefinitionAudioUkNormal}}{{#DefinitionAudioUkSlow}}{{DefinitionAudioUkSlow}}{{/DefinitionAudioUkSlow}}{{#DefinitionAudio}}{{DefinitionAudio}}{{/DefinitionAudio}}</div>
      </div>
      <p class="quest-definition-text">{{EnglishDefinition}}</p>
    </div>
    {{/EnglishDefinition}}

    <div class="quest-example-card">
      <div class="example-quest-header">
        <span class="quest-tag">EXAMPLE & TRANSLATION</span>
        <div class="dock-actions">{{#ExampleAudioUsNormal}}{{ExampleAudioUsNormal}} {{/ExampleAudioUsNormal}}{{#ExampleAudioUsSlow}}{{ExampleAudioUsSlow}} {{/ExampleAudioUsSlow}}{{#ExampleAudioUkNormal}}{{ExampleAudioUkNormal}} {{/ExampleAudioUkNormal}}{{#ExampleAudioUkSlow}}{{ExampleAudioUkSlow}}{{/ExampleAudioUkSlow}}{{#ExampleAudio}}{{ExampleAudio}}{{/ExampleAudio}}</div>
      </div>
      <p class="quest-sentence">{{Example}}</p>
      <p class="quest-translation-fa" dir="rtl">{{Translation}}</p>
    </div>

    <div class="quest-mnemonic-card">
      <span class="quest-tag-purple">💡 MEMORY HOOK</span>
      <p class="quest-mnemonic">{{Mnemonic}}</p>
    </div>

    {{#CustomBackSections}}
    {{CustomBackSections}}
    {{/CustomBackSections}}
    {{^CustomBackSections}}
    {{#CustomSections}}
    {{CustomSections}}
    {{/CustomSections}}
    {{/CustomBackSections}}

    {{#MainBoxStyles}}
    {{MainBoxStyles}}
    {{/MainBoxStyles}}
  </div>
</div>
`;

/**
 * 3. INDEX NOTEBOOK TEMPLATES (Theme 3 - Ruled Paper & Sticky Notes)
 */
export const indexNotebookFrontNormalHtml = `
<div class="comic-card-wrapper theme-notebook">
  <div class="notebook-sheet">
    <div class="notebook-holes">
      <span class="hole"></span><span class="hole"></span><span class="hole"></span>
    </div>
    <div class="notebook-tab-pos">{{PartOfSpeech}}</div>

    {{CardImage}}

    <div class="notebook-header">
      <h1 class="notebook-word">{{Word}}</h1>
      <span class="notebook-tape-ipa">{{Phonetic}}</span>
    </div>

    <div class="notebook-margin-line"></div>

    <div class="notebook-audio-strip">
      {{#WordAudioUsNormal}}<div class="tape-clip us-tape">🇺🇸 US: {{WordAudioUsNormal}} {{#WordAudioUsSlow}}{{WordAudioUsSlow}}{{/WordAudioUsSlow}}</div>{{/WordAudioUsNormal}}
      {{^WordAudioUsNormal}}{{#WordAudioUsSlow}}<div class="tape-clip us-tape">🇺🇸 US: {{WordAudioUsSlow}}</div>{{/WordAudioUsSlow}}{{/WordAudioUsNormal}}
      {{#WordAudioUkNormal}}<div class="tape-clip uk-tape">🇬🇧 UK: {{WordAudioUkNormal}} {{#WordAudioUkSlow}}{{WordAudioUkSlow}}{{/WordAudioUkSlow}}</div>{{/WordAudioUkNormal}}
      {{^WordAudioUkNormal}}{{#WordAudioUkSlow}}<div class="tape-clip uk-tape">🇬🇧 UK: {{WordAudioUkSlow}}</div>{{/WordAudioUkSlow}}{{/WordAudioUkNormal}}
      {{#WordAudio}}<div class="tape-clip">🎧 Audio: {{WordAudio}}</div>{{/WordAudio}}
    </div>

    <div class="notebook-sticky-example">
      <span class="sticky-pin">📌</span>
      <span class="sticky-title">Usage Example:</span>
      <p class="sticky-text">{{Example}}</p>
    </div>

    {{#CustomFrontSections}}
    {{CustomFrontSections}}
    {{/CustomFrontSections}}
  </div>
</div>
`;

export const indexNotebookFrontSpellingHtml = `
<div class="comic-card-wrapper theme-notebook">
  <div class="notebook-sheet spelling-notebook">
    <div class="notebook-holes">
      <span class="hole"></span><span class="hole"></span><span class="hole"></span>
    </div>
    <div class="notebook-tab-pos tab-spelling">SPELL CHECK</div>

    {{CardImage}}

    <div id="spelling-target-word" style="display: none;">{{Word}}</div>

    <div class="notebook-spelling-prompt">
      <div class="notebook-prompt-label">📝 Exercise: Fill in the blank</div>
      <div class="notebook-ruled-blank">{{SpellingSentence}}</div>
    </div>

    <div class="notebook-audio-strip">
      <div class="tape-clip us-tape">🎧 Audio: {{#WordAudioUsNormal}}{{WordAudioUsNormal}} {{/WordAudioUsNormal}}{{#WordAudioUsSlow}}{{WordAudioUsSlow}} {{/WordAudioUsSlow}}{{#ExampleAudioUsNormal}}{{ExampleAudioUsNormal}} {{/ExampleAudioUsNormal}}{{#ExampleAudioUsSlow}}{{ExampleAudioUsSlow}}{{/ExampleAudioUsSlow}}{{#WordAudio}}{{WordAudio}}{{/WordAudio}}</div>
    </div>

    <div class="spelling-interactive-area tappable">
      <input
        type="text"
        id="spelling-input"
        name="spelling_answer"
        class="spelling-input notebook-input tappable"
        placeholder="Write correct spelling..."
        autocomplete="off"
        autocorrect="off"
        autocapitalize="none"
        spellcheck="false"
        inputmode="text"
        enterkeyhint="done"
      />
      <button type="button" class="spelling-check-btn notebook-check tappable" onclick="checkSpelling()">CHECK</button>
    </div>

    <div id="spelling-result" class="spelling-result"></div>

    {{#CustomFrontSections}}
    {{CustomFrontSections}}
    {{/CustomFrontSections}}
  </div>
</div>
${spellingScript}
`;

export const indexNotebookBackHtml = `
<div class="comic-card-wrapper theme-notebook">
  <div class="notebook-sheet">
    <div class="notebook-holes">
      <span class="hole"></span><span class="hole"></span><span class="hole"></span>
    </div>
    <div class="notebook-tab-pos">{{PartOfSpeech}}</div>

    {{CardImage}}

    <div class="notebook-header">
      <h1 class="notebook-word">{{Word}}</h1>
      <span class="notebook-tape-ipa">{{Phonetic}}</span>
    </div>

    <div class="notebook-margin-line"></div>

    <div class="notebook-audio-strip">
      {{#WordAudioUsNormal}}<div class="tape-clip us-tape">🇺🇸 US: {{WordAudioUsNormal}} {{#WordAudioUsSlow}}{{WordAudioUsSlow}}{{/WordAudioUsSlow}}</div>{{/WordAudioUsNormal}}
      {{^WordAudioUsNormal}}{{#WordAudioUsSlow}}<div class="tape-clip us-tape">🇺🇸 US: {{WordAudioUsSlow}}</div>{{/WordAudioUsSlow}}{{/WordAudioUsNormal}}
      {{#WordAudioUkNormal}}<div class="tape-clip uk-tape">🇬🇧 UK: {{WordAudioUkNormal}} {{#WordAudioUkSlow}}{{WordAudioUkSlow}}{{/WordAudioUkSlow}}</div>{{/WordAudioUkNormal}}
      {{^WordAudioUkNormal}}{{#WordAudioUkSlow}}<div class="tape-clip uk-tape">🇬🇧 UK: {{WordAudioUkSlow}}</div>{{/WordAudioUkSlow}}{{/WordAudioUkNormal}}
      {{#WordAudio}}<div class="tape-clip">🎧 Audio: {{WordAudio}}</div>{{/WordAudio}}
    </div>

    <div class="notebook-highlighter-meaning" dir="rtl">
      <span class="highlighter-label">معنی:</span>
      <span class="highlighter-text">{{Meaning}}</span>
    </div>

    {{#EnglishDefinition}}
    <div class="notebook-definition-note">
      <div class="sticky-header-row">
        <span class="sticky-pin">📌</span>
        <span class="sticky-title">Definition:</span>
        <div class="sticky-audio">{{#DefinitionAudioUsNormal}}{{DefinitionAudioUsNormal}} {{/DefinitionAudioUsNormal}}{{#DefinitionAudioUsSlow}}{{DefinitionAudioUsSlow}} {{/DefinitionAudioUsSlow}}{{#DefinitionAudioUkNormal}}{{DefinitionAudioUkNormal}} {{/DefinitionAudioUkNormal}}{{#DefinitionAudioUkSlow}}{{DefinitionAudioUkSlow}}{{/DefinitionAudioUkSlow}}{{#DefinitionAudio}}{{DefinitionAudio}}{{/DefinitionAudio}}</div>
      </div>
      <p class="sticky-text">{{EnglishDefinition}}</p>
    </div>
    {{/EnglishDefinition}}

    <div class="notebook-sticky-example">
      <div class="sticky-header-row">
        <span class="sticky-pin">📌</span>
        <span class="sticky-title">Example & Translation:</span>
        <div class="sticky-audio">{{#ExampleAudioUsNormal}}{{ExampleAudioUsNormal}} {{/ExampleAudioUsNormal}}{{#ExampleAudioUsSlow}}{{ExampleAudioUsSlow}} {{/ExampleAudioUsSlow}}{{#ExampleAudioUkNormal}}{{ExampleAudioUkNormal}} {{/ExampleAudioUkNormal}}{{#ExampleAudioUkSlow}}{{ExampleAudioUkSlow}}{{/ExampleAudioUkSlow}}{{#ExampleAudio}}{{ExampleAudio}}{{/ExampleAudio}}</div>
      </div>
      <p class="sticky-text">{{Example}}</p>
      <p class="sticky-translation" dir="rtl">{{Translation}}</p>
    </div>

    <div class="notebook-washi-mnemonic">
      <span class="washi-tape"></span>
      <span class="washi-title">Memory Hook:</span>
      <p class="washi-text">{{Mnemonic}}</p>
    </div>

    {{#CustomBackSections}}
    {{CustomBackSections}}
    {{/CustomBackSections}}
    {{^CustomBackSections}}
    {{#CustomSections}}
    {{CustomSections}}
    {{/CustomSections}}
    {{/CustomBackSections}}

    {{#MainBoxStyles}}
    {{MainBoxStyles}}
    {{/MainBoxStyles}}
  </div>
</div>
`;

/**
 * 4. MINIMAL TEMPLATES (Theme 4 - Clean Charcoal / Pure White Minimalist Cards)
 */
export const minimalFrontNormalHtml = `
<div class="minimal-card-wrapper theme-minimal">
  <div class="minimal-card minimal-front-card">
    <div class="minimal-front-hero">
      <h1 class="minimal-front-prompt">{{Word}}</h1>
      {{#Example}}<p class="minimal-front-subtitle">{{Example}}</p>{{/Example}}

      <div class="minimal-front-audio-row minimal-audio-row">
        {{#WordAudioUsNormal}}<span class="minimal-speaker-group">{{WordAudioUsNormal}}</span>{{/WordAudioUsNormal}}
        {{^WordAudioUsNormal}}{{#WordAudioUkNormal}}<span class="minimal-speaker-group">{{WordAudioUkNormal}}</span>{{/WordAudioUkNormal}}{{/WordAudioUsNormal}}
        {{^WordAudioUsNormal}}{{^WordAudioUkNormal}}{{#WordAudio}}<span class="minimal-speaker-group">{{WordAudio}}</span>{{/WordAudio}}{{/WordAudioUkNormal}}{{/WordAudioUsNormal}}
        {{#ExampleAudioUsNormal}}<span class="minimal-speaker-group">{{ExampleAudioUsNormal}}</span>{{/ExampleAudioUsNormal}}
        {{^ExampleAudioUsNormal}}{{#ExampleAudioUkNormal}}<span class="minimal-speaker-group">{{ExampleAudioUkNormal}}</span>{{/ExampleAudioUkNormal}}{{/ExampleAudioUsNormal}}
        {{^ExampleAudioUsNormal}}{{^ExampleAudioUkNormal}}{{#ExampleAudio}}<span class="minimal-speaker-group">{{ExampleAudio}}</span>{{/ExampleAudio}}{{/ExampleAudioUkNormal}}{{/ExampleAudioUsNormal}}
      </div>
    </div>

    {{#CustomFrontSections}}
    {{CustomFrontSections}}
    {{/CustomFrontSections}}
  </div>
</div>
`;

export const minimalFrontSpellingHtml = `
<div class="minimal-card-wrapper theme-minimal">
  <div class="minimal-card minimal-front-card spelling-minimal">
    <div id="spelling-target-word" style="display: none;">{{Word}}</div>

    <div class="minimal-front-hero minimal-spelling-hero">
      <div class="minimal-front-prompt minimal-spelling-sentence">{{SpellingSentence}}</div>

      <div class="minimal-front-audio-row minimal-audio-row">
        {{#WordAudioUsNormal}}<span class="minimal-speaker-group">{{WordAudioUsNormal}}</span>{{/WordAudioUsNormal}}
        {{^WordAudioUsNormal}}{{#WordAudioUkNormal}}<span class="minimal-speaker-group">{{WordAudioUkNormal}}</span>{{/WordAudioUkNormal}}{{/WordAudioUsNormal}}
        {{^WordAudioUsNormal}}{{^WordAudioUkNormal}}{{#WordAudio}}<span class="minimal-speaker-group">{{WordAudio}}</span>{{/WordAudio}}{{/WordAudioUkNormal}}{{/WordAudioUsNormal}}
        {{#ExampleAudioUsNormal}}<span class="minimal-speaker-group">{{ExampleAudioUsNormal}}</span>{{/ExampleAudioUsNormal}}
        {{^ExampleAudioUsNormal}}{{#ExampleAudioUkNormal}}<span class="minimal-speaker-group">{{ExampleAudioUkNormal}}</span>{{/ExampleAudioUkNormal}}{{/ExampleAudioUsNormal}}
        {{^ExampleAudioUsNormal}}{{^ExampleAudioUkNormal}}{{#ExampleAudio}}<span class="minimal-speaker-group">{{ExampleAudio}}</span>{{/ExampleAudio}}{{/ExampleAudioUkNormal}}{{/ExampleAudioUsNormal}}
      </div>
    </div>

    <div class="minimal-spelling-area spelling-interactive-area tappable">
      <input
        type="text"
        id="spelling-input"
        name="spelling_answer"
        class="spelling-input minimal-input minimal-pill-input tappable"
        placeholder="Type answer here..."
        autocomplete="off"
        autocorrect="off"
        autocapitalize="none"
        spellcheck="false"
        inputmode="text"
        enterkeyhint="done"
      />
      <button type="button" class="spelling-check-btn minimal-btn minimal-pill-btn tappable" onclick="checkSpelling()">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>
        <span>Check Answer</span>
      </button>
    </div>

    <div id="spelling-result" class="spelling-result minimal-result"></div>

    {{#CustomFrontSections}}
    {{CustomFrontSections}}
    {{/CustomFrontSections}}
  </div>
</div>
${spellingScript}
`;

export const minimalBackHtml = `
<div class="minimal-card-wrapper theme-minimal">
  <div class="minimal-card minimal-back-card">
    <div class="minimal-back-hero">
      <div class="minimal-word-col">
        <h1 class="minimal-word">{{Word}}</h1>
        <div class="minimal-phonetic">{{Phonetic}}</div>
      </div>
      {{#CardImage}}
      <div class="minimal-image-frame">{{CardImage}}</div>
      {{/CardImage}}
    </div>

    <div class="minimal-rows-list">
      <div class="minimal-row minimal-row-first minimal-meaning-block">
        <div class="minimal-row-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
            <path d="M12 4.5C9.8 4.5 8 6.2 8 8.3c-1.7.3-3 1.8-3 3.6 0 1.3.7 2.5 1.8 3.2-.2.5-.3 1-.3 1.6 0 2 1.6 3.6 3.6 3.6.8 0 1.4-.3 1.9-.7V4.5z" fill="#4ADE80"/>
            <path d="M12 4.5c2.2 0 4 1.7 4 3.8 1.7.3 3 1.8 3 3.6 0 1.3-.7 2.5-1.8 3.2.2.5.3 1 .3 1.6 0 2-1.6 3.6-3.6 3.6-.8 0-1.4-.3-1.9-.7V4.5z" fill="#22C55E"/>
            <path d="M12 4.5v15.1M9.2 9.5c.8 0 1.3.5 1.5 1.1M14.8 9.5c-.8 0-1.3.5-1.5 1.1M8.5 14c1 .2 1.7-.3 2.1-.9M15.5 14c-1 .2-1.7-.3-2.1-.9" stroke="#14532D" stroke-width="1.35" stroke-linecap="round"/>
          </svg>
        </div>
        <div class="minimal-row-content">
          <p class="minimal-meaning-text" dir="rtl">{{Meaning}}</p>
        </div>
        <div class="minimal-row-audio">
          {{#WordAudioUsNormal}}{{WordAudioUsNormal}}{{/WordAudioUsNormal}}
          {{^WordAudioUsNormal}}{{#WordAudioUkNormal}}{{WordAudioUkNormal}}{{/WordAudioUkNormal}}{{/WordAudioUsNormal}}
          {{^WordAudioUsNormal}}{{^WordAudioUkNormal}}{{#WordAudio}}{{WordAudio}}{{/WordAudio}}{{/WordAudioUkNormal}}{{/WordAudioUsNormal}}
        </div>
      </div>

      {{#EnglishDefinition}}
      <div class="minimal-row minimal-definition-block">
        <div class="minimal-row-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
            <path d="M3.5 5.5C3.5 4.7 4.2 4 5 4h5.5c.9 0 1.5.6 1.5 1.5v13c-.6-.5-1.4-.8-2.3-.8H5c-.8 0-1.5-.7-1.5-1.5v-10.7z" fill="#FBBF24"/>
            <path d="M20.5 5.5c0-.8-.7-1.5-1.5-1.5h-5.5c-.9 0-1.5.6-1.5 1.5v13c.6-.5 1.4-.8 2.3-.8H19c.8 0 1.5-.7 1.5-1.5v-10.7z" fill="#F59E0B"/>
            <path d="M12 5.5v13M6 8h3.5M6 11h3.5M14.5 8H18M14.5 11H18" stroke="#78350F" stroke-width="1.35" stroke-linecap="round"/>
          </svg>
        </div>
        <div class="minimal-row-content">
          <p class="minimal-definition-text">{{EnglishDefinition}}</p>
        </div>
        <div class="minimal-row-audio">
          {{#DefinitionAudioUsNormal}}{{DefinitionAudioUsNormal}}{{/DefinitionAudioUsNormal}}
          {{^DefinitionAudioUsNormal}}{{#DefinitionAudioUkNormal}}{{DefinitionAudioUkNormal}}{{/DefinitionAudioUkNormal}}{{/DefinitionAudioUsNormal}}
          {{^DefinitionAudioUsNormal}}{{^DefinitionAudioUkNormal}}{{#DefinitionAudio}}{{DefinitionAudio}}{{/DefinitionAudio}}{{/DefinitionAudioUkNormal}}{{/DefinitionAudioUsNormal}}
        </div>
      </div>
      {{/EnglishDefinition}}

      <div class="minimal-row minimal-example-block">
        <div class="minimal-row-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
            <path d="M4 11.5C4 7.36 7.58 4 12 4s8 3.36 8 7.5-3.58 7.5-8 7.5c-1.26 0-2.45-.27-3.51-.75L4.5 19.8l1.12-3.22C4.6 15.23 4 13.44 4 11.5z" fill="#A855F7"/>
          </svg>
        </div>
        <div class="minimal-row-content">
          <p class="minimal-example">{{Example}}</p>
          {{#Translation}}<p class="minimal-translation" dir="rtl">{{Translation}}</p>{{/Translation}}
        </div>
        <div class="minimal-row-audio">
          {{#ExampleAudioUsNormal}}{{ExampleAudioUsNormal}}{{/ExampleAudioUsNormal}}
          {{^ExampleAudioUsNormal}}{{#ExampleAudioUkNormal}}{{ExampleAudioUkNormal}}{{/ExampleAudioUkNormal}}{{/ExampleAudioUsNormal}}
          {{^ExampleAudioUsNormal}}{{^ExampleAudioUkNormal}}{{#ExampleAudio}}{{ExampleAudio}}{{/ExampleAudio}}{{/ExampleAudioUkNormal}}{{/ExampleAudioUsNormal}}
        </div>
      </div>

      {{#Mnemonic}}
      <div class="minimal-row minimal-mnemonic-block">
        <div class="minimal-row-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
            <path d="M12 3a6 6 0 0 0-3.8 10.65c.62.51 1.05 1.24 1.18 2.04l.12.81h5l.12-.81c.13-.8.56-1.53 1.18-2.04A6 6 0 0 0 12 3z" fill="#FB923C"/>
            <path d="M9.7 17.5h4.6M10.3 20h3.4" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M10.5 9.5c.35-1.2 1.5-1.9 2.7-1.6" stroke="#FFEDD5" stroke-width="1.4" stroke-linecap="round"/>
          </svg>
        </div>
        <div class="minimal-row-content">
          <p class="minimal-mnemonic" dir="auto">{{Mnemonic}}</p>
        </div>
      </div>
      {{/Mnemonic}}
    </div>

    {{#CustomBackSections}}
    {{CustomBackSections}}
    {{/CustomBackSections}}
    {{^CustomBackSections}}
    {{#CustomSections}}
    {{CustomSections}}
    {{/CustomSections}}
    {{/CustomBackSections}}

    {{#MainBoxStyles}}
    {{MainBoxStyles}}
    {{/MainBoxStyles}}
  </div>
</div>
`;

/**
 * 5. BOTANICAL SAGE TEMPLATES (Theme 5 - Elegant Sage & Matcha Rounded Study Cards)
 */
export const botanicalFrontNormalHtml = `
<div class="botanical-wrapper">
  <div class="botanical-card">
    {{CardImage}}

    <!-- Box 1: Word & Part of Speech -->
    <div class="botanical-box botanical-word-box">
      <h1 class="botanical-word">{{Word}}</h1>
      <div class="botanical-pos">{{PartOfSpeech}}</div>
    </div>

    <!-- Box 2: Pronunciation & Audio -->
    <div class="botanical-box botanical-audio-box">
      <div class="botanical-ipa-pill">{{Phonetic}}</div>
      <div class="botanical-audio-divider"></div>
      <div class="botanical-play-row">
        {{#WordAudioUsNormal}}{{WordAudioUsNormal}}{{/WordAudioUsNormal}}
        {{#WordAudioUsSlow}}{{WordAudioUsSlow}}{{/WordAudioUsSlow}}
        {{#WordAudioUkNormal}}{{WordAudioUkNormal}}{{/WordAudioUkNormal}}
        {{#WordAudioUkSlow}}{{WordAudioUkSlow}}{{/WordAudioUkSlow}}
        {{#WordAudio}}{{WordAudio}}{{/WordAudio}}
      </div>
    </div>

    <!-- Context Clue / Example Prompt -->
    <div class="botanical-example-section">
      <p class="botanical-example-en">{{Example}}</p>
    </div>

    {{#CustomFrontSections}}
    {{CustomFrontSections}}
    {{/CustomFrontSections}}
  </div>
</div>
`;

export const botanicalFrontSpellingHtml = `
<div class="botanical-wrapper">
  <div class="botanical-card spelling-botanical">
    {{CardImage}}

    <div id="spelling-target-word" style="display: none;">{{Word}}</div>

    <!-- Box 1: Spelling Header & POS -->
    <div class="botanical-box botanical-word-box">
      <div class="botanical-spelling-badge">SPELLING EXERCISE</div>
      <div class="botanical-pos">{{PartOfSpeech}}</div>
    </div>

    <!-- Box 2: Audio listening clue -->
    <div class="botanical-box botanical-audio-box">
      <div class="botanical-play-row">
        {{#WordAudioUsNormal}}{{WordAudioUsNormal}}{{/WordAudioUsNormal}}
        {{#WordAudioUsSlow}}{{WordAudioUsSlow}}{{/WordAudioUsSlow}}
        {{#ExampleAudioUsNormal}}{{ExampleAudioUsNormal}}{{/ExampleAudioUsNormal}}
        {{#ExampleAudioUsSlow}}{{ExampleAudioUsSlow}}{{/ExampleAudioUsSlow}}
        {{#WordAudio}}{{WordAudio}}{{/WordAudio}}
      </div>
    </div>

    <!-- Spelling sentence with blank -->
    <div class="botanical-example-section">
      <p class="botanical-example-en">{{SpellingSentence}}</p>
    </div>

    <!-- Interactive spelling input -->
    <div class="spelling-interactive-area tappable">
      <input
        type="text"
        id="spelling-input"
        name="spelling_answer"
        class="spelling-input botanical-input tappable"
        placeholder="Type the word here..."
        autocomplete="off"
        autocorrect="off"
        autocapitalize="none"
        spellcheck="false"
        inputmode="text"
        enterkeyhint="done"
      />
      <button type="button" class="spelling-check-btn botanical-btn tappable" onclick="checkSpelling()">
        Check Spelling
      </button>
    </div>

    <div id="spelling-result" class="spelling-result"></div>

    {{#CustomFrontSections}}
    {{CustomFrontSections}}
    {{/CustomFrontSections}}
  </div>
</div>
${spellingScript}
`;

export const botanicalBackHtml = `
<div class="botanical-wrapper">
  <div class="botanical-card">
    {{CardImage}}

    <!-- Box 1: Word & Part of Speech -->
    <div class="botanical-box botanical-word-box">
      <h1 class="botanical-word">{{Word}}</h1>
      <div class="botanical-pos">{{PartOfSpeech}}</div>
    </div>

    <!-- Box 2: Pronunciation & Audio -->
    <div class="botanical-box botanical-audio-box">
      <div class="botanical-ipa-pill">{{Phonetic}}</div>
      <div class="botanical-audio-divider"></div>
      <div class="botanical-play-row">
        {{#WordAudioUsNormal}}{{WordAudioUsNormal}}{{/WordAudioUsNormal}}
        {{#WordAudioUsSlow}}{{WordAudioUsSlow}}{{/WordAudioUsSlow}}
        {{#WordAudioUkNormal}}{{WordAudioUkNormal}}{{/WordAudioUkNormal}}
        {{#WordAudioUkSlow}}{{WordAudioUkSlow}}{{/WordAudioUkSlow}}
        {{#WordAudio}}{{WordAudio}}{{/WordAudio}}
      </div>
    </div>

    <!-- Box 3: Persian Meaning -->
    <div class="botanical-box botanical-meaning-box" dir="rtl">
      <div class="botanical-meaning-text">{{Meaning}}</div>
    </div>

    <!-- English Definition -->
    {{#EnglishDefinition}}
    <div class="botanical-definition-section botanical-definition-box">
      <p class="botanical-definition-text">{{EnglishDefinition}}</p>
      <div class="botanical-example-audio-row">
        {{#DefinitionAudioUsNormal}}{{DefinitionAudioUsNormal}}{{/DefinitionAudioUsNormal}}
        {{#DefinitionAudioUsSlow}}{{DefinitionAudioUsSlow}}{{/DefinitionAudioUsSlow}}
        {{#DefinitionAudioUkNormal}}{{DefinitionAudioUkNormal}}{{/DefinitionAudioUkNormal}}
        {{#DefinitionAudioUkSlow}}{{DefinitionAudioUkSlow}}{{/DefinitionAudioUkSlow}}
        {{#DefinitionAudio}}{{DefinitionAudio}}{{/DefinitionAudio}}
      </div>
      <div class="botanical-section-divider"></div>
    </div>
    {{/EnglishDefinition}}

    <!-- Example & Persian Translation -->
    <div class="botanical-example-section botanical-example-box">
      <p class="botanical-example-en">{{Example}}</p>
      <p class="botanical-example-fa" dir="rtl">{{Translation}}</p>
      <div class="botanical-example-audio-row">
        {{#ExampleAudioUsNormal}}{{ExampleAudioUsNormal}}{{/ExampleAudioUsNormal}}
        {{#ExampleAudioUsSlow}}{{ExampleAudioUsSlow}}{{/ExampleAudioUsSlow}}
        {{#ExampleAudioUkNormal}}{{ExampleAudioUkNormal}}{{/ExampleAudioUkNormal}}
        {{#ExampleAudioUkSlow}}{{ExampleAudioUkSlow}}{{/ExampleAudioUkSlow}}
        {{#ExampleAudio}}{{ExampleAudio}}{{/ExampleAudio}}
      </div>
    </div>

    <!-- Mnemonic / Memory Pill -->
    <div class="botanical-mnemonic-container">
      <div class="botanical-mnemonic-box">
        <span class="botanical-mnemonic-text">{{Mnemonic}}</span>
      </div>
    </div>

    {{#CustomBackSections}}
    {{CustomBackSections}}
    {{/CustomBackSections}}
    {{^CustomBackSections}}
    {{#CustomSections}}
    {{CustomSections}}
    {{/CustomSections}}
    {{/CustomBackSections}}

    {{#MainBoxStyles}}
    {{MainBoxStyles}}
    {{/MainBoxStyles}}
  </div>
</div>
`;
