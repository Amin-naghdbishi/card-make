import fs from 'fs';
import os from 'os';
import path from 'path';

export interface UploadedMediaEntry {
  name: string;
  fileName: string;
  base64: string;
  mimeType: string;
  dataUri: string;
}

export interface ResolvedCardMarkMedia {
  src: string;
  fileName: string;
  base64?: string;
  dataUri?: string;
  mimeType?: string;
  error?: string;
}

const uploadedMediaStore = new Map<string, UploadedMediaEntry>();

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
};

const AUDIO_MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.opus': 'audio/opus',
  '.flac': 'audio/flac',
  '.webm': 'audio/webm',
};

function sanitizeMediaFileName(name: string, fallback: string): string {
  const base = path.basename(name.split('?')[0].split('#')[0].trim() || fallback);
  const cleaned = base.replace(/[^\w.\-\u0600-\u06FF]/g, '_');
  return cleaned || fallback;
}

function inferMimeType(fileName: string, providedMime?: string, kind?: 'image' | 'audio'): string {
  if (providedMime && providedMime.includes('/')) {
    return providedMime.split(';')[0].trim().toLowerCase();
  }
  const ext = path.extname(fileName).toLowerCase();
  if (IMAGE_MIME_BY_EXT[ext]) return IMAGE_MIME_BY_EXT[ext];
  if (AUDIO_MIME_BY_EXT[ext]) return AUDIO_MIME_BY_EXT[ext];
  return kind === 'audio' ? 'audio/mpeg' : 'image/png';
}

function extFromMime(mime: string, kind: 'image' | 'audio'): string {
  const m = mime.toLowerCase();
  for (const [ext, v] of Object.entries(IMAGE_MIME_BY_EXT)) {
    if (v === m) return ext;
  }
  for (const [ext, v] of Object.entries(AUDIO_MIME_BY_EXT)) {
    if (v === m) return ext;
  }
  return kind === 'audio' ? '.mp3' : '.png';
}

export function registerUploadedMedia(
  files: Array<{ name: string; base64: string; mimeType?: string }>
): Array<{ name: string; fileName: string; mimeType: string; size: number }> {
  const registered: Array<{ name: string; fileName: string; mimeType: string; size: number }> = [];

  for (const file of files) {
    if (!file?.name || !file?.base64) continue;
    let rawBase64 = file.base64.trim();
    let headerMime = file.mimeType;
    const dataUriMatch = rawBase64.match(/^data:([^;]+);base64,(.+)$/i);
    if (dataUriMatch) {
      headerMime = headerMime || dataUriMatch[1];
      rawBase64 = dataUriMatch[2];
    }

    const fileName = sanitizeMediaFileName(file.name, 'media.bin');
    const mimeType = inferMimeType(fileName, headerMime);
    const dataUri = `data:${mimeType};base64,${rawBase64}`;
    const entry: UploadedMediaEntry = {
      name: file.name,
      fileName,
      base64: rawBase64,
      mimeType,
      dataUri,
    };

    const keys = new Set([
      file.name.trim(),
      file.name.trim().toLowerCase(),
      fileName,
      fileName.toLowerCase(),
      path.basename(file.name.trim()),
      path.basename(file.name.trim()).toLowerCase(),
    ]);
    for (const k of keys) {
      if (k) uploadedMediaStore.set(k, entry);
    }

    registered.push({
      name: file.name,
      fileName,
      mimeType,
      size: Math.floor((rawBase64.length * 3) / 4),
    });
  }

  return registered;
}

export function getUploadedMedia(src: string): UploadedMediaEntry | undefined {
  const clean = (src || '').trim();
  if (!clean) return undefined;
  const base = path.basename(clean);
  const sanitized = sanitizeMediaFileName(clean, '');
  return (
    uploadedMediaStore.get(clean) ||
    uploadedMediaStore.get(clean.toLowerCase()) ||
    uploadedMediaStore.get(base) ||
    uploadedMediaStore.get(base.toLowerCase()) ||
    uploadedMediaStore.get(sanitized) ||
    uploadedMediaStore.get(sanitized.toLowerCase())
  );
}

export function listUploadedMedia(): Array<{ name: string; fileName: string; mimeType: string }> {
  const seen = new Set<string>();
  const list: Array<{ name: string; fileName: string; mimeType: string }> = [];
  for (const entry of uploadedMediaStore.values()) {
    if (seen.has(entry.fileName)) continue;
    seen.add(entry.fileName);
    list.push({
      name: entry.name,
      fileName: entry.fileName,
      mimeType: entry.mimeType,
    });
  }
  return list;
}

export async function resolveCardMarkMedia(
  src: string,
  kind: 'image' | 'audio'
): Promise<ResolvedCardMarkMedia> {
  const rawSrc = (src || '').trim();
  if (!rawSrc) {
    return { src: rawSrc, fileName: '', error: 'Empty media path or URL' };
  }

  // 1. Check in-memory uploaded store
  const uploaded = getUploadedMedia(rawSrc);
  if (uploaded) {
    return {
      src: rawSrc,
      fileName: uploaded.fileName,
      base64: uploaded.base64,
      dataUri: uploaded.dataUri,
      mimeType: uploaded.mimeType,
    };
  }

  // 2. Inline data URI
  const dataMatch = rawSrc.match(/^data:([^;]+);base64,(.+)$/i);
  if (dataMatch) {
    const mimeType = dataMatch[1].toLowerCase();
    const base64 = dataMatch[2];
    const fileName = `cm_inline_${Date.now()}${extFromMime(mimeType, kind)}`;
    return {
      src: rawSrc,
      fileName,
      base64,
      dataUri: rawSrc,
      mimeType,
    };
  }

  // 3. HTTP / HTTPS URL
  if (/^https?:\/\//i.test(rawSrc)) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(rawSrc, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) {
        return {
          src: rawSrc,
          fileName: sanitizeMediaFileName(rawSrc, kind === 'audio' ? 'audio.mp3' : 'image.png'),
          error: `HTTP ${res.status} downloading ${rawSrc}`,
        };
      }
      const arr = await res.arrayBuffer();
      const buf = Buffer.from(arr);
      if (buf.length > 25 * 1024 * 1024) {
        return {
          src: rawSrc,
          fileName: sanitizeMediaFileName(rawSrc, kind === 'audio' ? 'audio.mp3' : 'image.png'),
          error: 'Remote media file exceeds 25MB limit',
        };
      }
      const contentType = res.headers.get('content-type') || '';
      const baseName = sanitizeMediaFileName(rawSrc, kind === 'audio' ? 'audio.mp3' : 'image.png');
      const mimeType = inferMimeType(baseName, contentType, kind);
      const hasExt = Boolean(path.extname(baseName));
      const fileName = hasExt ? baseName : `${baseName}${extFromMime(mimeType, kind)}`;
      const base64 = buf.toString('base64');
      return {
        src: rawSrc,
        fileName,
        base64,
        dataUri: `data:${mimeType};base64,${base64}`,
        mimeType,
      };
    } catch (err: any) {
      return {
        src: rawSrc,
        fileName: sanitizeMediaFileName(rawSrc, kind === 'audio' ? 'audio.mp3' : 'image.png'),
        error: `Failed to fetch URL: ${err?.message || 'Unknown error'}`,
      };
    }
  }

  // 4. Local filesystem path (desktop Linux/macOS/Windows paths, ~/..., or project-relative)
  const expanded = rawSrc.startsWith('~/') || rawSrc === '~'
    ? path.join(os.homedir(), rawSrc.slice(1))
    : rawSrc;

  const candidates = path.isAbsolute(expanded)
    ? [expanded]
    : [
        path.resolve(process.cwd(), expanded),
        path.resolve(process.cwd(), 'public', expanded),
        path.resolve(process.cwd(), 'public/assets', expanded),
      ];

  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const stat = fs.statSync(candidate);
      if (!stat.isFile()) continue;
      if (stat.size > 25 * 1024 * 1024) {
        return {
          src: rawSrc,
          fileName: sanitizeMediaFileName(candidate, 'media'),
          error: 'Local media file exceeds 25MB limit',
        };
      }
      const ext = path.extname(candidate).toLowerCase();
      const allowedExts = kind === 'image' ? IMAGE_MIME_BY_EXT : AUDIO_MIME_BY_EXT;
      if (ext && !allowedExts[ext]) {
        return {
          src: rawSrc,
          fileName: sanitizeMediaFileName(candidate, 'media'),
          error: `Unsupported ${kind} extension "${ext}"`,
        };
      }
      const buf = fs.readFileSync(candidate);
      const fileName = sanitizeMediaFileName(candidate, kind === 'audio' ? 'audio.mp3' : 'image.png');
      const mimeType = inferMimeType(fileName, undefined, kind);
      const base64 = buf.toString('base64');
      return {
        src: rawSrc,
        fileName,
        base64,
        dataUri: `data:${mimeType};base64,${base64}`,
        mimeType,
      };
    } catch {
      // Try next candidate
    }
  }

  return {
    src: rawSrc,
    fileName: sanitizeMediaFileName(rawSrc, kind === 'audio' ? 'audio.mp3' : 'image.png'),
    error: `File not found locally or in uploaded media: ${rawSrc}`,
  };
}
