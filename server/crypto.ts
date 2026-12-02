import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

let cachedKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  if (cachedKey) return cachedKey;

  const envSecret = process.env.ANSWER_KEY_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    cachedKey = crypto.createHash('sha256').update(envSecret, 'utf8').digest();
    return cachedKey;
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey && geminiKey.length >= 16) {
    cachedKey = crypto
      .createHmac('sha256', geminiKey)
      .update('avd-upazila-instructor-answer-key-v1')
      .digest();
    return cachedKey;
  }

  const dataDir = path.resolve(process.cwd(), '.data');
  const keyFile = path.join(dataDir, 'answer-key.bin');
  try {
    if (fs.existsSync(keyFile)) {
      const buf = fs.readFileSync(keyFile);
      if (buf.length === 32) {
        cachedKey = buf;
        return cachedKey;
      }
    }
    fs.mkdirSync(dataDir, { recursive: true });
    const newKey = crypto.randomBytes(32);
    fs.writeFileSync(keyFile, newKey, { mode: 0o600 });
    cachedKey = newKey;
    return cachedKey;
  } catch {
    cachedKey = crypto.randomBytes(32);
    return cachedKey;
  }
}

export interface AnswerKeyEntry {
  correctIndex: number;
  explanation: string;
}

export interface AnswerKeyPayload {
  answers: Record<string, AnswerKeyEntry>;
}

export function encryptAnswerKey(contextId: string, payload: AnswerKeyPayload | AnswerKeyEntry): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(contextId, 'utf8'));
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptAnswerKey<T = AnswerKeyPayload>(contextId: string, token: string): T {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted answer key format');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64url');
  const tag = Buffer.from(tagB64, 'base64url');
  const encrypted = Buffer.from(dataB64, 'base64url');

  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(contextId, 'utf8'));
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8')) as T;
}
