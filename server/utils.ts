import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function sanitizeImageInput(input: string | undefined | null): string {
  if (!input) return '';
  const trimmed = input.trim();
  if (!trimmed) return '';

  // Allow bundled generated assets or previously uploaded assets
  if (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('/uploads/')) {
    if (trimmed.includes('..')) return '';
    return trimmed;
  }

  // Allow safe http/https URLs
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return trimmed;
      }
    } catch {
      return '';
    }
  }

  // Handle safe base64 image uploads (PNG, JPEG, WEBP) up to 2MB
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(trimmed);
  if (match) {
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 2 * 1024 * 1024) {
      throw new Error('Uploaded image exceeds 2MB size limit.');
    }
    const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const filename = `img_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const targetPath = path.resolve(uploadsDir, filename);
    if (!targetPath.startsWith(uploadsDir + path.sep)) {
      throw new Error('Invalid upload path.');
    }
    fs.writeFileSync(targetPath, buffer);
    return `/uploads/${filename}`;
  }

  return '';
}

export function sanitizeVideoInput(input: string | undefined | null): string {
  if (!input) return '';
  const trimmed = input.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/')) {
    if (trimmed.includes('..')) return '';
    return trimmed;
  }

  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return trimmed;
      }
    } catch {
      return '';
    }
  }

  return '';
}

export function saveUploadedVideoBuffer(buffer: Buffer, mimeType: string): string {
  const mimeMap: Record<string, string> = {
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
  };
  const ext = mimeMap[mimeType.toLowerCase()];
  if (!ext) {
    throw new Error('Only MP4, WebM, and MOV video files are supported.');
  }
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Uploaded video file is empty.');
  }
  if (buffer.length > 40 * 1024 * 1024) {
    throw new Error('Uploaded video exceeds the 40MB size limit.');
  }

  const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  const filename = `vid_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const targetPath = path.resolve(uploadsDir, filename);
  if (!targetPath.startsWith(uploadsDir + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  fs.writeFileSync(targetPath, buffer);
  return `/uploads/${filename}`;
}

export function generateReceiptNumber(): string {
  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomInt(10000, 99999);
  return `RCPT-${year}-${suffix}`;
}

export function generateTransactionRef(prefix = 'TXN-FG'): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}
