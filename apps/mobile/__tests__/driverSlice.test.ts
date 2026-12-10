import { configureStore } from '@reduxjs/toolkit';

jest.mock('../services/api.ts', () => ({
  getDriverDashboard: jest.fn(),
  setDriverOnline: jest.fn(),
  getDriverOpenOffers: jest.fn(),
  getDriverJobs: jest.fn(),
  getLedgerBalance: jest.fn(),
  getMyVerificationDocuments: jest.fn(),
  driverAcceptOffer: jest.fn(),
  driverCounterOffer: jest.fn(),
  transitionBooking: jest.fn(),
  submitProofOfPickup: jest.fn(),
  submitProofOfDelivery: jest.fn(),
  collectCash: jest.fn(),
}));

import * as api from '../services/api.ts';
import reducer, {
  acceptOpenOffer,
  advanceJob,
  changeOnlineStatus,
  clearDriverError,
  completeDelivery,
  completePickup,
  counterOpenOffer,
  loadDriverHome,
  recordCashCollected,
  resetDriver,
} from '../store/slices/driverSlice.ts';

const m = api as unknown as Record<string, jest.Mock>;
const makeStore = () => configureStore({ reducer: { driver: reducer } });

const job = (over: any = {}) => ({
  id: 'j1', status: 'ACCEPTED', updatedAt: '2026-12-09T00:00:00Z', pickupAddress: null, dropoffAddress: null,
  pickupLat: 1, pickupLng: 2, dropoffLat: 3, dropoffLng: 4, pickupTime: null, customerFirstName: 'Hira', chatId: 'c1',
  fare: { amountMinor: 900000, currency: 'PKR' }, payment: null, cargo: null, pickupProofSubmitted: false, deliveryProofSubmitted: false,
  ...over,
});

function approvedHome(over: any = {}) {
  m.getDriverDashboard.mockResolvedValue({ isOnline: true, verificationStatus: 'APPROVED' });
  m.getDriverOpenOffers.mockResolvedValue(over.offers ?? []);
  m.getDriverJobs.mockResolvedValue(over.jobs ?? { active: [], recent: [] });
  m.getLedgerBalance.mockResolvedValue({ balance: over.balance ?? 0 });
}

beforeEach(() => {
  Object.values(m).forEach((fn) => typeof fn?.mockReset === 'function' && fn.mockReset());
});

describe('loadDriverHome', () => {
  it('loads status, offers, jobs and the ledger for an approved driver', async () => {
    approvedHome({ offers: [{ id: 'o1' }], jobs: { active: [job()], recent: [] }, balance: 785000 });
    const s = makeStore();
    await s.dispatch(loadDriverHome());
    const st = s.getState().driver;
    expect(st).toMatchObject({ isOnline: true, verificationStatus: 'APPROVED', ledgerBalanceMinor: 785000, loaded: true, loading: false, error: null });
    expect(st.offers).toEqual([{ id: 'o1' }]);
    expect(st.jobs.active).toHaveLength(1);
  });

  it('does not load offers or jobs for a driver who is not approved, and shows their documents instead', async () => {
    m.getDriverDashboard.mockResolvedValue({ isOnline: true, verificationStatus: 'PENDING' });
    m.getMyVerificationDocuments.mockResolvedValue([{ id: 'd1', documentType: 'DRIVING_LICENSE', status: 'PENDING', uploadedAt: 'x' }]);
    const s = makeStore();
    await s.dispatch(loadDriverHome());
    expect(m.getDriverOpenOffers).not.toHaveBeenCalled();
    expect(m.getDriverJobs).not.toHaveBeenCalled();
    const st = s.getState().driver;
    expect(st.verificationStatus).toBe('PENDING');
    expect(st.isOnline).toBe(false);
    expect(st.documents).toHaveLength(1);
  });

  it('still shows the approval state if the documents cannot be loaded', async () => {
    m.getDriverDashboard.mockResolvedValue({ isOnline: false, verificationStatus: 'REJECTED' });
    m.getMyVerificationDocuments.mockRejectedValue(new Error('500'));
    const s = makeStore();
    await s.dispatch(loadDriverHome());
    expect(s.getState().driver).toMatchObject({ verificationStatus: 'REJECTED', documents: [], error: null });
  });

  it('treats a missing ledger as zero rather than failing the whole dashboard', async () => {
    approvedHome();
    m.getLedgerBalance.mockRejectedValue(new Error('500'));
    const s = makeStore();
    await s.dispatch(loadDriverHome());
    expect(s.getState().driver.ledgerBalanceMinor).toBe(0);
    expect(s.getState().driver.error).toBeNull();
  });

  it('reports a failed load without inventing requests', async () => {
    m.getDriverDashboard.mockRejectedValue({ response: { data: { message: 'Forbidden resource' } } });
    const s = makeStore();
    await s.dispatch(loadDriverHome());
    const st = s.getState().driver;
    expect(st.error).toBe('Forbidden resource');
    expect(st.offers).toEqual([]);
    expect(st.loading).toBe(false);
  });
});

describe('changeOnlineStatus', () => {
  it('uses the server\'s answer', async () => {
    m.setDriverOnline.mockResolvedValue({ isOnline: true });
    const s = makeStore();
    await s.dispatch(changeOnlineStatus(true));
    expect(m.setDriverOnline).toHaveBeenCalledWith(true);
    expect(s.getState().driver.isOnline).toBe(true);
    expect(s.getState().driver.busy).toBeNull();
  });

  it('stays offline and shows why when the server refuses (not approved)', async () => {
    m.setDriverOnline.mockRejectedValue({ response: { data: { message: 'Your account must be approved before you can go online' } } });
    const s = makeStore();
    await s.dispatch(changeOnlineStatus(true));
    expect(s.getState().driver.isOnline).toBe(false);
    expect(s.getState().driver.error).toMatch(/must be approved/);
  });
});

describe('actions wait for the server, then reload', () => {
  beforeEach(() => approvedHome({ jobs: { active: [job({ status: 'DISPATCHED' })], recent: [] } }));

  it('accepts an offer and refreshes the dashboard', async () => {
    m.driverAcceptOffer.mockResolvedValue({ id: 'j1', status: 'ACCEPTED' });
    const s = makeStore();
    await s.dispatch(acceptOpenOffer('o1'));
    expect(m.driverAcceptOffer).toHaveBeenCalledWith('o1');
    expect(m.getDriverJobs).toHaveBeenCalledTimes(1);
    expect(s.getState().driver.jobs.active[0].status).toBe('DISPATCHED');
    expect(s.getState().driver.busy).toBeNull();
  });

  it('reports losing the race to another driver, and still reloads the list', async () => {
    m.driverAcceptOffer.mockRejectedValue({ response: { data: { message: 'Shipment is already assigned to another driver or not available' } } });
    const s = makeStore();
    await s.dispatch(acceptOpenOffer('o1'));
    expect(s.getState().driver.error).toMatch(/already assigned/);
    expect(m.getDriverOpenOffers).toHaveBeenCalledTimes(1);
  });

  it('sends a counter-offer in minor units with an optional note', async () => {
    m.driverCounterOffer.mockResolvedValue({});
    const s = makeStore();
    await s.dispatch(counterOpenOffer({ offerId: 'o1', amountMinor: 1050000, note: 'Includes loading' }));
    expect(m.driverCounterOffer).toHaveBeenCalledWith('o1', 1050000, 'Includes loading');
  });

  it('advances a job through the booking API', async () => {
    m.transitionBooking.mockResolvedValue({ id: 'j1', status: 'ARRIVED' });
    const s = makeStore();
    await s.dispatch(advanceJob({ shipmentId: 'j1', to: 'ARRIVED' }));
    expect(m.transitionBooking).toHaveBeenCalledWith('j1', 'ARRIVED');
  });

  it('records cash collection', async () => {
    m.collectCash.mockResolvedValue({});
    const s = makeStore();
    await s.dispatch(recordCashCollected('j1'));
    expect(m.collectCash).toHaveBeenCalledWith('j1');
  });

  it('marks the job busy while an action runs', async () => {
    let release!: (v: unknown) => void;
    m.transitionBooking.mockReturnValue(new Promise((r) => (release = r)));
    const s = makeStore();
    const p = s.dispatch(advanceJob({ shipmentId: 'j1', to: 'ARRIVED' }));
    expect(s.getState().driver.busy).toBe('j1');
    release({});
    await p;
    expect(s.getState().driver.busy).toBeNull();
  });
});

describe('pickup and delivery handovers', () => {
  beforeEach(() => approvedHome());

  it('submits the pickup code first, then leaves for the destination', async () => {
    m.submitProofOfPickup.mockResolvedValue({});
    m.transitionBooking.mockResolvedValue({});
    const s = makeStore();
    await s.dispatch(completePickup({ shipmentId: 'j1', code: '123456' }));
    expect(m.submitProofOfPickup).toHaveBeenCalledWith('j1', { otpCode: '123456' });
    expect(m.transitionBooking).toHaveBeenCalledWith('j1', 'IN_TRANSIT');
    expect(m.submitProofOfPickup.mock.invocationCallOrder[0]).toBeLessThan(m.transitionBooking.mock.invocationCallOrder[0]);
  });

  it('does not change the status when the pickup code is wrong, and shows the server message', async () => {
    m.submitProofOfPickup.mockRejectedValue({ response: { data: { message: 'Invalid OTP' } } });
    const s = makeStore();
    await s.dispatch(completePickup({ shipmentId: 'j1', code: '000000' }));
    expect(m.transitionBooking).not.toHaveBeenCalled();
    expect(s.getState().driver.error).toBe('Invalid OTP');
  });

  it('submits the delivery code, then marks the job delivered', async () => {
    m.submitProofOfDelivery.mockResolvedValue({});
    m.transitionBooking.mockResolvedValue({});
    const s = makeStore();
    await s.dispatch(completeDelivery({ shipmentId: 'j1', code: '654321' }));
    expect(m.submitProofOfDelivery).toHaveBeenCalledWith('j1', { otpCode: '654321' });
    expect(m.transitionBooking).toHaveBeenCalledWith('j1', 'DELIVERED');
  });

  it('never marks a job delivered when the code is rejected, including the attempt-cap lockout', async () => {
    m.submitProofOfDelivery.mockRejectedValue({ response: { data: { message: 'Too many incorrect codes. Contact support to continue this handover.' } } });
    const s = makeStore();
    await s.dispatch(completeDelivery({ shipmentId: 'j1', code: '123456' }));
    expect(m.transitionBooking).not.toHaveBeenCalled();
    expect(s.getState().driver.error).toMatch(/Too many incorrect codes/);
  });

  it('keeps a saved proof visible if only the status change failed (so the next step becomes "mark delivered")', async () => {
    m.submitProofOfDelivery.mockResolvedValue({});
    m.transitionBooking.mockRejectedValue(new Error('Network Error'));
    m.getDriverJobs.mockResolvedValue({ active: [job({ status: 'IN_TRANSIT', deliveryProofSubmitted: true })], recent: [] });
    const s = makeStore();
    await s.dispatch(completeDelivery({ shipmentId: 'j1', code: '654321' }));
    expect(s.getState().driver.error).toBe('Network Error');
    expect(s.getState().driver.jobs.active[0].deliveryProofSubmitted).toBe(true);
  });
});

describe('housekeeping', () => {
  it('clears errors and resets to a clean state', async () => {
    m.getDriverDashboard.mockRejectedValue(new Error('x'));
    const s = makeStore();
    await s.dispatch(loadDriverHome());
    expect(s.getState().driver.error).toBe('x');
    s.dispatch(clearDriverError());
    expect(s.getState().driver.error).toBeNull();
    approvedHome({ balance: 5 });
    await s.dispatch(loadDriverHome());
    s.dispatch(resetDriver());
    expect(s.getState().driver).toMatchObject({ loaded: false, ledgerBalanceMinor: 0, offers: [], isOnline: false });
  });
});
