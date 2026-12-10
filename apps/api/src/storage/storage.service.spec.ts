import { BadRequestException } from '@nestjs/common';
import { StorageService } from './storage.service.js';
import { validateEnv } from '../common/config/env.js';

const base = { DATABASE_URL: 'postgres://x', JWT_SECRET: 'jwt-secret-long-enough-0123' };

describe('StorageService', () => {
  let svc: StorageService;
  beforeEach(() => {
    validateEnv(base as any);
    svc = new StorageService();
  });

  describe('getAllowedHosts', () => {
    it('is empty when nothing is configured', () => {
      expect(svc.getAllowedHosts()).toEqual([]);
    });
    it('includes the public host and the storage endpoint hostname, ignoring a malformed endpoint', () => {
      validateEnv({ ...base, STORAGE_PUBLIC_HOST: 'cdn.example.com', STORAGE_ENDPOINT: 'https://s3.example.com:9000' } as any);
      expect(svc.getAllowedHosts()).toEqual(['cdn.example.com', 's3.example.com']);
      validateEnv({ ...base, STORAGE_ENDPOINT: 'not a url' } as any);
      expect(svc.getAllowedHosts()).toEqual([]);
    });
  });

  describe('validateUploadMeta', () => {
    it.each(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])('accepts %s', (m) => {
      expect(() => svc.validateUploadMeta(m, 1000)).not.toThrow();
    });
    it.each(['text/html', 'image/svg+xml', 'application/x-sh', ''])('rejects %j', (m) => {
      expect(() => svc.validateUploadMeta(m, 1000)).toThrow('MIME type not allowed');
    });
    it.each([0, -1, 10 * 1024 * 1024 + 1])('rejects size %s', (n) => {
      expect(() => svc.validateUploadMeta('image/png', n)).toThrow('File size');
    });
    it('accepts the maximum size', () => {
      expect(() => svc.validateUploadMeta('image/png', 10 * 1024 * 1024)).not.toThrow();
    });
  });

  it('passes clean buffers and rejects infected ones', async () => {
    await expect(svc.scanBuffer(Buffer.from('x'), 'image/png')).resolves.toBeUndefined();
    (svc as any).virusScanner = { scan: async () => ({ clean: false, detail: 'EICAR' }) };
    await expect(svc.scanBuffer(Buffer.from('x'), 'image/png')).rejects.toThrow('EICAR');
    (svc as any).virusScanner = { scan: async () => ({ clean: false }) };
    await expect(svc.scanBuffer(Buffer.from('x'), 'image/png')).rejects.toThrow('virus scan');
  });

  describe('newObjectKey', () => {
    it.each(['uploads', 'documents', 'vehicles', 'pod'])('allows prefix %s and namespaces keys with a UUID', (p) => {
      expect(svc.newObjectKey(p, 'a.png')).toMatch(new RegExp(`^${p}/[0-9a-f-]{36}-a\\.png$`));
    });
    it.each(['../etc', 'documents/other-user', '/uploads', 'admin', ''])('rejects client-chosen prefix %j', (p) => {
      expect(() => svc.newObjectKey(p, 'a.png')).toThrow(BadRequestException);
    });
    it('sanitizes and truncates filenames', () => {
      const key = svc.newObjectKey('uploads', '../../a b/c$d.png' + 'x'.repeat(200));
      const name = key.split('/').slice(1).join('/');
      expect(name).not.toMatch(/[^a-zA-Z0-9._-]/);
      expect(name.length).toBeLessThanOrEqual(36 + 1 + 80);
    });
  });

  describe('signed URLs', () => {
    const parts = (url: string) => {
      const u = new URL(url, 'http://x');
      return { op: u.searchParams.get('op')!, exp: u.searchParams.get('exp')!, sig: u.searchParams.get('sig')! };
    };

    it('creates a local signed path when no storage endpoint is configured', () => {
      const { url, objectKey, expiresAt } = svc.createSignedUrl('uploads/k.png', 'upload', 60);
      expect(url).toMatch(/^\/storage\/signed\/uploads\/k\.png\?op=upload&exp=\d+&sig=[0-9a-f]{64}$/);
      expect(objectKey).toBe('uploads/k.png');
      expect(expiresAt.getTime()).toBeGreaterThan(Date.now());
    });

    it('uses the configured endpoint and bucket', () => {
      validateEnv({ ...base, STORAGE_ENDPOINT: 'https://s3.example.com/', STORAGE_BUCKET: 'b', STORAGE_SECRET_KEY: 'storage-secret' } as any);
      expect(svc.createSignedUrl('uploads/k.png', 'download').url).toMatch(/^https:\/\/s3\.example\.com\/b\/uploads\/k\.png\?op=download/);
    });

    it('verifies its own signatures', () => {
      const p = parts(svc.createSignedUrl('uploads/k.png', 'upload').url);
      expect(svc.verifySignedUrl('uploads/k.png', p.op, p.exp, p.sig)).toBe(true);
    });

    it('rejects tampering with key, operation, expiry or signature', () => {
      const p = parts(svc.createSignedUrl('uploads/k.png', 'upload').url);
      expect(svc.verifySignedUrl('uploads/other.png', p.op, p.exp, p.sig)).toBe(false);
      expect(svc.verifySignedUrl('uploads/k.png', 'download', p.exp, p.sig)).toBe(false);
      expect(svc.verifySignedUrl('uploads/k.png', p.op, String(Number(p.exp) + 3600), p.sig)).toBe(false);
      expect(svc.verifySignedUrl('uploads/k.png', p.op, p.exp, 'f'.repeat(64))).toBe(false);
      expect(svc.verifySignedUrl('uploads/k.png', p.op, p.exp, 'short')).toBe(false);
      expect(svc.verifySignedUrl('uploads/k.png', p.op, p.exp, undefined as any)).toBe(false);
    });

    it('rejects expired URLs and non-numeric expiry even with a valid-looking signature', () => {
      const expired = parts(svc.createSignedUrl('uploads/k.png', 'upload', -10).url);
      expect(svc.verifySignedUrl('uploads/k.png', expired.op, expired.exp, expired.sig)).toBe(false);
      const { createHmac } = require('node:crypto');
      const sig = createHmac('sha256', base.JWT_SECRET).update('upload:uploads/k.png:abc').digest('hex');
      expect(svc.verifySignedUrl('uploads/k.png', 'upload', 'abc', sig)).toBe(false);
    });

    it('signs with STORAGE_SECRET_KEY when set, so JWT-secret signatures stop verifying', () => {
      const jwtSigned = parts(svc.createSignedUrl('uploads/k.png', 'upload').url);
      validateEnv({ ...base, STORAGE_SECRET_KEY: 'dedicated-storage-secret' } as any);
      expect(svc.verifySignedUrl('uploads/k.png', jwtSigned.op, jwtSigned.exp, jwtSigned.sig)).toBe(false);
    });
  });
});
