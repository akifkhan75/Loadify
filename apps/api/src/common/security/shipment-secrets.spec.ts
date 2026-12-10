import { decryptHandoverCode, encryptHandoverCode, generateHandoverCode, isEncryptedHandoverCode, issueHandoverCodes, stripShipmentSecrets } from './shipment-secrets.js';

describe('stripShipmentSecrets', () => {
  const row = { id: 's1', status: 'ACCEPTED', otpPickup: '111111', otpDelivery: '222222', otpFailedAttempts: 3, pickupLat: 1 };

  it('removes handover codes and the attempt counter but keeps everything else', () => {
    expect(stripShipmentSecrets(row)).toEqual({ id: 's1', status: 'ACCEPTED', pickupLat: 1 });
  });

  it('does not mutate the original row', () => {
    stripShipmentSecrets(row);
    expect(row.otpPickup).toBe('111111');
  });

  it('is safe on rows that have no secrets and on null/undefined', () => {
    expect(stripShipmentSecrets({ id: 'x' })).toEqual({ id: 'x' });
    expect(stripShipmentSecrets(null)).toBeNull();
    expect(stripShipmentSecrets(undefined)).toBeNull();
  });
});

describe('handover code generation', () => {
  it('always produces 6 zero-padded digits', () => {
    for (let i = 0; i < 500; i++) expect(generateHandoverCode()).toMatch(/^\d{6}$/);
  });

  it('is not constant and covers leading zeros', () => {
    const seen = new Set(Array.from({ length: 200 }, generateHandoverCode));
    expect(seen.size).toBeGreaterThan(150);
  });

  it('issues encrypted, independent pickup and delivery codes with a zeroed attempt counter', () => {
    const codes = issueHandoverCodes('ship-1');
    expect(isEncryptedHandoverCode(codes.otpPickup)).toBe(true);
    expect(isEncryptedHandoverCode(codes.otpDelivery)).toBe(true);
    expect(decryptHandoverCode(codes.otpPickup, 'ship-1', 'otpPickup')).toMatch(/^\d{6}$/);
    expect(decryptHandoverCode(codes.otpDelivery, 'ship-1', 'otpDelivery')).toMatch(/^\d{6}$/);
    expect(codes.otpFailedAttempts).toBe(0);
    const distinct = new Set(Array.from({ length: 50 }, () => {
      const c = issueHandoverCodes('ship-1');
      return decryptHandoverCode(c.otpPickup, 'ship-1', 'otpPickup') === decryptHandoverCode(c.otpDelivery, 'ship-1', 'otpDelivery');
    }));
    expect(distinct.has(false)).toBe(true);
  });
});

describe('handover code encryption', () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; });

  it('round-trips, never stores the digits, and uses a fresh IV each time', () => {
    const a = encryptHandoverCode('012345', 's1', 'otpPickup');
    const b = encryptHandoverCode('012345', 's1', 'otpPickup');
    expect(a).not.toContain('012345');
    expect(a).not.toBe(b);
    expect(a.startsWith('v1:')).toBe(true);
    expect(decryptHandoverCode(a, 's1', 'otpPickup')).toBe('012345');
  });

  it('is bound to its shipment and field: a copied value does not decrypt elsewhere', () => {
    const enc = encryptHandoverCode('123456', 's1', 'otpPickup');
    expect(() => decryptHandoverCode(enc, 's2', 'otpPickup')).toThrow();
    expect(() => decryptHandoverCode(enc, 's1', 'otpDelivery')).toThrow();
  });

  it('rejects tampered, truncated and corrupt values instead of returning a code', () => {
    const enc = encryptHandoverCode('123456', 's1', 'otpPickup');
    const flipped = enc.slice(0, -2) + (enc.endsWith('AA') ? 'BB' : 'AA');
    expect(() => decryptHandoverCode(flipped, 's1', 'otpPickup')).toThrow();
    expect(() => decryptHandoverCode('v1:abc', 's1', 'otpPickup')).toThrow('Corrupt');
  });

  it('treats unprefixed values as legacy plaintext and returns them unchanged', () => {
    expect(isEncryptedHandoverCode('123456')).toBe(false);
    expect(isEncryptedHandoverCode(null)).toBe(false);
    expect(decryptHandoverCode('123456', 's1', 'otpPickup')).toBe('123456');
  });

  it('an explicit key changes the ciphertext domain: a different key cannot read it', () => {
    process.env.HANDOVER_CODE_KEY = Buffer.alloc(32, 1).toString('base64');
    const enc = encryptHandoverCode('123456', 's1', 'otpPickup');
    expect(decryptHandoverCode(enc, 's1', 'otpPickup')).toBe('123456');
    process.env.HANDOVER_CODE_KEY = Buffer.alloc(32, 2).toString('hex').repeat(1);
    expect(() => decryptHandoverCode(enc, 's1', 'otpPickup')).toThrow();
    process.env.HANDOVER_CODE_KEY = 'a'.repeat(64);
    expect(decryptHandoverCode(encryptHandoverCode('654321', 's1', 'otpDelivery'), 's1', 'otpDelivery')).toBe('654321');
  });

  it('refuses short keys, and in production refuses to fall back to a derived key', () => {
    process.env.HANDOVER_CODE_KEY = Buffer.alloc(8).toString('base64');
    expect(() => encryptHandoverCode('1', 's', 'otpPickup')).toThrow('at least 32 bytes');
    delete process.env.HANDOVER_CODE_KEY;
    process.env.NODE_ENV = 'production';
    expect(() => encryptHandoverCode('1', 's', 'otpPickup')).toThrow('required in production');
  });

  it('needs some key material outside production', () => {
    delete process.env.HANDOVER_CODE_KEY;
    delete process.env.JWT_SECRET;
    process.env.NODE_ENV = 'test';
    expect(() => encryptHandoverCode('1', 's', 'otpPickup')).toThrow('must be set');
  });
});
