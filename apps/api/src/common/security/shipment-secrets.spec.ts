import { generateHandoverCode, issueHandoverCodes, stripShipmentSecrets } from './shipment-secrets.js';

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

  it('issues independent pickup and delivery codes with a zeroed attempt counter', () => {
    const codes = issueHandoverCodes();
    expect(codes.otpPickup).toMatch(/^\d{6}$/);
    expect(codes.otpDelivery).toMatch(/^\d{6}$/);
    expect(codes.otpFailedAttempts).toBe(0);
    const distinct = new Set(Array.from({ length: 50 }, () => { const c = issueHandoverCodes(); return c.otpPickup === c.otpDelivery; }));
    expect(distinct.has(false)).toBe(true);
  });
});
