/** Handover codes are exactly 6 digits (issued by the API when a driver is assigned). */
export const HANDOVER_CODE_LENGTH = 6;

/** Keeps digits only (drivers paste codes with spaces/dashes) and caps the length. */
export function sanitizeHandoverCode(input: string): string {
  return (input ?? '').replace(/\D/g, '').slice(0, HANDOVER_CODE_LENGTH);
}

export function isValidHandoverCode(input: string): boolean {
  return new RegExp(`^\\d{${HANDOVER_CODE_LENGTH}}$`).test(input ?? '');
}
