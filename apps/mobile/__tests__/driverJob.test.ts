import type { ApiDriverJob } from '@loadify/types';
import { currentJob, needsAttention, nextStep } from '../services/driverJob.ts';
import { parseMoneyInput, toMinorUnits } from '../services/money.ts';

const job = (over: Partial<ApiDriverJob> = {}): ApiDriverJob => ({
  id: 'j1', status: 'ACCEPTED', updatedAt: '2026-12-09T00:00:00Z',
  pickupAddress: null, dropoffAddress: null, pickupLat: 1, pickupLng: 2, dropoffLat: 3, dropoffLng: 4, pickupTime: null,
  customerFirstName: null, chatId: null, fare: { amountMinor: 1, currency: 'PKR' }, payment: null, cargo: null,
  pickupProofSubmitted: false, deliveryProofSubmitted: false,
  ...over,
});

describe('nextStep', () => {
  it('walks the driver through every status in order', () => {
    expect(nextStep(job({ status: 'ACCEPTED' }))).toMatchObject({ kind: 'transition', to: 'DISPATCHED' });
    expect(nextStep(job({ status: 'DISPATCHED' }))).toMatchObject({ kind: 'transition', to: 'ARRIVED' });
    expect(nextStep(job({ status: 'ARRIVED' }))).toMatchObject({ kind: 'transition', to: 'LOADING' });
  });

  it('asks for the pickup code while loading, then lets the driver leave once the proof exists', () => {
    expect(nextStep(job({ status: 'LOADING' }))).toEqual({ kind: 'pickup_code', labelKey: 'enter_pickup_code' });
    expect(nextStep(job({ status: 'LOADING', pickupProofSubmitted: true }))).toMatchObject({ kind: 'transition', to: 'IN_TRANSIT' });
  });

  it('asks for the delivery code in transit, then marks delivered once the proof exists', () => {
    expect(nextStep(job({ status: 'IN_TRANSIT' }))).toEqual({ kind: 'delivery_code', labelKey: 'complete_delivery_otp' });
    expect(nextStep(job({ status: 'IN_TRANSIT', deliveryProofSubmitted: true }))).toMatchObject({ kind: 'transition', to: 'DELIVERED' });
  });

  it('recovers from a half-finished action: a submitted proof never asks for the code again', () => {
    expect(nextStep(job({ status: 'LOADING', pickupProofSubmitted: true }))?.kind).toBe('transition');
    expect(nextStep(job({ status: 'IN_TRANSIT', deliveryProofSubmitted: true }))?.kind).toBe('transition');
  });

  it('only a delivered CASH job with cash still pending needs a collection step', () => {
    expect(nextStep(job({ status: 'DELIVERED', payment: { method: 'CASH', status: 'PENDING' } }))).toMatchObject({ kind: 'collect_cash' });
    expect(nextStep(job({ status: 'DELIVERED', payment: { method: 'CASH', status: 'CASH_COLLECTED' } }))).toBeNull();
    expect(nextStep(job({ status: 'DELIVERED', payment: { method: 'ONLINE', status: 'PENDING' } }))).toBeNull();
    expect(nextStep(job({ status: 'DELIVERED', payment: null }))).toBeNull();
  });

  it.each(['CANCELLED', 'FAILED', 'PENDING', 'SOMETHING_NEW'])('has nothing to do for %s', (status) => {
    expect(nextStep(job({ status }))).toBeNull();
    expect(needsAttention(job({ status }))).toBe(false);
  });
});

describe('currentJob', () => {
  it('prefers an active job', () => {
    const a = job({ id: 'active' });
    const owing = job({ id: 'owing', status: 'DELIVERED', payment: { method: 'CASH', status: 'PENDING' } });
    expect(currentJob({ active: [a], recent: [owing] })!.id).toBe('active');
  });

  it('falls back to a delivered job that still owes cash, and otherwise to nothing', () => {
    const owing = job({ id: 'owing', status: 'DELIVERED', payment: { method: 'CASH', status: 'PENDING' } });
    const settled = job({ id: 'done', status: 'DELIVERED', payment: { method: 'CASH', status: 'SETTLED' } });
    expect(currentJob({ active: [], recent: [settled, owing] })!.id).toBe('owing');
    expect(currentJob({ active: [], recent: [settled] })).toBeNull();
    expect(currentJob({ active: [], recent: [] })).toBeNull();
  });
});

describe('money entry', () => {
  it('converts to minor units with the currency exponent and avoids float drift', () => {
    expect(toMinorUnits(1500, 'PKR')).toBe(150000);
    expect(toMinorUnits(19.99, 'USD', 'en-US')).toBe(1999);
    expect(toMinorUnits(0.1 + 0.2, 'USD', 'en-US')).toBe(30);
    expect(toMinorUnits(500, 'JPY', 'en-US')).toBe(500);
    expect(toMinorUnits(1.234, 'KWD', 'en-US')).toBe(1234);
    expect(toMinorUnits(10, 'NOT_A_CURRENCY')).toBe(1000);
  });

  it('parses typed amounts strictly', () => {
    expect(parseMoneyInput('1,500')).toBe(1500);
    expect(parseMoneyInput(' 1500.5 ')).toBe(1500.5);
    for (const bad of ['', '0', '-5', 'abc', '12abc', '1.2.3', '1e5', '.5']) expect(parseMoneyInput(bad)).toBeNull();
  });
});
