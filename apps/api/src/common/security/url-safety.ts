import { BadRequestException } from '@nestjs/common';

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\.0\.0\.0$/,
  /^\[?::1?\]?$/,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // CGNAT 100.64.0.0/10
  /^\[?(fc|fd)[0-9a-f]{2}:/i, // IPv6 unique local fc00::/7
  /^\[?fe[89ab][0-9a-f]:/i, // IPv6 link-local fe80::/10
  /^\[?::ffff:/i, // IPv4-mapped IPv6 (can wrap any private v4)
  /^metadata\.google\.internal$/i,
];

export function assertSafeExternalUrl(raw: string, allowedHosts?: string[]): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new BadRequestException('URL is required');

  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }

  if (/^\/(uploads|storage|documents)\/[a-zA-Z0-9_\-./]+$/i.test(trimmed) && !trimmed.split('/').includes('..')) {
    return trimmed;
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new BadRequestException('Invalid URL');
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new BadRequestException('Only http(s) URLs are allowed');
  }

  const host = url.hostname;
  if (PRIVATE_HOST_PATTERNS.some((re) => re.test(host))) {
    throw new BadRequestException('Private or link-local hosts are not allowed');
  }

  if (allowedHosts && allowedHosts.length > 0) {
    const ok = allowedHosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
    if (!ok) {
      throw new BadRequestException('URL host is not in the allowlist');
    }
  }

  return trimmed;
}
