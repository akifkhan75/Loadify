import type { ApiDriverJob } from '@loadify/types';

export type JobStep =
  | { kind: 'transition'; to: 'DISPATCHED' | 'ARRIVED' | 'LOADING' | 'IN_TRANSIT' | 'DELIVERED'; labelKey: string }
  | { kind: 'pickup_code'; labelKey: string }
  | { kind: 'delivery_code'; labelKey: string }
  | { kind: 'collect_cash'; labelKey: string };

/**
 * What the driver does next, derived only from the server's status and proof flags, so the screen is correct
 * after a restart or a half-finished action (e.g. proof submitted but the status change never went through).
 */
export function nextStep(job: ApiDriverJob): JobStep | null {
  switch (job.status) {
    case 'ACCEPTED':
      return { kind: 'transition', to: 'DISPATCHED', labelKey: 'start_heading_to_pickup' };
    case 'DISPATCHED':
      return { kind: 'transition', to: 'ARRIVED', labelKey: 'mark_arrived_pickup' };
    case 'ARRIVED':
      return { kind: 'transition', to: 'LOADING', labelKey: 'start_loading' };
    case 'LOADING':
      return job.pickupProofSubmitted
        ? { kind: 'transition', to: 'IN_TRANSIT', labelKey: 'start_trip' }
        : { kind: 'pickup_code', labelKey: 'enter_pickup_code' };
    case 'IN_TRANSIT':
      return job.deliveryProofSubmitted
        ? { kind: 'transition', to: 'DELIVERED', labelKey: 'mark_delivered' }
        : { kind: 'delivery_code', labelKey: 'complete_delivery_otp' };
    case 'DELIVERED':
      return job.payment?.method === 'CASH' && job.payment.status === 'PENDING'
        ? { kind: 'collect_cash', labelKey: 'confirm_cash_collection' }
        : null;
    default:
      return null;
  }
}

/** A delivered cash job whose cash has not been recorded still needs the driver's attention. */
export function needsAttention(job: ApiDriverJob): boolean {
  return nextStep(job) !== null;
}

/** The job the driver should work on now: active ones first, then a delivered job still owing cash. */
export function currentJob(jobs: { active: ApiDriverJob[]; recent: ApiDriverJob[] }): ApiDriverJob | null {
  return jobs.active[0] ?? jobs.recent.find((j) => nextStep(j)?.kind === 'collect_cash') ?? null;
}
