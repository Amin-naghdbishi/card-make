/**
 * Shared HTML templates for Anki Cards & Live Preview
 * Minimal (Dark) theme only.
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
    
    input.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.keyCode === 13) {
        e.preventDefault();
        checkSpelling();
      }
    });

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
 * MINIMAL DARK TEMPLATES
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
