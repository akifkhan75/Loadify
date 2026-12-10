import { describe, it, expect } from 'vitest';
import { formatPKR, formatPKDate } from '../api';

describe('Web API Formatting Utilities', () => {
  it('formats minor currency units (paisa) into Pakistani Rupee display', () => {
    expect(formatPKR(0)).toBe('Rs. 0');
    expect(formatPKR(10000)).toBe('Rs. 100');
    expect(formatPKR(245000000)).toBe('Rs. 2,450,000');
    expect(formatPKR(18500000)).toBe('Rs. 185,000');
  });

  it('formats UTC ISO strings into readable local dates', () => {
    const iso = '2026-10-12T10:00:00Z';
    const formatted = formatPKDate(iso);
    expect(formatted).toBeDefined();
    expect(formatted.length).toBeGreaterThan(0);
    expect(formatPKDate(undefined)).toBe('-');
  });
});
