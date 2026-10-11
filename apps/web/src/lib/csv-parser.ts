/**
 * Loadify Bulk Shipment CSV Parser & Sanitizer
 * Implements security protection against CSV formula injection (OWASP)
 * and verifies required shipment attributes.
 */

export interface ParsedShipmentRow {
  rowNumber: number;
  pickupAddress: string;
  pickupCity: string;
  dropoffAddress: string;
  dropoffCity: string;
  cargoWeightKg: number;
  cargoDescription: string;
  vehicleCategory?: string;
  specialInstructions?: string;
  recipientPhone?: string;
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

/**
 * Sanitizes cell content against spreadsheet formula injection (=, +, -, @, \t, \r)
 */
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

/**
 * Parses raw CSV string into structured shipment rows with validation
 */
export function parseShipmentsCsv(csvText: string): CsvParseResult {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      validRows: [],
      errors: [{ rowNumber: 1, message: 'CSV file must include a header and at least one data row' }],
      totalRows: 0,
    };
  }

  // Parse header
  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
  const colIndex = {
    pickupAddress: header.findIndex((h) => h.includes('pickup') && (h.includes('address') || h.includes('location'))),
    pickupCity: header.findIndex((h) => h.includes('pickup') && h.includes('city')),
    dropoffAddress: header.findIndex((h) => h.includes('drop') && (h.includes('address') || h.includes('location'))),
    dropoffCity: header.findIndex((h) => h.includes('drop') && h.includes('city')),
    weight: header.findIndex((h) => h.includes('weight') || h.includes('kg')),
    description: header.findIndex((h) => h.includes('desc') || h.includes('cargo') || h.includes('goods')),
    vehicle: header.findIndex((h) => h.includes('vehicle') || h.includes('truck') || h.includes('type')),
    instructions: header.findIndex((h) => h.includes('instruction') || h.includes('note')),
    recipientPhone: header.findIndex((h) => h.includes('phone') || h.includes('contact')),
  };

  const validRows: ParsedShipmentRow[] = [];
  const errors: CsvValidationError[] = [];
  const totalRows = lines.length - 1;

  for (let i = 1; i < lines.length; i++) {
    const rowNumber = i + 1;
    const values = parseCsvLine(lines[i]);

    if (values.every((v) => v.trim() === '')) {
      continue; // skip empty line
    }

    const pickupAddress = sanitizeCellValue(values[colIndex.pickupAddress] || values[0] || '');
    const pickupCity = sanitizeCellValue(values[colIndex.pickupCity] || values[1] || 'Lahore');
    const dropoffAddress = sanitizeCellValue(values[colIndex.dropoffAddress] || values[2] || '');
    const dropoffCity = sanitizeCellValue(values[colIndex.dropoffCity] || values[3] || 'Karachi');
    const weightRaw = values[colIndex.weight] || values[4] || '';
    const cargoDescription = sanitizeCellValue(values[colIndex.description] || values[5] || 'General Cargo');
    const vehicleCategory = values[colIndex.vehicle] || values[6] || 'SHEHZORE';
    const specialInstructions = sanitizeCellValue(values[colIndex.instructions] || values[7] || '');
    const recipientPhone = sanitizeCellValue(values[colIndex.recipientPhone] || values[8] || '');

    const weightKg = parseFloat(weightRaw);

    // Validations
    if (!pickupAddress || pickupAddress.length < 3) {
      errors.push({ rowNumber, column: 'Pickup Address', message: 'Pickup address must be at least 3 characters' });
      continue;
    }

    if (!dropoffAddress || dropoffAddress.length < 3) {
      errors.push({ rowNumber, column: 'Dropoff Address', message: 'Dropoff address must be at least 3 characters' });
      continue;
    }

    if (isNaN(weightKg) || weightKg <= 0) {
      errors.push({ rowNumber, column: 'Weight (kg)', message: 'Weight must be a positive number' });
      continue;
    }

    if (weightKg > 50000) {
      errors.push({ rowNumber, column: 'Weight (kg)', message: 'Weight exceeds maximum allowed limit (50,000 kg)' });
      continue;
    }

    validRows.push({
      rowNumber,
      pickupAddress,
      pickupCity,
      dropoffAddress,
      dropoffCity,
      cargoWeightKg: weightKg,
      cargoDescription,
      vehicleCategory: vehicleCategory.trim().toUpperCase(),
      specialInstructions,
      recipientPhone,
    });
  }

  return { validRows, errors, totalRows };
}

/**
 * Parses single CSV row taking into account quoted cells containing commas
 */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' || char === "'") {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

/**
 * Generate sample CSV template for businesses to download
 */
export function generateSampleCsv(): string {
  const headers = [
    'Pickup Address',
    'Pickup City',
    'Dropoff Address',
    'Dropoff City',
    'Weight (kg)',
    'Cargo Description',
    'Vehicle Type',
    'Recipient Phone',
    'Instructions',
  ];

  const sampleRows = [
    [
      'Warehouse 14, Sundar Industrial Estate',
      'Lahore',
      'Plot 42, SITE Area',
      'Karachi',
      '2400',
      'Textile cartons',
      'SHEHZORE',
      '+923001234567',
      'Handle with care, keep dry',
    ],
    [
      'Factory Gate 2, Multan Road',
      'Lahore',
      'I-9 Industrial Area',
      'Islamabad',
      '5000',
      'FMCG Packaged Goods',
      'MAZDA',
      '+923219876543',
      'Deliver before 5 PM',
    ],
  ];

  return [headers.join(','), ...sampleRows.map((r) => r.map((c) => `"${c}"`).join(','))].join('\n');
}
