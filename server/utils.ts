import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';

const COMMON_EMAIL_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.co': 'yahoo.com',
  'hotmal.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'iclod.com': 'icloud.com',
  'icoud.com': 'icloud.com',
};

const BLOCKED_EMAIL_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'localhost',
  'localhost.localdomain',
  'invalid',
  'local',
  'mailinator.com',
  'guerrillamail.com',
  'guerrillamail.info',
  'guerrillamail.net',
  'sharklasers.com',
  'tempmail.com',
  'temp-mail.org',
  '10minutemail.com',
  '10minutemail.net',
  'yopmail.com',
  'yopmail.fr',
  'trashmail.com',
  'dispostable.com',
  'getnada.com',
  'maildrop.cc',
  'throwawaymail.com',
  'fakeinbox.com',
  'mintemail.com',
  'mohmal.com',
  'emailondeck.com',
  'tempail.com',
  'burnermail.io',
]);

export function isValidEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  if (!clean || clean.length > 254) return false;
  if (clean.includes('..')) return false;
  const parts = clean.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.')) return false;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local)) return false;
  if (!domain || domain.length > 253) return false;
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  const tld = labels[labels.length - 1];
  if (!/^[a-z]{2,24}$/i.test(tld)) return false;
  return labels.every(
    (label) =>
      label.length >= 1 &&
      label.length <= 63 &&
      !label.startsWith('-') &&
      !label.endsWith('-') &&
      /^[a-z0-9-]+$/i.test(label)
  );
}

export async function verifyEmailAddress(
  rawEmail: string
): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  const clean = String(rawEmail ?? '').trim().toLowerCase();
  if (!isValidEmail(clean)) {
    return { ok: false, error: 'Please enter a valid email address (e.g. name@gmail.com).' };
  }

  const domain = clean.split('@')[1];
  if (COMMON_EMAIL_TYPOS[domain]) {
    return {
      ok: false,
      error: `Email domain "${domain}" looks like a typo. Did you mean @${COMMON_EMAIL_TYPOS[domain]}?`,
    };
  }

  if (BLOCKED_EMAIL_DOMAINS.has(domain)) {
    return {
      ok: false,
      error: 'Disposable, temporary, or placeholder email addresses are not allowed. Please enter a real email address.',
    };
  }

  try {
    const mxRecords = await Promise.race([
      dns.resolveMx(domain),
      new Promise<never>((_resolve, reject) =>
        setTimeout(() => reject(Object.assign(new Error('DNS_TIMEOUT'), { code: 'ETIMEOUT' })), 3500)
      ),
    ]);
    const hasValidMx =
      Array.isArray(mxRecords) &&
      mxRecords.some((r) => Boolean(r.exchange && r.exchange.trim() && r.exchange.trim() !== '.'));
    if (!hasValidMx) {
      return {
        ok: false,
        error: `The email domain "${domain}" cannot receive emails. Please check the address and try again.`,
      };
    }
  } catch (err: any) {
    const code = err?.code || '';
    if (code === 'ENOTFOUND' || code === 'ENODATA' || code === 'NXDOMAIN' || code === 'NOTFOUND') {
      return {
        ok: false,
        error: `The email domain "${domain}" does not exist or cannot receive emails. Please enter a real email address.`,
      };
    }
    // Transient network DNS timeout (ETIMEOUT/EAI_AGAIN): syntax + blocklist already passed
  }

  return { ok: true, email: clean };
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
