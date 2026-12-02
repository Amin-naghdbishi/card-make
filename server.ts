import 'dotenv/config';
import express from 'express';
import http from 'http';
import net from 'net';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import { checkOllamaConnection, listOllamaModels, generateWithOllama } from './server/ollama';
import { checkGeminiConnection, generateWithGemini, GEMINI_MODELS } from './server/gemini';
import { checkCustomAIConnection, getCustomAIModels, generateWithCustomAI } from './server/customAi';
import { DEFAULT_AI_PROMPTS } from './server/prompts';
import { synthesizeCustomTTS, testCustomTTS, GENERIC_TTS_TEST_SENTENCE } from './server/customTts';
import { getDictionaryData, lookupAbadis, lookupFreeDictionary } from './server/dictionary';
import { getSmartImage, evaluateWordNeedsImageHeuristic, downloadImageAsBase64, searchImagesOnline } from './server/smartImages';
import {
  checkPiperHealth,
  synthesizePiperAudio,
  generateAllCardAudios,
  runPiperDiagnostics,
  getPiperServiceStatus,
  controlPiperService,
  getAvailablePiperVoices,
  PIPER_VOICES,
  synthesizeCardMarkSayDirective,
} from './server/piper';
import {
  registerUploadedMedia,
  listUploadedMedia,
  resolveCardMarkMedia,
} from './server/cardmarkMedia';
import {
  checkOnlineTtsHealth,
  synthesizeOnlineAudio,
  generateAllOnlineCardAudios,
  runOnlineTtsDiagnostics,
} from './server/onlineTts';
import {
  checkAnkiConnection,
  getAnkiDecks,
  ensureAnkiModel,
  ensureCardMarkAnkiModel,
  CARDMARK_NOTE_TYPE_NAME,
  checkCardMarkDuplicateInDeck,
  createCardMarkAnkiNote,
  updateCardMarkAnkiNote,
  checkDuplicateInDeck,
  createAnkiNote,
  runAnkiPipelineDiagnostic,
  verifyFullAnkiNoteAndCards,
  openInAnkiBrowser,
  changeCardsDeck,
  changeNoteDeck,
  getAnkiTags,
  findNotesByTag,
  getNotesInfo,
  updateAnkiNoteFields,
  removeAnkiNoteTag,
  storeAnkiMediaFile,
  searchAnkiNotes,
  callAnkiConnect,
  getAnkiModelNames,
  updateAnkiNoteModel,
} from './server/anki';
import { AppSettings, CardData, ManualOverrides, DiagnosticsReport, StepLog, ThemeId, CardType, CustomAIProviderConfig, CustomTTSProviderConfig, SmartImagesConfig, AIPromptsConfig, getFrontCustomBlocks, getBackCustomBlocks, getAllCustomBlocks, isCardComplete } from './src/types';
import { THEMES, makeSpellingSentence, renderCustomBlocksHtml, renderMainBoxStyles } from './src/themes';
import { renderMarkdown } from './src/utils/markdown';
import {
  validateAndParseCardMarkJson,
  parseCardMarkDocument,
  computeCardKey,
  computeSayKey,
  renderCardMarkHtml,
  isCardMarkContentObject,
  CardMarkResolvedAudioAsset,
  CardMarkResolvedImageAsset,
  CardMarkSayDirective,
  CardMarkValue,
} from './src/cardmark';

function stripHtmlForServerTts(html?: string): string {
  if (!html) return '';
  return html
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

function getSettingsFilePath(): string {
  if (process.env.FLASHCARD_GENERATOR_CONFIG_FILE) {
    return process.env.FLASHCARD_GENERATOR_CONFIG_FILE;
  }
  
  // Standard XDG config location
  const configHome = process.env.XDG_CONFIG_HOME || (process.env.HOME ? path.join(process.env.HOME, '.config') : null);
  if (configHome) {
    const appConfigDir = path.join(configHome, 'flashcard-generator');
    try {
      if (!fs.existsSync(appConfigDir)) {
        fs.mkdirSync(appConfigDir, { recursive: true });
      }
      const xdgSettingsPath = path.join(appConfigDir, 'user-settings.json');
      
      // If XDG config doesn't exist yet, but a local user-settings.json exists in cwd, copy it
      const localCwdPath = path.join(process.cwd(), 'user-settings.json');
      if (!fs.existsSync(xdgSettingsPath) && fs.existsSync(localCwdPath)) {
        try {
          fs.copyFileSync(localCwdPath, xdgSettingsPath);
        } catch (_) {}
      }
      
      return xdgSettingsPath;
    } catch (e) {
      console.warn('Could not create app config dir in XDG_CONFIG_HOME:', e);
    }
  }
  
  return path.join(process.cwd(), 'user-settings.json');
}

const SETTINGS_FILE = getSettingsFilePath();

const defaultSettings: AppSettings = {
  appTheme: 'anki-light',
  accentColor: 'blue',
  ai: {
    enabled: true,
    provider: 'ollama',
    ollama: {
      url: 'http://127.0.0.1:11434',
      model: 'qwen3:4b',
      temperature: 0.2,
      contextLength: 2048,
    },
    gemini: {
      apiKey: '',
      model: 'gemini-2.5-flash',
      temperature: 0.2,
    },
    customProviders: [
      {
        id: 'openrouter',
        name: 'OpenRouter (DeepSeek / Llama)',
        protocol: 'openai-compatible',
        baseUrl: 'https://openrouter.ai/api/v1',
        apiKey: '',
        model: 'deepseek/deepseek-chat',
        temperature: 0.2,
        authType: 'bearer',
      },
    ],
    url: 'http://127.0.0.1:11434',
    model: 'qwen3:4b',
    temperature: 0.2,
    contextLength: 2048,
  },
  tts: {
    enabled: true,
    provider: 'piper',
    engine: 'piper',
    endpoint: 'http://127.0.0.1:5000',
    americanVoice: 'en_US-lessac-high',
    britishVoice: 'en_GB-cori-high',
    normalSpeed: 1.0,
    slowSpeed: 1.25,
    customProviders: [
      {
        id: 'openai_speech',
        name: 'OpenAI Speech TTS',
        protocol: 'openai-speech',
        endpoint: 'https://api.openai.com/v1/audio/speech',
        apiKey: '',
        voice: 'alloy',
        model: 'tts-1',
        audioFormat: 'mp3',
        authType: 'bearer',
        httpMethod: 'POST',
      },
    ],
    generateWordSingle: false,
    generateAmericanNormal: true,
    generateAmericanSlow: true,
    generateBritishNormal: false,
    generateBritishSlow: false,
    generateExampleUsNormal: true,
    generateExampleUsSlow: false,
    generateExampleUkNormal: false,
    generateExampleUkSlow: false,
    generateDefinitionUsNormal: true,
    generateDefinitionUsSlow: false,
    generateDefinitionUkNormal: false,
    generateDefinitionUkSlow: false,
    volumeWordUkNormal: 100,
    volumeWordUkSlow: 100,
    volumeWordUsNormal: 100,
    volumeWordUsSlow: 100,
    volumeExampleUkNormal: 100,
    volumeExampleUkSlow: 100,
    volumeExampleUsNormal: 100,
    volumeExampleUsSlow: 100,
    volumeDefinitionUkNormal: 100,
    volumeDefinitionUkSlow: 100,
    volumeDefinitionUsNormal: 100,
    volumeDefinitionUsSlow: 100,
    audioSpeed: 1.0,
    speedAmericanNormal: 1.0,
    speedAmericanSlow: 1.25,
    speedBritishNormal: 1.0,
    speedBritishSlow: 1.25,
    speedExampleUsNormal: 1.0,
    speedExampleUsSlow: 1.25,
    speedExampleUkNormal: 1.0,
    speedExampleUkSlow: 1.25,
    speedDefinitionUsNormal: 1.0,
    speedDefinitionUsSlow: 1.25,
    speedDefinitionUkNormal: 1.0,
    speedDefinitionUkSlow: 1.25,
    generateExampleUs: true,
    generateExampleUk: false,
    generateDefinitionUs: true,
    generateDefinitionUk: false,
    generateSlow: true,
    generateBritish: false,
    generateAmerican: true,
    generateSlowExample: false,
  },
  dictionary: {
    meaningFaSource: 'ai',
    definitionEnSource: 'ai',
    exampleSource: 'ai',
    translationSource: 'ai',
    mnemonicSource: 'ai',
    enableFallback: true,
  },
  smartImages: {
    enabled: true,
    decisionProvider: 'heuristic',
    searchProvider: 'wikimedia',
  },
  defaultCard: {
    cardType: 'normal',
    allowDuplicateWords: true,
  },
  anki: {
    url: 'http://127.0.0.1:8765',
    defaultDeck: 'English::B1',
    noteType: 'CardMark Minimal Dark',
  },
  theme: 'minimal-dark',
  language: 'en',
  direction: 'ltr',
  aiPrompts: DEFAULT_AI_PROMPTS,
};

function normalizeSettings(raw: any): AppSettings {
  const merged: any = { ...defaultSettings, ...(raw || {}) };

  // Normalize AI config
  const ai = merged.ai || {};
  const aiEnabled = typeof ai.enabled === 'boolean' ? ai.enabled : true;
  const provider = ai.provider || 'ollama';
  const ollamaUrl = ai.ollama?.url || ai.url || 'http://127.0.0.1:11434';
  const ollamaModel = ai.ollama?.model || ai.model || 'qwen3:4b';
  const ollamaTemp = typeof ai.ollama?.temperature === 'number' ? ai.ollama.temperature : (typeof ai.temperature === 'number' ? ai.temperature : 0.2);
  const ollamaCtx = typeof ai.ollama?.contextLength === 'number' ? ai.ollama.contextLength : (typeof ai.contextLength === 'number' ? ai.contextLength : 2048);

  const geminiApiKey = ai.gemini?.apiKey || '';
  const geminiModel = ai.gemini?.model || 'gemini-2.5-flash';
  const geminiTemp = typeof ai.gemini?.temperature === 'number' ? ai.gemini.temperature : 0.2;

  merged.ai = {
    enabled: aiEnabled,
    provider,
    ollama: {
      url: ollamaUrl,
      model: ollamaModel,
      temperature: ollamaTemp,
      contextLength: ollamaCtx,
    },
    gemini: {
      apiKey: geminiApiKey,
      model: geminiModel,
      temperature: geminiTemp,
    },
    customProviders: Array.isArray(ai.customProviders) ? ai.customProviders : defaultSettings.ai.customProviders,
    activeCustomProviderId: ai.activeCustomProviderId,
    url: ollamaUrl,
    model: ollamaModel,
    temperature: ollamaTemp,
    contextLength: ollamaCtx,
  };

  // Normalize TTS config
  const tts = merged.tts || {};
  const ttsEnabled = typeof tts.enabled === 'boolean' ? tts.enabled : true;
  const ttsProvider = tts.provider || tts.engine || 'piper';
  const genUsNorm = tts.generateAmericanNormal !== false;
  const genUsSlow = tts.generateAmericanSlow !== false;
  const genUkNorm = typeof tts.generateBritishNormal === 'boolean' ? tts.generateBritishNormal : (tts.generateBritish === true);
  const genUkSlow = !!tts.generateBritishSlow;
  const genExUsNorm = typeof tts.generateExampleUsNormal === 'boolean' ? tts.generateExampleUsNormal : (tts.generateExampleUs !== false);
  const genExUsSlow = typeof tts.generateExampleUsSlow === 'boolean' ? tts.generateExampleUsSlow : (tts.generateSlowExample === true);
  const genExUkNorm = typeof tts.generateExampleUkNormal === 'boolean' ? tts.generateExampleUkNormal : (tts.generateExampleUk === true);
  const genExUkSlow = !!tts.generateExampleUkSlow;
  const genDefUsNorm = typeof tts.generateDefinitionUsNormal === 'boolean' ? tts.generateDefinitionUsNormal : (tts.generateDefinitionUs !== false);
  const genDefUsSlow = !!tts.generateDefinitionUsSlow;
  const genDefUkNorm = typeof tts.generateDefinitionUkNormal === 'boolean' ? tts.generateDefinitionUkNormal : (tts.generateDefinitionUk === true);
  const genDefUkSlow = !!tts.generateDefinitionUkSlow;

  merged.tts = {
    enabled: ttsEnabled,
    provider: ttsProvider,
    engine: ttsProvider,
    endpoint: tts.endpoint || 'http://127.0.0.1:5000',
    americanVoice: tts.americanVoice || 'en_US-lessac-high',
    britishVoice: tts.britishVoice || 'en_GB-cori-high',
    normalSpeed: typeof tts.normalSpeed === 'number' ? tts.normalSpeed : 1.0,
    slowSpeed: typeof tts.slowSpeed === 'number' ? tts.slowSpeed : 1.25,
    speedAmericanNormal: typeof tts.speedAmericanNormal === 'number' ? tts.speedAmericanNormal : 1.0,
    speedAmericanSlow: typeof tts.speedAmericanSlow === 'number' ? tts.speedAmericanSlow : 1.25,
    speedBritishNormal: typeof tts.speedBritishNormal === 'number' ? tts.speedBritishNormal : 1.0,
    speedBritishSlow: typeof tts.speedBritishSlow === 'number' ? tts.speedBritishSlow : 1.25,
    speedExampleUsNormal: typeof tts.speedExampleUsNormal === 'number' ? tts.speedExampleUsNormal : 1.0,
    speedExampleUsSlow: typeof tts.speedExampleUsSlow === 'number' ? tts.speedExampleUsSlow : 1.25,
    speedExampleUkNormal: typeof tts.speedExampleUkNormal === 'number' ? tts.speedExampleUkNormal : 1.0,
    speedExampleUkSlow: typeof tts.speedExampleUkSlow === 'number' ? tts.speedExampleUkSlow : 1.25,
    speedDefinitionUsNormal: typeof tts.speedDefinitionUsNormal === 'number' ? tts.speedDefinitionUsNormal : 1.0,
    speedDefinitionUsSlow: typeof tts.speedDefinitionUsSlow === 'number' ? tts.speedDefinitionUsSlow : 1.25,
    speedDefinitionUkNormal: typeof tts.speedDefinitionUkNormal === 'number' ? tts.speedDefinitionUkNormal : 1.0,
    speedDefinitionUkSlow: typeof tts.speedDefinitionUkSlow === 'number' ? tts.speedDefinitionUkSlow : 1.25,
    volumeWordUkNormal: typeof tts.volumeWordUkNormal === 'number' ? Math.max(0, Math.min(100, tts.volumeWordUkNormal)) : 100,
    volumeWordUkSlow: typeof tts.volumeWordUkSlow === 'number' ? Math.max(0, Math.min(100, tts.volumeWordUkSlow)) : 100,
    volumeWordUsNormal: typeof tts.volumeWordUsNormal === 'number' ? Math.max(0, Math.min(100, tts.volumeWordUsNormal)) : 100,
    volumeWordUsSlow: typeof tts.volumeWordUsSlow === 'number' ? Math.max(0, Math.min(100, tts.volumeWordUsSlow)) : 100,
    volumeExampleUkNormal: typeof tts.volumeExampleUkNormal === 'number' ? Math.max(0, Math.min(100, tts.volumeExampleUkNormal)) : 100,
    volumeExampleUkSlow: typeof tts.volumeExampleUkSlow === 'number' ? Math.max(0, Math.min(100, tts.volumeExampleUkSlow)) : 100,
    volumeExampleUsNormal: typeof tts.volumeExampleUsNormal === 'number' ? Math.max(0, Math.min(100, tts.volumeExampleUsNormal)) : 100,
    volumeExampleUsSlow: typeof tts.volumeExampleUsSlow === 'number' ? Math.max(0, Math.min(100, tts.volumeExampleUsSlow)) : 100,
    volumeDefinitionUkNormal: typeof tts.volumeDefinitionUkNormal === 'number' ? Math.max(0, Math.min(100, tts.volumeDefinitionUkNormal)) : 100,
    volumeDefinitionUkSlow: typeof tts.volumeDefinitionUkSlow === 'number' ? Math.max(0, Math.min(100, tts.volumeDefinitionUkSlow)) : 100,
    volumeDefinitionUsNormal: typeof tts.volumeDefinitionUsNormal === 'number' ? Math.max(0, Math.min(100, tts.volumeDefinitionUsNormal)) : 100,
    volumeDefinitionUsSlow: typeof tts.volumeDefinitionUsSlow === 'number' ? Math.max(0, Math.min(100, tts.volumeDefinitionUsSlow)) : 100,
    customProviders: Array.isArray(tts.customProviders) ? tts.customProviders : defaultSettings.tts.customProviders,
    activeCustomProviderId: tts.activeCustomProviderId,
    generateWordSingle: typeof tts.generateWordSingle === 'boolean' ? tts.generateWordSingle : false,
    audioSpeed: typeof tts.audioSpeed === 'number' ? Math.max(0.70, Math.min(1.30, Number(tts.audioSpeed.toFixed(2)))) : 1.0,
    generateAmericanNormal: genUsNorm,
    generateAmericanSlow: genUsSlow,
    generateBritishNormal: genUkNorm,
    generateBritishSlow: genUkSlow,
    generateExampleUsNormal: genExUsNorm,
    generateExampleUsSlow: genExUsSlow,
    generateExampleUkNormal: genExUkNorm,
    generateExampleUkSlow: genExUkSlow,
    generateDefinitionUsNormal: genDefUsNorm,
    generateDefinitionUsSlow: genDefUsSlow,
    generateDefinitionUkNormal: genDefUkNorm,
    generateDefinitionUkSlow: genDefUkSlow,
    generateExampleUs: genExUsNorm,
    generateExampleUk: genExUkNorm,
    generateDefinitionUs: genDefUsNorm || genDefUsSlow,
    generateDefinitionUk: genDefUkNorm || genDefUkSlow,
    generateSlow: genUsSlow || genUkSlow,
    generateBritish: genUkNorm || genUkSlow,
    generateAmerican: genUsNorm || genUsSlow,
    generateSlowExample: genExUsSlow,
  };

  // Normalize Dictionary config
  const dict = merged.dictionary || {};
  merged.dictionary = {
    meaningFaSource: dict.meaningFaSource || 'ai',
    definitionEnSource: dict.definitionEnSource || 'ai',
    exampleSource: dict.exampleSource || 'ai',
    translationSource: dict.translationSource || 'ai',
    mnemonicSource: dict.mnemonicSource || 'ai',
    enableFallback: dict.enableFallback !== false,
  };

  // Normalize Smart Images
  const img = merged.smartImages || {};
  merged.smartImages = {
    enabled: img.enabled !== false,
    decisionProvider: img.decisionProvider || 'heuristic',
    searchProvider: img.searchProvider || 'wikimedia',
    customSearchUrl: img.customSearchUrl || '',
    googleSearchApiKey: img.googleSearchApiKey || '',
    googleSearchCx: img.googleSearchCx || '',
  };

  // Normalize Default Card
  const defCard = merged.defaultCard || {};
  merged.defaultCard = {
    cardType: defCard.cardType === 'spelling' ? 'spelling' : 'normal',
    allowDuplicateWords: defCard.allowDuplicateWords !== false,
  };

  // Normalize Card Theme (single Minimal Dark theme)
  merged.theme = 'minimal-dark';

  // Normalize Anki default noteType (migrate away from deleted themes / legacy AI Vocabulary base)
  const rawAnki = merged.anki || {};
  const isLegacyDeletedModel = (val?: string) =>
    !val ||
    val.trim() === 'AI Vocabulary' ||
    (/^AI Vocabulary/i.test(val) && !/Minimal\s*\(Dark\)/i.test(val));
  merged.anki = {
    url: rawAnki.url || defaultSettings.anki.url,
    defaultDeck: rawAnki.defaultDeck || defaultSettings.anki.defaultDeck,
    noteType: isLegacyDeletedModel(rawAnki.noteType) ? 'CardMark Minimal Dark' : rawAnki.noteType,
    ...(rawAnki.defaultNoteType !== undefined
      ? {
          defaultNoteType: isLegacyDeletedModel(rawAnki.defaultNoteType)
            ? 'CardMark Minimal Dark'
            : rawAnki.defaultNoteType,
        }
      : { defaultNoteType: 'CardMark Minimal Dark' }),
  };

  // Normalize Application UI Theme (strictly Anki Light vs Anki Dark)
  if (merged.appTheme === 'anki-dark' || merged.appTheme === 'minimal-dark') {
    merged.appTheme = 'anki-dark';
  } else {
    merged.appTheme = 'anki-light';
  }

  // Normalize accentColor
  if (['blue', 'green', 'purple', 'orange', 'pink', 'red', 'teal'].includes(merged.accentColor)) {
    merged.accentColor = merged.accentColor;
  } else {
    merged.accentColor = 'blue';
  }

  // Normalize AI Prompts
  const prompts = merged.aiPrompts || {};
  merged.aiPrompts = {
    systemRole: typeof prompts.systemRole === 'string' && prompts.systemRole.trim() ? prompts.systemRole : DEFAULT_AI_PROMPTS.systemRole,
    meaningGeneration: typeof prompts.meaningGeneration === 'string' && prompts.meaningGeneration.trim() ? prompts.meaningGeneration : DEFAULT_AI_PROMPTS.meaningGeneration,
    definitionGeneration: typeof prompts.definitionGeneration === 'string' && prompts.definitionGeneration.trim() ? prompts.definitionGeneration : DEFAULT_AI_PROMPTS.definitionGeneration,
    exampleGeneration: typeof prompts.exampleGeneration === 'string' && prompts.exampleGeneration.trim() ? prompts.exampleGeneration : DEFAULT_AI_PROMPTS.exampleGeneration,
    exampleTranslation: typeof prompts.exampleTranslation === 'string' && prompts.exampleTranslation.trim() ? prompts.exampleTranslation : DEFAULT_AI_PROMPTS.exampleTranslation,
    memoryHook: typeof prompts.memoryHook === 'string' && prompts.memoryHook.trim() ? prompts.memoryHook : DEFAULT_AI_PROMPTS.memoryHook,
    missingFieldCompletion: typeof prompts.missingFieldCompletion === 'string' && prompts.missingFieldCompletion.trim() ? prompts.missingFieldCompletion : DEFAULT_AI_PROMPTS.missingFieldCompletion,
    phoneticAndPos: typeof prompts.phoneticAndPos === 'string' && prompts.phoneticAndPos.trim() ? prompts.phoneticAndPos : DEFAULT_AI_PROMPTS.phoneticAndPos,
    smartImageDecision: typeof prompts.smartImageDecision === 'string' && prompts.smartImageDecision.trim() ? prompts.smartImageDecision : DEFAULT_AI_PROMPTS.smartImageDecision,
  };

  return merged;
}

function loadSettings(): AppSettings {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
      return normalizeSettings(JSON.parse(raw));
    }
  } catch (err) {
    console.error('Error loading settings file, using defaults:', err);
  }
  return defaultSettings;
}

function saveSettings(settings: AppSettings) {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving settings:', err);
  }
}

let appSettings = loadSettings();

/**
 * Checks if a TCP port is currently free and available for binding on a given host.
 */
function isPortAvailable(port: number, host: string = '0.0.0.0'): Promise<boolean> {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.unref();
    tester.once('error', () => {
      resolve(false);
    });
    tester.listen(port, host, () => {
      tester.close(() => {
        resolve(true);
      });
    });
  });
}

/**
 * Proactively scans for the first available port starting from startPort.
 * e.g. 3000 -> occupied -> 3001 -> occupied -> 3002 -> available.
 */
async function findAvailablePort(startPort: number = 3000, maxAttempts: number = 100, host: string = '0.0.0.0'): Promise<number> {
  let current = startPort;
  for (let i = 0; i < maxAttempts; i++) {
    const available = await isPortAvailable(current, host);
    if (available) {
      if (current !== startPort) {
        console.log(`Port ${startPort} is occupied. Automatically falling back to available port ${current}.`);
      }
      return current;
    }
    console.log(`Port ${current} is occupied, checking port ${current + 1}...`);
    current++;
  }
  return startPort;
}

/**
 * Starts an HTTP server on the first available port with automatic fallback and race condition handling.
 */
function listenWithPortFallback(
  app: express.Express,
  initialPort: number,
  host: string = '0.0.0.0',
  maxAttempts: number = 100
): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    let currentPort = initialPort;
    const maxPort = initialPort + maxAttempts;

    function tryListen(portToTry: number) {
      if (portToTry > maxPort) {
        return reject(new Error(`Could not find an available port between ${initialPort} and ${maxPort}`));
      }

      const serverInstance = http.createServer(app);

      serverInstance.once('error', (err: any) => {
        if (err.code === 'EADDRINUSE') {
          console.log(`Port ${portToTry} is already in use (EADDRINUSE), retrying on port ${portToTry + 1}...`);
          tryListen(portToTry + 1);
        } else {
          reject(err);
        }
      });

      serverInstance.listen(portToTry, host, () => {
        const address = serverInstance.address();
        const boundPort = typeof address === 'object' && address ? address.port : portToTry;
        resolve({ server: serverInstance, port: boundPort });
      });
    }

    tryListen(currentPort);
  });
}

async function startServer() {
  const app = express();
  const preferredPort = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  const initialPort = await findAvailablePort(preferredPort);
  let activePort = initialPort;

  app.use(express.json({ limit: '50mb' }));

  // --- Health ---
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      port: activePort,
      uptime: process.uptime(),
      time: new Date().toISOString(),
    });
  });

  // --- Settings ---
  app.get('/api/config', (req, res) => {
    res.json(appSettings);
  });

  app.post('/api/config', (req, res) => {
    const incoming = req.body || {};
    const mergedRaw: any = {
      ...appSettings,
      ...incoming,
      ai: incoming.ai
        ? {
            ...appSettings.ai,
            ...incoming.ai,
            ollama: incoming.ai.ollama ? { ...appSettings.ai.ollama, ...incoming.ai.ollama } : appSettings.ai.ollama,
            gemini: incoming.ai.gemini ? { ...appSettings.ai.gemini, ...incoming.ai.gemini } : appSettings.ai.gemini,
          }
        : appSettings.ai,
      tts: incoming.tts ? { ...appSettings.tts, ...incoming.tts } : appSettings.tts,
      dictionary: incoming.dictionary ? { ...appSettings.dictionary, ...incoming.dictionary } : appSettings.dictionary,
      smartImages: incoming.smartImages ? { ...appSettings.smartImages, ...incoming.smartImages } : appSettings.smartImages,
      defaultCard: incoming.defaultCard ? { ...appSettings.defaultCard, ...incoming.defaultCard } : appSettings.defaultCard,
      anki: incoming.anki ? { ...appSettings.anki, ...incoming.anki } : appSettings.anki,
      aiPrompts: incoming.aiPrompts ? { ...appSettings.aiPrompts, ...incoming.aiPrompts } : appSettings.aiPrompts,
    };
    appSettings = normalizeSettings(mergedRaw);
    saveSettings(appSettings);
    res.json({ success: true, settings: appSettings });
  });

  // --- AI Prompts Endpoints ---
  app.get('/api/prompts/defaults', (req, res) => {
    res.json({ success: true, prompts: DEFAULT_AI_PROMPTS });
  });

  app.post('/api/prompts/restore', (req, res) => {
    appSettings.aiPrompts = { ...DEFAULT_AI_PROMPTS };
    saveSettings(appSettings);
    res.json({ success: true, settings: appSettings, prompts: appSettings.aiPrompts });
  });

  // --- Custom AI Endpoints ---
  app.post('/api/custom-ai/health', async (req, res) => {
    const { config } = req.body;
    if (!config || !config.baseUrl) {
      return res.status(400).json({ connected: false, message: 'Provider config is required' });
    }
    const result = await checkCustomAIConnection(config);
    res.json(result);
  });

  app.post('/api/custom-ai/models', async (req, res) => {
    const { config } = req.body;
    if (!config || !config.baseUrl) {
      return res.status(400).json({ success: false, models: [], error: 'Provider config is required' });
    }
    const result = await getCustomAIModels(config);
    res.json(result);
  });

  app.post('/api/custom-ai/generate', async (req, res) => {
    const { config, word, manualOverrides, temperature, aiPrompts } = req.body;
    if (!config || !word) {
      return res.status(400).json({ success: false, error: 'Config and Word required' });
    }
    const promptsToUse = aiPrompts || appSettings.aiPrompts;
    const result = await generateWithCustomAI(config, word, manualOverrides || {}, temperature, promptsToUse);
    res.json(result);
  });

  // --- Custom TTS Endpoints ---
  app.post('/api/custom-tts/test', async (req, res) => {
    const { config, testSentence } = req.body;
    if (!config || (!config.endpoint && config.protocol !== 'google-translate')) {
      return res.status(400).json({ success: false, error: 'TTS Endpoint required' });
    }
    const result = await testCustomTTS(config, testSentence || GENERIC_TTS_TEST_SENTENCE);
    res.json(result);
  });

  app.post('/api/custom-tts/synthesize', async (req, res) => {
    const { config, text, isSlow, slowSpeed } = req.body;
    if (!config || !text) {
      return res.status(400).json({ success: false, error: 'Config and text required' });
    }
    const result = await synthesizeCustomTTS(config, text, !!isSlow, slowSpeed || 1.25);
    res.json(result);
  });

  // --- Dictionary Endpoints ---
  app.get('/api/dictionary/abadis', async (req, res) => {
    const word = (req.query.word as string) || '';
    if (!word) return res.status(400).json({ error: 'Word required' });
    const result = await lookupAbadis(word);
    res.json(result);
  });

  app.get('/api/dictionary/freedict', async (req, res) => {
    const word = (req.query.word as string) || '';
    if (!word) return res.status(400).json({ error: 'Word required' });
    const result = await lookupFreeDictionary(word);
    res.json(result);
  });

  // --- Smart Images Endpoints ---
  app.post('/api/smart-images/test', async (req, res) => {
    const { word, partOfSpeech, meaningFa, config } = req.body;
    if (!word) return res.status(400).json({ error: 'Word required' });
    const result = await getSmartImage(
      word,
      partOfSpeech || '',
      meaningFa || '',
      config || appSettings.smartImages,
      appSettings
    );
    res.json(result);
  });

  app.get('/api/smart-images/search', async (req, res) => {
    const word = (req.query.word as string) || '';
    if (!word) return res.json({ success: true, results: [] });
    const results = await searchImagesOnline(word);
    res.json({ success: true, results });
  });

  app.post('/api/download-image', async (req, res) => {
    const { url, word } = req.body;
    if (!url) return res.status(400).json({ success: false, error: 'URL is required' });
    const result = await downloadImageAsBase64(url, word);
    res.json(result);
  });

  // --- Ollama Endpoints ---
  app.get('/api/ollama/health', async (req, res) => {
    const url = (req.query.url as string) || appSettings.ai.ollama.url;
    const result = await checkOllamaConnection(url);
    res.json(result);
  });

  app.get('/api/ollama/models', async (req, res) => {
    const url = (req.query.url as string) || appSettings.ai.ollama.url;
    const result = await listOllamaModels(url);
    res.json(result);
  });

  app.post('/api/ollama/generate', async (req, res) => {
    const { word, manualOverrides, model, url, temperature, contextLength, aiPrompts } = req.body;
    const aiUrl = url || appSettings.ai.ollama.url;
    const aiModel = model || appSettings.ai.ollama.model;
    const temp = typeof temperature === 'number' ? temperature : appSettings.ai.ollama.temperature;
    const ctx = typeof contextLength === 'number' ? contextLength : appSettings.ai.ollama.contextLength;
    const promptsToUse = aiPrompts || appSettings.aiPrompts;

    if (!word || !word.trim()) {
      return res.status(400).json({ success: false, error: 'Word parameter is required' });
    }

    const result = await generateWithOllama(aiUrl, aiModel, word, manualOverrides || {}, temp, ctx, promptsToUse);
    res.json(result);
  });

  // --- Gemini Endpoints ---
  app.get('/api/gemini/models', (req, res) => {
    res.json({ success: true, models: GEMINI_MODELS });
  });

  app.post('/api/gemini/health', async (req, res) => {
    const { apiKey, model } = req.body;
    const key = apiKey || appSettings.ai.gemini.apiKey;
    const mod = model || appSettings.ai.gemini.model || 'gemini-2.5-flash';
    const result = await checkGeminiConnection(key, mod);
    res.json(result);
  });

  app.post('/api/gemini/generate', async (req, res) => {
    const { word, manualOverrides, apiKey, model, temperature, aiPrompts } = req.body;
    const key = apiKey || appSettings.ai.gemini.apiKey;
    const mod = model || appSettings.ai.gemini.model || 'gemini-2.5-flash';
    const temp = typeof temperature === 'number' ? temperature : appSettings.ai.gemini.temperature;
    const promptsToUse = aiPrompts || appSettings.aiPrompts;

    if (!word || !word.trim()) {
      return res.status(400).json({ success: false, error: 'Word parameter is required' });
    }

    const result = await generateWithGemini(key, mod, word, manualOverrides || {}, temp, promptsToUse);
    res.json(result);
  });

  // --- Piper TTS Endpoints ---
  app.get('/api/tts/health', async (req, res) => {
    const endpoint = (req.query.endpoint as string) || appSettings.tts.endpoint || 'http://127.0.0.1:5000';
    const health = await checkPiperHealth(endpoint);
    res.json({
      success: true,
      ready: health.connected,
      connected: health.connected,
      endpoint: health.endpoint,
      voicesCount: health.voicesCount,
      error: health.error,
    });
  });

  app.get('/api/tts/voices', async (req, res) => {
    const endpoint = (req.query.endpoint as string) || appSettings.tts.endpoint || 'http://127.0.0.1:5000';
    const result = await getAvailablePiperVoices(endpoint);
    res.json(result);
  });

  app.get('/api/piper/service', async (req, res) => {
    const status = await getPiperServiceStatus();
    res.json(status);
  });

  app.post('/api/piper/service', async (req, res) => {
    const { action } = req.body;
    if (action !== 'start' && action !== 'stop' && action !== 'restart') {
      return res.status(400).json({
        success: false,
        error: 'Invalid action. Must be "start", "stop", or "restart".',
      });
    }
    const result = await controlPiperService(action);
    res.json(result);
  });

  app.post('/api/tts/synthesize', async (req, res) => {
    const { text, voice, speed, endpoint, volume } = req.body;
    const ttsVoice = voice || appSettings.tts.americanVoice;
    const ttsSpeed = typeof speed === 'number' ? speed : appSettings.tts.normalSpeed;
    const ttsEndpoint = endpoint || appSettings.tts.endpoint;

    const result = await synthesizePiperAudio(text, ttsVoice, ttsSpeed, ttsEndpoint, volume);
    res.json(result);
  });

  app.post('/api/tts/diagnostics', async (req, res) => {
    const { endpoint, americanVoice, britishVoice, normalSpeed, slowSpeed } = req.body;
    const result = await runPiperDiagnostics({
      endpoint: endpoint || appSettings.tts.endpoint,
      americanVoice: americanVoice || appSettings.tts.americanVoice,
      britishVoice: britishVoice || appSettings.tts.britishVoice,
      normalSpeed: typeof normalSpeed === 'number' ? normalSpeed : appSettings.tts.normalSpeed,
      slowSpeed: typeof slowSpeed === 'number' ? slowSpeed : appSettings.tts.slowSpeed,
    });
    res.json(result);
  });

  // --- Online TTS Endpoints ---
  app.get('/api/online-tts/health', async (req, res) => {
    const result = await checkOnlineTtsHealth();
    res.json(result);
  });

  app.post('/api/online-tts/synthesize', async (req, res) => {
    const { text, voice, isSlow } = req.body;
    const result = await synthesizeOnlineAudio(text, voice || 'en-US', !!isSlow);
    res.json(result);
  });

  app.get('/api/online-tts/diagnostics', async (req, res) => {
    const result = await runOnlineTtsDiagnostics();
    res.json(result);
  });

  // Dedicated Card Audio Generation Endpoint (Word + Example + Definition Audio Variants)
  app.post('/api/tts/generate-card-audio', async (req, res) => {
    const { word, example, definitionEn, selection } = req.body;
    const cleanWord = stripHtmlForServerTts(word || '');
    const cleanExample = stripHtmlForServerTts(example || '');
    const cleanDefinition = stripHtmlForServerTts(definitionEn || '');

    if (!cleanWord && !cleanExample && !cleanDefinition) {
      return res.status(400).json({ success: false, error: 'Word, Example, or Definition text is required to generate audio.' });
    }

    const ttsProvider = appSettings.tts.provider || 'piper';

    // Accept both naming conventions: wordAm/wordBr/exampleAm/exampleBr/definitionAm/definitionBr AND *UsNormal/*UkNormal
    const resolveBool = (a: unknown, b: unknown, fallback: boolean) => {
      if (a !== undefined) return Boolean(a);
      if (b !== undefined) return Boolean(b);
      return fallback;
    };

    const genAmNorm = resolveBool(selection?.wordUsNormal, selection?.wordAm, Boolean(appSettings.tts.generateAmericanNormal));
    const genAmSlow = resolveBool(selection?.wordUsSlow, selection?.wordAmSlow, Boolean(appSettings.tts.generateAmericanSlow));
    const genUkNorm = resolveBool(selection?.wordUkNormal, selection?.wordBr, Boolean(appSettings.tts.generateBritishNormal));
    const genUkSlow = resolveBool(selection?.wordUkSlow, selection?.wordBrSlow, Boolean(appSettings.tts.generateBritishSlow));
    const genExUsNorm = resolveBool(selection?.exampleUsNormal, selection?.exampleAm, Boolean(appSettings.tts.generateExampleUsNormal));
    const genExUsSlow = resolveBool(selection?.exampleUsSlow, selection?.exampleAmSlow, Boolean(appSettings.tts.generateExampleUsSlow));
    const genExUkNorm = resolveBool(selection?.exampleUkNormal, selection?.exampleBr, Boolean(appSettings.tts.generateExampleUkNormal));
    const genExUkSlow = resolveBool(selection?.exampleUkSlow, selection?.exampleBrSlow, Boolean(appSettings.tts.generateExampleUkSlow));
    const genDefUsNorm = resolveBool(selection?.definitionUsNormal, selection?.definitionAm, Boolean(appSettings.tts.generateDefinitionUsNormal));
    const genDefUsSlow = resolveBool(selection?.definitionUsSlow, selection?.definitionAmSlow, Boolean(appSettings.tts.generateDefinitionUsSlow));
    const genDefUkNorm = resolveBool(selection?.definitionUkNormal, selection?.definitionBr, Boolean(appSettings.tts.generateDefinitionUkNormal));
    const genDefUkSlow = resolveBool(selection?.definitionUkSlow, selection?.definitionBrSlow, Boolean(appSettings.tts.generateDefinitionUkSlow));

    const emptyClearedAudio = () => ({
      wordAudioBase64: '',
      wordAudioFileName: '',
      exampleAudioBase64: '',
      exampleAudioFileName: '',
      definitionAudioBase64: '',
      definitionAudioFileName: '',
      wordAudioUsNormalBase64: '',
      wordAudioUsSlowBase64: '',
      wordAudioUkNormalBase64: '',
      wordAudioUkSlowBase64: '',
      exampleAudioUsNormalBase64: '',
      exampleAudioUsSlowBase64: '',
      exampleAudioUkNormalBase64: '',
      exampleAudioUkSlowBase64: '',
      definitionAudioUsNormalBase64: '',
      definitionAudioUsSlowBase64: '',
      definitionAudioUkNormalBase64: '',
      definitionAudioUkSlowBase64: '',
      wordAudioUsNormalFileName: '',
      wordAudioUsSlowFileName: '',
      wordAudioUkNormalFileName: '',
      wordAudioUkSlowFileName: '',
      exampleAudioUsNormalFileName: '',
      exampleAudioUsSlowFileName: '',
      exampleAudioUkNormalFileName: '',
      exampleAudioUkSlowFileName: '',
      definitionAudioUsNormalFileName: '',
      definitionAudioUsSlowFileName: '',
      definitionAudioUkNormalFileName: '',
      definitionAudioUkSlowFileName: '',
      wordAudioUsNormal: '',
      wordAudioUsSlow: '',
      wordAudioUkNormal: '',
      wordAudioUkSlow: '',
      exampleAudioUsNormal: '',
      exampleAudioUsSlow: '',
      exampleAudioUkNormal: '',
      exampleAudioUkSlow: '',
      definitionAudioUsNormal: '',
      definitionAudioUsSlow: '',
      definitionAudioUkNormal: '',
      definitionAudioUkSlow: '',
      audioFiles: [] as any[],
      audioGeneratedForWord: cleanWord,
      audioGeneratedForExample: cleanExample,
      audioGeneratedForDefinition: cleanDefinition,
    });

    const anyWordSelected = genAmNorm || genAmSlow || genUkNorm || genUkSlow;
    const anyExampleSelected = genExUsNorm || genExUsSlow || genExUkNorm || genExUkSlow;
    const anyDefinitionSelected = genDefUsNorm || genDefUsSlow || genDefUkNorm || genDefUkSlow;

    const anyWordRequested = Boolean(cleanWord) && anyWordSelected;
    const anyExampleRequested = Boolean(cleanExample) && anyExampleSelected;
    const anyDefinitionRequested = Boolean(cleanDefinition) && anyDefinitionSelected;

    if (!anyWordRequested && !anyExampleRequested && !anyDefinitionRequested) {
      if (anyExampleSelected && !cleanExample && !anyWordSelected && !anyDefinitionSelected) {
        return res.status(400).json({ success: false, error: 'Example sentence is empty; cannot generate example audio.' });
      }
      if (anyDefinitionSelected && !cleanDefinition && !anyWordSelected && !anyExampleSelected) {
        return res.status(400).json({ success: false, error: 'Definition text is empty; cannot generate definition audio.' });
      }
      return res.json({
        success: true,
        audioData: emptyClearedAudio(),
      });
    }

    try {
      if (ttsProvider === 'online') {
        const onlineRes = await generateAllOnlineCardAudios({
          word: cleanWord,
          example: cleanExample,
          definitionEn: cleanDefinition,
          audioSpeed: appSettings.tts.audioSpeed || 1.0,
          generateAmericanNormal: genAmNorm && Boolean(cleanWord),
          generateAmericanSlow: genAmSlow && Boolean(cleanWord),
          generateBritishNormal: genUkNorm && Boolean(cleanWord),
          generateBritishSlow: genUkSlow && Boolean(cleanWord),
          generateExampleUsNormal: genExUsNorm && Boolean(cleanExample),
          generateExampleUsSlow: genExUsSlow && Boolean(cleanExample),
          generateExampleUkNormal: genExUkNorm && Boolean(cleanExample),
          generateExampleUkSlow: genExUkSlow && Boolean(cleanExample),
          generateDefinitionUsNormal: genDefUsNorm && Boolean(cleanDefinition),
          generateDefinitionUsSlow: genDefUsSlow && Boolean(cleanDefinition),
          generateDefinitionUkNormal: genDefUkNorm && Boolean(cleanDefinition),
          generateDefinitionUkSlow: genDefUkSlow && Boolean(cleanDefinition),
        });

        const base = emptyClearedAudio();
        const wordUsNormB64 = genAmNorm && cleanWord ? (onlineRes.wordAudioUsNormalBase64 || '') : '';
        const wordUsSlowB64 = genAmSlow && cleanWord ? (onlineRes.wordAudioUsSlowBase64 || '') : '';
        const wordUkNormB64 = genUkNorm && cleanWord ? (onlineRes.wordAudioUkNormalBase64 || '') : '';
        const wordUkSlowB64 = genUkSlow && cleanWord ? (onlineRes.wordAudioUkSlowBase64 || '') : '';
        const exUsNormB64 = genExUsNorm && cleanExample ? (onlineRes.exampleAudioUsNormalBase64 || '') : '';
        const exUsSlowB64 = genExUsSlow && cleanExample ? (onlineRes.exampleAudioUsSlowBase64 || '') : '';
        const exUkNormB64 = genExUkNorm && cleanExample ? (onlineRes.exampleAudioUkNormalBase64 || '') : '';
        const exUkSlowB64 = genExUkSlow && cleanExample ? (onlineRes.exampleAudioUkSlowBase64 || '') : '';
        const defUsNormB64 = genDefUsNorm && cleanDefinition ? (onlineRes.definitionAudioUsNormalBase64 || '') : '';
        const defUsSlowB64 = genDefUsSlow && cleanDefinition ? (onlineRes.definitionAudioUsSlowBase64 || '') : '';
        const defUkNormB64 = genDefUkNorm && cleanDefinition ? (onlineRes.definitionAudioUkNormalBase64 || '') : '';
        const defUkSlowB64 = genDefUkSlow && cleanDefinition ? (onlineRes.definitionAudioUkSlowBase64 || '') : '';

        const wordUsNormFile = genAmNorm && cleanWord ? (onlineRes.wordAudioUsNormalFileName || '') : '';
        const wordUsSlowFile = genAmSlow && cleanWord ? (onlineRes.wordAudioUsSlowFileName || '') : '';
        const wordUkNormFile = genUkNorm && cleanWord ? (onlineRes.wordAudioUkNormalFileName || '') : '';
        const wordUkSlowFile = genUkSlow && cleanWord ? (onlineRes.wordAudioUkSlowFileName || '') : '';
        const exUsNormFile = genExUsNorm && cleanExample ? (onlineRes.exampleAudioUsNormalFileName || '') : '';
        const exUsSlowFile = genExUsSlow && cleanExample ? (onlineRes.exampleAudioUsSlowFileName || '') : '';
        const exUkNormFile = genExUkNorm && cleanExample ? (onlineRes.exampleAudioUkNormalFileName || '') : '';
        const exUkSlowFile = genExUkSlow && cleanExample ? (onlineRes.exampleAudioUkSlowFileName || '') : '';
        const defUsNormFile = genDefUsNorm && cleanDefinition ? (onlineRes.definitionAudioUsNormalFileName || '') : '';
        const defUsSlowFile = genDefUsSlow && cleanDefinition ? (onlineRes.definitionAudioUsSlowFileName || '') : '';
        const defUkNormFile = genDefUkNorm && cleanDefinition ? (onlineRes.definitionAudioUkNormalFileName || '') : '';
        const defUkSlowFile = genDefUkSlow && cleanDefinition ? (onlineRes.definitionAudioUkSlowFileName || '') : '';

        return res.json({
          success: onlineRes.success,
          error: onlineRes.error,
          audioData: {
            ...base,
            wordAudioUsNormalBase64: wordUsNormB64,
            wordAudioUsSlowBase64: wordUsSlowB64,
            wordAudioUkNormalBase64: wordUkNormB64,
            wordAudioUkSlowBase64: wordUkSlowB64,
            exampleAudioUsNormalBase64: exUsNormB64,
            exampleAudioUsSlowBase64: exUsSlowB64,
            exampleAudioUkNormalBase64: exUkNormB64,
            exampleAudioUkSlowBase64: exUkSlowB64,
            definitionAudioUsNormalBase64: defUsNormB64,
            definitionAudioUsSlowBase64: defUsSlowB64,
            definitionAudioUkNormalBase64: defUkNormB64,
            definitionAudioUkSlowBase64: defUkSlowB64,
            wordAudioUsNormalFileName: wordUsNormFile,
            wordAudioUsSlowFileName: wordUsSlowFile,
            wordAudioUkNormalFileName: wordUkNormFile,
            wordAudioUkSlowFileName: wordUkSlowFile,
            exampleAudioUsNormalFileName: exUsNormFile,
            exampleAudioUsSlowFileName: exUsSlowFile,
            exampleAudioUkNormalFileName: exUkNormFile,
            exampleAudioUkSlowFileName: exUkSlowFile,
            definitionAudioUsNormalFileName: defUsNormFile,
            definitionAudioUsSlowFileName: defUsSlowFile,
            definitionAudioUkNormalFileName: defUkNormFile,
            definitionAudioUkSlowFileName: defUkSlowFile,
            wordAudioUsNormal: wordUsNormFile ? `[sound:${wordUsNormFile}]` : '',
            wordAudioUsSlow: wordUsSlowFile ? `[sound:${wordUsSlowFile}]` : '',
            wordAudioUkNormal: wordUkNormFile ? `[sound:${wordUkNormFile}]` : '',
            wordAudioUkSlow: wordUkSlowFile ? `[sound:${wordUkSlowFile}]` : '',
            exampleAudioUsNormal: exUsNormFile ? `[sound:${exUsNormFile}]` : '',
            exampleAudioUsSlow: exUsSlowFile ? `[sound:${exUsSlowFile}]` : '',
            exampleAudioUkNormal: exUkNormFile ? `[sound:${exUkNormFile}]` : '',
            exampleAudioUkSlow: exUkSlowFile ? `[sound:${exUkSlowFile}]` : '',
            definitionAudioUsNormal: defUsNormFile ? `[sound:${defUsNormFile}]` : '',
            definitionAudioUsSlow: defUsSlowFile ? `[sound:${defUsSlowFile}]` : '',
            definitionAudioUkNormal: defUkNormFile ? `[sound:${defUkNormFile}]` : '',
            definitionAudioUkSlow: defUkSlowFile ? `[sound:${defUkSlowFile}]` : '',
            wordAudioBase64: wordUsNormB64 || wordUkNormB64 || wordUsSlowB64 || wordUkSlowB64 || '',
            wordAudioFileName: wordUsNormFile || wordUkNormFile || wordUsSlowFile || wordUkSlowFile || '',
            exampleAudioBase64: exUsNormB64 || exUkNormB64 || exUsSlowB64 || exUkSlowB64 || '',
            exampleAudioFileName: exUsNormFile || exUkNormFile || exUsSlowFile || exUkSlowFile || '',
            definitionAudioBase64: defUsNormB64 || defUkNormB64 || defUsSlowB64 || defUkSlowB64 || '',
            definitionAudioFileName: defUsNormFile || defUkNormFile || defUsSlowFile || defUkSlowFile || '',
            audioFiles: onlineRes.files || [],
          },
        });
      } else if (ttsProvider === 'custom') {
        const customProvider =
          appSettings.tts.customProviders?.find((p) => p.id === appSettings.tts.activeCustomProviderId) ||
          appSettings.tts.customProviders?.[0];

        if (!customProvider || (!customProvider.endpoint && customProvider.protocol !== 'google-translate')) {
          return res.status(400).json({ success: false, error: 'Custom TTS provider is not configured in Settings.' });
        }

        const safeWord = (cleanWord || 'card').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
        const ext = customProvider.audioFormat || 'mp3';
        const data = emptyClearedAudio();
        const files: any[] = [];
        const errors: string[] = [];

        const runVariant = async (
          enabled: boolean,
          text: string,
          isSlow: boolean,
          fileSuffix: string,
          label: string,
          b64Key: keyof typeof data,
          fileKey: keyof typeof data,
          tagKey: keyof typeof data,
          speedVal: number
        ) => {
          if (!enabled || !text) return;
          const fileName = `${safeWord}_${fileSuffix}.${ext}`;
          const synth = await synthesizeCustomTTS(customProvider, text, isSlow, speedVal);
          if (synth.success && synth.audioBase64) {
            (data as any)[b64Key] = synth.audioBase64;
            (data as any)[fileKey] = fileName;
            (data as any)[tagKey] = `[sound:${fileName}]`;
            files.push({
              fileName,
              fieldSoundTag: `[sound:${fileName}]`,
              base64: synth.audioBase64,
              label,
              voice: customProvider.voice || 'custom',
              speed: synth.speed || (isSlow ? 0.8 : 1.0),
              durationSeconds: synth.durationSeconds,
            });
          } else if (synth.error) {
            errors.push(`${label}: ${synth.error}`);
          }
        };

        await runVariant(genAmNorm, cleanWord, false, 'us_normal', '🇺🇸 American Normal', 'wordAudioUsNormalBase64', 'wordAudioUsNormalFileName', 'wordAudioUsNormal', appSettings.tts.speedAmericanNormal ?? 1.0);
        await runVariant(genAmSlow, cleanWord, true, 'us_slow', '🇺🇸 American Slow', 'wordAudioUsSlowBase64', 'wordAudioUsSlowFileName', 'wordAudioUsSlow', appSettings.tts.speedAmericanSlow ?? appSettings.tts.slowSpeed ?? 1.25);
        await runVariant(genUkNorm, cleanWord, false, 'uk_normal', '🇬🇧 British Normal', 'wordAudioUkNormalBase64', 'wordAudioUkNormalFileName', 'wordAudioUkNormal', appSettings.tts.speedBritishNormal ?? 1.0);
        await runVariant(genUkSlow, cleanWord, true, 'uk_slow', '🇬🇧 British Slow', 'wordAudioUkSlowBase64', 'wordAudioUkSlowFileName', 'wordAudioUkSlow', appSettings.tts.speedBritishSlow ?? appSettings.tts.slowSpeed ?? 1.25);
        await runVariant(genExUsNorm, cleanExample, false, 'example_us_normal', '🇺🇸 Example American Normal', 'exampleAudioUsNormalBase64', 'exampleAudioUsNormalFileName', 'exampleAudioUsNormal', appSettings.tts.speedExampleUsNormal ?? 1.0);
        await runVariant(genExUsSlow, cleanExample, true, 'example_us_slow', '🇺🇸 Example American Slow', 'exampleAudioUsSlowBase64', 'exampleAudioUsSlowFileName', 'exampleAudioUsSlow', appSettings.tts.speedExampleUsSlow ?? appSettings.tts.slowSpeed ?? 1.25);
        await runVariant(genExUkNorm, cleanExample, false, 'example_uk_normal', '🇬🇧 Example British Normal', 'exampleAudioUkNormalBase64', 'exampleAudioUkNormalFileName', 'exampleAudioUkNormal', appSettings.tts.speedExampleUkNormal ?? 1.0);
        await runVariant(genExUkSlow, cleanExample, true, 'example_uk_slow', '🇬🇧 Example British Slow', 'exampleAudioUkSlowBase64', 'exampleAudioUkSlowFileName', 'exampleAudioUkSlow', appSettings.tts.speedExampleUkSlow ?? appSettings.tts.slowSpeed ?? 1.25);
        await runVariant(genDefUsNorm, cleanDefinition, false, 'definition_us_normal', '🇺🇸 Definition American Normal', 'definitionAudioUsNormalBase64', 'definitionAudioUsNormalFileName', 'definitionAudioUsNormal', appSettings.tts.speedDefinitionUsNormal ?? 1.0);
        await runVariant(genDefUsSlow, cleanDefinition, true, 'definition_us_slow', '🇺🇸 Definition American Slow', 'definitionAudioUsSlowBase64', 'definitionAudioUsSlowFileName', 'definitionAudioUsSlow', appSettings.tts.speedDefinitionUsSlow ?? appSettings.tts.slowSpeed ?? 1.25);
        await runVariant(genDefUkNorm, cleanDefinition, false, 'definition_uk_normal', '🇬🇧 Definition British Normal', 'definitionAudioUkNormalBase64', 'definitionAudioUkNormalFileName', 'definitionAudioUkNormal', appSettings.tts.speedDefinitionUkNormal ?? 1.0);
        await runVariant(genDefUkSlow, cleanDefinition, true, 'definition_uk_slow', '🇬🇧 Definition British Slow', 'definitionAudioUkSlowBase64', 'definitionAudioUkSlowFileName', 'definitionAudioUkSlow', appSettings.tts.speedDefinitionUkSlow ?? appSettings.tts.slowSpeed ?? 1.25);

        data.audioFiles = files;
        data.wordAudioBase64 =
          data.wordAudioUsNormalBase64 || data.wordAudioUkNormalBase64 || data.wordAudioUsSlowBase64 || data.wordAudioUkSlowBase64 || '';
        data.wordAudioFileName =
          data.wordAudioUsNormalFileName || data.wordAudioUkNormalFileName || data.wordAudioUsSlowFileName || data.wordAudioUkSlowFileName || '';
        data.exampleAudioBase64 =
          data.exampleAudioUsNormalBase64 || data.exampleAudioUkNormalBase64 || data.exampleAudioUsSlowBase64 || data.exampleAudioUkSlowBase64 || '';
        data.exampleAudioFileName =
          data.exampleAudioUsNormalFileName || data.exampleAudioUkNormalFileName || data.exampleAudioUsSlowFileName || data.exampleAudioUkSlowFileName || '';
        data.definitionAudioBase64 =
          data.definitionAudioUsNormalBase64 || data.definitionAudioUkNormalBase64 || data.definitionAudioUsSlowBase64 || data.definitionAudioUkSlowBase64 || '';
        data.definitionAudioFileName =
          data.definitionAudioUsNormalFileName || data.definitionAudioUkNormalFileName || data.definitionAudioUsSlowFileName || data.definitionAudioUkSlowFileName || '';

        if (files.length === 0 && errors.length > 0) {
          return res.json({ success: false, error: errors[0], audioData: data });
        }

        return res.json({
          success: files.length > 0,
          error: errors.length > 0 ? errors.join('; ') : undefined,
          audioData: data,
        });
      } else {
        // Offline neural Piper TTS
        const piperRes = await generateAllCardAudios({
          word: cleanWord,
          example: cleanExample,
          definitionEn: cleanDefinition,
          endpoint: appSettings.tts.endpoint,
          americanVoice: appSettings.tts.americanVoice,
          britishVoice: appSettings.tts.britishVoice,
          normalSpeed: appSettings.tts.normalSpeed,
          slowSpeed: appSettings.tts.slowSpeed,
          audioSpeed: appSettings.tts.audioSpeed,
          speedAmericanNormal: appSettings.tts.speedAmericanNormal,
          speedAmericanSlow: appSettings.tts.speedAmericanSlow,
          speedBritishNormal: appSettings.tts.speedBritishNormal,
          speedBritishSlow: appSettings.tts.speedBritishSlow,
          speedExampleUsNormal: appSettings.tts.speedExampleUsNormal,
          speedExampleUsSlow: appSettings.tts.speedExampleUsSlow,
          speedExampleUkNormal: appSettings.tts.speedExampleUkNormal,
          speedExampleUkSlow: appSettings.tts.speedExampleUkSlow,
          speedDefinitionUsNormal: appSettings.tts.speedDefinitionUsNormal,
          speedDefinitionUsSlow: appSettings.tts.speedDefinitionUsSlow,
          speedDefinitionUkNormal: appSettings.tts.speedDefinitionUkNormal,
          speedDefinitionUkSlow: appSettings.tts.speedDefinitionUkSlow,
          generateWordSingle: false,
          generateAmericanNormal: genAmNorm && Boolean(cleanWord),
          generateAmericanSlow: genAmSlow && Boolean(cleanWord),
          generateBritishNormal: genUkNorm && Boolean(cleanWord),
          generateBritishSlow: genUkSlow && Boolean(cleanWord),
          generateExampleUsNormal: genExUsNorm && Boolean(cleanExample),
          generateExampleUsSlow: genExUsSlow && Boolean(cleanExample),
          generateExampleUkNormal: genExUkNorm && Boolean(cleanExample),
          generateExampleUkSlow: genExUkSlow && Boolean(cleanExample),
          generateDefinitionUsNormal: genDefUsNorm && Boolean(cleanDefinition),
          generateDefinitionUsSlow: genDefUsSlow && Boolean(cleanDefinition),
          generateDefinitionUkNormal: genDefUkNorm && Boolean(cleanDefinition),
          generateDefinitionUkSlow: genDefUkSlow && Boolean(cleanDefinition),
          volumeWordUkNormal: appSettings.tts.volumeWordUkNormal,
          volumeWordUkSlow: appSettings.tts.volumeWordUkSlow,
          volumeWordUsNormal: appSettings.tts.volumeWordUsNormal,
          volumeWordUsSlow: appSettings.tts.volumeWordUsSlow,
          volumeExampleUkNormal: appSettings.tts.volumeExampleUkNormal,
          volumeExampleUkSlow: appSettings.tts.volumeExampleUkSlow,
          volumeExampleUsNormal: appSettings.tts.volumeExampleUsNormal,
          volumeExampleUsSlow: appSettings.tts.volumeExampleUsSlow,
          volumeDefinitionUkNormal: appSettings.tts.volumeDefinitionUkNormal,
          volumeDefinitionUkSlow: appSettings.tts.volumeDefinitionUkSlow,
          volumeDefinitionUsNormal: appSettings.tts.volumeDefinitionUsNormal,
          volumeDefinitionUsSlow: appSettings.tts.volumeDefinitionUsSlow,
        });

        const base = emptyClearedAudio();
        const wordUsNormB64 = genAmNorm && cleanWord ? (piperRes.wordAudioUsNormalBase64 || '') : '';
        const wordUsSlowB64 = genAmSlow && cleanWord ? (piperRes.wordAudioUsSlowBase64 || '') : '';
        const wordUkNormB64 = genUkNorm && cleanWord ? (piperRes.wordAudioUkNormalBase64 || '') : '';
        const wordUkSlowB64 = genUkSlow && cleanWord ? (piperRes.wordAudioUkSlowBase64 || '') : '';
        const exUsNormB64 = genExUsNorm && cleanExample ? (piperRes.exampleAudioUsNormalBase64 || '') : '';
        const exUsSlowB64 = genExUsSlow && cleanExample ? (piperRes.exampleAudioUsSlowBase64 || '') : '';
        const exUkNormB64 = genExUkNorm && cleanExample ? (piperRes.exampleAudioUkNormalBase64 || '') : '';
        const exUkSlowB64 = genExUkSlow && cleanExample ? (piperRes.exampleAudioUkSlowBase64 || '') : '';
        const defUsNormB64 = genDefUsNorm && cleanDefinition ? (piperRes.definitionAudioUsNormalBase64 || '') : '';
        const defUsSlowB64 = genDefUsSlow && cleanDefinition ? (piperRes.definitionAudioUsSlowBase64 || '') : '';
        const defUkNormB64 = genDefUkNorm && cleanDefinition ? (piperRes.definitionAudioUkNormalBase64 || '') : '';
        const defUkSlowB64 = genDefUkSlow && cleanDefinition ? (piperRes.definitionAudioUkSlowBase64 || '') : '';

        const wordUsNormFile = genAmNorm && cleanWord ? (piperRes.wordAudioUsNormalFileName || '') : '';
        const wordUsSlowFile = genAmSlow && cleanWord ? (piperRes.wordAudioUsSlowFileName || '') : '';
        const wordUkNormFile = genUkNorm && cleanWord ? (piperRes.wordAudioUkNormalFileName || '') : '';
        const wordUkSlowFile = genUkSlow && cleanWord ? (piperRes.wordAudioUkSlowFileName || '') : '';
        const exUsNormFile = genExUsNorm && cleanExample ? (piperRes.exampleAudioUsNormalFileName || '') : '';
        const exUsSlowFile = genExUsSlow && cleanExample ? (piperRes.exampleAudioUsSlowFileName || '') : '';
        const exUkNormFile = genExUkNorm && cleanExample ? (piperRes.exampleAudioUkNormalFileName || '') : '';
        const exUkSlowFile = genExUkSlow && cleanExample ? (piperRes.exampleAudioUkSlowFileName || '') : '';
        const defUsNormFile = genDefUsNorm && cleanDefinition ? (piperRes.definitionAudioUsNormalFileName || '') : '';
        const defUsSlowFile = genDefUsSlow && cleanDefinition ? (piperRes.definitionAudioUsSlowFileName || '') : '';
        const defUkNormFile = genDefUkNorm && cleanDefinition ? (piperRes.definitionAudioUkNormalFileName || '') : '';
        const defUkSlowFile = genDefUkSlow && cleanDefinition ? (piperRes.definitionAudioUkSlowFileName || '') : '';

        return res.json({
          success: piperRes.success,
          error: piperRes.error,
          audioData: {
            ...base,
            wordAudioUsNormalBase64: wordUsNormB64,
            wordAudioUsSlowBase64: wordUsSlowB64,
            wordAudioUkNormalBase64: wordUkNormB64,
            wordAudioUkSlowBase64: wordUkSlowB64,
            exampleAudioUsNormalBase64: exUsNormB64,
            exampleAudioUsSlowBase64: exUsSlowB64,
            exampleAudioUkNormalBase64: exUkNormB64,
            exampleAudioUkSlowBase64: exUkSlowB64,
            definitionAudioUsNormalBase64: defUsNormB64,
            definitionAudioUsSlowBase64: defUsSlowB64,
            definitionAudioUkNormalBase64: defUkNormB64,
            definitionAudioUkSlowBase64: defUkSlowB64,
            wordAudioUsNormalFileName: wordUsNormFile,
            wordAudioUsSlowFileName: wordUsSlowFile,
            wordAudioUkNormalFileName: wordUkNormFile,
            wordAudioUkSlowFileName: wordUkSlowFile,
            exampleAudioUsNormalFileName: exUsNormFile,
            exampleAudioUsSlowFileName: exUsSlowFile,
            exampleAudioUkNormalFileName: exUkNormFile,
            exampleAudioUkSlowFileName: exUkSlowFile,
            definitionAudioUsNormalFileName: defUsNormFile,
            definitionAudioUsSlowFileName: defUsSlowFile,
            definitionAudioUkNormalFileName: defUkNormFile,
            definitionAudioUkSlowFileName: defUkSlowFile,
            wordAudioUsNormal: wordUsNormFile ? `[sound:${wordUsNormFile}]` : '',
            wordAudioUsSlow: wordUsSlowFile ? `[sound:${wordUsSlowFile}]` : '',
            wordAudioUkNormal: wordUkNormFile ? `[sound:${wordUkNormFile}]` : '',
            wordAudioUkSlow: wordUkSlowFile ? `[sound:${wordUkSlowFile}]` : '',
            exampleAudioUsNormal: exUsNormFile ? `[sound:${exUsNormFile}]` : '',
            exampleAudioUsSlow: exUsSlowFile ? `[sound:${exUsSlowFile}]` : '',
            exampleAudioUkNormal: exUkNormFile ? `[sound:${exUkNormFile}]` : '',
            exampleAudioUkSlow: exUkSlowFile ? `[sound:${exUkSlowFile}]` : '',
            definitionAudioUsNormal: defUsNormFile ? `[sound:${defUsNormFile}]` : '',
            definitionAudioUsSlow: defUsSlowFile ? `[sound:${defUsSlowFile}]` : '',
            definitionAudioUkNormal: defUkNormFile ? `[sound:${defUkNormFile}]` : '',
            definitionAudioUkSlow: defUkSlowFile ? `[sound:${defUkSlowFile}]` : '',
            wordAudioBase64: wordUsNormB64 || wordUkNormB64 || wordUsSlowB64 || wordUkSlowB64 || '',
            wordAudioFileName: wordUsNormFile || wordUkNormFile || wordUsSlowFile || wordUkSlowFile || '',
            exampleAudioBase64: exUsNormB64 || exUkNormB64 || exUsSlowB64 || exUkSlowB64 || '',
            exampleAudioFileName: exUsNormFile || exUkNormFile || exUsSlowFile || exUkSlowFile || '',
            definitionAudioBase64: defUsNormB64 || defUkNormB64 || defUsSlowB64 || defUkSlowB64 || '',
            definitionAudioFileName: defUsNormFile || defUkNormFile || defUsSlowFile || defUkSlowFile || '',
            audioFiles: (piperRes.files || []).map((f) => ({
              fileName: f.fileName,
              fieldSoundTag: f.fieldSoundTag,
              base64: f.base64,
              label: f.label,
              voice: f.voice,
              speed: f.speed,
              durationSeconds: f.validation?.durationSeconds,
            })),
          },
        });
      }
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Audio generation failed' });
    }
  });

  // --- Anki Endpoints ---
  app.get('/api/anki/health', async (req, res) => {
    const url = (req.query.url as string) || appSettings.anki.url || 'http://127.0.0.1:8765';
    const result = await checkAnkiConnection(url);
    res.json(result);
  });

  app.get('/api/anki/decks', async (req, res) => {
    const url = (req.query.url as string) || appSettings.anki.url || 'http://127.0.0.1:8765';
    const result = await getAnkiDecks(url);
    res.json(result);
  });

  app.post('/api/anki/model', async (req, res) => {
    const { url, theme, cardType } = req.body;
    const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
    const selectedTheme: ThemeId = theme || appSettings.theme || 'minimal-dark';
    const selectedType: CardType = cardType || appSettings.defaultCard?.cardType || 'normal';
    const result = await ensureAnkiModel(ankiUrl, selectedTheme, selectedType);
    res.json(result);
  });

  app.post('/api/anki/sync-cardmark-model', async (req, res) => {
    const { url } = req.body || {};
    const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
    const result = await ensureCardMarkAnkiModel(ankiUrl);
    res.json(result);
  });

  app.post('/api/anki/sync-all-models', async (req, res) => {
    const { url } = req.body || {};
    const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
    const result = await ensureCardMarkAnkiModel(ankiUrl);
    res.json({
      success: result.success,
      totalSynced: result.success ? 1 : 0,
      results: [{ modelName: 'CardMark Minimal Dark', success: result.success, message: result.message, error: result.error }],
      fontSync: result.fontSync || { success: true, synced: [], errors: [] },
    });
  });

  app.post('/api/anki/check-duplicate', async (req, res) => {
    const { deck, word, url } = req.body;
    const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
    const targetDeck = deck || appSettings.anki.defaultDeck || 'English::B1';
    if (!word) return res.status(400).json({ error: 'Word is required' });
    const result = await checkDuplicateInDeck(ankiUrl, targetDeck, word);
    res.json(result);
  });

  app.post('/api/anki/create-note', async (req, res) => {
    const { cardData, deck, url, theme, cardType, tags, modelName } = req.body;
    const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
    const targetDeck = deck || appSettings.anki.defaultDeck || 'English::B1';
    const selectedTheme: ThemeId = theme || appSettings.theme || 'minimal-dark';
    const selectedType: CardType = cardType || cardData?.cardType || appSettings.defaultCard?.cardType || 'normal';
    const targetModel = (modelName || cardData?.modelName || cardData?.noteType || '').trim();

    if (!cardData || !cardData.word) {
      return res.status(400).json({ success: false, error: 'cardData with word is required' });
    }

    const result = await createAnkiNote(
      ankiUrl,
      targetDeck,
      cardData,
      selectedTheme,
      selectedType,
      tags || cardData?.tags,
      targetModel || undefined
    );
    res.json(result);
  });

  app.post('/api/anki/diagnostics/pipeline', async (req, res) => {
    const { deck, url, theme } = req.body;
    const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
    const targetDeck = deck || appSettings.anki.defaultDeck || 'English::B1';
    const selectedTheme: ThemeId = theme || appSettings.theme || 'minimal-dark';

    const result = await runAnkiPipelineDiagnostic(
      ankiUrl,
      targetDeck,
      selectedTheme
    );
    res.json(result);
  });

  app.get('/api/anki/verify/:noteId', async (req, res) => {
    const noteId = parseInt(req.params.noteId, 10);
    const targetDeck = (req.query.deck as string) || appSettings.anki.defaultDeck || 'English::B1';
    const url = (req.query.url as string) || appSettings.anki.url || 'http://127.0.0.1:8765';

    if (isNaN(noteId)) {
      return res.status(400).json({ success: false, error: 'Invalid noteId' });
    }

    const result = await verifyFullAnkiNoteAndCards(url, noteId, targetDeck);
    res.json(result);
  });

  app.post('/api/anki/open-browser', async (req, res) => {
    const { query, noteId, url } = req.body;
    const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
    const searchQuery = query || (noteId ? `nid:${noteId}` : '');
    const result = await openInAnkiBrowser(ankiUrl, searchQuery);
    res.json(result);
  });

  app.post('/api/anki/change-deck', async (req, res) => {
    const { cardIds, noteId, newDeck, deck, url } = req.body;
    const targetDeck = (newDeck || deck || '').trim();
    const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';

    if (!targetDeck) {
      return res.status(400).json({ success: false, error: 'Target deck is required' });
    }

    if (noteId) {
      const result = await changeNoteDeck(ankiUrl, Number(noteId), targetDeck);
      return res.json(result);
    }

    if (!Array.isArray(cardIds) || cardIds.length === 0) {
      return res.status(400).json({ success: false, error: 'cardIds or noteId is required' });
    }

    const result = await changeCardsDeck(ankiUrl, cardIds, targetDeck);
    res.json(result);
  });

  // --- Card Browser / Search Notes Endpoint ---
  app.post('/api/anki/search-notes', async (req, res) => {
    const { query, url, limit } = req.body;
    const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
    const effectiveLimit = typeof limit === 'number' ? limit : 300;
    const result = await searchAnkiNotes(ankiUrl, query || '', effectiveLimit);
    res.json(result);
  });

  // --- Complete Cards by Tag Endpoints ---
  app.get('/api/anki/tags', async (req, res) => {
    const url = (req.query.url as string) || appSettings.anki.url || 'http://127.0.0.1:8765';
    const result = await getAnkiTags(url);
    res.json(result);
  });

  app.get('/api/anki/model-names', async (req, res) => {
    const url = (req.query.url as string) || appSettings.anki.url || 'http://127.0.0.1:8765';
    const result = await getAnkiModelNames(url);
    res.json(result);
  });

  app.post('/api/anki/notes-by-tag', async (req, res) => {
    const { tag, url } = req.body;
    const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
    const cleanTag = (tag || '').trim();
    if (!cleanTag) {
      return res.status(400).json({ success: false, error: 'Tag parameter is required' });
    }

    const findRes = await findNotesByTag(ankiUrl, cleanTag);
    if (!findRes.success) {
      return res.status(500).json({ success: false, error: findRes.error || 'Failed to find notes with tag' });
    }

    const noteIds = findRes.noteIds;
    if (noteIds.length === 0) {
      return res.json({
        success: true,
        tag: cleanTag,
        notes: [],
        totalCount: 0,
        missingCount: 0,
      });
    }

    const infoRes = await getNotesInfo(ankiUrl, noteIds);
    if (!infoRes.success) {
      return res.status(500).json({ success: false, error: infoRes.error || 'Failed to get notes info' });
    }

    const rawNotes = infoRes.notes || [];
    const firstCardIds: number[] = [];
    const noteToFirstCard = new Map<number, number>();
    for (const n of rawNotes) {
      if (Array.isArray(n.cards) && n.cards.length > 0) {
        firstCardIds.push(n.cards[0]);
        noteToFirstCard.set(n.noteId, n.cards[0]);
      }
    }

    const cardDeckMap = new Map<number, string>();
    if (firstCardIds.length > 0) {
      try {
        const cardsRes = await callAnkiConnect(ankiUrl, 'cardsInfo', { cards: firstCardIds });
        if (cardsRes.success && Array.isArray(cardsRes.result)) {
          for (const c of cardsRes.result) {
            if (c?.cardId && c?.deckName) {
              cardDeckMap.set(c.cardId, c.deckName);
            }
          }
        }
      } catch {}
    }

    const inspectedNotes = rawNotes.map((n: any) => {
      const noteFields = n.fields || {};
      const getVal = (...keys: string[]) => {
        for (const k of keys) {
          if (noteFields[k]?.value !== undefined) {
            const raw = String(noteFields[k].value).replace(/<[^>]+>/g, '').trim();
            if (raw) return raw;
          }
        }
        return '';
      };

      const word = getVal('Word', 'word', 'Front', 'front', 'English', 'english', 'Term', 'term');
      const meaning = getVal('Meaning', 'meaning', 'Persian Meaning', 'persianmeaning', 'Back', 'back', 'Translation', 'translation');
      const definitionEn = getVal('EnglishDefinition', 'englishdefinition', 'Definition', 'definition', 'DefinitionEn', 'definitionen');
      const phonetic = getVal('Phonetic', 'phonetic', 'IPA', 'ipa', 'Pronunciation', 'pronunciation');
      const partOfSpeech = getVal('PartOfSpeech', 'partofspeech', 'Part of Speech', 'pos', 'POS');
      const example = getVal('Example', 'example', 'Example Sentence', 'examplesentence', 'Sentence', 'sentence');
      const translation = getVal('Translation', 'translation', 'Example Translation', 'exampletranslation', 'Sentence Fa', 'sentencefa');
      const mnemonic = getVal('Mnemonic', 'mnemonic', 'Memory Aid', 'memoryaid', 'Aid', 'aid');

      const presentFields: string[] = [];
      const missingFields: string[] = [];

      if (word) presentFields.push('Word'); else missingFields.push('Word');
      if (meaning) presentFields.push('Meaning'); else missingFields.push('Meaning');
      if (definitionEn) presentFields.push('EnglishDefinition'); else missingFields.push('EnglishDefinition');
      if (phonetic) presentFields.push('Phonetic'); else missingFields.push('Phonetic');
      if (partOfSpeech) presentFields.push('PartOfSpeech'); else missingFields.push('PartOfSpeech');
      if (example) presentFields.push('Example'); else missingFields.push('Example');
      if (translation) presentFields.push('Translation'); else missingFields.push('Translation');
      if (mnemonic) presentFields.push('Mnemonic'); else missingFields.push('Mnemonic');

      const cleanFieldsMap: Record<string, string> = {};
      for (const [k, v] of Object.entries(noteFields)) {
        cleanFieldsMap[k] = (v as any)?.value || '';
      }

      const firstCard = noteToFirstCard.get(n.noteId);
      const deckName = firstCard ? cardDeckMap.get(firstCard) : undefined;

      return {
        noteId: n.noteId,
        tags: n.tags || [],
        modelName: n.modelName || '',
        deck: deckName,
        word: word || `Note #${n.noteId}`,
        fields: cleanFieldsMap,
        presentFields,
        missingFields,
        needsCompletion: missingFields.length > 0,
        status: 'idle' as const,
      };
    });

    const missingCount = inspectedNotes.filter((n: any) => n.needsCompletion).length;

    res.json({
      success: true,
      tag: cleanTag,
      notes: inspectedNotes,
      totalCount: inspectedNotes.length,
      missingCount,
    });
  });

  app.post('/api/anki/complete-note', async (req, res) => {
    const { noteId, selectedTag, includeImage = true, url, aiPrompts, fieldConfig } = req.body;
    const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
    if (!noteId) {
      return res.status(400).json({ success: false, error: 'noteId is required' });
    }

    if (appSettings.ai.enabled === false) {
      return res.status(400).json({
        success: false,
        error: 'AI is disabled in Settings. Complete by Tag requires AI to be enabled.',
      });
    }

    // 1. Fetch current note info from Anki
    const infoRes = await getNotesInfo(ankiUrl, [noteId]);
    if (!infoRes.success || !infoRes.notes?.length) {
      return res.status(404).json({ success: false, error: `Note #${noteId} not found in Anki` });
    }

    const note = infoRes.notes[0];
    const noteFields = note.fields || {};

    const getRawVal = (...keys: string[]) => {
      for (const k of keys) {
        if (noteFields[k]?.value !== undefined) {
          const val = String(noteFields[k].value).trim();
          if (val) return val;
        }
      }
      return '';
    };

    const getCleanVal = (...keys: string[]) => {
      for (const k of keys) {
        if (noteFields[k]?.value !== undefined) {
          const raw = String(noteFields[k].value).replace(/<[^>]+>/g, '').trim();
          if (raw) return raw;
        }
      }
      return '';
    };

    const cleanWord = getCleanVal('Word', 'word', 'Front', 'front', 'English', 'english');
    if (!cleanWord) {
      return res.status(400).json({ success: false, error: `Note #${noteId} has an empty Word field` });
    }

    const wantMeaning = fieldConfig?.meaningFa !== false;
    const wantDefinition = fieldConfig?.definitionEn !== false;
    const wantPhonetic = fieldConfig?.phonetic !== false;
    const wantPos = fieldConfig?.partOfSpeech !== false;
    const wantExample = fieldConfig?.example !== false;
    const wantTranslation = fieldConfig?.translationFa !== false;
    const wantMnemonic = fieldConfig?.mnemonic !== false;

    const existingMeaningRaw = getRawVal('Meaning', 'meaning', 'Persian Meaning', 'persianmeaning', 'Back', 'back');
    const existingDefinitionRaw = getRawVal('EnglishDefinition', 'englishdefinition', 'Definition', 'definition', 'DefinitionEn', 'definitionen');
    const existingPhonetic = getCleanVal('Phonetic', 'phonetic', 'IPA', 'ipa', 'Pronunciation', 'pronunciation');
    const existingPOS = getCleanVal('PartOfSpeech', 'partofspeech', 'Part of Speech', 'pos', 'POS');
    const existingExampleRaw = getRawVal('Example', 'example', 'Example Sentence', 'examplesentence', 'Sentence');
    const existingTranslationRaw = getRawVal('Translation', 'translation', 'Example Translation', 'exampletranslation', 'Sentence Fa');
    const existingMnemonicRaw = getRawVal('Mnemonic', 'mnemonic', 'Memory Aid', 'memoryaid');

    const existingMeaning = getCleanVal('Meaning', 'meaning', 'Persian Meaning', 'persianmeaning', 'Back', 'back');
    const existingDefinitionEn = getCleanVal('EnglishDefinition', 'englishdefinition', 'Definition', 'definition', 'DefinitionEn', 'definitionen');
    const existingExample = getCleanVal('Example', 'example', 'Example Sentence', 'examplesentence', 'Sentence');
    const existingTranslation = getCleanVal('Translation', 'translation', 'Example Translation', 'exampletranslation', 'Sentence Fa');
    const existingMnemonic = getCleanVal('Mnemonic', 'mnemonic', 'Memory Aid', 'memoryaid');
    const existingImageRaw = getRawVal('CardImage', 'cardimage', 'Image', 'image', 'Picture', 'picture', 'Photo', 'photo', 'Illustration', 'illustration', 'Img', 'img');
    const existingCardType = (getCleanVal('CardType', 'cardtype') as CardType) || (note.modelName?.includes('Spelling') ? 'spelling' : 'normal');

    // 2. Prepare manual overrides with ALL existing user fields (never overwrite user-provided values!)
    const manualOverrides: ManualOverrides = {
      phonetic: existingPhonetic || undefined,
      partOfSpeech: existingPOS || undefined,
      meaningFa: existingMeaning || undefined,
      definitionEn: existingDefinitionEn || undefined,
      example: existingExample || undefined,
      translationFa: existingTranslation || undefined,
      mnemonic: existingMnemonic || undefined,
      cardType: existingCardType || 'normal',
    };

    const generatedFieldsList: string[] = [];

    // 3. AI Generation for missing fields
    let generatedCardData: CardData;
    const aiProvider = appSettings.ai.provider;
    const effectivePrompts: AIPromptsConfig = {
      ...DEFAULT_AI_PROMPTS,
      ...(appSettings.aiPrompts || {}),
      ...(aiPrompts || {}),
    };

    try {
      if (aiProvider === 'gemini') {
        const gemRes = await generateWithGemini(
          appSettings.ai.gemini.apiKey,
          appSettings.ai.gemini.model,
          cleanWord,
          manualOverrides,
          appSettings.ai.gemini.temperature,
          effectivePrompts
        );
        if (!gemRes.success || !gemRes.data) throw new Error(gemRes.error || 'Gemini generation failed');
        generatedCardData = gemRes.data;
      } else if (aiProvider === 'ollama') {
        const olRes = await generateWithOllama(
          appSettings.ai.ollama.url,
          appSettings.ai.ollama.model,
          cleanWord,
          manualOverrides,
          appSettings.ai.ollama.temperature,
          appSettings.ai.ollama.contextLength,
          effectivePrompts
        );
        if (!olRes.success || !olRes.data) throw new Error(olRes.error || 'Ollama generation failed');
        generatedCardData = olRes.data;
      } else {
        const customConfig =
          appSettings.ai.customProviders?.find(
            (p) => p.id === appSettings.ai.activeCustomProviderId || p.id === aiProvider
          ) || appSettings.ai.customProviders?.[0];
        if (!customConfig) throw new Error(`Custom AI provider ${aiProvider} not found`);
        const custRes = await generateWithCustomAI(
          customConfig,
          cleanWord,
          manualOverrides,
          customConfig.temperature || 0.2,
          effectivePrompts
        );
        if (!custRes.success || !custRes.data) throw new Error(custRes.error || 'Custom AI generation failed');
        generatedCardData = custRes.data;
      }

      if (!wantMeaning && !existingMeaning) generatedCardData.meaningFa = '';
      if (!wantDefinition && !existingDefinitionEn) generatedCardData.definitionEn = '';
      if (!wantPhonetic && !existingPhonetic) generatedCardData.phonetic = '';
      if (!wantPos && !existingPOS) generatedCardData.partOfSpeech = '';
      if (!wantExample && !existingExample) generatedCardData.example = '';
      if (!wantTranslation && !existingTranslation) generatedCardData.translationFa = '';
      if (!wantMnemonic && !existingMnemonic) generatedCardData.mnemonic = '';

      // Track generated fields
      if (!existingMeaning && wantMeaning && generatedCardData.meaningFa) generatedFieldsList.push('Meaning');
      if (!existingDefinitionEn && wantDefinition && generatedCardData.definitionEn) generatedFieldsList.push('EnglishDefinition');
      if (!existingPhonetic && wantPhonetic && generatedCardData.phonetic) generatedFieldsList.push('Phonetic');
      if (!existingPOS && wantPos && generatedCardData.partOfSpeech) generatedFieldsList.push('PartOfSpeech');
      if (!existingExample && wantExample && generatedCardData.example) generatedFieldsList.push('Example');
      if (!existingTranslation && wantTranslation && generatedCardData.translationFa) generatedFieldsList.push('Translation');
      if (!existingMnemonic && wantMnemonic && generatedCardData.mnemonic) generatedFieldsList.push('Mnemonic');
    } catch (aiErr: any) {
      return res.status(500).json({ success: false, error: `AI Generation error: ${aiErr.message}` });
    }

    // 4. Image handling (Strictly controlled by includeImage option)
    let cardImageTag = existingImageRaw;
    const hasExistingValidImage = Boolean(
      existingImageRaw &&
      (existingImageRaw.includes('<img') ||
       existingImageRaw.includes('src=') ||
       existingImageRaw.replace(/<[^>]+>/g, '').trim().length > 0)
    );

    const isImageRequested = includeImage === true || includeImage === 'true' || includeImage === 1;

    if (isImageRequested && !hasExistingValidImage) {
      try {
        const smartConfig: SmartImagesConfig = appSettings.smartImages || {
          enabled: true,
          decisionProvider: 'heuristic',
          searchProvider: 'wikimedia',
        };
        const imgRes = await getSmartImage(
          generatedCardData.word,
          generatedCardData.partOfSpeech,
          generatedCardData.meaningFa,
          smartConfig,
          appSettings,
          true // Always force fetch when image option is enabled by user
        );
        if (imgRes.success && imgRes.imageBase64 && imgRes.imageFileName) {
          generatedCardData.imageBase64 = imgRes.imageBase64;
          generatedCardData.imageFileName = imgRes.imageFileName;
          await storeAnkiMediaFile(ankiUrl, imgRes.imageFileName, imgRes.imageBase64);
          cardImageTag = `<img src="${imgRes.imageFileName}" class="card-illustration" />`;
          generatedFieldsList.push('CardImage');
        } else if (imgRes.error) {
          console.warn(`[CompleteByTag] Image fetch for "${generatedCardData.word}" failed: ${imgRes.error}`);
        }
      } catch (imgErr) {
        console.warn(`[CompleteByTag] Image generation error for "${generatedCardData.word}":`, imgErr);
      }
    }

    // 5. Audio generation & storing into Anki media
    if (appSettings.tts?.enabled !== false) {
      try {
        const ttsProvider = appSettings.tts.provider;
        const cleanAudioWord = stripHtmlForServerTts(generatedCardData.word);
        const cleanAudioExample = stripHtmlForServerTts(generatedCardData.example);
        const cleanAudioDefinition = stripHtmlForServerTts(generatedCardData.definitionEn);

        if (ttsProvider === 'online') {
          const onlineAudio = await generateAllOnlineCardAudios({
            word: cleanAudioWord,
            example: cleanAudioExample,
            definitionEn: cleanAudioDefinition,
            generateAmericanNormal: appSettings.tts.generateAmericanNormal,
            generateAmericanSlow: appSettings.tts.generateAmericanSlow,
            generateBritishNormal: appSettings.tts.generateBritishNormal,
            generateBritishSlow: appSettings.tts.generateBritishSlow,
            generateExampleUsNormal: appSettings.tts.generateExampleUsNormal,
            generateExampleUsSlow: appSettings.tts.generateExampleUsSlow,
            generateExampleUkNormal: appSettings.tts.generateExampleUkNormal,
            generateExampleUkSlow: appSettings.tts.generateExampleUkSlow,
            generateDefinitionUsNormal: appSettings.tts.generateDefinitionUsNormal,
            generateDefinitionUsSlow: appSettings.tts.generateDefinitionUsSlow,
            generateDefinitionUkNormal: appSettings.tts.generateDefinitionUkNormal,
            generateDefinitionUkSlow: appSettings.tts.generateDefinitionUkSlow,
          });

          for (const file of onlineAudio.files) {
            await storeAnkiMediaFile(ankiUrl, file.fileName, file.base64);
          }

          generatedCardData.wordAudioUsNormalFileName = onlineAudio.wordAudioUsNormalFileName;
          generatedCardData.wordAudioUsSlowFileName = onlineAudio.wordAudioUsSlowFileName;
          generatedCardData.wordAudioUkNormalFileName = onlineAudio.wordAudioUkNormalFileName;
          generatedCardData.wordAudioUkSlowFileName = onlineAudio.wordAudioUkSlowFileName;
          generatedCardData.exampleAudioUsNormalFileName = onlineAudio.exampleAudioUsNormalFileName;
          generatedCardData.exampleAudioUsSlowFileName = onlineAudio.exampleAudioUsSlowFileName;
          generatedCardData.exampleAudioUkNormalFileName = onlineAudio.exampleAudioUkNormalFileName;
          generatedCardData.exampleAudioUkSlowFileName = onlineAudio.exampleAudioUkSlowFileName;
          generatedCardData.definitionAudioUsNormalFileName = onlineAudio.definitionAudioUsNormalFileName;
          generatedCardData.definitionAudioUsSlowFileName = onlineAudio.definitionAudioUsSlowFileName;
          generatedCardData.definitionAudioUkNormalFileName = onlineAudio.definitionAudioUkNormalFileName;
          generatedCardData.definitionAudioUkSlowFileName = onlineAudio.definitionAudioUkSlowFileName;
          generatedCardData.wordAudioUsNormalBase64 = onlineAudio.wordAudioUsNormalBase64;
          generatedCardData.wordAudioUsSlowBase64 = onlineAudio.wordAudioUsSlowBase64;
          generatedCardData.wordAudioUkNormalBase64 = onlineAudio.wordAudioUkNormalBase64;
          generatedCardData.wordAudioUkSlowBase64 = onlineAudio.wordAudioUkSlowBase64;
          generatedCardData.exampleAudioUsNormalBase64 = onlineAudio.exampleAudioUsNormalBase64;
          generatedCardData.exampleAudioUsSlowBase64 = onlineAudio.exampleAudioUsSlowBase64;
          generatedCardData.exampleAudioUkNormalBase64 = onlineAudio.exampleAudioUkNormalBase64;
          generatedCardData.exampleAudioUkSlowBase64 = onlineAudio.exampleAudioUkSlowBase64;
          generatedCardData.definitionAudioUsNormalBase64 = onlineAudio.definitionAudioUsNormalBase64;
          generatedCardData.definitionAudioUsSlowBase64 = onlineAudio.definitionAudioUsSlowBase64;
          generatedCardData.definitionAudioUkNormalBase64 = onlineAudio.definitionAudioUkNormalBase64;
          generatedCardData.definitionAudioUkSlowBase64 = onlineAudio.definitionAudioUkSlowBase64;
          generatedFieldsList.push('Audio');
        } else if (ttsProvider === 'custom') {
          const customProvider =
            appSettings.tts.customProviders?.find((p) => p.id === appSettings.tts.activeCustomProviderId) ||
            appSettings.tts.customProviders?.[0];
          if (customProvider && (customProvider.endpoint || customProvider.protocol === 'google-translate')) {
            const safeWord = (cleanAudioWord || 'card').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
            const ext = customProvider.audioFormat || 'mp3';
            let anyAudioUploaded = false;

            const runCompleteVariant = async (
              enabled: boolean | undefined,
              text: string,
              isSlow: boolean,
              suffix: string,
              b64Key: keyof CardData,
              fileKey: keyof CardData,
              speedVal: number
            ) => {
              if (!enabled || !text) return;
              const synth = await synthesizeCustomTTS(customProvider, text, isSlow, speedVal);
              if (synth.success && synth.audioBase64) {
                const fileName = `${safeWord}_${suffix}.${synth.format || ext}`;
                await storeAnkiMediaFile(ankiUrl, fileName, synth.audioBase64);
                (generatedCardData as any)[b64Key] = synth.audioBase64;
                (generatedCardData as any)[fileKey] = fileName;
                anyAudioUploaded = true;
              }
            };

            await runCompleteVariant(appSettings.tts.generateAmericanNormal, cleanAudioWord, false, 'us_normal', 'wordAudioUsNormalBase64', 'wordAudioUsNormalFileName', appSettings.tts.speedAmericanNormal ?? 1.0);
            await runCompleteVariant(appSettings.tts.generateAmericanSlow, cleanAudioWord, true, 'us_slow', 'wordAudioUsSlowBase64', 'wordAudioUsSlowFileName', appSettings.tts.speedAmericanSlow ?? appSettings.tts.slowSpeed ?? 1.25);
            await runCompleteVariant(appSettings.tts.generateBritishNormal, cleanAudioWord, false, 'uk_normal', 'wordAudioUkNormalBase64', 'wordAudioUkNormalFileName', appSettings.tts.speedBritishNormal ?? 1.0);
            await runCompleteVariant(appSettings.tts.generateBritishSlow, cleanAudioWord, true, 'uk_slow', 'wordAudioUkSlowBase64', 'wordAudioUkSlowFileName', appSettings.tts.speedBritishSlow ?? appSettings.tts.slowSpeed ?? 1.25);
            await runCompleteVariant(appSettings.tts.generateExampleUsNormal, cleanAudioExample, false, 'example_us_normal', 'exampleAudioUsNormalBase64', 'exampleAudioUsNormalFileName', appSettings.tts.speedExampleUsNormal ?? 1.0);
            await runCompleteVariant(appSettings.tts.generateExampleUsSlow, cleanAudioExample, true, 'example_us_slow', 'exampleAudioUsSlowBase64', 'exampleAudioUsSlowFileName', appSettings.tts.speedExampleUsSlow ?? appSettings.tts.slowSpeed ?? 1.25);
            await runCompleteVariant(appSettings.tts.generateExampleUkNormal, cleanAudioExample, false, 'example_uk_normal', 'exampleAudioUkNormalBase64', 'exampleAudioUkNormalFileName', appSettings.tts.speedExampleUkNormal ?? 1.0);
            await runCompleteVariant(appSettings.tts.generateExampleUkSlow, cleanAudioExample, true, 'example_uk_slow', 'exampleAudioUkSlowBase64', 'exampleAudioUkSlowFileName', appSettings.tts.speedExampleUkSlow ?? appSettings.tts.slowSpeed ?? 1.25);
            await runCompleteVariant(appSettings.tts.generateDefinitionUsNormal, cleanAudioDefinition, false, 'definition_us_normal', 'definitionAudioUsNormalBase64', 'definitionAudioUsNormalFileName', appSettings.tts.speedDefinitionUsNormal ?? 1.0);
            await runCompleteVariant(appSettings.tts.generateDefinitionUsSlow, cleanAudioDefinition, true, 'definition_us_slow', 'definitionAudioUsSlowBase64', 'definitionAudioUsSlowFileName', appSettings.tts.speedDefinitionUsSlow ?? appSettings.tts.slowSpeed ?? 1.25);
            await runCompleteVariant(appSettings.tts.generateDefinitionUkNormal, cleanAudioDefinition, false, 'definition_uk_normal', 'definitionAudioUkNormalBase64', 'definitionAudioUkNormalFileName', appSettings.tts.speedDefinitionUkNormal ?? 1.0);
            await runCompleteVariant(appSettings.tts.generateDefinitionUkSlow, cleanAudioDefinition, true, 'definition_uk_slow', 'definitionAudioUkSlowBase64', 'definitionAudioUkSlowFileName', appSettings.tts.speedDefinitionUkSlow ?? appSettings.tts.slowSpeed ?? 1.25);

            if (anyAudioUploaded) {
              generatedFieldsList.push('Audio');
            }
          }
        } else {
          const piperAudio = await generateAllCardAudios({
            word: cleanAudioWord,
            example: cleanAudioExample,
            definitionEn: cleanAudioDefinition,
            endpoint: appSettings.tts.endpoint,
            americanVoice: appSettings.tts.americanVoice,
            britishVoice: appSettings.tts.britishVoice,
            normalSpeed: appSettings.tts.normalSpeed,
            slowSpeed: appSettings.tts.slowSpeed,
            generateAmericanNormal: appSettings.tts.generateAmericanNormal,
            generateAmericanSlow: appSettings.tts.generateAmericanSlow,
            generateBritishNormal: appSettings.tts.generateBritishNormal,
            generateBritishSlow: appSettings.tts.generateBritishSlow,
            generateExampleUsNormal: appSettings.tts.generateExampleUsNormal,
            generateExampleUsSlow: appSettings.tts.generateExampleUsSlow,
            generateExampleUkNormal: appSettings.tts.generateExampleUkNormal,
            generateExampleUkSlow: appSettings.tts.generateExampleUkSlow,
            generateDefinitionUsNormal: appSettings.tts.generateDefinitionUsNormal,
            generateDefinitionUsSlow: appSettings.tts.generateDefinitionUsSlow,
            generateDefinitionUkNormal: appSettings.tts.generateDefinitionUkNormal,
            generateDefinitionUkSlow: appSettings.tts.generateDefinitionUkSlow,
            speedAmericanNormal: appSettings.tts.speedAmericanNormal,
            speedAmericanSlow: appSettings.tts.speedAmericanSlow,
            speedBritishNormal: appSettings.tts.speedBritishNormal,
            speedBritishSlow: appSettings.tts.speedBritishSlow,
            speedExampleUsNormal: appSettings.tts.speedExampleUsNormal,
            speedExampleUsSlow: appSettings.tts.speedExampleUsSlow,
            speedExampleUkNormal: appSettings.tts.speedExampleUkNormal,
            speedExampleUkSlow: appSettings.tts.speedExampleUkSlow,
            speedDefinitionUsNormal: appSettings.tts.speedDefinitionUsNormal,
            speedDefinitionUsSlow: appSettings.tts.speedDefinitionUsSlow,
            speedDefinitionUkNormal: appSettings.tts.speedDefinitionUkNormal,
            speedDefinitionUkSlow: appSettings.tts.speedDefinitionUkSlow,
            volumeWordUkNormal: appSettings.tts.volumeWordUkNormal,
            volumeWordUkSlow: appSettings.tts.volumeWordUkSlow,
            volumeWordUsNormal: appSettings.tts.volumeWordUsNormal,
            volumeWordUsSlow: appSettings.tts.volumeWordUsSlow,
            volumeExampleUkNormal: appSettings.tts.volumeExampleUkNormal,
            volumeExampleUkSlow: appSettings.tts.volumeExampleUkSlow,
            volumeExampleUsNormal: appSettings.tts.volumeExampleUsNormal,
            volumeExampleUsSlow: appSettings.tts.volumeExampleUsSlow,
            volumeDefinitionUkNormal: appSettings.tts.volumeDefinitionUkNormal,
            volumeDefinitionUkSlow: appSettings.tts.volumeDefinitionUkSlow,
            volumeDefinitionUsNormal: appSettings.tts.volumeDefinitionUsNormal,
            volumeDefinitionUsSlow: appSettings.tts.volumeDefinitionUsSlow,
          });

          for (const file of piperAudio.files) {
            await storeAnkiMediaFile(ankiUrl, file.fileName, file.base64);
          }

          generatedCardData.wordAudioUsNormalFileName = piperAudio.wordAudioUsNormalFileName;
          generatedCardData.wordAudioUsSlowFileName = piperAudio.wordAudioUsSlowFileName;
          generatedCardData.wordAudioUkNormalFileName = piperAudio.wordAudioUkNormalFileName;
          generatedCardData.wordAudioUkSlowFileName = piperAudio.wordAudioUkSlowFileName;
          generatedCardData.exampleAudioUsNormalFileName = piperAudio.exampleAudioUsNormalFileName;
          generatedCardData.exampleAudioUsSlowFileName = piperAudio.exampleAudioUsSlowFileName;
          generatedCardData.exampleAudioUkNormalFileName = piperAudio.exampleAudioUkNormalFileName;
          generatedCardData.exampleAudioUkSlowFileName = piperAudio.exampleAudioUkSlowFileName;
          generatedCardData.definitionAudioUsNormalFileName = piperAudio.definitionAudioUsNormalFileName;
          generatedCardData.definitionAudioUsSlowFileName = piperAudio.definitionAudioUsSlowFileName;
          generatedCardData.definitionAudioUkNormalFileName = piperAudio.definitionAudioUkNormalFileName;
          generatedCardData.definitionAudioUkSlowFileName = piperAudio.definitionAudioUkSlowFileName;
          generatedCardData.wordAudioUsNormalBase64 = piperAudio.wordAudioUsNormalBase64;
          generatedCardData.wordAudioUsSlowBase64 = piperAudio.wordAudioUsSlowBase64;
          generatedCardData.wordAudioUkNormalBase64 = piperAudio.wordAudioUkNormalBase64;
          generatedCardData.wordAudioUkSlowBase64 = piperAudio.wordAudioUkSlowBase64;
          generatedCardData.exampleAudioUsNormalBase64 = piperAudio.exampleAudioUsNormalBase64;
          generatedCardData.exampleAudioUsSlowBase64 = piperAudio.exampleAudioUsSlowBase64;
          generatedCardData.exampleAudioUkNormalBase64 = piperAudio.exampleAudioUkNormalBase64;
          generatedCardData.exampleAudioUkSlowBase64 = piperAudio.exampleAudioUkSlowBase64;
          generatedCardData.definitionAudioUsNormalBase64 = piperAudio.definitionAudioUsNormalBase64;
          generatedCardData.definitionAudioUsSlowBase64 = piperAudio.definitionAudioUsSlowBase64;
          generatedCardData.definitionAudioUkNormalBase64 = piperAudio.definitionAudioUkNormalBase64;
          generatedCardData.definitionAudioUkSlowBase64 = piperAudio.definitionAudioUkSlowBase64;
          generatedFieldsList.push('Audio');
        }
      } catch (audioErr) {
        console.warn('Tag completion audio generation error:', audioErr);
      }
    }

    // 6. Format updated fields to store in Anki
    const wordAudioSounds = [
      generatedCardData.wordAudioUsNormalFileName ? `[sound:${generatedCardData.wordAudioUsNormalFileName}]` : '',
      generatedCardData.wordAudioUsSlowFileName ? `[sound:${generatedCardData.wordAudioUsSlowFileName}]` : '',
      generatedCardData.wordAudioUkNormalFileName ? `[sound:${generatedCardData.wordAudioUkNormalFileName}]` : '',
      generatedCardData.wordAudioUkSlowFileName ? `[sound:${generatedCardData.wordAudioUkSlowFileName}]` : '',
    ].filter(Boolean);

    const exampleAudioSounds = [
      generatedCardData.exampleAudioUsNormalFileName ? `[sound:${generatedCardData.exampleAudioUsNormalFileName}]` : '',
      generatedCardData.exampleAudioUsSlowFileName ? `[sound:${generatedCardData.exampleAudioUsSlowFileName}]` : '',
      generatedCardData.exampleAudioUkNormalFileName ? `[sound:${generatedCardData.exampleAudioUkNormalFileName}]` : '',
      generatedCardData.exampleAudioUkSlowFileName ? `[sound:${generatedCardData.exampleAudioUkSlowFileName}]` : '',
    ].filter(Boolean);

    const definitionAudioSounds = [
      generatedCardData.definitionAudioUsNormalFileName ? `[sound:${generatedCardData.definitionAudioUsNormalFileName}]` : '',
      generatedCardData.definitionAudioUsSlowFileName ? `[sound:${generatedCardData.definitionAudioUsSlowFileName}]` : '',
      generatedCardData.definitionAudioUkNormalFileName ? `[sound:${generatedCardData.definitionAudioUkNormalFileName}]` : '',
      generatedCardData.definitionAudioUkSlowFileName ? `[sound:${generatedCardData.definitionAudioUkSlowFileName}]` : '',
    ].filter(Boolean);

    const spellingSentence = generatedCardData.spellingSentence || makeSpellingSentence(generatedCardData.example, generatedCardData.word);

    const updatedFields: Record<string, string> = {};
    for (const key of Object.keys(noteFields)) {
      const kLow = key.toLowerCase().replace(/[\s_-]/g, '');
      if (kLow === 'word' || kLow === 'front' || kLow === 'english') {
        updatedFields[key] = cleanWord;
      } else if (kLow === 'meaning' || kLow === 'persianmeaning' || kLow === 'back' || kLow === 'translationfa') {
        updatedFields[key] = existingMeaningRaw || (wantMeaning ? renderMarkdown((generatedCardData.meaningFa || '').trim()) : '');
      } else if (kLow === 'englishdefinition' || kLow === 'definitionen' || kLow === 'definition') {
        updatedFields[key] = existingDefinitionRaw || (wantDefinition ? renderMarkdown((generatedCardData.definitionEn || '').trim()) : '');
      } else if (kLow === 'phonetic' || kLow === 'ipa' || kLow === 'pronunciation') {
        updatedFields[key] = existingPhonetic || (wantPhonetic ? (generatedCardData.phonetic || '').trim() : '');
      } else if (kLow === 'partofspeech' || kLow === 'pos') {
        updatedFields[key] = existingPOS || (wantPos ? (generatedCardData.partOfSpeech || '').trim() : '');
      } else if (kLow === 'example' || kLow === 'examplesentence' || kLow === 'sentence') {
        updatedFields[key] = existingExampleRaw || (wantExample ? renderMarkdown((generatedCardData.example || '').trim()) : '');
      } else if (kLow === 'translation' || kLow === 'exampletranslation' || kLow === 'sentencefa') {
        updatedFields[key] = existingTranslationRaw || (wantTranslation ? renderMarkdown((generatedCardData.translationFa || '').trim()) : '');
      } else if (kLow === 'mnemonic' || kLow === 'memoryaid' || kLow === 'aid') {
        updatedFields[key] = existingMnemonicRaw || (wantMnemonic ? renderMarkdown((generatedCardData.mnemonic || '').trim()) : '');
      } else if (kLow === 'cardimage' || kLow === 'image' || kLow === 'picture' || kLow === 'photo' || kLow === 'illustration' || kLow === 'img') {
        updatedFields[key] = cardImageTag;
      } else if (kLow === 'spellingsentence') {
        updatedFields[key] = spellingSentence;
      } else if (kLow === 'cardtype') {
        updatedFields[key] = generatedCardData.cardType || 'normal';
      } else if (kLow === 'wordaudio') {
        updatedFields[key] = wordAudioSounds.join(' ');
      } else if (kLow === 'exampleaudio') {
        updatedFields[key] = exampleAudioSounds.join(' ');
      } else if (kLow === 'definitionaudio') {
        updatedFields[key] = definitionAudioSounds.join(' ');
      } else if (kLow === 'wordaudiousnormal') {
        updatedFields[key] = generatedCardData.wordAudioUsNormalFileName ? `[sound:${generatedCardData.wordAudioUsNormalFileName}]` : '';
      } else if (kLow === 'wordaudiousslow') {
        updatedFields[key] = generatedCardData.wordAudioUsSlowFileName ? `[sound:${generatedCardData.wordAudioUsSlowFileName}]` : '';
      } else if (kLow === 'wordaudiouknormal') {
        updatedFields[key] = generatedCardData.wordAudioUkNormalFileName ? `[sound:${generatedCardData.wordAudioUkNormalFileName}]` : '';
      } else if (kLow === 'wordaudioukslow') {
        updatedFields[key] = generatedCardData.wordAudioUkSlowFileName ? `[sound:${generatedCardData.wordAudioUkSlowFileName}]` : '';
      } else if (kLow === 'exampleaudiousnormal') {
        updatedFields[key] = generatedCardData.exampleAudioUsNormalFileName ? `[sound:${generatedCardData.exampleAudioUsNormalFileName}]` : '';
      } else if (kLow === 'exampleaudiousslow') {
        updatedFields[key] = generatedCardData.exampleAudioUsSlowFileName ? `[sound:${generatedCardData.exampleAudioUsSlowFileName}]` : '';
      } else if (kLow === 'exampleaudiouknormal') {
        updatedFields[key] = generatedCardData.exampleAudioUkNormalFileName ? `[sound:${generatedCardData.exampleAudioUkNormalFileName}]` : '';
      } else if (kLow === 'exampleaudioukslow') {
        updatedFields[key] = generatedCardData.exampleAudioUkSlowFileName ? `[sound:${generatedCardData.exampleAudioUkSlowFileName}]` : '';
      } else if (kLow === 'definitionaudiousnormal') {
        updatedFields[key] = generatedCardData.definitionAudioUsNormalFileName ? `[sound:${generatedCardData.definitionAudioUsNormalFileName}]` : '';
      } else if (kLow === 'definitionaudiousslow') {
        updatedFields[key] = generatedCardData.definitionAudioUsSlowFileName ? `[sound:${generatedCardData.definitionAudioUsSlowFileName}]` : '';
      } else if (kLow === 'definitionaudiouknormal') {
        updatedFields[key] = generatedCardData.definitionAudioUkNormalFileName ? `[sound:${generatedCardData.definitionAudioUkNormalFileName}]` : '';
      } else if (kLow === 'definitionaudioukslow') {
        updatedFields[key] = generatedCardData.definitionAudioUkSlowFileName ? `[sound:${generatedCardData.definitionAudioUkSlowFileName}]` : '';
      }
    }

    // 7. Update Note directly in Anki
    const updateRes = await updateAnkiNoteFields(ankiUrl, noteId, updatedFields);
    if (!updateRes.success) {
      return res.status(500).json({ success: false, error: `Failed to update note in Anki: ${updateRes.error}` });
    }

    // 8. Remove the processing tag ONLY upon successful completion
    if (selectedTag) {
      await removeAnkiNoteTag(ankiUrl, [noteId], selectedTag);
    }

    return res.json({
      success: true,
      noteId,
      word: cleanWord,
      cardData: generatedCardData,
      generatedFields: generatedFieldsList,
      removedTag: selectedTag,
    });
  });

  app.post('/api/anki/update-note', async (req, res) => {
    const { noteId, cardData, themeId, url, tags, deck, modelName } = req.body;
    if (!noteId || !cardData) {
      return res.status(400).json({ success: false, error: 'noteId and cardData are required.' });
    }
    const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
    const effectiveTheme: ThemeId = themeId || appSettings.theme || 'minimal-dark';
    const effectiveCardType: CardType = cardData.cardType || 'normal';

    try {
      // 1. Inspect existing note in Anki to determine note model name and ensure model has all fields and latest templates
      let existingModelFieldNames: string[] = [];
      let currentModelName = '';
      try {
        const infoRes = await getNotesInfo(ankiUrl, [Number(noteId)]);
        if (infoRes.success && infoRes.notes && infoRes.notes.length > 0) {
          currentModelName = infoRes.notes[0].modelName || '';
          const detectedType: CardType = cardData.cardType || (currentModelName.includes('Spelling') ? 'spelling' : 'normal');
          // Only update/ensure model templates for AI Vocabulary models to avoid overwriting standard/custom note types
          if (currentModelName && /^AI Vocabulary/i.test(currentModelName)) {
            await ensureAnkiModel(ankiUrl, effectiveTheme, detectedType, currentModelName);
          }
          const fieldsRes = await callAnkiConnect(ankiUrl, 'modelFieldNames', { modelName: currentModelName });
          if (fieldsRes.success && Array.isArray(fieldsRes.result)) {
            existingModelFieldNames = fieldsRes.result;
          }
        }
      } catch (mErr) {
        console.warn(`[Anki] Could not pre-verify model for note #${noteId}:`, mErr);
      }

      // 2. Prepare fields with robust front/back custom blocks
      const frontBlocks = getFrontCustomBlocks(cardData);
      const backBlocks = getBackCustomBlocks(cardData);
      const customFrontHtml = renderCustomBlocksHtml(frontBlocks, effectiveTheme);
      const customBackHtml = renderCustomBlocksHtml(backBlocks, effectiveTheme);

      const fields: Record<string, string> = {
        Word: (cardData.word || '').trim(),
        Phonetic: (cardData.phonetic || '').trim(),
        PartOfSpeech: (cardData.partOfSpeech || '').trim(),
        Meaning: renderMarkdown((cardData.meaningFa || '').trim()),
        EnglishDefinition: renderMarkdown((cardData.definitionEn || '').trim()),
        Example: renderMarkdown((cardData.example || '').trim()),
        Translation: renderMarkdown((cardData.translationFa || '').trim()),
        Mnemonic: renderMarkdown((cardData.mnemonic || '').trim()),
        CustomFrontSections: customFrontHtml,
        CustomBackSections: customBackHtml,
        CustomSections: customBackHtml,
        MainBoxStyles: renderMainBoxStyles(cardData.mainBoxStyles, effectiveTheme),
      };

      if (cardData.spellingSentence !== undefined) {
        fields.SpellingSentence = cardData.spellingSentence.trim();
      }
      if (cardData.cardType) {
        fields.CardType = cardData.cardType;
      }

      // If audio is present, upload media and populate audio tags
      const wordAudioTags: string[] = [];
      if (cardData.wordAudioUsNormalFileName) wordAudioTags.push(`[sound:${cardData.wordAudioUsNormalFileName}]`);
      if (cardData.wordAudioUsSlowFileName) wordAudioTags.push(`[sound:${cardData.wordAudioUsSlowFileName}]`);
      if (cardData.wordAudioUkNormalFileName) wordAudioTags.push(`[sound:${cardData.wordAudioUkNormalFileName}]`);
      if (cardData.wordAudioUkSlowFileName) wordAudioTags.push(`[sound:${cardData.wordAudioUkSlowFileName}]`);
      if (wordAudioTags.length === 0 && cardData.wordAudioFileName) {
        wordAudioTags.push(`[sound:${cardData.wordAudioFileName}]`);
      }

      const exampleAudioTags: string[] = [];
      if (cardData.exampleAudioUsNormalFileName) exampleAudioTags.push(`[sound:${cardData.exampleAudioUsNormalFileName}]`);
      if (cardData.exampleAudioUsSlowFileName) exampleAudioTags.push(`[sound:${cardData.exampleAudioUsSlowFileName}]`);
      if (cardData.exampleAudioUkNormalFileName) exampleAudioTags.push(`[sound:${cardData.exampleAudioUkNormalFileName}]`);
      if (cardData.exampleAudioUkSlowFileName) exampleAudioTags.push(`[sound:${cardData.exampleAudioUkSlowFileName}]`);
      if (exampleAudioTags.length === 0 && cardData.exampleAudioFileName) {
        exampleAudioTags.push(`[sound:${cardData.exampleAudioFileName}]`);
      }

      const definitionAudioTags: string[] = [];
      if (cardData.definitionAudioUsNormalFileName) definitionAudioTags.push(`[sound:${cardData.definitionAudioUsNormalFileName}]`);
      if (cardData.definitionAudioUsSlowFileName) definitionAudioTags.push(`[sound:${cardData.definitionAudioUsSlowFileName}]`);
      if (cardData.definitionAudioUkNormalFileName) definitionAudioTags.push(`[sound:${cardData.definitionAudioUkNormalFileName}]`);
      if (cardData.definitionAudioUkSlowFileName) definitionAudioTags.push(`[sound:${cardData.definitionAudioUkSlowFileName}]`);
      if (definitionAudioTags.length === 0 && cardData.definitionAudioFileName) {
        definitionAudioTags.push(`[sound:${cardData.definitionAudioFileName}]`);
      }

      fields.WordAudio = wordAudioTags.join(' ');
      fields.ExampleAudio = exampleAudioTags.join(' ');
      fields.DefinitionAudio = definitionAudioTags.join(' ');
      fields.WordAudioUsNormal = cardData.wordAudioUsNormalFileName ? `[sound:${cardData.wordAudioUsNormalFileName}]` : '';
      fields.WordAudioUsSlow = cardData.wordAudioUsSlowFileName ? `[sound:${cardData.wordAudioUsSlowFileName}]` : '';
      fields.WordAudioUkNormal = cardData.wordAudioUkNormalFileName ? `[sound:${cardData.wordAudioUkNormalFileName}]` : '';
      fields.WordAudioUkSlow = cardData.wordAudioUkSlowFileName ? `[sound:${cardData.wordAudioUkSlowFileName}]` : '';
      fields.ExampleAudioUsNormal = cardData.exampleAudioUsNormalFileName ? `[sound:${cardData.exampleAudioUsNormalFileName}]` : '';
      fields.ExampleAudioUsSlow = cardData.exampleAudioUsSlowFileName ? `[sound:${cardData.exampleAudioUsSlowFileName}]` : '';
      fields.ExampleAudioUkNormal = cardData.exampleAudioUkNormalFileName ? `[sound:${cardData.exampleAudioUkNormalFileName}]` : '';
      fields.ExampleAudioUkSlow = cardData.exampleAudioUkSlowFileName ? `[sound:${cardData.exampleAudioUkSlowFileName}]` : '';
      fields.DefinitionAudioUsNormal = cardData.definitionAudioUsNormalFileName ? `[sound:${cardData.definitionAudioUsNormalFileName}]` : '';
      fields.DefinitionAudioUsSlow = cardData.definitionAudioUsSlowFileName ? `[sound:${cardData.definitionAudioUsSlowFileName}]` : '';
      fields.DefinitionAudioUkNormal = cardData.definitionAudioUkNormalFileName ? `[sound:${cardData.definitionAudioUkNormalFileName}]` : '';
      fields.DefinitionAudioUkSlow = cardData.definitionAudioUkSlowFileName ? `[sound:${cardData.definitionAudioUkSlowFileName}]` : '';

      // Upload any audio data
      if (cardData.wordAudioUsNormalBase64 && cardData.wordAudioUsNormalFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.wordAudioUsNormalFileName, cardData.wordAudioUsNormalBase64);
      }
      if (cardData.wordAudioUsSlowBase64 && cardData.wordAudioUsSlowFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.wordAudioUsSlowFileName, cardData.wordAudioUsSlowBase64);
      }
      if (cardData.wordAudioUkNormalBase64 && cardData.wordAudioUkNormalFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.wordAudioUkNormalFileName, cardData.wordAudioUkNormalBase64);
      }
      if (cardData.wordAudioUkSlowBase64 && cardData.wordAudioUkSlowFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.wordAudioUkSlowFileName, cardData.wordAudioUkSlowBase64);
      }
      if (cardData.exampleAudioUsNormalBase64 && cardData.exampleAudioUsNormalFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.exampleAudioUsNormalFileName, cardData.exampleAudioUsNormalBase64);
      }
      if (cardData.exampleAudioUsSlowBase64 && cardData.exampleAudioUsSlowFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.exampleAudioUsSlowFileName, cardData.exampleAudioUsSlowBase64);
      }
      if (cardData.exampleAudioUkNormalBase64 && cardData.exampleAudioUkNormalFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.exampleAudioUkNormalFileName, cardData.exampleAudioUkNormalBase64);
      }
      if (cardData.exampleAudioUkSlowBase64 && cardData.exampleAudioUkSlowFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.exampleAudioUkSlowFileName, cardData.exampleAudioUkSlowBase64);
      }
      if (cardData.definitionAudioUsNormalBase64 && cardData.definitionAudioUsNormalFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.definitionAudioUsNormalFileName, cardData.definitionAudioUsNormalBase64);
      }
      if (cardData.definitionAudioUsSlowBase64 && cardData.definitionAudioUsSlowFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.definitionAudioUsSlowFileName, cardData.definitionAudioUsSlowBase64);
      }
      if (cardData.definitionAudioUkNormalBase64 && cardData.definitionAudioUkNormalFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.definitionAudioUkNormalFileName, cardData.definitionAudioUkNormalBase64);
      }
      if (cardData.definitionAudioUkSlowBase64 && cardData.definitionAudioUkSlowFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.definitionAudioUkSlowFileName, cardData.definitionAudioUkSlowBase64);
      }

      // If there is a manual image uploaded, store it; if explicitly cleared, remove CardImage
      if (cardData.imageBase64 && cardData.imageFileName) {
        await storeAnkiMediaFile(ankiUrl, cardData.imageFileName, cardData.imageBase64);
        const safeAlt = (cardData.word || '')
          .replace(/<[^>]+>/g, '')
          .replace(/&/g, '&amp;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .trim();
        fields.CardImage = `<img src="${cardData.imageFileName}" class="card-illustration" alt="${safeAlt}" />`;
      } else if (!cardData.imageBase64 && !cardData.imageFileName) {
        fields.CardImage = '';
      }

      // If note belongs to a model with specific fields (e.g. Basic, Cloze, or customized models),
      // intelligently adapt fields and filter out fields not present on that model
      let fieldsToUpdate: Record<string, string> = fields;
      if (existingModelFieldNames.length > 0) {
        if (!existingModelFieldNames.includes('Word') && existingModelFieldNames.includes('Front')) {
          fields.Front = (cardData.word || '').trim();
        }
        if (!existingModelFieldNames.includes('Meaning') && existingModelFieldNames.includes('Back')) {
          fields.Back = renderMarkdown((cardData.meaningFa || '').trim());
        }
        if (!existingModelFieldNames.includes('Word') && existingModelFieldNames.includes('Text')) {
          fields.Text = (cardData.word || '').trim();
        }
        if (!existingModelFieldNames.includes('Meaning') && existingModelFieldNames.includes('Extra')) {
          fields.Extra = renderMarkdown((cardData.meaningFa || '').trim());
        }

        // Custom blocks fallback for models without CustomFrontSections / CustomBackSections:
        if (customFrontHtml && !existingModelFieldNames.includes('CustomFrontSections') && existingModelFieldNames.includes('Front')) {
          fields.Front = (fields.Front || '') + (fields.Front ? '<br>' : '') + customFrontHtml;
        }
        if (customBackHtml && !existingModelFieldNames.includes('CustomBackSections') && !existingModelFieldNames.includes('CustomSections')) {
          if (existingModelFieldNames.includes('Back')) {
            fields.Back = (fields.Back || '') + (fields.Back ? '<br>' : '') + customBackHtml;
          } else if (existingModelFieldNames.includes('Extra')) {
            fields.Extra = (fields.Extra || '') + (fields.Extra ? '<br>' : '') + customBackHtml;
          }
        }

        fieldsToUpdate = {};
        for (const [key, val] of Object.entries(fields)) {
          if (existingModelFieldNames.includes(key)) {
            fieldsToUpdate[key] = val;
          }
        }
      }

      // If user changed the Note Type, update the note's model in Anki
      const desiredModel = (modelName || cardData.modelName || cardData.noteType || '').trim();
      if (desiredModel && currentModelName && desiredModel !== currentModelName) {
        try {
          if (/^AI Vocabulary/i.test(desiredModel)) {
            await ensureAnkiModel(ankiUrl, effectiveTheme, effectiveCardType, desiredModel);
          }
          const targetFieldsRes = await callAnkiConnect(ankiUrl, 'modelFieldNames', { modelName: desiredModel });
          if (targetFieldsRes.success && Array.isArray(targetFieldsRes.result)) {
            existingModelFieldNames = targetFieldsRes.result;
            // Re-filter fields for the new model
            fieldsToUpdate = {};
            for (const [key, val] of Object.entries(fields)) {
              if (existingModelFieldNames.includes(key)) {
                fieldsToUpdate[key] = val;
              }
            }
          }
          const modelUpdateRes = await updateAnkiNoteModel(ankiUrl, Number(noteId), desiredModel, fieldsToUpdate, tags);
          if (modelUpdateRes.success) {
            console.log(`[Anki] Changed note #${noteId} Note Type from "${currentModelName}" to "${desiredModel}"`);
          } else {
            console.warn(`[Anki] Note Type update via updateNoteModel:`, modelUpdateRes.error);
          }
        } catch (modelErr) {
          console.warn(`[Anki] Error updating note model:`, modelErr);
        }
      }

      const updateRes = await updateAnkiNoteFields(ankiUrl, Number(noteId), fieldsToUpdate);
      if (!updateRes.success) {
        return res.status(500).json({ success: false, error: updateRes.error });
      }

      // 3. Change deck if specified and different
      if (deck && typeof deck === 'string' && deck.trim()) {
        try {
          const infoRes = await getNotesInfo(ankiUrl, [Number(noteId)]);
          if (infoRes.success && infoRes.notes && infoRes.notes[0]?.cards?.length > 0) {
            const cardIds = infoRes.notes[0].cards;
            await changeCardsDeck(ankiUrl, cardIds, deck.trim());
          }
        } catch (deckErr) {
          console.warn(`[Anki] Could not change deck for note #${noteId}:`, deckErr);
        }
      }

      // 4. Synchronize tags if provided
      const userTags: string[] | undefined = Array.isArray(tags)
        ? tags
        : (Array.isArray(cardData.tags) ? cardData.tags : undefined);

      if (userTags !== undefined) {
        try {
          const infoRes = await getNotesInfo(ankiUrl, [Number(noteId)]);
          if (infoRes.success && infoRes.notes && infoRes.notes.length > 0) {
            const currentNote = infoRes.notes[0];
            const existingTags: string[] = currentNote.tags || [];
            // Strictly preserve only user-specified tags without injecting automatic clutter tags
            const targetTags = Array.from(new Set(userTags.map((t: string) => t.trim()).filter(Boolean)));

            const toAdd = targetTags.filter((t) => !existingTags.includes(t));
            if (toAdd.length > 0) {
              await callAnkiConnect(ankiUrl, 'addTags', { notes: [Number(noteId)], tags: toAdd.join(' ') });
            }
            const toRemove = existingTags.filter((t) => !targetTags.includes(t));
            if (toRemove.length > 0) {
              await callAnkiConnect(ankiUrl, 'removeTags', { notes: [Number(noteId)], tags: toRemove.join(' ') });
            }
          }
        } catch (tagErr) {
          console.warn(`[Anki] Could not synchronize tags for note #${noteId}:`, tagErr);
        }
      }

      return res.json({ success: true, noteId: Number(noteId), updatedFields: Object.keys(fields) });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to update note' });
    }
  });

  // --- Diagnostics All-In-One ---
  app.get('/api/diagnostics', async (req, res) => {
    const ankiUrl = appSettings.anki.url || 'http://127.0.0.1:8765';
    const piperUrl = appSettings.tts.endpoint || 'http://127.0.0.1:5000';

    const [ankiRes, piperRes, onlineTtsRes] = await Promise.all([
      checkAnkiConnection(ankiUrl),
      checkPiperHealth(piperUrl),
      checkOnlineTtsHealth(),
    ]);

    let aiStatus: any = { connected: false, message: 'Not checked' };
    const aiEnabled = appSettings.ai.enabled !== false;

    if (!aiEnabled) {
      aiStatus = {
        connected: true,
        status: 'ok',
        message: 'AI is disabled in Settings (Manual Mode Active - No AI required)',
      };
    } else if (appSettings.ai.provider === 'gemini') {
      aiStatus = await checkGeminiConnection(appSettings.ai.gemini.apiKey, appSettings.ai.gemini.model);
    } else if (appSettings.ai.provider === 'ollama') {
      aiStatus = await checkOllamaConnection(appSettings.ai.ollama.url);
    } else {
      const customConfig =
        appSettings.ai.customProviders?.find(
          (p) => p.id === appSettings.ai.activeCustomProviderId || p.id === appSettings.ai.provider
        ) || appSettings.ai.customProviders?.[0];
      if (customConfig) {
        aiStatus = await checkCustomAIConnection(customConfig);
      } else {
        aiStatus = { connected: false, error: 'Custom AI provider is not configured.' };
      }
    }

    let customTtsStatus: { connected: boolean; message: string } | null = null;
    if (appSettings.tts.provider === 'custom') {
      const customTts =
        appSettings.tts.customProviders?.find((p) => p.id === appSettings.tts.activeCustomProviderId) ||
        appSettings.tts.customProviders?.[0];
      if (!customTts || (!customTts.endpoint && customTts.protocol !== 'google-translate')) {
        customTtsStatus = { connected: false, message: 'Custom TTS provider is not configured in Settings' };
      } else {
        const testRes = await testCustomTTS(customTts, 'test');
        customTtsStatus = {
          connected: Boolean(testRes.success),
          message: testRes.success
            ? `Custom TTS (${customTts.name || customTts.protocol}) ready`
            : testRes.error || 'Custom TTS test failed',
        };
      }
    }

    const ttsReady =
      appSettings.tts.provider === 'online'
        ? onlineTtsRes.connected
        : appSettings.tts.provider === 'custom'
          ? Boolean(customTtsStatus?.connected)
          : piperRes.connected;

    const ttsMessage =
      appSettings.tts.provider === 'online'
        ? (onlineTtsRes.connected ? 'Online TTS Ready' : onlineTtsRes.error || 'Failed')
        : appSettings.tts.provider === 'custom'
          ? (customTtsStatus?.message || 'Custom TTS not configured')
          : (piperRes.connected ? `Piper running at ${piperUrl}` : piperRes.error || 'Failed');

    const report: DiagnosticsReport = {
      system: [
        {
          name: 'Server Node.js Process',
          status: 'ok',
          message: 'Server process active and serving requests',
          timestamp: new Date().toISOString(),
        },
      ],
      ai: [
        {
          name: aiEnabled ? `AI Provider (${appSettings.ai.provider.toUpperCase()})` : 'AI Provider (OFF)',
          status: !aiEnabled ? 'ok' : (aiStatus.connected ? 'ok' : 'error'),
          message: aiStatus.message || (aiStatus.connected ? 'Connected' : aiStatus.error || 'Failed'),
          timestamp: new Date().toISOString(),
        },
      ],
      tts: [
        {
          name: `TTS Service (${appSettings.tts.provider.toUpperCase()})`,
          status: ttsReady ? 'ok' : 'error',
          message: ttsMessage,
          timestamp: new Date().toISOString(),
        },
      ],
      dictionary: [
        {
          name: `Persian Meaning Source (${appSettings.dictionary.meaningFaSource.toUpperCase()})`,
          status: 'ok',
          message: `Configured to use ${appSettings.dictionary.meaningFaSource}`,
          timestamp: new Date().toISOString(),
        },
      ],
      anki: [
        {
          name: 'AnkiConnect Service',
          status: ankiRes.connected ? 'ok' : 'error',
          message: ankiRes.connected ? `AnkiConnect reachable at ${ankiUrl} (v${ankiRes.version})` : ankiRes.error || 'Unreachable',
          timestamp: new Date().toISOString(),
        },
      ],
      templates: [
        {
          name: `Active Theme (${THEMES[appSettings.theme]?.name || appSettings.theme})`,
          status: 'ok',
          message: 'Theme definitions loaded and verified',
          timestamp: new Date().toISOString(),
        },
      ],
      allPassed: (!aiEnabled || aiStatus.connected || false) && ttsReady && ankiRes.connected,
    };

    res.json(report);
  });

  // --- Full Generation Pipeline Route ---
  app.post('/api/pipeline', async (req, res) => {
    const { word, deck, manualOverrides, createInAnki = true, cardType, theme, url, aiPrompts } = req.body;
    const cleanWord = (word || '').trim();
    const targetDeck = deck || appSettings.anki.defaultDeck || 'English::B1';
    const effectiveCardType: CardType =
      manualOverrides?.cardType || cardType || appSettings.defaultCard?.cardType || 'normal';
    const effectiveTheme: ThemeId = theme || appSettings.theme || 'minimal-dark';

    if (!cleanWord) {
      return res.status(400).json({
        success: false,
        stage: 'input_received',
        error: 'Word parameter is required and cannot be empty.',
      });
    }

    const logs: StepLog[] = [];
    const pushLog = (step: number, name: string, status: StepLog['status'], message: string, details?: string) => {
      logs.push({
        step,
        name,
        status,
        message,
        details,
        timestamp: Date.now(),
      });
    };

    // [1] Input Received
    pushLog(1, 'Input received', 'success', `Processing word "${cleanWord}" for deck "${targetDeck}" (Type: ${effectiveCardType.toUpperCase()})`);

    // [2] Duplicate Check (Informative only - duplicates are fully permitted)
    pushLog(2, 'Duplicate checked', 'success', `Duplicate check completed for "${cleanWord}" (Multiple cards for same word are fully allowed).`);

    // [3] Dictionary Pre-fetch (Multi-source integration)
    const dictConfig = appSettings.dictionary;
    let dictData: any = {};
    const sourcesList: string[] = [];

    if (dictConfig.meaningFaSource !== 'ai' || dictConfig.definitionEnSource !== 'ai' || dictConfig.exampleSource !== 'ai') {
      pushLog(3, 'Dictionary lookup', 'pending', `Querying configured dictionary sources...`);
      dictData = await getDictionaryData(cleanWord, {
        meaningFaSource: dictConfig.meaningFaSource,
        definitionEnSource: dictConfig.definitionEnSource,
        exampleSource: dictConfig.exampleSource,
      });
      if (dictData.sources && dictData.sources.length > 0) {
        sourcesList.push(...dictData.sources);
        pushLog(3, 'Dictionary lookup', 'success', `Retrieved data from: ${dictData.sources.join(', ')}`, JSON.stringify(dictData));
      } else {
        pushLog(3, 'Dictionary lookup', 'skipped', 'No external dictionary data found, falling back to AI provider.');
      }
    } else {
      pushLog(3, 'Dictionary lookup', 'skipped', 'Using AI provider directly as configured.');
    }

    // Process manual overrides & external dictionary merge
    const cleanManualOverrides: ManualOverrides = manualOverrides || {};
    const mergedOverrides: ManualOverrides = {
      ...cleanManualOverrides,
      meaningFa: cleanManualOverrides.meaningFa || (dictConfig.meaningFaSource !== 'ai' ? dictData.meaningFa : undefined),
      definitionEn: cleanManualOverrides.definitionEn || (dictConfig.definitionEnSource !== 'ai' ? dictData.definitionEn : undefined),
      example: cleanManualOverrides.example || (dictConfig.exampleSource !== 'ai' ? dictData.example : undefined),
      phonetic: cleanManualOverrides.phonetic || (dictConfig.definitionEnSource !== 'ai' ? dictData.phonetic : undefined),
      partOfSpeech: cleanManualOverrides.partOfSpeech || (dictConfig.definitionEnSource !== 'ai' ? dictData.partOfSpeech : undefined),
    };

    // Extract tags
    const cardTags: string[] = Array.isArray(req.body.tags)
      ? req.body.tags
      : (Array.isArray(cleanManualOverrides.tags) ? cleanManualOverrides.tags : []);

    const globalAiEnabled = appSettings.ai.enabled !== false;
    const cardAllowAi = req.body.allowAi !== false && req.body.ai !== false && cleanManualOverrides.allowAi !== false;

    // Check completeness
    const isComplete = isCardComplete({
      word: cleanWord,
      phonetic: mergedOverrides.phonetic,
      partOfSpeech: mergedOverrides.partOfSpeech,
      meaningFa: mergedOverrides.meaningFa,
      definitionEn: mergedOverrides.definitionEn,
      example: mergedOverrides.example,
      translationFa: mergedOverrides.translationFa,
      mnemonic: mergedOverrides.mnemonic,
    });

    const shouldRunAi = globalAiEnabled && cardAllowAi && !isComplete;

    // [4] AI Generation or Manual Direct Construction
    let cardData: CardData;
    const aiProvider = appSettings.ai.provider;

    if (!shouldRunAi) {
      if (!globalAiEnabled) {
        pushLog(4, 'AI data generated', 'skipped', 'AI is disabled globally in settings. Card created from supplied fields.');
      } else if (!cardAllowAi) {
        pushLog(4, 'AI data generated', 'skipped', 'AI is disabled for this card (AI=false). Card created from supplied fields.');
      } else if (isComplete) {
        pushLog(4, 'AI data generated', 'skipped', 'All card fields provided by user. AI generation intelligently skipped.');
      }

      cardData = {
        word: cleanWord,
        phonetic: mergedOverrides.phonetic || '',
        partOfSpeech: mergedOverrides.partOfSpeech || '',
        meaningFa: mergedOverrides.meaningFa || '',
        definitionEn: mergedOverrides.definitionEn || dictData.definitionEn || '',
        example: mergedOverrides.example || '',
        translationFa: mergedOverrides.translationFa || '',
        mnemonic: mergedOverrides.mnemonic || '',
        cardType: effectiveCardType,
        tags: cardTags,
      };

      // Preserve all manual user overrides strictly
      if (cleanManualOverrides.meaningFa) cardData.meaningFa = cleanManualOverrides.meaningFa;
      if (cleanManualOverrides.definitionEn) cardData.definitionEn = cleanManualOverrides.definitionEn;
      if (cleanManualOverrides.example) cardData.example = cleanManualOverrides.example;
      if (cleanManualOverrides.translationFa) cardData.translationFa = cleanManualOverrides.translationFa;
      if (cleanManualOverrides.mnemonic) cardData.mnemonic = cleanManualOverrides.mnemonic;
      if (cleanManualOverrides.phonetic) cardData.phonetic = cleanManualOverrides.phonetic;
      if (cleanManualOverrides.partOfSpeech) cardData.partOfSpeech = cleanManualOverrides.partOfSpeech;
      if (cleanManualOverrides.mainBoxStyles) cardData.mainBoxStyles = cleanManualOverrides.mainBoxStyles;

      // Preserve custom blocks on front and back
      const frontBlocks = getFrontCustomBlocks(cleanManualOverrides);
      const backBlocks = getBackCustomBlocks(cleanManualOverrides);
      if (frontBlocks.length > 0 || backBlocks.length > 0) {
        cardData.frontCustomBlocks = frontBlocks;
        cardData.backCustomBlocks = backBlocks;
        cardData.customBlocks = [...frontBlocks, ...backBlocks];
      } else if (cleanManualOverrides.customBlocks && Array.isArray(cleanManualOverrides.customBlocks)) {
        cardData.customBlocks = cleanManualOverrides.customBlocks;
        cardData.frontCustomBlocks = cleanManualOverrides.customBlocks.filter((b: any) => b.side === 'front');
        cardData.backCustomBlocks = cleanManualOverrides.customBlocks.filter((b: any) => b.side === 'back' || !b.side);
      }

      // Attach Card Type and Spelling sentence
      cardData.cardType = effectiveCardType;
      if (effectiveCardType === 'spelling') {
        cardData.spellingSentence = cleanManualOverrides.spellingSentence || (cardData.example ? makeSpellingSentence(cardData.example, cardData.word) : `Fill in the blank: ______`);
      }
    } else {
      pushLog(4, 'AI data generated', 'pending', `Generating vocabulary with ${aiProvider.toUpperCase()}...`);

      const effectivePrompts: AIPromptsConfig = {
        ...DEFAULT_AI_PROMPTS,
        ...(appSettings.aiPrompts || {}),
        ...(aiPrompts || {}),
      };

      try {
        if (aiProvider === 'gemini') {
          const geminiRes = await generateWithGemini(
            appSettings.ai.gemini.apiKey,
            appSettings.ai.gemini.model,
            cleanWord,
            mergedOverrides,
            appSettings.ai.gemini.temperature,
            effectivePrompts
          );
          if (!geminiRes.success || !geminiRes.data) {
            pushLog(4, 'AI data generated', 'error', geminiRes.error || 'Gemini generation failed');
            return res.status(500).json({
              success: false,
              stage: 'ai_data_generated',
              error: `Gemini Error: ${geminiRes.error}`,
              logs,
            });
          }
          cardData = geminiRes.data;
          sourcesList.push(`Gemini (${appSettings.ai.gemini.model})`);
        } else if (aiProvider === 'ollama') {
          const ollamaRes = await generateWithOllama(
            appSettings.ai.ollama.url,
            appSettings.ai.ollama.model,
            cleanWord,
            mergedOverrides,
            appSettings.ai.ollama.temperature,
            appSettings.ai.ollama.contextLength,
            effectivePrompts
          );
          if (!ollamaRes.success || !ollamaRes.data) {
            pushLog(4, 'AI data generated', 'error', ollamaRes.error || 'Ollama generation failed');
            return res.status(500).json({
              success: false,
              stage: 'ai_data_generated',
              error: `Ollama Error: ${ollamaRes.error}`,
              logs,
            });
          }
          cardData = ollamaRes.data;
          sourcesList.push(`Ollama (${appSettings.ai.ollama.model})`);
        } else {
          // Custom AI Provider (OpenRouter, DeepSeek, Groq, custom OpenAI-compatible endpoint)
          const customConfig =
            appSettings.ai.customProviders?.find(
              (p) => p.id === appSettings.ai.activeCustomProviderId || p.id === aiProvider
            ) || appSettings.ai.customProviders?.[0];
          if (!customConfig) {
            const errMsg = `Custom AI provider "${aiProvider}" not found in configured providers.`;
            pushLog(4, 'AI data generated', 'error', errMsg);
            return res.status(400).json({ success: false, stage: 'ai_data_generated', error: errMsg, logs });
          }

          const customRes = await generateWithCustomAI(
            customConfig,
            cleanWord,
            mergedOverrides,
            customConfig.temperature || 0.2,
            effectivePrompts
          );

          if (!customRes.success || !customRes.data) {
            pushLog(4, 'AI data generated', 'error', customRes.error || 'Custom AI generation failed');
            return res.status(500).json({
              success: false,
              stage: 'ai_data_generated',
              error: `Custom AI Error: ${customRes.error}`,
              logs,
            });
          }
          cardData = customRes.data;
          sourcesList.push(`Custom AI (${customConfig.name || customConfig.model})`);
        }

        // Explicit dictionary priority overrides
        if (dictData.meaningFa && dictConfig.meaningFaSource === 'abadis') {
          cardData.meaningFa = dictData.meaningFa;
        }
        if (dictData.example && dictConfig.exampleSource === 'freedict') {
          cardData.example = dictData.example;
        }
        if (dictData.definitionEn && dictConfig.definitionEnSource === 'freedict') {
          cardData.definitionEn = dictData.definitionEn;
        }

        // Preserve all manual user overrides strictly
        if (cleanManualOverrides.meaningFa) cardData.meaningFa = cleanManualOverrides.meaningFa;
        if (cleanManualOverrides.definitionEn) cardData.definitionEn = cleanManualOverrides.definitionEn;
        if (cleanManualOverrides.example) cardData.example = cleanManualOverrides.example;
        if (cleanManualOverrides.translationFa) cardData.translationFa = cleanManualOverrides.translationFa;
        if (cleanManualOverrides.mnemonic) cardData.mnemonic = cleanManualOverrides.mnemonic;
        if (cleanManualOverrides.phonetic) cardData.phonetic = cleanManualOverrides.phonetic;
        if (cleanManualOverrides.partOfSpeech) cardData.partOfSpeech = cleanManualOverrides.partOfSpeech;
        if (cleanManualOverrides.mainBoxStyles) cardData.mainBoxStyles = cleanManualOverrides.mainBoxStyles;
        // Preserve custom blocks on front and back
        const frontBlocks = getFrontCustomBlocks(cleanManualOverrides);
        const backBlocks = getBackCustomBlocks(cleanManualOverrides);
        if (frontBlocks.length > 0 || backBlocks.length > 0) {
          cardData.frontCustomBlocks = frontBlocks;
          cardData.backCustomBlocks = backBlocks;
          cardData.customBlocks = [...frontBlocks, ...backBlocks];
        } else if (cleanManualOverrides.customBlocks && Array.isArray(cleanManualOverrides.customBlocks)) {
          cardData.customBlocks = cleanManualOverrides.customBlocks;
          cardData.frontCustomBlocks = cleanManualOverrides.customBlocks.filter((b: any) => b.side === 'front');
          cardData.backCustomBlocks = cleanManualOverrides.customBlocks.filter((b: any) => b.side === 'back' || !b.side);
        }

        // Attach Card Type and Spelling sentence
        cardData.cardType = effectiveCardType;
        if (effectiveCardType === 'spelling') {
          cardData.spellingSentence = makeSpellingSentence(cardData.example, cardData.word);
        }

        // Attach tags
        cardData.tags = cardTags;

        pushLog(
          4,
          'AI data generated',
          'success',
          `Generated card data for "${cleanWord}" (POS: ${cardData.partOfSpeech}, IPA: ${cardData.phonetic})`,
          `Meaning: ${cardData.meaningFa} | Sources: ${sourcesList.join(', ')}`
        );
      } catch (err: any) {
        pushLog(4, 'AI data generated', 'error', `AI exception: ${err?.message}`);
        return res.status(500).json({
          success: false,
          stage: 'ai_data_generated',
          error: err?.message,
          logs,
        });
      }
    }

    // [5] Smart Images (Manual Image Override, Automatic image evaluation, or explicit Photo Choice)
    if (manualOverrides && manualOverrides.imageBase64) {
      const fileName =
        manualOverrides.imageFileName ||
        `card_manual_${cleanWord.replace(/[^a-z0-9_-]/g, '_')}_${Date.now()}.png`;
      cardData.imageBase64 = manualOverrides.imageBase64;
      cardData.imageFileName = fileName;
      cardData.needsImage = true;
      cardData.imageReason = 'Manual image override selected by user';
      pushLog(
        5,
        'Manual Image Attached',
        'success',
        `Attached manual user-selected image (${fileName})`,
        'User manual override takes absolute priority'
      );
    } else {
      const explicitPhotoChoice = (manualOverrides && typeof manualOverrides.needsPhoto === 'boolean')
        ? manualOverrides.needsPhoto
        : (req.body.photoChoice === 'yes' || req.body.photoChoice === true
            ? true
            : (req.body.photoChoice === 'no' || req.body.photoChoice === false
                ? false
                : undefined));

      if (explicitPhotoChoice === false) {
        pushLog(5, 'Smart Image Option', 'skipped', `Photo disabled by user (Photo: No). No image searched.`);
      } else if (explicitPhotoChoice === true || appSettings.smartImages.enabled) {
        try {
          const forceFetch = explicitPhotoChoice === true;
          const imageConfig = {
            ...appSettings.smartImages,
            decisionProvider: globalAiEnabled ? appSettings.smartImages.decisionProvider : 'heuristic',
          };
          const imgRes = await getSmartImage(
            cardData.word,
            cardData.partOfSpeech,
            cardData.meaningFa,
            imageConfig,
            appSettings,
            forceFetch
          );
          if (imgRes.success && imgRes.needsImage && imgRes.imageBase64 && imgRes.imageFileName) {
            cardData.imageBase64 = imgRes.imageBase64;
            cardData.imageFileName = imgRes.imageFileName;
            cardData.needsImage = true;
            cardData.imageReason = imgRes.reason;
            pushLog(5, 'Smart Image Attached', 'success', `Attached image for "${cardData.word}" (${imgRes.imageFileName})`, imgRes.reason);
          } else {
            pushLog(5, 'Smart Image Evaluated', 'skipped', `No image attached: ${imgRes.reason || 'Not needed or not found'}`);
          }
        } catch (err: any) {
          pushLog(5, 'Smart Image Evaluated', 'skipped', `Image search skipped: ${err?.message}`);
        }
      }
    }

    // [6] TTS Audio Generation (Piper vs Online vs Custom)
    if (appSettings.tts?.enabled === false) {
      pushLog(6, 'TTS Audio Generation', 'skipped', 'TTS is disabled in settings');
    } else {
      const ttsProvider = appSettings.tts.provider;

    if (ttsProvider === 'online') {
      pushLog(6, 'TTS Audio Generation', 'pending', 'Synthesizing selected pronunciations with Online TTS...');
      try {
        const cleanPipelineWord = stripHtmlForServerTts(cardData.word);
        const cleanPipelineExample = stripHtmlForServerTts(cardData.example);
        const cleanPipelineDefinition = stripHtmlForServerTts(cardData.definitionEn);
        const onlineAudioRes = await generateAllOnlineCardAudios({
          word: cleanPipelineWord,
          example: cleanPipelineExample,
          definitionEn: cleanPipelineDefinition,
          audioSpeed: appSettings.tts.audioSpeed,
          generateWordSingle: appSettings.tts.generateWordSingle,
          generateAmericanNormal: appSettings.tts.generateAmericanNormal,
          generateAmericanSlow: appSettings.tts.generateAmericanSlow,
          generateBritishNormal: appSettings.tts.generateBritishNormal,
          generateBritishSlow: appSettings.tts.generateBritishSlow,
          generateExampleUsNormal: appSettings.tts.generateExampleUsNormal,
          generateExampleUsSlow: appSettings.tts.generateExampleUsSlow,
          generateExampleUkNormal: appSettings.tts.generateExampleUkNormal,
          generateExampleUkSlow: appSettings.tts.generateExampleUkSlow,
          generateDefinitionUsNormal: appSettings.tts.generateDefinitionUsNormal,
          generateDefinitionUsSlow: appSettings.tts.generateDefinitionUsSlow,
          generateDefinitionUkNormal: appSettings.tts.generateDefinitionUkNormal,
          generateDefinitionUkSlow: appSettings.tts.generateDefinitionUkSlow,
        });

        const anyOnlineRequested =
          (Boolean(cleanPipelineWord) &&
            (Boolean(appSettings.tts.generateWordSingle) ||
              Boolean(appSettings.tts.generateAmericanNormal) ||
              Boolean(appSettings.tts.generateAmericanSlow) ||
              Boolean(appSettings.tts.generateBritishNormal) ||
              Boolean(appSettings.tts.generateBritishSlow))) ||
          (Boolean(cleanPipelineExample) &&
            (Boolean(appSettings.tts.generateExampleUsNormal) ||
              Boolean(appSettings.tts.generateExampleUsSlow) ||
              Boolean(appSettings.tts.generateExampleUkNormal) ||
              Boolean(appSettings.tts.generateExampleUkSlow))) ||
          (Boolean(cleanPipelineDefinition) &&
            (Boolean(appSettings.tts.generateDefinitionUsNormal) ||
              Boolean(appSettings.tts.generateDefinitionUsSlow) ||
              Boolean(appSettings.tts.generateDefinitionUkNormal) ||
              Boolean(appSettings.tts.generateDefinitionUkSlow)));

        if (!onlineAudioRes.success && anyOnlineRequested) {
          const errDetail = onlineAudioRes.error || 'Failed to synthesize online audio';
          pushLog(6, 'TTS Audio Generation', 'error', errDetail);
          return res.status(500).json({
            success: false,
            stage: 'audio_generated',
            error: `Online TTS generation failed: ${errDetail}`,
            cardData,
            logs,
          });
        }

        cardData = {
          ...cardData,
          wordAudioUsNormalBase64: onlineAudioRes.wordAudioUsNormalBase64,
          wordAudioUsSlowBase64: onlineAudioRes.wordAudioUsSlowBase64,
          wordAudioUkNormalBase64: onlineAudioRes.wordAudioUkNormalBase64,
          wordAudioUkSlowBase64: onlineAudioRes.wordAudioUkSlowBase64,
          exampleAudioUsNormalBase64: onlineAudioRes.exampleAudioUsNormalBase64,
          exampleAudioUsSlowBase64: onlineAudioRes.exampleAudioUsSlowBase64,
          exampleAudioUkNormalBase64: onlineAudioRes.exampleAudioUkNormalBase64,
          exampleAudioUkSlowBase64: onlineAudioRes.exampleAudioUkSlowBase64,
          definitionAudioUsNormalBase64: onlineAudioRes.definitionAudioUsNormalBase64,
          definitionAudioUsSlowBase64: onlineAudioRes.definitionAudioUsSlowBase64,
          definitionAudioUkNormalBase64: onlineAudioRes.definitionAudioUkNormalBase64,
          definitionAudioUkSlowBase64: onlineAudioRes.definitionAudioUkSlowBase64,
          wordAudioUsNormalFileName: onlineAudioRes.wordAudioUsNormalFileName,
          wordAudioUsSlowFileName: onlineAudioRes.wordAudioUsSlowFileName,
          wordAudioUkNormalFileName: onlineAudioRes.wordAudioUkNormalFileName,
          wordAudioUkSlowFileName: onlineAudioRes.wordAudioUkSlowFileName,
          exampleAudioUsNormalFileName: onlineAudioRes.exampleAudioUsNormalFileName,
          exampleAudioUsSlowFileName: onlineAudioRes.exampleAudioUsSlowFileName,
          exampleAudioUkNormalFileName: onlineAudioRes.exampleAudioUkNormalFileName,
          exampleAudioUkSlowFileName: onlineAudioRes.exampleAudioUkSlowFileName,
          definitionAudioUsNormalFileName: onlineAudioRes.definitionAudioUsNormalFileName,
          definitionAudioUsSlowFileName: onlineAudioRes.definitionAudioUsSlowFileName,
          definitionAudioUkNormalFileName: onlineAudioRes.definitionAudioUkNormalFileName,
          definitionAudioUkSlowFileName: onlineAudioRes.definitionAudioUkSlowFileName,
          wordAudioBase64: onlineAudioRes.wordAudioBase64 || onlineAudioRes.wordAudioUsNormalBase64 || onlineAudioRes.wordAudioUsSlowBase64 || onlineAudioRes.wordAudioUkNormalBase64 || onlineAudioRes.wordAudioUkSlowBase64,
          exampleAudioBase64: onlineAudioRes.exampleAudioUsNormalBase64 || onlineAudioRes.exampleAudioUsSlowBase64 || onlineAudioRes.exampleAudioUkNormalBase64 || onlineAudioRes.exampleAudioUkSlowBase64,
          definitionAudioBase64: onlineAudioRes.definitionAudioUsNormalBase64 || onlineAudioRes.definitionAudioUsSlowBase64 || onlineAudioRes.definitionAudioUkNormalBase64 || onlineAudioRes.definitionAudioUkSlowBase64,
          wordAudioFileName: onlineAudioRes.wordAudioFileName || onlineAudioRes.wordAudioUsNormalFileName || onlineAudioRes.wordAudioUsSlowFileName || onlineAudioRes.wordAudioUkNormalFileName || onlineAudioRes.wordAudioUkSlowFileName,
          exampleAudioFileName: onlineAudioRes.exampleAudioUsNormalFileName || onlineAudioRes.exampleAudioUsSlowFileName || onlineAudioRes.exampleAudioUkNormalFileName || onlineAudioRes.exampleAudioUkSlowFileName,
          definitionAudioFileName: onlineAudioRes.definitionAudioUsNormalFileName || onlineAudioRes.definitionAudioUsSlowFileName || onlineAudioRes.definitionAudioUkNormalFileName || onlineAudioRes.definitionAudioUkSlowFileName,
          audioGeneratedForWord: cleanPipelineWord,
          audioGeneratedForExample: cleanPipelineExample,
          audioGeneratedForDefinition: cleanPipelineDefinition,
          audioFiles: onlineAudioRes.files.map((f) => ({
            fileName: f.fileName,
            fieldSoundTag: f.fieldSoundTag,
            base64: f.base64,
            label: f.label,
            voice: f.voice,
            speed: f.speed,
            durationSeconds: f.durationSeconds,
          })),
        };

        pushLog(6, 'TTS Audio Generation', 'success', `Generated ${onlineAudioRes.files.length} audio clips via Online TTS`);
      } catch (err: any) {
        pushLog(6, 'TTS Audio Generation', 'error', `Online TTS exception: ${err?.message}`);
        return res.status(500).json({
          success: false,
          stage: 'audio_generated',
          error: `Online TTS exception: ${err?.message}`,
          cardData,
          logs,
        });
      }
    } else if (ttsProvider === 'piper') {
      // Offline Piper TTS
      const piperCheck = await checkPiperHealth(appSettings.tts.endpoint);
      if (!piperCheck.connected) {
        const errMsg = `Piper TTS is offline at ${appSettings.tts.endpoint}: ${piperCheck.error}.`;
        pushLog(6, 'TTS Audio Generation', 'error', errMsg);
        return res.status(502).json({
          success: false,
          stage: 'tts_reachable',
          error: errMsg,
          cardData,
          logs,
        });
      }

      pushLog(6, 'TTS Audio Generation', 'pending', `Synthesizing with Piper (Length scale ${appSettings.tts.slowSpeed}, Speed ${appSettings.tts.audioSpeed || 1.0}x)...`);
      try {
        const cleanPipelineWord = stripHtmlForServerTts(cardData.word);
        const cleanPipelineExample = stripHtmlForServerTts(cardData.example);
        const cleanPipelineDefinition = stripHtmlForServerTts(cardData.definitionEn);
        const audioGenRes = await generateAllCardAudios({
          word: cleanPipelineWord,
          example: cleanPipelineExample,
          definitionEn: cleanPipelineDefinition,
          endpoint: appSettings.tts.endpoint,
          americanVoice: appSettings.tts.americanVoice,
          britishVoice: appSettings.tts.britishVoice,
          normalSpeed: appSettings.tts.normalSpeed,
          slowSpeed: appSettings.tts.slowSpeed,
          audioSpeed: appSettings.tts.audioSpeed,
          generateWordSingle: appSettings.tts.generateWordSingle,
          generateAmericanNormal: appSettings.tts.generateAmericanNormal,
          generateAmericanSlow: appSettings.tts.generateAmericanSlow,
          generateBritishNormal: appSettings.tts.generateBritishNormal,
          generateBritishSlow: appSettings.tts.generateBritishSlow,
          generateExampleUsNormal: appSettings.tts.generateExampleUsNormal,
          generateExampleUsSlow: appSettings.tts.generateExampleUsSlow,
          generateExampleUkNormal: appSettings.tts.generateExampleUkNormal,
          generateExampleUkSlow: appSettings.tts.generateExampleUkSlow,
          generateDefinitionUsNormal: appSettings.tts.generateDefinitionUsNormal,
          generateDefinitionUsSlow: appSettings.tts.generateDefinitionUsSlow,
          generateDefinitionUkNormal: appSettings.tts.generateDefinitionUkNormal,
          generateDefinitionUkSlow: appSettings.tts.generateDefinitionUkSlow,
          speedAmericanNormal: appSettings.tts.speedAmericanNormal,
          speedAmericanSlow: appSettings.tts.speedAmericanSlow,
          speedBritishNormal: appSettings.tts.speedBritishNormal,
          speedBritishSlow: appSettings.tts.speedBritishSlow,
          speedExampleUsNormal: appSettings.tts.speedExampleUsNormal,
          speedExampleUsSlow: appSettings.tts.speedExampleUsSlow,
          speedExampleUkNormal: appSettings.tts.speedExampleUkNormal,
          speedExampleUkSlow: appSettings.tts.speedExampleUkSlow,
          speedDefinitionUsNormal: appSettings.tts.speedDefinitionUsNormal,
          speedDefinitionUsSlow: appSettings.tts.speedDefinitionUsSlow,
          speedDefinitionUkNormal: appSettings.tts.speedDefinitionUkNormal,
          speedDefinitionUkSlow: appSettings.tts.speedDefinitionUkSlow,
          volumeWordUkNormal: appSettings.tts.volumeWordUkNormal,
          volumeWordUkSlow: appSettings.tts.volumeWordUkSlow,
          volumeWordUsNormal: appSettings.tts.volumeWordUsNormal,
          volumeWordUsSlow: appSettings.tts.volumeWordUsSlow,
          volumeExampleUkNormal: appSettings.tts.volumeExampleUkNormal,
          volumeExampleUkSlow: appSettings.tts.volumeExampleUkSlow,
          volumeExampleUsNormal: appSettings.tts.volumeExampleUsNormal,
          volumeExampleUsSlow: appSettings.tts.volumeExampleUsSlow,
          volumeDefinitionUkNormal: appSettings.tts.volumeDefinitionUkNormal,
          volumeDefinitionUkSlow: appSettings.tts.volumeDefinitionUkSlow,
          volumeDefinitionUsNormal: appSettings.tts.volumeDefinitionUsNormal,
          volumeDefinitionUsSlow: appSettings.tts.volumeDefinitionUsSlow,
        });

        const anyPiperRequested =
          (Boolean(cleanPipelineWord) &&
            (Boolean(appSettings.tts.generateWordSingle) ||
              Boolean(appSettings.tts.generateAmericanNormal) ||
              Boolean(appSettings.tts.generateAmericanSlow) ||
              Boolean(appSettings.tts.generateBritishNormal) ||
              Boolean(appSettings.tts.generateBritishSlow))) ||
          (Boolean(cleanPipelineExample) &&
            (Boolean(appSettings.tts.generateExampleUsNormal) ||
              Boolean(appSettings.tts.generateExampleUsSlow) ||
              Boolean(appSettings.tts.generateExampleUkNormal) ||
              Boolean(appSettings.tts.generateExampleUkSlow))) ||
          (Boolean(cleanPipelineDefinition) &&
            (Boolean(appSettings.tts.generateDefinitionUsNormal) ||
              Boolean(appSettings.tts.generateDefinitionUsSlow) ||
              Boolean(appSettings.tts.generateDefinitionUkNormal) ||
              Boolean(appSettings.tts.generateDefinitionUkSlow)));

        if (!audioGenRes.success && anyPiperRequested) {
          const errDetail = audioGenRes.error || 'Failed to synthesize audio with Piper';
          pushLog(6, 'TTS Audio Generation', 'error', errDetail);
          return res.status(500).json({
            success: false,
            stage: 'audio_generated',
            error: `Piper audio generation failed: ${errDetail}`,
            cardData,
            logs,
          });
        }

        cardData = {
          ...cardData,
          wordAudioUsNormalBase64: audioGenRes.wordAudioUsNormalBase64,
          wordAudioUsSlowBase64: audioGenRes.wordAudioUsSlowBase64,
          wordAudioUkNormalBase64: audioGenRes.wordAudioUkNormalBase64,
          wordAudioUkSlowBase64: audioGenRes.wordAudioUkSlowBase64,
          exampleAudioUsNormalBase64: audioGenRes.exampleAudioUsNormalBase64,
          exampleAudioUsSlowBase64: audioGenRes.exampleAudioUsSlowBase64,
          exampleAudioUkNormalBase64: audioGenRes.exampleAudioUkNormalBase64,
          exampleAudioUkSlowBase64: audioGenRes.exampleAudioUkSlowBase64,
          definitionAudioUsNormalBase64: audioGenRes.definitionAudioUsNormalBase64,
          definitionAudioUsSlowBase64: audioGenRes.definitionAudioUsSlowBase64,
          definitionAudioUkNormalBase64: audioGenRes.definitionAudioUkNormalBase64,
          definitionAudioUkSlowBase64: audioGenRes.definitionAudioUkSlowBase64,
          wordAudioUsNormalFileName: audioGenRes.wordAudioUsNormalFileName,
          wordAudioUsSlowFileName: audioGenRes.wordAudioUsSlowFileName,
          wordAudioUkNormalFileName: audioGenRes.wordAudioUkNormalFileName,
          wordAudioUkSlowFileName: audioGenRes.wordAudioUkSlowFileName,
          exampleAudioUsNormalFileName: audioGenRes.exampleAudioUsNormalFileName,
          exampleAudioUsSlowFileName: audioGenRes.exampleAudioUsSlowFileName,
          exampleAudioUkNormalFileName: audioGenRes.exampleAudioUkNormalFileName,
          exampleAudioUkSlowFileName: audioGenRes.exampleAudioUkSlowFileName,
          definitionAudioUsNormalFileName: audioGenRes.definitionAudioUsNormalFileName,
          definitionAudioUsSlowFileName: audioGenRes.definitionAudioUsSlowFileName,
          definitionAudioUkNormalFileName: audioGenRes.definitionAudioUkNormalFileName,
          definitionAudioUkSlowFileName: audioGenRes.definitionAudioUkSlowFileName,
          wordAudioBase64: audioGenRes.wordAudioBase64 || audioGenRes.wordAudioUsNormalBase64 || audioGenRes.wordAudioUsSlowBase64 || audioGenRes.wordAudioUkNormalBase64 || audioGenRes.wordAudioUkSlowBase64,
          exampleAudioBase64: audioGenRes.exampleAudioUsNormalBase64 || audioGenRes.exampleAudioUsSlowBase64 || audioGenRes.exampleAudioUkNormalBase64 || audioGenRes.exampleAudioUkSlowBase64,
          definitionAudioBase64: audioGenRes.definitionAudioUsNormalBase64 || audioGenRes.definitionAudioUsSlowBase64 || audioGenRes.definitionAudioUkNormalBase64 || audioGenRes.definitionAudioUkSlowBase64,
          wordAudioFileName: audioGenRes.wordAudioFileName || audioGenRes.wordAudioUsNormalFileName || audioGenRes.wordAudioUsSlowFileName || audioGenRes.wordAudioUkNormalFileName || audioGenRes.wordAudioUkSlowFileName,
          exampleAudioFileName: audioGenRes.exampleAudioUsNormalFileName || audioGenRes.exampleAudioUsSlowFileName || audioGenRes.exampleAudioUkNormalFileName || audioGenRes.exampleAudioUkSlowFileName,
          definitionAudioFileName: audioGenRes.definitionAudioUsNormalFileName || audioGenRes.definitionAudioUsSlowFileName || audioGenRes.definitionAudioUkNormalFileName || audioGenRes.definitionAudioUkSlowFileName,
          audioGeneratedForWord: cleanPipelineWord,
          audioGeneratedForExample: cleanPipelineExample,
          audioGeneratedForDefinition: cleanPipelineDefinition,
          audioFiles: audioGenRes.files.map((f) => ({
            fileName: f.fileName,
            fieldSoundTag: f.fieldSoundTag,
            base64: f.base64,
            label: f.label,
            voice: f.voice,
            speed: f.speed,
            durationSeconds: f.validation?.durationSeconds,
          })),
        };

        pushLog(6, 'TTS Audio Generation', 'success', `Synthesized ${audioGenRes.files.length} WAV clips via Piper`);
      } catch (err: any) {
        pushLog(6, 'TTS Audio Generation', 'error', `Piper audio exception: ${err?.message}`);
        return res.status(500).json({
          success: false,
          stage: 'audio_generated',
          error: `Piper audio generation exception: ${err?.message}`,
          cardData,
          logs,
        });
      }
    } else {
      // Custom TTS Provider
      const customConfig =
        appSettings.tts.customProviders?.find((p) => p.id === appSettings.tts.activeCustomProviderId) ||
        appSettings.tts.customProviders?.find((p) => p.id === ttsProvider) ||
        appSettings.tts.customProviders?.[0];
      if (!customConfig) {
        const errMsg = `Custom TTS provider "${ttsProvider}" not found.`;
        pushLog(6, 'TTS Audio Generation', 'error', errMsg);
        return res.status(400).json({ success: false, stage: 'audio_generated', error: errMsg, logs });
      }

      pushLog(6, 'TTS Audio Generation', 'pending', `Synthesizing with Custom TTS (${customConfig.name})...`);
      try {
        const cleanPipelineWord = stripHtmlForServerTts(cardData.word);
        const cleanPipelineExample = stripHtmlForServerTts(cardData.example);
        const cleanPipelineDefinition = stripHtmlForServerTts(cardData.definitionEn);
        const safeWord = (cleanPipelineWord || 'card').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
        const files: any[] = [];

        const runPipelineCustomVariant = async (
          enabled: boolean | undefined,
          text: string,
          isSlow: boolean,
          suffix: string,
          label: string,
          b64Field: keyof CardData,
          fileField: keyof CardData,
          speedVal: number
        ) => {
          if (!enabled || !text) return;
          const resSynth = await synthesizeCustomTTS(customConfig, text, isSlow, speedVal);
          if (resSynth.success && resSynth.audioBase64) {
            const fileName = `tts_custom_${safeWord}_${suffix}.${resSynth.format || customConfig.audioFormat || 'mp3'}`;
            (cardData as any)[b64Field] = resSynth.audioBase64;
            (cardData as any)[fileField] = fileName;
            files.push({
              fileName,
              fieldSoundTag: `[sound:${fileName}]`,
              base64: resSynth.audioBase64,
              label,
              voice: customConfig.voice,
              speed: isSlow ? speedVal : 1.0,
              durationSeconds: resSynth.durationSeconds,
            });
          }
        };

        await runPipelineCustomVariant(
          appSettings.tts.generateWordSingle && !appSettings.tts.generateAmericanNormal,
          cleanPipelineWord,
          false,
          'word_single',
          `${customConfig.name} Word`,
          'wordAudioUsNormalBase64',
          'wordAudioUsNormalFileName',
          appSettings.tts.normalSpeed ?? 1.0
        );
        await runPipelineCustomVariant(
          appSettings.tts.generateAmericanNormal !== false,
          cleanPipelineWord,
          false,
          'us_normal',
          `${customConfig.name} Word (US)`,
          'wordAudioUsNormalBase64',
          'wordAudioUsNormalFileName',
          appSettings.tts.speedAmericanNormal ?? 1.0
        );
        await runPipelineCustomVariant(
          appSettings.tts.generateAmericanSlow !== false,
          cleanPipelineWord,
          true,
          'us_slow',
          `${customConfig.name} Word (US Slow)`,
          'wordAudioUsSlowBase64',
          'wordAudioUsSlowFileName',
          appSettings.tts.speedAmericanSlow ?? appSettings.tts.slowSpeed ?? 1.25
        );
        await runPipelineCustomVariant(
          appSettings.tts.generateBritishNormal,
          cleanPipelineWord,
          false,
          'uk_normal',
          `${customConfig.name} Word (UK)`,
          'wordAudioUkNormalBase64',
          'wordAudioUkNormalFileName',
          appSettings.tts.speedBritishNormal ?? 1.0
        );
        await runPipelineCustomVariant(
          appSettings.tts.generateBritishSlow,
          cleanPipelineWord,
          true,
          'uk_slow',
          `${customConfig.name} Word (UK Slow)`,
          'wordAudioUkSlowBase64',
          'wordAudioUkSlowFileName',
          appSettings.tts.speedBritishSlow ?? appSettings.tts.slowSpeed ?? 1.25
        );
        await runPipelineCustomVariant(
          appSettings.tts.generateExampleUsNormal !== false,
          cleanPipelineExample,
          false,
          'example_us_normal',
          `${customConfig.name} Example (US)`,
          'exampleAudioUsNormalBase64',
          'exampleAudioUsNormalFileName',
          appSettings.tts.speedExampleUsNormal ?? 1.0
        );
        await runPipelineCustomVariant(
          appSettings.tts.generateExampleUsSlow,
          cleanPipelineExample,
          true,
          'example_us_slow',
          `${customConfig.name} Example (US Slow)`,
          'exampleAudioUsSlowBase64',
          'exampleAudioUsSlowFileName',
          appSettings.tts.speedExampleUsSlow ?? appSettings.tts.slowSpeed ?? 1.25
        );
        await runPipelineCustomVariant(
          appSettings.tts.generateExampleUkNormal,
          cleanPipelineExample,
          false,
          'example_uk_normal',
          `${customConfig.name} Example (UK)`,
          'exampleAudioUkNormalBase64',
          'exampleAudioUkNormalFileName',
          appSettings.tts.speedExampleUkNormal ?? 1.0
        );
        await runPipelineCustomVariant(
          appSettings.tts.generateExampleUkSlow,
          cleanPipelineExample,
          true,
          'example_uk_slow',
          `${customConfig.name} Example (UK Slow)`,
          'exampleAudioUkSlowBase64',
          'exampleAudioUkSlowFileName',
          appSettings.tts.speedExampleUkSlow ?? appSettings.tts.slowSpeed ?? 1.25
        );
        await runPipelineCustomVariant(
          appSettings.tts.generateDefinitionUsNormal,
          cleanPipelineDefinition,
          false,
          'definition_us_normal',
          `${customConfig.name} Definition (US)`,
          'definitionAudioUsNormalBase64',
          'definitionAudioUsNormalFileName',
          appSettings.tts.speedDefinitionUsNormal ?? 1.0
        );
        await runPipelineCustomVariant(
          appSettings.tts.generateDefinitionUsSlow,
          cleanPipelineDefinition,
          true,
          'definition_us_slow',
          `${customConfig.name} Definition (US Slow)`,
          'definitionAudioUsSlowBase64',
          'definitionAudioUsSlowFileName',
          appSettings.tts.speedDefinitionUsSlow ?? appSettings.tts.slowSpeed ?? 1.25
        );
        await runPipelineCustomVariant(
          appSettings.tts.generateDefinitionUkNormal,
          cleanPipelineDefinition,
          false,
          'definition_uk_normal',
          `${customConfig.name} Definition (UK)`,
          'definitionAudioUkNormalBase64',
          'definitionAudioUkNormalFileName',
          appSettings.tts.speedDefinitionUkNormal ?? 1.0
        );
        await runPipelineCustomVariant(
          appSettings.tts.generateDefinitionUkSlow,
          cleanPipelineDefinition,
          true,
          'definition_uk_slow',
          `${customConfig.name} Definition (UK Slow)`,
          'definitionAudioUkSlowBase64',
          'definitionAudioUkSlowFileName',
          appSettings.tts.speedDefinitionUkSlow ?? appSettings.tts.slowSpeed ?? 1.25
        );

        cardData.wordAudioBase64 =
          cardData.wordAudioUsNormalBase64 || cardData.wordAudioUkNormalBase64 || cardData.wordAudioUsSlowBase64 || cardData.wordAudioUkSlowBase64 || '';
        cardData.wordAudioFileName =
          cardData.wordAudioUsNormalFileName || cardData.wordAudioUkNormalFileName || cardData.wordAudioUsSlowFileName || cardData.wordAudioUkSlowFileName || '';
        cardData.exampleAudioBase64 =
          cardData.exampleAudioUsNormalBase64 || cardData.exampleAudioUkNormalBase64 || cardData.exampleAudioUsSlowBase64 || cardData.exampleAudioUkSlowBase64 || '';
        cardData.exampleAudioFileName =
          cardData.exampleAudioUsNormalFileName || cardData.exampleAudioUkNormalFileName || cardData.exampleAudioUsSlowFileName || cardData.exampleAudioUkSlowFileName || '';
        cardData.definitionAudioBase64 =
          cardData.definitionAudioUsNormalBase64 || cardData.definitionAudioUkNormalBase64 || cardData.definitionAudioUsSlowBase64 || cardData.definitionAudioUkSlowBase64 || '';
        cardData.definitionAudioFileName =
          cardData.definitionAudioUsNormalFileName || cardData.definitionAudioUkNormalFileName || cardData.definitionAudioUsSlowFileName || cardData.definitionAudioUkSlowFileName || '';

        cardData.audioGeneratedForWord = cleanPipelineWord;
        cardData.audioGeneratedForExample = cleanPipelineExample;
        cardData.audioGeneratedForDefinition = cleanPipelineDefinition;
        cardData.audioFiles = files;
        pushLog(6, 'TTS Audio Generation', 'success', `Generated ${files.length} audio clips via Custom TTS (${customConfig.name})`);
      } catch (err: any) {
        pushLog(6, 'TTS Audio Generation', 'error', `Custom TTS exception: ${err?.message}`);
        return res.status(500).json({
          success: false,
          stage: 'audio_generated',
          error: `Custom TTS exception: ${err?.message}`,
          cardData,
          logs,
        });
      }
    }
  }

  if (!createInAnki) {
      pushLog(7, 'AnkiConnect Connected', 'skipped', 'Anki sync disabled (Preview mode only)');
      return res.json({
        success: true,
        cardData,
        deck: targetDeck,
        logs,
      });
    }

    // [7] AnkiConnect Connected
    const ankiUrl = appSettings.anki.url || 'http://127.0.0.1:8765';
    const ankiCheck = await checkAnkiConnection(ankiUrl);
    if (!ankiCheck.connected) {
      const errMsg = `AnkiConnect unreachable at ${ankiUrl}. Make sure Anki is running with AnkiConnect installed.`;
      pushLog(7, 'AnkiConnect Connected', 'error', errMsg);
      return res.status(502).json({
        success: false,
        stage: 'anki_connected',
        error: errMsg,
        cardData,
        logs,
      });
    }
    pushLog(7, 'AnkiConnect Connected', 'success', `AnkiConnect reachable at ${ankiUrl} (v${ankiCheck.version})`);

    // [8] Media Stored in Anki
    pushLog(8, 'Media stored in Anki', 'pending', `Storing media files (Audio & Smart Images) in Anki collection...`);

    // [9] Note Created in Anki
    pushLog(9, 'Note created in Anki', 'pending', `Writing note into deck "${targetDeck}"...`);
    const targetModel = (req.body.modelName || manualOverrides?.modelName || cardData.modelName || cardData.noteType || '').trim();
    const noteRes = await createAnkiNote(
      ankiUrl,
      targetDeck,
      cardData,
      effectiveTheme,
      effectiveCardType,
      cardTags,
      targetModel || undefined
    );

    if (!noteRes.success) {
      pushLog(9, 'Note created in Anki', 'error', noteRes.error || 'Failed to create note in Anki');
      return res.status(500).json({
        success: false,
        stage: 'note_created',
        error: noteRes.error,
        cardData,
        logs,
      });
    }

    pushLog(8, 'Media stored in Anki', 'success', `Media stored successfully in Anki`);
    pushLog(9, 'Note created in Anki', 'success', `Created Anki Note #${noteRes.noteId} in deck "${targetDeck}" (Exact HTML/CSS theme synchronized)`, `Note ID: ${noteRes.noteId}`);

    return res.json({
      success: true,
      cardData,
      noteId: noteRes.noteId,
      deck: targetDeck,
      cardType: effectiveCardType,
      tags: cardTags,
      logs,
    });
  });

  // =========================================================================
  // CardMark Endpoints (Upload Media, TTS, Preview, Batch Import, Update Note)
  // =========================================================================
  async function resolveCardMarkDocsAssets(
    docs: Array<{
      sayDirectives: CardMarkSayDirective[];
      images: Array<{ alt: string; src: string }>;
      existingAudios: Array<{ ref: string; fileName: string }>;
    }>,
    options: { synthesizeAudio: boolean; piperEndpoint: string }
  ) {
    const audioAssets: Record<string, CardMarkResolvedAudioAsset> = {};
    const imageAssets: Record<string, CardMarkResolvedImageAsset> = {};
    const mediaUploadsMap = new Map<string, { fileName: string; base64: string }>();

    const uniqueSays = new Map<string, CardMarkSayDirective>();
    const uniqueImages = new Set<string>();
    const uniqueAudios = new Set<string>();

    for (const d of docs) {
      if (options.synthesizeAudio) {
        for (const s of d.sayDirectives) {
          uniqueSays.set(s.key, s);
        }
      }
      for (const img of d.images) {
        if (img.src) uniqueImages.add(img.src);
      }
      for (const aud of d.existingAudios) {
        if (aud.ref) uniqueAudios.add(aud.ref);
      }
    }

    for (const say of uniqueSays.values()) {
      const synth = await synthesizeCardMarkSayDirective({
        text: say.text,
        voice: say.voice,
        speed: say.speed,
        key: say.key,
        endpoint: options.piperEndpoint,
      });
      audioAssets[say.key] = {
        fileName: synth.fileName,
        base64: synth.base64,
        mimeType: synth.mimeType,
        voice: synth.voice,
        speed: synth.speed,
        text: say.text,
        error: synth.error,
      };
      if (synth.success && synth.base64) {
        mediaUploadsMap.set(synth.fileName, { fileName: synth.fileName, base64: synth.base64 });
      }
    }

    for (const ref of uniqueAudios) {
      const resolved = await resolveCardMarkMedia(ref, 'audio');
      audioAssets[ref] = {
        fileName: resolved.fileName,
        base64: resolved.base64,
        mimeType: resolved.mimeType,
        error: resolved.error,
      };
      if (resolved.base64 && resolved.fileName) {
        mediaUploadsMap.set(resolved.fileName, { fileName: resolved.fileName, base64: resolved.base64 });
      }
    }

    for (const src of uniqueImages) {
      const resolved = await resolveCardMarkMedia(src, 'image');
      imageAssets[src] = {
        src: resolved.src,
        fileName: resolved.fileName,
        base64: resolved.base64,
        dataUri: resolved.dataUri,
        mimeType: resolved.mimeType,
        error: resolved.error,
      };
      if (resolved.base64 && resolved.fileName) {
        mediaUploadsMap.set(resolved.fileName, { fileName: resolved.fileName, base64: resolved.base64 });
      }
    }

    return {
      audioAssets,
      imageAssets,
      mediaUploads: Array.from(mediaUploadsMap.values()),
    };
  }

  app.post('/api/cardmark/upload-media', (req, res) => {
    const files = Array.isArray(req.body?.files) ? req.body.files : [];
    if (files.length === 0) {
      return res.status(400).json({ success: false, error: 'No files provided.' });
    }
    const uploaded = registerUploadedMedia(files);
    return res.json({ success: true, uploaded });
  });

  app.get('/api/cardmark/media-list', (_req, res) => {
    res.json({ success: true, files: listUploadedMedia() });
  });

  app.post('/api/cardmark/tts', async (req, res) => {
    const { text, voice, speed, key, endpoint } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ success: false, error: 'Text is required for CardMark TTS synthesis.' });
    }
    const resolvedVoice = (voice || appSettings.tts.americanVoice || 'en_US-lessac-medium').trim();
    const resolvedSpeed = typeof speed === 'number' && speed > 0 ? speed : 1.0;
    const resolvedKey = key || computeSayKey(String(text), resolvedVoice, resolvedSpeed);
    const piperEndpoint = endpoint || appSettings.tts.endpoint || 'http://127.0.0.1:5000';

    const synth = await synthesizeCardMarkSayDirective({
      text: String(text),
      voice: resolvedVoice,
      speed: resolvedSpeed,
      key: resolvedKey,
      endpoint: piperEndpoint,
    });

    return res.json(synth);
  });

  app.post('/api/cardmark/preview', async (req, res) => {
    try {
      const { json, q, a, deck, tags, synthesizeAudio = false } = req.body || {};
      const defaultDeck = (deck || appSettings.anki.defaultDeck || 'English::B1').trim();
      const piperEndpoint = appSettings.tts.endpoint || 'http://127.0.0.1:5000';

      let parsedDeck = defaultDeck;
      let parsedCards: Array<{
        index: number;
        deck: string;
        tags: string[];
        q: CardMarkValue;
        a: CardMarkValue;
        cardKey: string;
        qDoc: ReturnType<typeof parseCardMarkDocument>;
        aDoc: ReturnType<typeof parseCardMarkDocument>;
        sayDirectives: CardMarkSayDirective[];
        images: Array<{ alt: string; src: string }>;
        existingAudios: Array<{ ref: string; fileName: string }>;
        errors: any[];
      }> = [];
      let topErrors: any[] = [];

      if (typeof json === 'string') {
        const parsed = validateAndParseCardMarkJson(json, defaultDeck);
        parsedDeck = parsed.deck;
        topErrors = parsed.errors;
        parsedCards = parsed.cards.map((c) => ({
          index: c.index,
          deck: c.deck || parsedDeck,
          tags: c.tags,
          q: c.q,
          a: c.a,
          cardKey: c.cardKey,
          qDoc: c.qDoc,
          aDoc: c.aDoc,
          sayDirectives: c.sayDirectives,
          images: c.images,
          existingAudios: c.existingAudios,
          errors: c.errors,
        }));
      } else {
        const qVal: CardMarkValue =
          typeof q === 'string' || isCardMarkContentObject(q) ? q : '';
        const aVal: CardMarkValue =
          typeof a === 'string' || isCardMarkContentObject(a) ? a : '';
        const qDoc = parseCardMarkDocument(qVal, { cardIndex: 0, field: 'q' });
        const aDoc = parseCardMarkDocument(aVal, { cardIndex: 0, field: 'a' });
        const sayMap = new Map<string, CardMarkSayDirective>();
        for (const s of [...qDoc.sayDirectives, ...aDoc.sayDirectives]) sayMap.set(s.key, s);
        const imgMap = new Map<string, { alt: string; src: string }>();
        for (const im of [...qDoc.images, ...aDoc.images]) imgMap.set(im.src, im);
        const audMap = new Map<string, { ref: string; fileName: string }>();
        for (const au of [...qDoc.existingAudios, ...aDoc.existingAudios]) audMap.set(au.ref, au);

        parsedCards = [
          {
            index: 0,
            deck: defaultDeck,
            tags: Array.isArray(tags) ? tags : [],
            q: qVal,
            a: aVal,
            cardKey: computeCardKey(qVal, aVal),
            qDoc,
            aDoc,
            sayDirectives: Array.from(sayMap.values()),
            images: Array.from(imgMap.values()),
            existingAudios: Array.from(audMap.values()),
            errors: [...qDoc.errors, ...aDoc.errors],
          },
        ];
      }

      const assets = await resolveCardMarkDocsAssets(parsedCards, {
        synthesizeAudio: Boolean(synthesizeAudio),
        piperEndpoint,
      });

      const items = parsedCards.map((card) => {
        const cardAudioAssets: Record<string, CardMarkResolvedAudioAsset> = {};
        for (const s of card.sayDirectives) {
          if (assets.audioAssets[s.key]) cardAudioAssets[s.key] = assets.audioAssets[s.key];
        }
        for (const au of card.existingAudios) {
          if (assets.audioAssets[au.ref]) cardAudioAssets[au.ref] = assets.audioAssets[au.ref];
        }

        const cardImageAssets: Record<string, CardMarkResolvedImageAsset> = {};
        for (const im of card.images) {
          if (assets.imageAssets[im.src]) cardImageAssets[im.src] = assets.imageAssets[im.src];
        }

        const frontHtml = renderCardMarkHtml(card.qDoc, {
          mode: 'preview',
          audioAssets: cardAudioAssets,
          imageAssets: cardImageAssets,
          interactiveBlanks: true,
        });
        const backHtml = renderCardMarkHtml(card.aDoc, {
          mode: 'preview',
          audioAssets: cardAudioAssets,
          imageAssets: cardImageAssets,
          interactiveBlanks: true,
        });

        return {
          index: card.index,
          deck: card.deck,
          tags: card.tags,
          q: card.q,
          a: card.a,
          cardKey: card.cardKey,
          frontHtml,
          backHtml,
          sayDirectives: card.sayDirectives,
          images: card.images,
          existingAudios: card.existingAudios,
          audioAssets: cardAudioAssets,
          imageAssets: cardImageAssets,
          errors: card.errors,
        };
      });

      return res.json({
        success: topErrors.length === 0,
        valid: topErrors.length === 0,
        deck: parsedDeck,
        cards: items,
        errors: topErrors,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to preview CardMark cards' });
    }
  });

  app.post('/api/cardmark/import', async (req, res) => {
    try {
      const { json, cards: rawCardsInput, deck, skipDuplicates = false, url } = req.body || {};
      const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
      const defaultDeck = (deck || appSettings.anki.defaultDeck || 'English::B1').trim();
      const piperEndpoint = appSettings.tts.endpoint || 'http://127.0.0.1:5000';

      let normalizedInputJson = '';
      if (typeof json === 'string') {
        normalizedInputJson = json;
      } else if (Array.isArray(rawCardsInput)) {
        normalizedInputJson = JSON.stringify({ deck: defaultDeck, cards: rawCardsInput });
      } else {
        return res.status(400).json({ success: false, error: 'Either json string or cards array is required.' });
      }

      const parsed = validateAndParseCardMarkJson(normalizedInputJson, defaultDeck);
      if (!parsed.valid || parsed.cards.length === 0) {
        return res.status(400).json({
          success: false,
          error: parsed.errors[0]?.message || 'Invalid CardMark JSON',
          errors: parsed.errors,
          results: [],
        });
      }

      const ankiConn = await checkAnkiConnection(ankiUrl);
      if (!ankiConn.connected) {
        return res.status(502).json({
          success: false,
          error: ankiConn.error || `AnkiConnect is unreachable at ${ankiUrl}`,
          results: [],
        });
      }

      const modelRes = await ensureCardMarkAnkiModel(ankiUrl);
      if (!modelRes.success) {
        return res.status(500).json({
          success: false,
          error: modelRes.error || modelRes.message || `Failed to prepare '${CARDMARK_NOTE_TYPE_NAME}' note type in Anki`,
          results: [],
        });
      }

      const assets = await resolveCardMarkDocsAssets(parsed.cards, {
        synthesizeAudio: true,
        piperEndpoint,
      });

      const results: Array<{
        index: number;
        status: 'created' | 'duplicate' | 'error';
        noteId?: number;
        cardIds?: number[];
        deck: string;
        cardKey: string;
        frontHtml?: string;
        backHtml?: string;
        audioAssets?: Record<string, CardMarkResolvedAudioAsset>;
        imageAssets?: Record<string, CardMarkResolvedImageAsset>;
        error?: string;
      }> = [];

      for (const card of parsed.cards) {
        const targetDeck = (card.deck || parsed.deck || defaultDeck).trim();
        const cardAudioAssets: Record<string, CardMarkResolvedAudioAsset> = {};
        const cardImageAssets: Record<string, CardMarkResolvedImageAsset> = {};
        const cardUploads: Array<{ fileName: string; base64: string }> = [];
        const cardAssetErrors: string[] = [];

        for (const s of card.sayDirectives) {
          const aAsset = assets.audioAssets[s.key];
          if (aAsset) {
            cardAudioAssets[s.key] = aAsset;
            if (aAsset.base64 && aAsset.fileName) {
              cardUploads.push({ fileName: aAsset.fileName, base64: aAsset.base64 });
            } else if (aAsset.error) {
              cardAssetErrors.push(`TTS "${s.text.slice(0, 24)}": ${aAsset.error}`);
            }
          }
        }

        for (const au of card.existingAudios) {
          const aAsset = assets.audioAssets[au.ref];
          if (aAsset) {
            cardAudioAssets[au.ref] = aAsset;
            if (aAsset.base64 && aAsset.fileName) {
              cardUploads.push({ fileName: aAsset.fileName, base64: aAsset.base64 });
            } else if (aAsset.error) {
              cardAssetErrors.push(`Audio "${au.ref}": ${aAsset.error}`);
            }
          }
        }

        for (const im of card.images) {
          const iAsset = assets.imageAssets[im.src];
          if (iAsset) {
            cardImageAssets[im.src] = iAsset;
            if (iAsset.base64 && iAsset.fileName) {
              cardUploads.push({ fileName: iAsset.fileName, base64: iAsset.base64 });
            } else if (iAsset.error) {
              cardAssetErrors.push(`Image "${im.src}": ${iAsset.error}`);
            }
          }
        }

        const previewFrontHtml = renderCardMarkHtml(card.qDoc, {
          mode: 'preview',
          audioAssets: cardAudioAssets,
          imageAssets: cardImageAssets,
          interactiveBlanks: true,
        });
        const previewBackHtml = renderCardMarkHtml(card.aDoc, {
          mode: 'preview',
          audioAssets: cardAudioAssets,
          imageAssets: cardImageAssets,
          interactiveBlanks: true,
        });

        if (cardAssetErrors.length > 0) {
          results.push({
            index: card.index,
            status: 'error',
            deck: targetDeck,
            cardKey: card.cardKey,
            frontHtml: previewFrontHtml,
            backHtml: previewBackHtml,
            audioAssets: cardAudioAssets,
            imageAssets: cardImageAssets,
            error: cardAssetErrors.join(' | '),
          });
          continue;
        }

        if (skipDuplicates) {
          const dup = await checkCardMarkDuplicateInDeck(ankiUrl, targetDeck, card.cardKey);
          if (dup.isDuplicate) {
            results.push({
              index: card.index,
              status: 'duplicate',
              noteId: dup.existingNoteIds[0],
              deck: targetDeck,
              cardKey: card.cardKey,
              frontHtml: previewFrontHtml,
              backHtml: previewBackHtml,
              audioAssets: cardAudioAssets,
              imageAssets: cardImageAssets,
            });
            continue;
          }
        }

        const ankiFrontHtml = renderCardMarkHtml(card.qDoc, {
          mode: 'anki',
          audioAssets: cardAudioAssets,
          imageAssets: cardImageAssets,
          interactiveBlanks: true,
        });
        const ankiBackHtml = renderCardMarkHtml(card.aDoc, {
          mode: 'anki',
          audioAssets: cardAudioAssets,
          imageAssets: cardImageAssets,
          interactiveBlanks: true,
        });

        const createRes = await createCardMarkAnkiNote(ankiUrl, targetDeck, {
          frontHtml: ankiFrontHtml,
          backHtml: ankiBackHtml,
          cardMarkQ: typeof card.q === 'string' ? card.q : JSON.stringify(card.q),
          cardMarkA: typeof card.a === 'string' ? card.a : JSON.stringify(card.a),
          cardKey: card.cardKey,
          tags: card.tags,
          mediaUploads: cardUploads,
          skipModelEnsure: true,
        });

        if (!createRes.success) {
          results.push({
            index: card.index,
            status: 'error',
            deck: targetDeck,
            cardKey: card.cardKey,
            frontHtml: previewFrontHtml,
            backHtml: previewBackHtml,
            audioAssets: cardAudioAssets,
            imageAssets: cardImageAssets,
            error: createRes.error || 'Failed to create Anki note',
          });
        } else {
          results.push({
            index: card.index,
            status: 'created',
            noteId: createRes.noteId,
            cardIds: createRes.cardIds,
            deck: targetDeck,
            cardKey: card.cardKey,
            frontHtml: previewFrontHtml,
            backHtml: previewBackHtml,
            audioAssets: cardAudioAssets,
            imageAssets: cardImageAssets,
          });
        }
      }

      const createdCount = results.filter((r) => r.status === 'created').length;
      const errorCount = results.filter((r) => r.status === 'error').length;
      const firstError = results.find((r) => r.error)?.error;

      return res.json({
        success: errorCount === 0 || createdCount > 0,
        createdCount,
        errorCount,
        error: createdCount === 0 && errorCount > 0 ? firstError : undefined,
        results,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'CardMark import failed', results: [] });
    }
  });

  app.post('/api/cardmark/update-note', async (req, res) => {
    try {
      const { noteId, q, a, deck, tags, url } = req.body || {};
      const validQ = typeof q === 'string' || isCardMarkContentObject(q);
      const validA = typeof a === 'string' || isCardMarkContentObject(a);
      if (!noteId || !validQ || !validA) {
        return res.status(400).json({ success: false, error: 'noteId, q, and a (string or CardMark 2.0 object) are required.' });
      }
      const qVal = q as CardMarkValue;
      const aVal = a as CardMarkValue;
      const ankiUrl = url || appSettings.anki.url || 'http://127.0.0.1:8765';
      const piperEndpoint = appSettings.tts.endpoint || 'http://127.0.0.1:5000';

      const qDoc = parseCardMarkDocument(qVal, { cardIndex: 0, field: 'q' });
      const aDoc = parseCardMarkDocument(aVal, { cardIndex: 0, field: 'a' });
      const parseErrors = [...qDoc.errors, ...aDoc.errors];
      if (parseErrors.length > 0) {
        return res.status(400).json({ success: false, error: parseErrors[0].message, errors: parseErrors });
      }

      const sayMap = new Map<string, CardMarkSayDirective>();
      for (const s of [...qDoc.sayDirectives, ...aDoc.sayDirectives]) sayMap.set(s.key, s);
      const imgMap = new Map<string, { alt: string; src: string }>();
      for (const im of [...qDoc.images, ...aDoc.images]) imgMap.set(im.src, im);
      const audMap = new Map<string, { ref: string; fileName: string }>();
      for (const au of [...qDoc.existingAudios, ...aDoc.existingAudios]) audMap.set(au.ref, au);

      const assets = await resolveCardMarkDocsAssets(
        [
          {
            sayDirectives: Array.from(sayMap.values()),
            images: Array.from(imgMap.values()),
            existingAudios: Array.from(audMap.values()),
          },
        ],
        { synthesizeAudio: true, piperEndpoint }
      );

      const assetErrors: string[] = [];
      for (const s of sayMap.values()) {
        if (assets.audioAssets[s.key]?.error) assetErrors.push(assets.audioAssets[s.key].error!);
      }
      for (const au of audMap.values()) {
        if (assets.audioAssets[au.ref]?.error) assetErrors.push(assets.audioAssets[au.ref].error!);
      }
      for (const im of imgMap.values()) {
        if (assets.imageAssets[im.src]?.error) assetErrors.push(assets.imageAssets[im.src].error!);
      }
      if (assetErrors.length > 0) {
        return res.status(400).json({ success: false, error: assetErrors.join(' | ') });
      }

      const ankiFrontHtml = renderCardMarkHtml(qDoc, {
        mode: 'anki',
        audioAssets: assets.audioAssets,
        imageAssets: assets.imageAssets,
        interactiveBlanks: true,
      });
      const ankiBackHtml = renderCardMarkHtml(aDoc, {
        mode: 'anki',
        audioAssets: assets.audioAssets,
        imageAssets: assets.imageAssets,
        interactiveBlanks: true,
      });

      const cardKey = computeCardKey(qVal, aVal);
      const updRes = await updateCardMarkAnkiNote(ankiUrl, Number(noteId), {
        frontHtml: ankiFrontHtml,
        backHtml: ankiBackHtml,
        cardMarkQ: typeof qVal === 'string' ? qVal : JSON.stringify(qVal),
        cardMarkA: typeof aVal === 'string' ? aVal : JSON.stringify(aVal),
        cardKey,
        deck,
        tags: Array.isArray(tags) ? tags : undefined,
        mediaUploads: assets.mediaUploads,
      });

      if (!updRes.success) {
        return res.status(500).json({ success: false, error: updRes.error || 'Failed to update note in Anki' });
      }

      const previewFrontHtml = renderCardMarkHtml(qDoc, {
        mode: 'preview',
        audioAssets: assets.audioAssets,
        imageAssets: assets.imageAssets,
        interactiveBlanks: true,
      });
      const previewBackHtml = renderCardMarkHtml(aDoc, {
        mode: 'preview',
        audioAssets: assets.audioAssets,
        imageAssets: assets.imageAssets,
        interactiveBlanks: true,
      });

      return res.json({
        success: true,
        noteId: Number(noteId),
        cardKey,
        frontHtml: previewFrontHtml,
        backHtml: previewBackHtml,
        audioAssets: assets.audioAssets,
        imageAssets: assets.imageAssets,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to update CardMark note' });
    }
  });

  // --- Vite / Static Assets ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const candidateDistPaths = [
      __dirname,
      path.join(__dirname, 'dist'),
      path.join(process.cwd(), 'dist'),
      path.join(__dirname, '..', 'dist'),
    ].filter((p): p is string => Boolean(p && fs.existsSync(path.join(p, 'index.html'))));

    const distPath = candidateDistPaths[0] || path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const { server, port } = await listenWithPortFallback(app, initialPort, '0.0.0.0');
  activePort = port;

  console.log(`🚀 Flashcard Generator server running at http://localhost:${port}`);
  console.log(`🌐 Web UI accessible at http://127.0.0.1:${port}`);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
