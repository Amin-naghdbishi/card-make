# CardMark Language Guide

**CardMark** is the markup and JSON format used by Flashcard Generator to write, preview, synthesize audio for, and import flashcards into Anki (`CardMark Minimal Dark` note type).

Every card has a **front** (`q`), a **back** (`a`), optional **tags**, and an optional **deck** path.

---

## 1. Input Formats

You can write or paste cards into the **CardMark JSON** editor (or load a `.json`, `.cardmark`, or `.txt` file) using any of four supported structures.

### 1.1 Batch JSON Object (Recommended for single-deck sets)

```json
{
  "deck": "English::Vocabulary",
  "cards": [
    {
      "q": "# **Abandon**\n\n[[say voice=en_US-lessac-medium lang=en-US speed=0.8]]Abandon[[/say]]",
      "a": "# رها کردن، ترک کردن\n\n- **Part of speech:** verb\n- **IPA:** `/əˈbændən/`",
      "tags": ["verbs", "b1"]
    }
  ]
}
```

### 1.2 CardMark Stream with `@path` Directives (Recommended for multiple decks)

When organizing cards across different decks or subdecks in one file, use `@path "Deck::Subdeck"` before card objects. Each `@path` applies to all following cards until the next `@path` (unless a card specifies its own `"deck"` property).

```cardmark
@path "English::Vocabulary::Verbs"

{
  "q": "# **Abandon**\n\n> He {{abandoned}} his car in the snow.",
  "a": "# رها کردن\n\n[[say voice=en_US-lessac-medium lang=en-US speed=0.9]]He abandoned his car in the snow.[[/say]]",
  "tags": ["verbs", "b1"]
}

@path "Science::Biology"

{
  "q": "## ساختار سلول\n\nآب از {{1:هیدروژن|H2}} و {{2:اکسیژن|O2}} تشکیل شده است.",
  "a": "1. هسته\n2. سیتوپلاسم\n3. غشای سلولی",
  "tags": ["biology"]
}
```

**`@path` rules:**
- Must be enclosed in double quotes: `@path "Parent::Child"`.
- Subdecks are separated by `::` and no segment may be empty (`"A::::B"` is invalid).
- Commas and blank lines between card objects are optional.

### 1.3 JSON Array

```json
[
  {
    "deck": "English::Idioms",
    "q": "**Break the ice**",
    "a": "یخ جمع را شکستن، شروع به صحبت کردن",
    "tags": ["idioms"]
  }
]
```

### 1.4 Single Card JSON Object

```json
{
  "q": "**Ephemeral**",
  "a": "زودگذر، کوتاه‌مدت",
  "tags": ["c1"]
}
```

### Card Object Fields

| Field | Required | Type | Description |
| :--- | :--- | :--- | :--- |
| `q` | Yes | `string` or CardMark 2.0 object | Front (question) side of the card. Must be non-empty. |
| `a` | Yes | `string` or CardMark 2.0 object | Back (answer) side of the card. |
| `tags` | No | `string[]` or comma-separated `string` | Anki tags (e.g. `["b1", "verbs"]` or `"b1, verbs"`). |
| `deck` | No | `string` | Overrides the batch/stream deck for this card only. |

> **Note on JSON newlines:** Inside JSON strings, represent line breaks as `\n` (and escape double quotes as `\"`).

---

## 2. CardMark 1.0 (Markdown) Block Syntax

CardMark strings are divided into blocks separated by blank lines or block markers.

### 2.1 Headings

Supports levels 1 through 3 (`#`, `##`, `###` followed by a space):

```markdown
# Main Word or Title
## Section Heading
### Subsection
```

### 2.2 Paragraphs

Consecutive plain lines form a single paragraph. Single line breaks within a paragraph render as line breaks (`<br />`); blank lines start a new paragraph.

### 2.3 Example Blocks (`>`)

Lines starting with `>` render as styled example blocks. Consecutive `>` lines merge into one block.

```markdown
> He **abandoned** his car in the snow.
> او ماشینش را در برف رها کرد.
```

### 2.4 Quote / Note Blocks (`>>>`)

Lines starting with `>>>` render as highlighted note/quote callouts. Consecutive `>>>` lines merge into one block.

```markdown
>>> نکته: از نظر ساختاری برای تأکید روی «ترک کامل» استفاده می‌شود.
```

### 2.5 Lists (Unordered & Ordered)

- **Unordered lists**: Start lines with `- ` or `* `.
- **Ordered lists**: Start lines with `1. `, `2. `, `3. `, etc.

```markdown
- **Part of speech:** verb
- **IPA:** `/əˈbændən/`

1. هسته
2. سیتوپلاسم
3. غشای سلولی
```

### 2.6 Tables

Standard pipe tables with a header row, a separator row (`---`, `:---`, `:---:`, `---:`), and one or more body rows:

```markdown
| Word | Past | Meaning |
| :--- | :--- | :--- |
| abandon | abandoned | رها کردن |
| begin | began | شروع کردن |
```

### 2.7 Standalone Images

Place `![alt text](source)` on its own line to render a centered `<figure>`. If `alt text` is non-empty, it renders as a `<figcaption>` below the image.

```markdown
![Snow-covered car](https://example.com/car.jpg)
```

### 2.8 Dividers

Three or more hyphens on their own line insert a horizontal rule:

```markdown
---
```

---

## 3. Inline Syntax

Inline syntax works inside headings, paragraphs, examples (`>`), quotes (`>>>`), list items, and table cells.

### 3.1 Text Formatting

| Syntax | Output | Notes |
| :--- | :--- | :--- |
| `**text**` | **Bold** | Can nest other inline elements |
| `*text*` | *Italic* | Can nest other inline elements |
| `~~text~~` | ~~Strikethrough~~ | Can nest other inline elements |
| `` `text` `` | `Inline code` | Ideal for IPA (`/əˈbændən/`) and technical tokens |
| `\*`, `\{`, `\[`, `\@`, `` \` ``, `\\` | Literal character | Backslash escapes the next character |

### 3.2 Inline Speech Synthesis (`[[say]]`)

Synthesize spoken audio automatically using **Piper TTS**:

```markdown
[[say voice=en_US-lessac-medium lang=en-US speed=0.9]]He abandoned his car in the snow.[[/say]]
```

**Attributes (all optional):**

| Attribute | Default | Allowed Values / Notes |
| :--- | :--- | :--- |
| `voice` | `en_US-lessac-medium` | Any installed Piper voice ID. Built-in presets: `en_US-lessac-high`, `en_US-lessac-medium`, `en_GB-cori-high`, `ar_JO-SA_dii-high`, `ar_JO-SA_miro_V2-high`. |
| `lang` (or `language`) | `en-US` | Language tag for metadata/UI (e.g. `en-US`, `en-GB`, `ar-JO`). |
| `speed` | `1.0` | Number from `0.25` to `3.0` (`0.8` = slower, `1.0` = normal, `1.2` = faster). Mapped to Piper `length_scale = 1 / clamp(speed, 0.4, 2.5)`. |

**Behavior:**
- In the live preview, each `[[say]]` renders an interactive speaker button (`Play` / `Synthesize & play`).
- When importing to Anki, identical `(voice, speed, text)` directives share a deterministic `.wav` file (`say_<hash>.wav`), uploaded to Anki's media folder and exported as `[sound:say_<hash>.wav]`.
- Multi-line text inside `[[say ...]]...[[/say]]` is supported and whitespace-normalized.
- Empty `[[say]][[/say]]` produces a validation error.

### 3.3 Existing Audio Files (`@[ref]`)

Attach an existing audio file instead of synthesizing speech:

```markdown
@[pronunciation.mp3]
```

Supported formats: `.mp3`, `.wav`, `.ogg`, `.m4a`, `.aac`, `.opus`, `.flac`, `.webm`. Exported to Anki as `[sound:filename]`.

### 3.4 Interactive Blanks (`{{...}}`)

Create fill-in-the-blank exercises inside cards. Whenever a card side contains at least one `{{...}}` blank, **Check Answer** (`Enter`) and **Reveal** buttons are automatically rendered.

| Syntax | Behavior |
| :--- | :--- |
| `{{abandoned}}` | Single accepted answer |
| `{{color\|colour}}` | Multiple accepted answers separated by `\|` |
| `{{1:hydrogen\|H2}}` | Numbered/ordered blank (`1:` badge shown before input) |

Matching trims extra whitespace and is case-insensitive.

### 3.5 Inline Images

You can also place `![alt](src)` inside paragraphs, list items, or table cells to embed an inline image.

---

## 4. CardMark 2.0 Content Objects (`markdown`, `html`, `svg`, `mixed`)

Instead of a plain string, `q` or `a` (or both) may be a **CardMark 2.0** JSON object with a `"type"` field. You can even combine a plain CardMark 1.0 string on `q` with a CardMark 2.0 object on `a`.

### 4.1 `markdown`

Equivalent to a standard CardMark string wrapped as an explicit object:

```json
{
  "type": "markdown",
  "content": "# **Resilient**\n\n[[say voice=en_US-lessac-high speed=0.9]]Resilient[[/say]]"
}
```

### 4.2 `html` (Custom HTML + Scoped CSS)

Render custom layouts with optional scoped CSS:

```json
{
  "type": "html",
  "html": "<div class=\"vocab-box\"><h2>Ephemeral</h2><p>Lasting for a very short time.</p></div>",
  "css": ".vocab-box { padding: 16px; border: 1px solid #3f3f46; border-radius: 10px; } .vocab-box h2 { margin: 0 0 6px; color: #60a5fa; }"
}
```

**Security & CSS scoping rules:**
- HTML is sanitized: `<script>`, `<style>`, `<iframe>`, `<object>`, `<embed>`, `<applet>`, `<meta>`, `<link>`, `<base>`, `<form>`, `<noscript>`, `<template>`, inline `on*` event handlers, `srcdoc`/`formaction`, and `javascript:`/`vbscript:`/`data:text/html`/`data:application/`/`data:image/svg+xml` URLs are stripped.
- CSS is automatically scoped to each block's unique class so styles cannot leak into the app or other cards. `@import`, `@charset`, CSS comments, `expression(...)`, and `javascript:`/`vbscript:` URLs are stripped. `@media`, `@supports`, `@layer`, `@container`, and `@keyframes` are preserved.

### 4.3 `svg` (Diagrams & Visuals)

Must contain a valid `<svg>...</svg>` root element:

```json
{
  "type": "svg",
  "content": "<svg viewBox=\"0 0 320 120\" xmlns=\"http://www.w3.org/2000/svg\"><rect x=\"8\" y=\"8\" width=\"304\" height=\"104\" rx=\"12\" fill=\"#1e293b\"/><text x=\"160\" y=\"66\" text-anchor=\"middle\" font-size=\"18\" fill=\"#f8fafc\">Water = H₂O</text></svg>"
}
```

SVG markup is sanitized: `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `<style>`, `on*` attributes, and `<animate>`/`<set>` targeting `href`/`xlink:href`/`on*` are removed.

### 4.4 `mixed` (Combine Markdown, HTML, and SVG)

Stack multiple blocks of `"markdown"`, `"html"`, and `"svg"` in any order inside `"blocks"`:

```json
{
  "type": "mixed",
  "blocks": [
    {
      "type": "markdown",
      "content": "## Water Molecule\n\n[[say voice=en_US-lessac-medium speed=0.9]]Water consists of hydrogen and oxygen.[[/say]]"
    },
    {
      "type": "svg",
      "content": "<svg viewBox=\"0 0 240 100\" xmlns=\"http://www.w3.org/2000/svg\"><circle cx=\"120\" cy=\"50\" r=\"24\" fill=\"#ef4444\"/><circle cx=\"68\" cy=\"68\" r=\"14\" fill=\"#e2e8f0\"/><circle cx=\"172\" cy=\"68\" r=\"14\" fill=\"#e2e8f0\"/></svg>"
    },
    {
      "type": "html",
      "html": "<div class=\"note\">Bond angle: <strong>104.5°</strong></div>",
      "css": ".note { padding: 10px 14px; background: #1e293b; border-radius: 8px; text-align: center; }"
    }
  ]
}
```

Any `"markdown"` block inside `"mixed"` supports full CardMark inline syntax (`[[say]]`, `@[...]`, `{{...}}`, `![...](...)`, tables, lists, etc.).

---

## 5. Media Resolution (Images & Audio)

For both `![alt](src)` images and `@[src]` audio references, the server resolves assets up to **25 MB** from four sources in order:

1. **Uploaded files** added through the editor UI (matched by filename).
2. **Inline data URIs** (`data:image/png;base64,...` or `data:audio/mpeg;base64,...`).
3. **Remote HTTP/HTTPS URLs** (`https://...` — downloaded during preview/import and stored in Anki's media collection).
4. **Local file paths** (absolute paths, `~/...`, relative to project root, `public/`, or `public/assets/`).

Supported image extensions: `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`, `.bmp`, `.avif`.
Supported audio extensions: `.mp3`, `.wav`, `.ogg`, `.m4a`, `.aac`, `.opus`, `.flac`, `.webm`.

---

## 6. RTL, Persian, and Multilingual Cards

- Every rendered block (`heading`, `paragraph`, `example`, `quote`, `list` items, `table` cells, `figcaption`) and `{{blank}}` input automatically uses `dir="auto"`.
- Persian (`Vazirmatn`) and phonetic IPA (`Charis SIL`) fonts are bundled into both the app and the exported Anki note type (`CardMark Minimal Dark`), so Persian RTL, English LTR, and mixed bidirectional lines align cleanly in desktop Anki and AnkiDroid.

---

## 7. Anki Storage & Duplicate Detection

When imported to Anki, cards use the **`CardMark Minimal Dark`** note type with five fields:

- `Front` — Rendered front HTML (with `[sound:...]` tags for audio)
- `Back` — Rendered back HTML
- `CardMarkQ` — Original `q` source (string or JSON for CardMark 2.0)
- `CardMarkA` — Original `a` source
- `CardKey` — Deterministic hash computed from `q` and `a`

When **Skip duplicates** is enabled, cards whose `CardKey` already exists in the target deck are skipped and marked `Dup`.

---

## 8. Complete Copy-Paste Example

```cardmark
@path "English::Vocabulary::B1"

{
  "q": "# **Abandon**\n\n[[say voice=en_US-lessac-medium lang=en-US speed=0.8]]Abandon[[/say]]\n\n> He {{abandoned|left}} his car in the snow.",
  "a": "# رها کردن، ترک کردن\n\n- **Part of speech:** verb\n- **IPA:** `/əˈbændən/`\n\n## Examples\n> [[say voice=en_US-lessac-medium lang=en-US speed=0.9]]He abandoned his car in the snow.[[/say]]\n\n>>> نکته: از نظر ساختاری برای تأکید روی «ترک کامل» استفاده می‌شود.\n\n| Base | Past | Past Participle |\n| --- | --- | --- |\n| abandon | abandoned | abandoned |",
  "tags": ["verbs", "b1"]
}
```

---

## 9. Common Validation Errors

| Error | Cause | Fix |
| :--- | :--- | :--- |
| `@path must be enclosed in double quotes` | Unquoted or single-quoted `@path` | Use `@path "Deck::Subdeck"` |
| `Subdeck names separated by "::" cannot be empty` | Leading/trailing/double `::` | Use `"English::B1"`, not `"English::::B1"` |
| `Empty [[say]]...[[/say]] block` | Nothing between `]]` and `[[/say]]` | Add spoken text inside `[[say]]text[[/say]]` |
| `Invalid speed="..." in [[say]]` | Non-numeric or out-of-range speed | Use a number between `0.25` and `3.0` |
| `Unclosed interactive blank "{{"` | Missing closing `}}` | Close with `{{answer}}` |
| `Empty blank "{{}}"` | No answer inside `{{...}}` | Provide at least one answer: `{{answer}}` |
| `CardMark 2.0 "svg" content must contain a valid <svg> root element` | Missing `<svg` tag in `svg` object | Wrap markup in `<svg ...>...</svg>` |
| `Mixed block #N has unsupported type` | Invalid `type` in `mixed.blocks` | Use only `"markdown"`, `"html"`, or `"svg"` |
