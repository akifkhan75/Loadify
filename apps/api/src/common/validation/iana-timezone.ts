import { registerDecorator, ValidationOptions } from 'class-validator';

export function isIanaTimezone(value: unknown): boolean {
  if (typeof value !== 'string' || !value) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function IsIanaTimezone(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isIanaTimezone',
      target: object.constructor,
      propertyName,
      options: { message: `${propertyName} must be a valid IANA timezone`, ...options },
      validator: { validate: isIanaTimezone },
    });
}
