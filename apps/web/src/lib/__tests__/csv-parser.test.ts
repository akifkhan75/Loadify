import { describe, it, expect } from 'vitest';
import { MAX_IMPORT_ROWS, generateSampleCsv, parseShipmentsCsv, sanitizeCellValue, toImportRows } from '../csv-parser';

const HEADER = 'Pickup Address,Pickup Latitude,Pickup Longitude,Dropoff Address,Dropoff Latitude,Dropoff Longitude,Weight (kg),Cargo Description';
const row = (over: Partial<Record<string, string>> = {}) => {
  const v = { pa: 'Sundar Industrial Estate', plat: '31.3667', plng: '74.1750', da: 'SITE Industrial Area', dlat: '24.8949', dlng: '66.9895', w: '2500', d: 'Textile boxes', ...over };
  return `"${v.pa}",${v.plat},${v.plng},"${v.da}",${v.dlat},${v.dlng},${v.w},"${v.d}"`;
};

describe('sanitizeCellValue', () => {
  it('neutralises spreadsheet formula injection but keeps phone numbers and plain text', () => {
    expect(sanitizeCellValue('=SUM(A1:A10)')).toBe("'=SUM(A1:A10)");
    expect(sanitizeCellValue('+cmd|...')).toBe("'+cmd|...");
    expect(sanitizeCellValue('-2+5')).toBe("'-2+5");
    expect(sanitizeCellValue('@HYPERLINK("http://evil.com")')).toBe("'@HYPERLINK(\"http://evil.com\")");
    expect(sanitizeCellValue('+923001234567')).toBe('+923001234567');
    expect(sanitizeCellValue('  Normal Street Address ')).toBe('Normal Street Address');
  });
});

describe('parseShipmentsCsv', () => {
  it('parses valid rows including coordinates, and never invents cities, vehicles or cargo', () => {
    const res = parseShipmentsCsv([HEADER, row(), row({ pa: 'Plot 42, Multan Road', plat: '30.1575', plng: '71.5249' })].join('\n'));
    expect(res.totalRows).toBe(2);
    expect(res.errors).toEqual([]);
    expect(res.validRows[0]).toEqual({
      rowNumber: 2,
      pickupAddress: 'Sundar Industrial Estate',
      dropoffAddress: 'SITE Industrial Area',
      pickupLat: 31.3667,
      pickupLng: 74.175,
      dropoffLat: 24.8949,
      dropoffLng: 66.9895,
      cargoWeightKg: 2500,
      cargoDescription: 'Textile boxes',
    });
    expect(Object.keys(res.validRows[0])).not.toEqual(expect.arrayContaining(['pickupCity', 'vehicleCategory']));
  });

  it('matches columns by header name, in any order, ignoring case/punctuation and extra columns', () => {
    const csv = ['weight kg,DROPOFF ADDRESS,Pickup-Address,extra,dropoff lng,Dropoff Lat,pickup longitude,Pickup Latitude', '900,"Karachi Port","Lahore Depot",ignored,67.01,24.86,74.35,31.52'].join('\n');
    const res = parseShipmentsCsv(csv);
    expect(res.errors).toEqual([]);
    expect(res.validRows[0]).toMatchObject({ pickupAddress: 'Lahore Depot', dropoffAddress: 'Karachi Port', cargoWeightKg: 900, pickupLat: 31.52, pickupLng: 74.35, dropoffLat: 24.86, dropoffLng: 67.01, cargoDescription: '' });
  });

  it('reports every missing required column once and imports nothing', () => {
    const res = parseShipmentsCsv(['Pickup Address,Dropoff Address,Weight (kg)', '"A street","B street",100'].join('\n'));
    expect(res.validRows).toEqual([]);
    expect(res.errors.map((e) => e.message)).toEqual([
      'Missing required column: Pickup Latitude',
      'Missing required column: Pickup Longitude',
      'Missing required column: Dropoff Latitude',
      'Missing required column: Dropoff Longitude',
    ]);
  });

  it('accepts a file without the optional description column', () => {
    const csv = ['Pickup Address,Pickup Latitude,Pickup Longitude,Dropoff Address,Dropoff Latitude,Dropoff Longitude,Weight (kg)', '"A street",1,2,"B street",3,4,5'].join('\n');
    const res = parseShipmentsCsv(csv);
    expect(res.errors).toEqual([]);
    expect(res.validRows[0].cargoDescription).toBe('');
  });

  it.each([
    ['short pickup address', { pa: 'No' }, 'Pickup Address', 'at least 3 characters'],
    ['short dropoff address', { da: 'X' }, 'Dropoff Address', 'at least 3 characters'],
    ['non-numeric latitude', { plat: 'north' }, 'Pickup Latitude', 'between -90 and 90'],
    ['latitude out of range', { dlat: '91' }, 'Dropoff Latitude', 'between -90 and 90'],
    ['blank longitude', { plng: '' }, 'Pickup Longitude', 'between -180 and 180'],
    ['longitude out of range', { dlng: '-181' }, 'Dropoff Longitude', 'between -180 and 180'],
    ['negative weight', { w: '-500' }, 'Weight (kg)', 'positive number'],
    ['zero weight', { w: '0' }, 'Weight (kg)', 'positive number'],
    ['text weight', { w: 'heavy' }, 'Weight (kg)', 'positive number'],
    ['excessive weight', { w: '999999' }, 'Weight (kg)', 'exceeds maximum'],
  ])('rejects %s with the column and reason, without crashing', (_n, over, column, message) => {
    const res = parseShipmentsCsv([HEADER, row(over as any)].join('\n'));
    expect(res.validRows).toEqual([]);
    expect(res.errors).toEqual([expect.objectContaining({ rowNumber: 2, column, message: expect.stringContaining(message) })]);
  });

  it('keeps good rows and reports bad ones with their real CSV line numbers', () => {
    const res = parseShipmentsCsv([HEADER, row(), row({ w: '-1' }), '', row({ plat: '200' }), row()].join('\n'));
    expect(res.validRows.map((r) => r.rowNumber)).toEqual([2, 5]);
    expect(res.errors.map((e) => e.rowNumber)).toEqual([3, 4]);
  });

  it('accepts zero and negative coordinates (valid places, not "missing")', () => {
    const res = parseShipmentsCsv([HEADER, row({ plat: '0', plng: '-0.5', dlat: '-33.9', dlng: '151.2' })].join('\n'));
    expect(res.errors).toEqual([]);
    expect(res.validRows[0]).toMatchObject({ pickupLat: 0, pickupLng: -0.5, dropoffLat: -33.9 });
  });

  it('handles quoted commas, escaped quotes and apostrophes without shifting columns', () => {
    const res = parseShipmentsCsv([HEADER, row({ pa: 'House 12, Street 4, Sector G-9', da: 'Ali\'s Depot, "Gate 3"'.replace(/"/g, '""') })].join('\n'));
    expect(res.errors).toEqual([]);
    expect(res.validRows[0].pickupAddress).toBe('House 12, Street 4, Sector G-9');
    expect(res.validRows[0].dropoffAddress).toBe('Ali\'s Depot, "Gate 3"');
    expect(res.validRows[0].cargoWeightKg).toBe(2500);
  });

  it('neutralises formula injection in text cells but not in numeric cells', () => {
    const res = parseShipmentsCsv([HEADER, row({ pa: '=HYPERLINK("x")', d: '@cmd', plat: '-12.5' })].join('\n'));
    expect(res.validRows[0].pickupAddress.startsWith("'=")).toBe(true);
    expect(res.validRows[0].cargoDescription).toBe("'@cmd");
    expect(res.validRows[0].pickupLat).toBe(-12.5);
  });

  it('copes with a UTF-8 BOM and CRLF line endings', () => {
    const res = parseShipmentsCsv(`﻿${HEADER}\r\n${row()}\r\n`);
    expect(res.errors).toEqual([]);
    expect(res.validRows).toHaveLength(1);
  });

  it('requires a header and at least one data row', () => {
    expect(parseShipmentsCsv('').errors[0].message).toContain('header and at least one data row');
    expect(parseShipmentsCsv(HEADER).totalRows).toBe(0);
  });

  it('refuses uploads larger than the server accepts', () => {
    const lines = [HEADER, ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, () => row())];
    const res = parseShipmentsCsv(lines.join('\n'));
    expect(res.validRows).toEqual([]);
    expect(res.errors[0].message).toContain('at most 1,000 rows');
    expect(parseShipmentsCsv([HEADER, ...Array.from({ length: MAX_IMPORT_ROWS }, () => row())].join('\n')).validRows).toHaveLength(MAX_IMPORT_ROWS);
  });
});

describe('toImportRows / sample template', () => {
  it('maps parsed rows to the API shape, dropping empty descriptions and the CSV row number', () => {
    const [r] = toImportRows(parseShipmentsCsv([HEADER, row({ d: '' })].join('\n')).validRows);
    expect(r).toEqual({
      pickupAddress: 'Sundar Industrial Estate',
      dropoffAddress: 'SITE Industrial Area',
      pickupLat: 31.3667,
      pickupLng: 74.175,
      dropoffLat: 24.8949,
      dropoffLng: 66.9895,
      cargoWeightKg: 2500,
      cargoDescription: undefined,
    });
    expect(r).not.toHaveProperty('rowNumber');
  });

  it('the downloadable template parses cleanly with the real parser (no drift between template and parser)', () => {
    const sample = generateSampleCsv();
    expect(sample).toContain('Pickup Latitude');
    const res = parseShipmentsCsv(sample);
    expect(res.errors).toEqual([]);
    expect(res.validRows).toHaveLength(2);
  });
});
