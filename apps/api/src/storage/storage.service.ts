import { BadRequestException, Injectable } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { getEnv } from '../common/config/env.js';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const MAX_BYTES = 10 * 1024 * 1024; // 10 MiB
const ALLOWED_PREFIXES = new Set(['uploads', 'documents', 'vehicles', 'pod']);

export interface VirusScanHook {
  scan(buffer: Buffer, mimeType: string): Promise<{ clean: boolean; detail?: string }>;
}

class NoopVirusScanner implements VirusScanHook {
  async scan(): Promise<{ clean: boolean }> {
    return { clean: true };
  }
}

@Injectable()
export class StorageService {
  private readonly virusScanner: VirusScanHook = new NoopVirusScanner();

  getAllowedHosts(): string[] {
    const env = getEnv();
    const hosts: string[] = [];
    if (env.STORAGE_PUBLIC_HOST) hosts.push(env.STORAGE_PUBLIC_HOST);
    if (env.STORAGE_ENDPOINT) {
      try {
        hosts.push(new URL(env.STORAGE_ENDPOINT).hostname);
      } catch {
        /* ignore */
      }
    }
    return hosts;
  }

  validateUploadMeta(mimeType: string, sizeBytes: number) {
    if (!ALLOWED_MIME.has(mimeType)) {
      throw new BadRequestException(`MIME type not allowed: ${mimeType}`);
    }
    if (sizeBytes <= 0 || sizeBytes > MAX_BYTES) {
      throw new BadRequestException(`File size must be between 1 and ${MAX_BYTES} bytes`);
    }
  }

  async scanBuffer(buffer: Buffer, mimeType: string) {
    const result = await this.virusScanner.scan(buffer, mimeType);
    if (!result.clean) {
      throw new BadRequestException(result.detail || 'File failed virus scan');
    }
  }

  /**
   * Creates a short-lived signed URL for upload or download.
   * When STORAGE_* is unset, returns a deterministic local signed path for dev/tests.
   */
  createSignedUrl(
    objectKey: string,
    operation: 'upload' | 'download',
    ttlSeconds = 300,
  ): { url: string; expiresAt: Date; objectKey: string } {
    const env = getEnv();
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const exp = Math.floor(expiresAt.getTime() / 1000);
    const secret = env.STORAGE_SECRET_KEY || env.JWT_SECRET;
    const sig = createHmac('sha256', secret)
      .update(`${operation}:${objectKey}:${exp}`)
      .digest('hex');

    if (env.STORAGE_ENDPOINT && env.STORAGE_BUCKET) {
      const base = env.STORAGE_ENDPOINT.replace(/\/$/, '');
      const url = `${base}/${env.STORAGE_BUCKET}/${objectKey}?op=${operation}&exp=${exp}&sig=${sig}`;
      return { url, expiresAt, objectKey };
    }

    const url = `/storage/signed/${objectKey}?op=${operation}&exp=${exp}&sig=${sig}`;
    return { url, expiresAt, objectKey };
  }

  verifySignedUrl(objectKey: string, op: string, exp: string, sig: string): boolean {
    const env = getEnv();
    const secret = env.STORAGE_SECRET_KEY || env.JWT_SECRET;
    const expected = createHmac('sha256', secret).update(`${op}:${objectKey}:${exp}`).digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(typeof sig === 'string' ? sig : '');
    if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
    const expSec = Number(exp);
    if (!Number.isFinite(expSec) || expSec * 1000 < Date.now()) return false;
    return true;
  }

  newObjectKey(prefix: string, filename: string): string {
    if (!ALLOWED_PREFIXES.has(prefix)) {
      throw new BadRequestException(`Upload prefix not allowed: ${prefix}`);
    }
    const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    return `${prefix}/${randomUUID()}-${safe}`;
  }
}
