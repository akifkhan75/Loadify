// Mirror of apps/api/src/business/recurring-schedule.ts (the API validates at creation, the worker re-checks at run time).
// Keep both in step: schedule.spec.ts and the API spec share the same vectors.
import { CronExpressionParser } from 'cron-parser';

/** Occurrences closer together than this are refused, so a template cannot flood the marketplace with drafts. */
export const MIN_INTERVAL_MINUTES = 60;

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The first occurrence strictly after `after`, as a UTC instant, evaluating the cron in `timezone`. */
export function nextRunAfter(cron: string, timezone: string, after: Date): Date {
  const it = CronExpressionParser.parse(cron.trim(), { currentDate: after, tz: timezone });
  return it.next().toDate();
}

/**
 * Throws a customer-safe message if the schedule is unusable: wrong field count, unparsable, never fires,
 * unknown zone, or fires more often than MIN_INTERVAL_MINUTES. Returns the first occurrence after `after`.
 */
export function validateSchedule(cron: string, timezone: string, after = new Date()): Date {
  if (!isValidTimeZone(timezone)) throw new Error('Unknown time zone');
  const fields = cron.trim().split(/\s+/);
  if (fields.length !== 5) throw new Error('Use a 5-field cron expression: minute hour day-of-month month day-of-week');
  let first: Date;
  try {
    const it = CronExpressionParser.parse(cron.trim(), { currentDate: after, tz: timezone });
    first = it.next().toDate();
    let previous = first;
    for (let i = 0; i < 5; i++) {
      const next = it.next().toDate();
      if (next.getTime() - previous.getTime() < MIN_INTERVAL_MINUTES * 60_000) {
        throw new Error(`Schedules cannot run more often than every ${MIN_INTERVAL_MINUTES} minutes`);
      }
      previous = next;
    }
  } catch (err: any) {
    if (typeof err?.message === 'string' && err.message.startsWith('Schedules cannot')) throw err;
    throw new Error('Invalid cron expression');
  }
  return first;
}
