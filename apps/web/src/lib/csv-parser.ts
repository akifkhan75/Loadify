/**
 * Loadify bulk shipment CSV parser.
 *
 * Columns are matched by header name (never by position) and nothing is defaulted or invented:
 * a row is either valid as written or reported with the column and reason.
 * Text cells are neutralised against spreadsheet formula injection (OWASP).
 */
import type { ImportShipmentRow } from '@loadify/types';

export const MAX_IMPORT_ROWS = 1000; // keep in sync with the API's UploadShipmentsCsvDto
export const MAX_IMPORT_WEIGHT_KG = 50000;

export interface ParsedShipmentRow {
  rowNumber: number;
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  cargoWeightKg: number;
  cargoDescription: string;
}

export interface CsvValidationError {
  rowNumber: number;
  column?: string;
  message: string;
}

export interface CsvParseResult {
  validRows: ParsedShipmentRow[];
  errors: CsvValidationError[];
  totalRows: number;
}

/** Sanitizes cell content against spreadsheet formula injection (=, +, -, @, \t, \r). */
export function sanitizeCellValue(val: string): string {
  const trimmed = val.trim();
  // Allow international phone numbers (+92...) without escaping
  if (/^\+\d{10,15}$/.test(trimmed)) {
    return trimmed;
  }
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

type Field = 'pickupAddress' | 'dropoffAddress' | 'pickupLat' | 'pickupLng' | 'dropoffLat' | 'dropoffLng' | 'weight' | 'description';

const ALIASES: Record<Field, string[]> = {
  pickupAddress: ['pickupaddress', 'pickuplocation'],
  dropoffAddress: ['dropoffaddress', 'dropaddress', 'dropofflocation', 'droplocation'],
  pickupLat: ['pickuplatitude', 'pickuplat'],
  pickupLng: ['pickuplongitude', 'pickuplng', 'pickuplon'],
  dropoffLat: ['dropofflatitude', 'dropofflat', 'droplatitude', 'droplat'],
  dropoffLng: ['dropofflongitude', 'dropofflng', 'dropofflon', 'droplongitude', 'droplng', 'droplon'],
  weight: ['weightkg', 'weight', 'cargoweightkg'],
  description: ['cargodescription', 'description', 'cargo', 'goods'],
};

const LABELS: Record<Field, string> = {
  pickupAddress: 'Pickup Address',
  dropoffAddress: 'Dropoff Address',
  pickupLat: 'Pickup Latitude',
  pickupLng: 'Pickup Longitude',
  dropoffLat: 'Dropoff Latitude',
  dropoffLng: 'Dropoff Longitude',
  weight: 'Weight (kg)',
  description: 'Cargo Description',
};

const REQUIRED: Field[] = ['pickupAddress', 'dropoffAddress', 'pickupLat', 'pickupLng', 'dropoffLat', 'dropoffLng', 'weight'];

const normalizeHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

function parseNumber(raw: string | undefined): number {
  const t = (raw ?? '').trim();
  return t === '' ? NaN : Number(t);
}

/** Parses the CSV text into validated shipment rows. */
export function parseShipmentsCsv(csvText: string): CsvParseResult {
  const lines = csvText.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      validRows: [],
      errors: [{ rowNumber: 1, message: 'CSV file must include a header and at least one data row' }],
      totalRows: 0,
    };
  }

  const header = parseCsvLine(lines[0]).map(normalizeHeader);
  const col = {} as Record<Field, number>;
  (Object.keys(ALIASES) as Field[]).forEach((f) => {
    col[f] = header.findIndex((h) => ALIASES[f].includes(h));
  });

  const totalRows = lines.length - 1;
  const missing = REQUIRED.filter((f) => col[f] < 0);
  if (missing.length > 0) {
    return {
      validRows: [],
      errors: missing.map((f) => ({ rowNumber: 1, column: LABELS[f], message: `Missing required column: ${LABELS[f]}` })),
      totalRows,
    };
  }
  if (totalRows > MAX_IMPORT_ROWS) {
    return {
      validRows: [],
      errors: [{ rowNumber: 1, message: `A single upload can contain at most ${MAX_IMPORT_ROWS.toLocaleString('en-US')} rows (found ${totalRows.toLocaleString('en-US')})` }],
      totalRows,
    };
  }

  const validRows: ParsedShipmentRow[] = [];
  const errors: CsvValidationError[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rowNumber = i + 1;
    const values = parseCsvLine(lines[i]);
    if (values.every((v) => v.trim() === '')) continue;

    const cell = (f: Field) => values[col[f]] ?? '';
    const pickupAddress = sanitizeCellValue(cell('pickupAddress'));
    const dropoffAddress = sanitizeCellValue(cell('dropoffAddress'));
    const pickupLat = parseNumber(cell('pickupLat'));
    const pickupLng = parseNumber(cell('pickupLng'));
    const dropoffLat = parseNumber(cell('dropoffLat'));
    const dropoffLng = parseNumber(cell('dropoffLng'));
    const weightKg = parseNumber(cell('weight'));
    const cargoDescription = col.description >= 0 ? sanitizeCellValue(cell('description')) : '';

    const fail = (column: Field, message: string) => errors.push({ rowNumber, column: LABELS[column], message });
    const latOk = (v: number) => Number.isFinite(v) && v >= -90 && v <= 90;
    const lngOk = (v: number) => Number.isFinite(v) && v >= -180 && v <= 180;

    if (pickupAddress.length < 3) fail('pickupAddress', 'Pickup address must be at least 3 characters');
    else if (dropoffAddress.length < 3) fail('dropoffAddress', 'Dropoff address must be at least 3 characters');
    else if (!latOk(pickupLat)) fail('pickupLat', 'Pickup latitude must be a number between -90 and 90');
    else if (!lngOk(pickupLng)) fail('pickupLng', 'Pickup longitude must be a number between -180 and 180');
    else if (!latOk(dropoffLat)) fail('dropoffLat', 'Dropoff latitude must be a number between -90 and 90');
    else if (!lngOk(dropoffLng)) fail('dropoffLng', 'Dropoff longitude must be a number between -180 and 180');
    else if (!Number.isFinite(weightKg) || weightKg <= 0) fail('weight', 'Weight must be a positive number');
    else if (weightKg > MAX_IMPORT_WEIGHT_KG) fail('weight', `Weight exceeds maximum allowed limit (${MAX_IMPORT_WEIGHT_KG.toLocaleString('en-US')} kg)`);
    else {
      validRows.push({
        rowNumber,
        pickupAddress,
        dropoffAddress,
        pickupLat,
        pickupLng,
        dropoffLat,
        dropoffLng,
        cargoWeightKg: weightKg,
        cargoDescription,
      });
    }
  }

  return { validRows, errors, totalRows };
}

/** Shape sent to the API (the server validates every field again). */
export function toImportRows(rows: ParsedShipmentRow[]): ImportShipmentRow[] {
  return rows.map((r) => ({
    pickupAddress: r.pickupAddress,
    dropoffAddress: r.dropoffAddress,
    pickupLat: r.pickupLat,
    pickupLng: r.pickupLng,
    dropoffLat: r.dropoffLat,
    dropoffLng: r.dropoffLng,
    cargoWeightKg: r.cargoWeightKg,
    cargoDescription: r.cargoDescription || undefined,
  }));
}

/** RFC 4180 line parser: only double quotes quote a cell, and "" inside quotes is a literal quote. */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

/** Sample CSV template for businesses to download. */
export function generateSampleCsv(): string {
  const headers = [
    'Pickup Address',
    'Pickup Latitude',
    'Pickup Longitude',
    'Dropoff Address',
    'Dropoff Latitude',
    'Dropoff Longitude',
    'Weight (kg)',
    'Cargo Description',
  ];

  const sampleRows = [
    ['Warehouse 14, Sundar Industrial Estate, Lahore', '31.3667', '74.1750', 'Plot 42, SITE Area, Karachi', '24.8949', '66.9895', '2400', 'Textile cartons'],
    ['Factory Gate 2, Multan Road, Lahore', '31.4504', '74.2966', 'I-9 Industrial Area, Islamabad', '33.6600', '73.0650', '5000', 'FMCG packaged goods'],
  ];

  const esc = (c: string) => `"${c.replace(/"/g, '""')}"`;
  return [headers.map(esc).join(','), ...sampleRows.map((r) => r.map(esc).join(','))].join('\n');
}
