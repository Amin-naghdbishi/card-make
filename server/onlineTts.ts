export interface OnlineAudioResult {
  success: boolean;
  audioBuffer?: Buffer;
  audioBase64?: string;
  fileName?: string;
  label?: string;
  voice?: string;
  speed?: number;
  durationSeconds?: number;
  format?: 'mp3';
  error?: string;
}

export interface GeneratedOnlineCardAudios {
  success: boolean;
  error?: string;
  files: Array<{
    fileName: string;
    fieldSoundTag: string;
    base64: string;
    buffer: Buffer;
    label: string;
    voice: string;
    speed: number;
    durationSeconds?: number;
  }>;
  wordAudioField: string;
  exampleAudioField: string;
  definitionAudioField: string;
  wordAudioBase64?: string;
  wordAudioFileName?: string;
  definitionAudioBase64?: string;
  definitionAudioFileName?: string;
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
}

export interface OnlineTTSDiagnosticStep {
  step: number;
  title: string;
  status: 'ok' | 'error' | 'pending' | 'warning';
  message: string;
  details?: any;
}

export interface OnlineTTSDiagnosticResult {
  engine: 'online';
  ready: boolean;
  endpoint: string;
  steps: OnlineTTSDiagnosticStep[];
  testAudios?: {
    usNormalBase64?: string;
    usSlowBase64?: string;
    ukNormalBase64?: string;
    ukSlowBase64?: string;
  };
  testUsAudioBase64?: string;
  testUkAudioBase64?: string;
  testSlowAudioBase64?: string;
  checklist: {
    onlineConnected: boolean;
    americanVoiceWorking: boolean;
    britishVoiceWorking: boolean;
    normalSpeedWorking: boolean;
    slowSpeedWorking: boolean;
  };
  error?: string;
}

/**
 * Estimates MP3 duration in seconds from byte length (~32-48kbps stream).
 */
function estimateMp3Duration(bufferLength: number): number {
  const est = bufferLength / 4000;
  return Math.max(0.4, Math.round(est * 10) / 10);
}

/**
 * Splits long TTS input into chunks <= maxLen characters on sentence/word boundaries.
 */
function splitTtsChunks(text: string, maxLen: number = 180): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const chunks: string[] = [];
  const sentences = clean.split(/(?<=[.!?؛،,;:])\s+/);
  let current = '';

  const pushWordSplit = (segment: string) => {
    const words = segment.split(/\s+/);
    for (const w of words) {
      if (!w) continue;
      if (w.length > maxLen) {
        if (current) {
          chunks.push(current);
          current = '';
        }
        for (let i = 0; i < w.length; i += maxLen) {
          chunks.push(w.slice(i, i + maxLen));
        }
        continue;
      }
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= maxLen) {
        current += ' ' + w;
      } else {
        chunks.push(current);
        current = w;
      }
    }
  };

  for (const s of sentences) {
    if (!s) continue;
    if (s.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushWordSplit(s);
    } else if (!current) {
      current = s;
    } else if (current.length + 1 + s.length <= maxLen) {
      current += ' ' + s;
    } else {
      chunks.push(current);
      current = s;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Synthesize a single audio segment via high quality online English TTS.
 */
export async function synthesizeOnlineAudio(
  text: string,
  lang: 'en-US' | 'en-GB' = 'en-US',
  isSlow: boolean = false
): Promise<OnlineAudioResult> {
  const trimmed = (text || '').trim();
  if (!trimmed) {
    return {
      success: false,
      error: 'Cannot synthesize empty text',
    };
  }

  try {
    const chunks = splitTtsChunks(trimmed, 180);
    const buffers: Buffer[] = [];
    const speedParam = isSlow ? '&ttsspeed=0.25' : '';

    for (const chunk of chunks) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&q=${encodeURIComponent(
        chunk
      )}${speedParam}`;

      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          Accept: 'audio/mpeg, audio/*, */*',
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        return {
          success: false,
          error: `Online TTS HTTP error ${response.status}: ${response.statusText}`,
        };
      }

      const arrayBuffer = await response.arrayBuffer();
      const chunkBuf = Buffer.from(arrayBuffer);
      if (chunkBuf.length > 0) {
        buffers.push(chunkBuf);
      }
    }

    const audioBuffer = Buffer.concat(buffers);

    if (audioBuffer.length === 0) {
      return {
        success: false,
        error: 'Received empty audio from Online TTS',
      };
    }

    return {
      success: true,
      audioBuffer,
      audioBase64: audioBuffer.toString('base64'),
      voice: lang === 'en-US' ? 'American English' : 'British English',
      speed: isSlow ? 0.75 : 1.0,
      durationSeconds: estimateMp3Duration(audioBuffer.length),
      format: 'mp3',
    };
  } catch (err: any) {
    return {
      success: false,
      error: `Online TTS error: ${err?.message || 'Network request failed'}`,
    };
  }
}

/**
 * Health check for Online TTS service
 */
export async function checkOnlineTtsHealth(): Promise<{ connected: boolean; error?: string }> {
  try {
    const res = await synthesizeOnlineAudio('test', 'en-US', false);
    if (res.success && res.audioBuffer && res.audioBuffer.length > 0) {
      return { connected: true };
    }
    return { connected: false, error: res.error || 'Empty response from Online TTS' };
  } catch (err: any) {
    return { connected: false, error: err?.message || 'Online TTS unreachable' };
  }
}

function stripHtmlForOnlineTts(text?: string): string {
  if (!text) return '';
  return text
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(div|p|li|h1|h2|h3|h4|blockquote)>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Generates card audios strictly respecting user-selected audio flags.
 */
export async function generateAllOnlineCardAudios(params: {
  word: string;
  example: string;
  definitionEn?: string;
  audioSpeed?: number;
  generateWordSingle?: boolean;
  generateAmericanNormal?: boolean;
  generateAmericanSlow?: boolean;
  generateBritishNormal?: boolean;
  generateBritishSlow?: boolean;
  generateExampleUsNormal?: boolean;
  generateExampleUsSlow?: boolean;
  generateExampleUkNormal?: boolean;
  generateExampleUkSlow?: boolean;
  generateDefinitionUsNormal?: boolean;
  generateDefinitionUsSlow?: boolean;
  generateDefinitionUkNormal?: boolean;
  generateDefinitionUkSlow?: boolean;
  // Legacy
  generateExampleUs?: boolean;
  generateExampleUk?: boolean;
  generateDefinitionUs?: boolean;
  generateDefinitionUk?: boolean;
  generateSlow?: boolean;
  generateBritish?: boolean;
  generateAmerican?: boolean;
  generateSlowExample?: boolean;
}): Promise<GeneratedOnlineCardAudios> {
  const {
    word,
    example,
    definitionEn = '',
    audioSpeed = 1.0,
    generateWordSingle = false,
    generateAmericanNormal = true,
    generateAmericanSlow = true,
    generateBritishNormal = false,
    generateBritishSlow = false,
    generateExampleUsNormal = params.generateExampleUs ?? true,
    generateExampleUsSlow = params.generateSlowExample ?? false,
    generateExampleUkNormal = params.generateExampleUk ?? false,
    generateExampleUkSlow = false,
    generateDefinitionUsNormal = params.generateDefinitionUs ?? true,
    generateDefinitionUsSlow = false,
    generateDefinitionUkNormal = params.generateDefinitionUk ?? false,
    generateDefinitionUkSlow = false,
  } = params;

  const cleanWordText = stripHtmlForOnlineTts(word);
  const cleanExampleText = stripHtmlForOnlineTts(example);
  const cleanDefinitionText = stripHtmlForOnlineTts(definitionEn);

  const safeWord = (cleanWordText || 'card').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  const resultFiles: GeneratedOnlineCardAudios['files'] = [];
  const synthesisErrors: string[] = [];

  const wordSoundTags: string[] = [];
  const exampleSoundTags: string[] = [];
  const definitionSoundTags: string[] = [];

  const returnData: GeneratedOnlineCardAudios = {
    success: true,
    files: [],
    wordAudioField: '',
    exampleAudioField: '',
    definitionAudioField: '',
  };

  // 0. Single Word Audio
  if (generateWordSingle && cleanWordText) {
    const singleFile = `${safeWord}_single.mp3`;
    const singleRes = await synthesizeOnlineAudio(cleanWordText, 'en-US', false);
    if (singleRes.success && singleRes.audioBuffer && singleRes.audioBase64) {
      resultFiles.push({
        fileName: singleFile,
        fieldSoundTag: `[sound:${singleFile}]`,
        base64: singleRes.audioBase64,
        buffer: singleRes.audioBuffer,
        label: '🔊 Word Single Audio',
        voice: 'en-US',
        speed: audioSpeed,
        durationSeconds: singleRes.durationSeconds,
      });
      wordSoundTags.push(`[sound:${singleFile}]`);
      returnData.wordAudioBase64 = singleRes.audioBase64;
      returnData.wordAudioFileName = singleFile;
    }
  }

  // 1. American Normal Word
  if (generateAmericanNormal && cleanWordText) {
    const usNormalFile = `${safeWord}_us_normal.mp3`;
    const usNormalRes = await synthesizeOnlineAudio(cleanWordText, 'en-US', false);
    if (usNormalRes.success && usNormalRes.audioBuffer && usNormalRes.audioBase64) {
      resultFiles.push({
        fileName: usNormalFile,
        fieldSoundTag: `[sound:${usNormalFile}]`,
        base64: usNormalRes.audioBase64,
        buffer: usNormalRes.audioBuffer,
        label: '🇺🇸 American Normal',
        voice: 'en-US',
        speed: 1.0,
        durationSeconds: usNormalRes.durationSeconds,
      });
      wordSoundTags.push(`[sound:${usNormalFile}]`);
      returnData.wordAudioUsNormalBase64 = usNormalRes.audioBase64;
      returnData.wordAudioUsNormalFileName = usNormalFile;
    }
  }

  // 2. American Slow Word
  if (generateAmericanSlow && cleanWordText) {
    const usSlowFile = `${safeWord}_us_slow.mp3`;
    const usSlowRes = await synthesizeOnlineAudio(cleanWordText, 'en-US', true);
    if (usSlowRes.success && usSlowRes.audioBuffer && usSlowRes.audioBase64) {
      resultFiles.push({
        fileName: usSlowFile,
        fieldSoundTag: `[sound:${usSlowFile}]`,
        base64: usSlowRes.audioBase64,
        buffer: usSlowRes.audioBuffer,
        label: '🇺🇸 American Slow',
        voice: 'en-US',
        speed: 0.75,
        durationSeconds: usSlowRes.durationSeconds,
      });
      wordSoundTags.push(`[sound:${usSlowFile}]`);
      returnData.wordAudioUsSlowBase64 = usSlowRes.audioBase64;
      returnData.wordAudioUsSlowFileName = usSlowFile;
    }
  }

  // 3. British Normal Word
  if (generateBritishNormal && cleanWordText) {
    const ukNormalFile = `${safeWord}_uk_normal.mp3`;
    const ukNormalRes = await synthesizeOnlineAudio(cleanWordText, 'en-GB', false);
    if (ukNormalRes.success && ukNormalRes.audioBuffer && ukNormalRes.audioBase64) {
      resultFiles.push({
        fileName: ukNormalFile,
        fieldSoundTag: `[sound:${ukNormalFile}]`,
        base64: ukNormalRes.audioBase64,
        buffer: ukNormalRes.audioBuffer,
        label: '🇬🇧 British Normal',
        voice: 'en-GB',
        speed: 1.0,
        durationSeconds: ukNormalRes.durationSeconds,
      });
      wordSoundTags.push(`[sound:${ukNormalFile}]`);
      returnData.wordAudioUkNormalBase64 = ukNormalRes.audioBase64;
      returnData.wordAudioUkNormalFileName = ukNormalFile;
    }
  }

  // 4. British Slow Word
  if (generateBritishSlow && cleanWordText) {
    const ukSlowFile = `${safeWord}_uk_slow.mp3`;
    const ukSlowRes = await synthesizeOnlineAudio(cleanWordText, 'en-GB', true);
    if (ukSlowRes.success && ukSlowRes.audioBuffer && ukSlowRes.audioBase64) {
      resultFiles.push({
        fileName: ukSlowFile,
        fieldSoundTag: `[sound:${ukSlowFile}]`,
        base64: ukSlowRes.audioBase64,
        buffer: ukSlowRes.audioBuffer,
        label: '🇬🇧 British Slow',
        voice: 'en-GB',
        speed: 0.75,
        durationSeconds: ukSlowRes.durationSeconds,
      });
      wordSoundTags.push(`[sound:${ukSlowFile}]`);
      returnData.wordAudioUkSlowBase64 = ukSlowRes.audioBase64;
      returnData.wordAudioUkSlowFileName = ukSlowFile;
    }
  }

  // 5. American Example Normal
  if (generateExampleUsNormal && cleanExampleText) {
    const exampleUsFile = `${safeWord}_example_us_normal.mp3`;
    const exampleUsRes = await synthesizeOnlineAudio(cleanExampleText, 'en-US', false);
    if (exampleUsRes.success && exampleUsRes.audioBuffer && exampleUsRes.audioBase64) {
      resultFiles.push({
        fileName: exampleUsFile,
        fieldSoundTag: `[sound:${exampleUsFile}]`,
        base64: exampleUsRes.audioBase64,
        buffer: exampleUsRes.audioBuffer,
        label: '🇺🇸 Example American Normal',
        voice: 'en-US',
        speed: 1.0,
        durationSeconds: exampleUsRes.durationSeconds,
      });
      exampleSoundTags.push(`[sound:${exampleUsFile}]`);
      returnData.exampleAudioUsNormalBase64 = exampleUsRes.audioBase64;
      returnData.exampleAudioUsNormalFileName = exampleUsFile;
    }
  }

  // 6. American Example Slow
  if (generateExampleUsSlow && cleanExampleText) {
    const exampleUsSlowFile = `${safeWord}_example_us_slow.mp3`;
    const exampleUsSlowRes = await synthesizeOnlineAudio(cleanExampleText, 'en-US', true);
    if (exampleUsSlowRes.success && exampleUsSlowRes.audioBuffer && exampleUsSlowRes.audioBase64) {
      resultFiles.push({
        fileName: exampleUsSlowFile,
        fieldSoundTag: `[sound:${exampleUsSlowFile}]`,
        base64: exampleUsSlowRes.audioBase64,
        buffer: exampleUsSlowRes.audioBuffer,
        label: '🇺🇸 Example American Slow',
        voice: 'en-US',
        speed: 0.75,
        durationSeconds: exampleUsSlowRes.durationSeconds,
      });
      exampleSoundTags.push(`[sound:${exampleUsSlowFile}]`);
      returnData.exampleAudioUsSlowBase64 = exampleUsSlowRes.audioBase64;
      returnData.exampleAudioUsSlowFileName = exampleUsSlowFile;
    }
  }

  // 7. British Example Normal
  if (generateExampleUkNormal && cleanExampleText) {
    const exampleUkFile = `${safeWord}_example_uk_normal.mp3`;
    const exampleUkRes = await synthesizeOnlineAudio(cleanExampleText, 'en-GB', false);
    if (exampleUkRes.success && exampleUkRes.audioBuffer && exampleUkRes.audioBase64) {
      resultFiles.push({
        fileName: exampleUkFile,
        fieldSoundTag: `[sound:${exampleUkFile}]`,
        base64: exampleUkRes.audioBase64,
        buffer: exampleUkRes.audioBuffer,
        label: '🇬🇧 Example British Normal',
        voice: 'en-GB',
        speed: 1.0,
        durationSeconds: exampleUkRes.durationSeconds,
      });
      exampleSoundTags.push(`[sound:${exampleUkFile}]`);
      returnData.exampleAudioUkNormalBase64 = exampleUkRes.audioBase64;
      returnData.exampleAudioUkNormalFileName = exampleUkFile;
    }
  }

  // 8. British Example Slow
  if (generateExampleUkSlow && cleanExampleText) {
    const exampleUkSlowFile = `${safeWord}_example_uk_slow.mp3`;
    const exampleUkSlowRes = await synthesizeOnlineAudio(cleanExampleText, 'en-GB', true);
    if (exampleUkSlowRes.success && exampleUkSlowRes.audioBuffer && exampleUkSlowRes.audioBase64) {
      resultFiles.push({
        fileName: exampleUkSlowFile,
        fieldSoundTag: `[sound:${exampleUkSlowFile}]`,
        base64: exampleUkSlowRes.audioBase64,
        buffer: exampleUkSlowRes.audioBuffer,
        label: '🇬🇧 Example British Slow',
        voice: 'en-GB',
        speed: 0.75,
        durationSeconds: exampleUkSlowRes.durationSeconds,
      });
      exampleSoundTags.push(`[sound:${exampleUkSlowFile}]`);
      returnData.exampleAudioUkSlowBase64 = exampleUkSlowRes.audioBase64;
      returnData.exampleAudioUkSlowFileName = exampleUkSlowFile;
    }
  }

  // 9. American Definition Normal
  if (generateDefinitionUsNormal && cleanDefinitionText) {
    const defUsFile = `${safeWord}_definition_us_normal.mp3`;
    const defUsRes = await synthesizeOnlineAudio(cleanDefinitionText, 'en-US', false);
    if (defUsRes.success && defUsRes.audioBuffer && defUsRes.audioBase64) {
      resultFiles.push({
        fileName: defUsFile,
        fieldSoundTag: `[sound:${defUsFile}]`,
        base64: defUsRes.audioBase64,
        buffer: defUsRes.audioBuffer,
        label: '🇺🇸 Definition American Normal',
        voice: 'en-US',
        speed: 1.0,
        durationSeconds: defUsRes.durationSeconds,
      });
      definitionSoundTags.push(`[sound:${defUsFile}]`);
      returnData.definitionAudioUsNormalBase64 = defUsRes.audioBase64;
      returnData.definitionAudioUsNormalFileName = defUsFile;
    }
  }

  // 10. American Definition Slow
  if (generateDefinitionUsSlow && cleanDefinitionText) {
    const defUsSlowFile = `${safeWord}_definition_us_slow.mp3`;
    const defUsSlowRes = await synthesizeOnlineAudio(cleanDefinitionText, 'en-US', true);
    if (defUsSlowRes.success && defUsSlowRes.audioBuffer && defUsSlowRes.audioBase64) {
      resultFiles.push({
        fileName: defUsSlowFile,
        fieldSoundTag: `[sound:${defUsSlowFile}]`,
        base64: defUsSlowRes.audioBase64,
        buffer: defUsSlowRes.audioBuffer,
        label: '🇺🇸 Definition American Slow',
        voice: 'en-US',
        speed: 0.75,
        durationSeconds: defUsSlowRes.durationSeconds,
      });
      definitionSoundTags.push(`[sound:${defUsSlowFile}]`);
      returnData.definitionAudioUsSlowBase64 = defUsSlowRes.audioBase64;
      returnData.definitionAudioUsSlowFileName = defUsSlowFile;
    }
  }

  // 11. British Definition Normal
  if (generateDefinitionUkNormal && cleanDefinitionText) {
    const defUkFile = `${safeWord}_definition_uk_normal.mp3`;
    const defUkRes = await synthesizeOnlineAudio(cleanDefinitionText, 'en-GB', false);
    if (defUkRes.success && defUkRes.audioBuffer && defUkRes.audioBase64) {
      resultFiles.push({
        fileName: defUkFile,
        fieldSoundTag: `[sound:${defUkFile}]`,
        base64: defUkRes.audioBase64,
        buffer: defUkRes.audioBuffer,
        label: '🇬🇧 Definition British Normal',
        voice: 'en-GB',
        speed: 1.0,
        durationSeconds: defUkRes.durationSeconds,
      });
      definitionSoundTags.push(`[sound:${defUkFile}]`);
      returnData.definitionAudioUkNormalBase64 = defUkRes.audioBase64;
      returnData.definitionAudioUkNormalFileName = defUkFile;
    }
  }

  // 12. British Definition Slow
  if (generateDefinitionUkSlow && cleanDefinitionText) {
    const defUkSlowFile = `${safeWord}_definition_uk_slow.mp3`;
    const defUkSlowRes = await synthesizeOnlineAudio(cleanDefinitionText, 'en-GB', true);
    if (defUkSlowRes.success && defUkSlowRes.audioBuffer && defUkSlowRes.audioBase64) {
      resultFiles.push({
        fileName: defUkSlowFile,
        fieldSoundTag: `[sound:${defUkSlowFile}]`,
        base64: defUkSlowRes.audioBase64,
        buffer: defUkSlowRes.audioBuffer,
        label: '🇬🇧 Definition British Slow',
        voice: 'en-GB',
        speed: 0.75,
        durationSeconds: defUkSlowRes.durationSeconds,
      });
      definitionSoundTags.push(`[sound:${defUkSlowFile}]`);
      returnData.definitionAudioUkSlowBase64 = defUkSlowRes.audioBase64;
      returnData.definitionAudioUkSlowFileName = defUkSlowFile;
    }
  }

  // Collect errors from individual variants if none succeeded
  const variantPairs: Array<[boolean, string, string]> = [
    [Boolean(generateWordSingle && cleanWordText && !returnData.wordAudioBase64), 'Word Single', cleanWordText],
    [Boolean(generateAmericanNormal && cleanWordText && !returnData.wordAudioUsNormalBase64), 'Word US Normal', cleanWordText],
    [Boolean(generateAmericanSlow && cleanWordText && !returnData.wordAudioUsSlowBase64), 'Word US Slow', cleanWordText],
    [Boolean(generateBritishNormal && cleanWordText && !returnData.wordAudioUkNormalBase64), 'Word UK Normal', cleanWordText],
    [Boolean(generateBritishSlow && cleanWordText && !returnData.wordAudioUkSlowBase64), 'Word UK Slow', cleanWordText],
    [Boolean(generateExampleUsNormal && cleanExampleText && !returnData.exampleAudioUsNormalBase64), 'Example US Normal', cleanExampleText],
    [Boolean(generateExampleUsSlow && cleanExampleText && !returnData.exampleAudioUsSlowBase64), 'Example US Slow', cleanExampleText],
    [Boolean(generateExampleUkNormal && cleanExampleText && !returnData.exampleAudioUkNormalBase64), 'Example UK Normal', cleanExampleText],
    [Boolean(generateExampleUkSlow && cleanExampleText && !returnData.exampleAudioUkSlowBase64), 'Example UK Slow', cleanExampleText],
    [Boolean(generateDefinitionUsNormal && cleanDefinitionText && !returnData.definitionAudioUsNormalBase64), 'Definition US Normal', cleanDefinitionText],
    [Boolean(generateDefinitionUsSlow && cleanDefinitionText && !returnData.definitionAudioUsSlowBase64), 'Definition US Slow', cleanDefinitionText],
    [Boolean(generateDefinitionUkNormal && cleanDefinitionText && !returnData.definitionAudioUkNormalBase64), 'Definition UK Normal', cleanDefinitionText],
    [Boolean(generateDefinitionUkSlow && cleanDefinitionText && !returnData.definitionAudioUkSlowBase64), 'Definition UK Slow', cleanDefinitionText],
  ];
  for (const [failed, label] of variantPairs) {
    if (failed) synthesisErrors.push(`${label} failed`);
  }

  const anyRequested =
    Boolean(generateWordSingle && cleanWordText) ||
    (Boolean(cleanWordText) && (generateAmericanNormal || generateAmericanSlow || generateBritishNormal || generateBritishSlow)) ||
    (Boolean(cleanExampleText) && (generateExampleUsNormal || generateExampleUsSlow || generateExampleUkNormal || generateExampleUkSlow)) ||
    (Boolean(cleanDefinitionText) && (generateDefinitionUsNormal || generateDefinitionUsSlow || generateDefinitionUkNormal || generateDefinitionUkSlow));

  returnData.success = !anyRequested || resultFiles.length > 0;
  if (!returnData.success) {
    returnData.error = synthesisErrors.length > 0
      ? `Online audio synthesis failed (${synthesisErrors.join(', ')})`
      : 'All requested online audio syntheses failed.';
  } else if (synthesisErrors.length > 0) {
    returnData.error = `Partial warning: ${synthesisErrors.join(', ')}`;
  }
  returnData.files = resultFiles;
  returnData.wordAudioField = wordSoundTags.join(' ');
  returnData.exampleAudioField = exampleSoundTags.join(' ');
  returnData.definitionAudioField = definitionSoundTags.join(' ');
  returnData.definitionAudioBase64 =
    returnData.definitionAudioUsNormalBase64 ||
    returnData.definitionAudioUkNormalBase64 ||
    returnData.definitionAudioUsSlowBase64 ||
    returnData.definitionAudioUkSlowBase64;
  returnData.definitionAudioFileName =
    returnData.definitionAudioUsNormalFileName ||
    returnData.definitionAudioUkNormalFileName ||
    returnData.definitionAudioUsSlowFileName ||
    returnData.definitionAudioUkSlowFileName;
  return returnData;
}

/**
 * Diagnostic test for Online TTS in Settings
 */
export async function runOnlineTtsDiagnostics(): Promise<OnlineTTSDiagnosticResult> {
  const testPhrase = 'The quick brown fox jumps over the lazy dog.';
  const steps: OnlineTTSDiagnosticStep[] = [];

  const checklist = {
    onlineConnected: false,
    americanVoiceWorking: false,
    britishVoiceWorking: false,
    normalSpeedWorking: false,
    slowSpeedWorking: false,
  };

  const testAudios: {
    usNormalBase64?: string;
    usSlowBase64?: string;
    ukNormalBase64?: string;
    ukSlowBase64?: string;
  } = {};

  // Step 1: Health check
  const health = await checkOnlineTtsHealth();
  if (!health.connected) {
    steps.push({
      step: 1,
      title: 'Connecting to Online TTS Service',
      status: 'error',
      message: `Online TTS is unreachable: ${health.error}`,
    });
    return {
      engine: 'online',
      ready: false,
      endpoint: 'Online High-Quality English TTS',
      steps,
      checklist,
      error: health.error,
    };
  }

  checklist.onlineConnected = true;
  steps.push({
    step: 1,
    title: 'Connecting to Online TTS Service',
    status: 'ok',
    message: 'Online English TTS service is active and responsive',
  });

  // Step 2: American Normal
  const usNormal = await synthesizeOnlineAudio(testPhrase, 'en-US', false);
  if (usNormal.success && usNormal.audioBase64) {
    checklist.americanVoiceWorking = true;
    checklist.normalSpeedWorking = true;
    testAudios.usNormalBase64 = usNormal.audioBase64;
    steps.push({
      step: 2,
      title: 'Testing American Voice (Normal)',
      status: 'ok',
      message: `✓ American English (en-US) working at normal speed (${usNormal.durationSeconds}s MP3)`,
    });
  }

  // Step 3: American Slow
  const usSlow = await synthesizeOnlineAudio(testPhrase, 'en-US', true);
  if (usSlow.success && usSlow.audioBase64) {
    checklist.slowSpeedWorking = true;
    testAudios.usSlowBase64 = usSlow.audioBase64;
    steps.push({
      step: 3,
      title: 'Testing American Voice (Slow)',
      status: 'ok',
      message: `✓ American English (en-US) slow pronunciation working (${usSlow.durationSeconds}s MP3)`,
    });
  }

  // Step 4: British Normal
  const ukNormal = await synthesizeOnlineAudio(testPhrase, 'en-GB', false);
  if (ukNormal.success && ukNormal.audioBase64) {
    checklist.britishVoiceWorking = true;
    testAudios.ukNormalBase64 = ukNormal.audioBase64;
    steps.push({
      step: 4,
      title: 'Testing British Voice (Normal)',
      status: 'ok',
      message: `✓ British English (en-GB) working at normal speed (${ukNormal.durationSeconds}s MP3)`,
    });
  }

  // Step 5: British Slow
  const ukSlow = await synthesizeOnlineAudio(testPhrase, 'en-GB', true);
  if (ukSlow.success && ukSlow.audioBase64) {
    testAudios.ukSlowBase64 = ukSlow.audioBase64;
    steps.push({
      step: 5,
      title: 'Testing British Voice (Slow)',
      status: 'ok',
      message: `✓ British English (en-GB) slow pronunciation working (${ukSlow.durationSeconds}s MP3)`,
    });
  }

  return {
    engine: 'online',
    ready: true,
    endpoint: 'Online High-Quality English TTS',
    steps,
    testAudios,
    testUsAudioBase64: testAudios.usNormalBase64,
    testUkAudioBase64: testAudios.ukNormalBase64,
    testSlowAudioBase64: testAudios.usSlowBase64,
    checklist,
  };
}
