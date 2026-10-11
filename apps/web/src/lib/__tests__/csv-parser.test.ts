import { describe, it, expect } from 'vitest';
import { parseShipmentsCsv, sanitizeCellValue, generateSampleCsv } from '../csv-parser';

describe('CSV Parser and Security Sanitization', () => {
  it('sanitizes potential spreadsheet formula injection values (=, +, -, @)', () => {
    expect(sanitizeCellValue('=SUM(A1:A10)')).toBe("'=SUM(A1:A10)");
    expect(sanitizeCellValue('+cmd|...')).toBe("'+cmd|...");
    expect(sanitizeCellValue('-2+5')).toBe("'-2+5");
    expect(sanitizeCellValue('@HYPERLINK("http://evil.com")')).toBe("'@HYPERLINK(\"http://evil.com\")");
    expect(sanitizeCellValue('Normal Street Address')).toBe('Normal Street Address');
  });

  it('correctly parses valid CSV rows into shipment objects', () => {
    const csvData = `Pickup Address,Pickup City,Dropoff Address,Dropoff City,Weight (kg),Cargo Description,Vehicle Type,Recipient Phone,Instructions
"Sundar Industrial Estate, Gate 1",Lahore,"SITE Industrial Area",Karachi,2500,"Textile boxes",SHEHZORE,"+923001234567","Keep dry"
"Plot 42, Multan Road",Lahore,"Hayatabad Industrial Estate",Peshawar,7000,"Ceramic goods",MAZDA,"+923219876543","Fragile"`;

    const res = parseShipmentsCsv(csvData);
    expect(res.totalRows).toBe(2);
    expect(res.validRows.length).toBe(2);
    expect(res.errors.length).toBe(0);

    const first = res.validRows[0];
    expect(first.pickupCity).toBe('Lahore');
    expect(first.dropoffCity).toBe('Karachi');
    expect(first.cargoWeightKg).toBe(2500);
    expect(first.vehicleCategory).toBe('SHEHZORE');
    expect(first.recipientPhone).toBe('+923001234567');
  });

  it('catches and reports validation errors on invalid rows without crashing', () => {
    const invalidCsv = `Pickup Address,Pickup City,Dropoff Address,Dropoff City,Weight (kg),Cargo Description
"No",Lahore,"SITE Industrial Area",Karachi,2500,"Textile boxes"
"Sundar Gate 2",Lahore,"SITE Area",Karachi,-500,"Hardware"
"Sundar Gate 2",Lahore,"SITE Area",Karachi,999999,"Heavy Steel"`;

    const res = parseShipmentsCsv(invalidCsv);
    expect(res.totalRows).toBe(3);
    expect(res.validRows.length).toBe(0);
    expect(res.errors.length).toBe(3);

    expect(res.errors[0].message).toContain('at least 3 characters');
    expect(res.errors[1].message).toContain('positive number');
    expect(res.errors[2].message).toContain('exceeds maximum allowed limit');
  });

  it('handles quoted commas inside address cells', () => {
    const csv = `Pickup Address,Pickup City,Dropoff Address,Dropoff City,Weight (kg),Cargo Description
"House 12, Street 4, Sector G-9",Islamabad,"Plot 88, Phase 2, Industrial Zone",Faisalabad,1200,"Spare parts"`;

    const res = parseShipmentsCsv(csv);
    expect(res.validRows.length).toBe(1);
    expect(res.validRows[0].pickupAddress).toBe('House 12, Street 4, Sector G-9');
    expect(res.validRows[0].dropoffAddress).toBe('Plot 88, Phase 2, Industrial Zone');
  });

  it('generates a valid sample CSV string', () => {
    const sample = generateSampleCsv();
    expect(sample).toContain('Pickup Address');
    expect(sample).toContain('Weight (kg)');
    const parsed = parseShipmentsCsv(sample);
    expect(parsed.validRows.length).toBe(2);
    expect(parsed.errors.length).toBe(0);
  });
});
