import { HANDOVER_CODE_LENGTH, isValidHandoverCode, sanitizeHandoverCode } from '../services/handover.ts';
import en from '../locales/en.json';
import ur from '../locales/ur.json';
import ar from '../locales/ar.json';

describe('handover code helpers', () => {
  it('uses the 6-digit length the API issues', () => {
    expect(HANDOVER_CODE_LENGTH).toBe(6);
  });

  it('keeps digits only and caps the length (pasted codes with spaces or dashes)', () => {
    expect(sanitizeHandoverCode('123 456')).toBe('123456');
    expect(sanitizeHandoverCode('12-34-56')).toBe('123456');
    expect(sanitizeHandoverCode('12ab34')).toBe('1234');
    expect(sanitizeHandoverCode('1234567890')).toBe('123456');
    expect(sanitizeHandoverCode('')).toBe('');
    expect(sanitizeHandoverCode(undefined as unknown as string)).toBe('');
  });

  it('accepts exactly six digits, including leading zeros', () => {
    expect(isValidHandoverCode('123456')).toBe(true);
    expect(isValidHandoverCode('000123')).toBe(true);
  });

  it.each(['', '1234', '12345', '1234567', '12345a', ' 123456', '123 456', undefined])('rejects %j', (v) => {
    expect(isValidHandoverCode(v as string)).toBe(false);
  });
});

describe('handover copy', () => {
  const keys = ['delivery_not_verified_title', 'delivery_code_label', 'delivery_code_pending', 'delivery_code_instruction', 'six_digit_code_placeholder'];

  it('is present in every language', () => {
    for (const dict of [en, ur, ar] as Record<string, string>[]) {
      for (const k of keys) expect(dict[k]).toBeTruthy();
    }
  });

  it('no longer tells drivers or customers the code has 4 digits', () => {
    for (const dict of [en, ur, ar] as Record<string, string>[]) {
      expect(dict.ask_customer_otp).toMatch(/6/);
      expect(dict.invalid_otp_desc).toMatch(/6/);
      expect(dict.ask_customer_otp).not.toMatch(/\b4\b/);
      expect(dict.invalid_otp_desc).not.toMatch(/\b4\b/);
    }
  });
});
