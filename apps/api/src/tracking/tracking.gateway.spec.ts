import * as jwt from 'jsonwebtoken';
import { TrackingGateway } from './tracking.gateway.js';

const SECRET = 'test-secret';

function makeSocket(handshake: any = {}) {
  return { handshake, data: {} as any, disconnect: vi.fn(), join: vi.fn() } as any;
}

describe('TrackingGateway', () => {
  let tracking: any;
  let prisma: any;
  let gateway: TrackingGateway;
  let emit: ReturnType<typeof vi.fn>;
  const original = process.env.JWT_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = SECRET;
    tracking = { saveLocation: vi.fn() };
    prisma = { shipment: { findUnique: vi.fn() } };
    gateway = new TrackingGateway(tracking, prisma);
    emit = vi.fn();
    (gateway as any).server = { to: vi.fn(() => ({ emit })) };
  });

  afterEach(() => {
    original === undefined ? delete process.env.JWT_SECRET : (process.env.JWT_SECRET = original);
    delete process.env.REDIS_URL;
  });

  describe('handleConnection', () => {
    it('disconnects clients without a token', async () => {
      const c = makeSocket({ auth: {}, headers: {} });
      await gateway.handleConnection(c);
      expect(c.disconnect).toHaveBeenCalled();
    });

    it('disconnects everyone when JWT_SECRET is not configured', async () => {
      delete process.env.JWT_SECRET;
      const c = makeSocket({ auth: { token: jwt.sign({ sub: 'u' }, SECRET) } });
      await gateway.handleConnection(c);
      expect(c.disconnect).toHaveBeenCalled();
      expect(c.data.user).toBeUndefined();
    });

    it('disconnects on a bad signature, an expired token, or a non-HS256 token', async () => {
      for (const token of [
        jwt.sign({ sub: 'u' }, 'wrong'),
        jwt.sign({ sub: 'u' }, SECRET, { expiresIn: -10 }),
        jwt.sign({ sub: 'u' }, SECRET, { algorithm: 'HS512' }),
      ]) {
        const c = makeSocket({ auth: { token } });
        await gateway.handleConnection(c);
        expect(c.disconnect).toHaveBeenCalled();
        expect(c.data.user).toBeUndefined();
      }
    });

    it('accepts a valid token from handshake.auth or the Authorization header', async () => {
      const token = jwt.sign({ sub: 'u1', role: 'USER' }, SECRET);
      const a = makeSocket({ auth: { token } });
      await gateway.handleConnection(a);
      expect(a.data.user).toMatchObject({ sub: 'u1' });
      const b = makeSocket({ auth: {}, headers: { authorization: `Bearer ${token}` } });
      await gateway.handleConnection(b);
      expect(b.data.user).toMatchObject({ sub: 'u1' });
      expect(a.disconnect).not.toHaveBeenCalled();
    });
  });

  describe('join_shipment', () => {
    const shipment = (status = 'IN_TRANSIT') => ({
      status,
      user: { accountId: 'cust' },
      driver: { accountId: 'drv' },
    });

    it('ignores unauthenticated sockets', async () => {
      const c = makeSocket();
      await gateway.handleJoinRoom({ shipmentId: 's1' }, c);
      expect(prisma.shipment.findUnique).not.toHaveBeenCalled();
      expect(c.join).not.toHaveBeenCalled();
    });

    it('ignores unknown shipments', async () => {
      const c = makeSocket();
      c.data.user = { sub: 'cust' };
      prisma.shipment.findUnique.mockResolvedValue(null);
      await gateway.handleJoinRoom({ shipmentId: 's1' }, c);
      expect(c.join).not.toHaveBeenCalled();
    });

    it.each(['cust', 'drv'])('lets participant %s join an active shipment room', async (sub) => {
      const c = makeSocket();
      c.data.user = { sub };
      prisma.shipment.findUnique.mockResolvedValue(shipment());
      await gateway.handleJoinRoom({ shipmentId: 's1' }, c);
      expect(c.join).toHaveBeenCalledWith('shipment_s1');
    });

    it('refuses non-participants', async () => {
      const c = makeSocket();
      c.data.user = { sub: 'stranger' };
      prisma.shipment.findUnique.mockResolvedValue(shipment());
      await gateway.handleJoinRoom({ shipmentId: 's1' }, c);
      expect(c.join).not.toHaveBeenCalled();
    });

    it('handles shipments with no driver', async () => {
      const c = makeSocket();
      c.data.user = { sub: 'stranger' };
      prisma.shipment.findUnique.mockResolvedValue({ ...shipment(), driver: null });
      await gateway.handleJoinRoom({ shipmentId: 's1' }, c);
      expect(c.join).not.toHaveBeenCalled();
    });

    it.each(['PENDING', 'DELIVERED', 'CANCELLED', 'FAILED'])('refuses even participants outside the window (%s)', async (status) => {
      const c = makeSocket();
      c.data.user = { sub: 'cust' };
      prisma.shipment.findUnique.mockResolvedValue(shipment(status));
      await gateway.handleJoinRoom({ shipmentId: 's1' }, c);
      expect(c.join).not.toHaveBeenCalled();
    });
  });

  describe('location_update', () => {
    const loc = { shipmentId: 's1', lat: 1, lng: 2 };

    it.each([undefined, { sub: 'u', role: 'USER' }, { sub: 'a', role: 'ADMIN' }])('ignores non-driver sockets (%j)', async (user) => {
      const c = makeSocket();
      c.data.user = user;
      await gateway.handleLocationUpdate(loc, c);
      expect(tracking.saveLocation).not.toHaveBeenCalled();
    });

    it('persists then broadcasts to the shipment room', async () => {
      const c = makeSocket();
      c.data.user = { sub: 'drv', role: 'DRIVER' };
      tracking.saveLocation.mockResolvedValue({ id: 'e1' });
      await gateway.handleLocationUpdate(loc, c);
      expect(tracking.saveLocation).toHaveBeenCalledWith('drv', 's1', loc);
      expect((gateway as any).server.to).toHaveBeenCalledWith('shipment_s1');
      expect(emit).toHaveBeenCalledWith('location_changed', { id: 'e1' });
    });

    it('does not broadcast when the service rejects the update', async () => {
      const c = makeSocket();
      c.data.user = { sub: 'drv', role: 'DRIVER' };
      tracking.saveLocation.mockResolvedValue(null);
      await gateway.handleLocationUpdate(loc, c);
      expect(emit).not.toHaveBeenCalled();
    });
  });

  describe('afterInit', () => {
    it('does nothing without REDIS_URL', async () => {
      const server: any = { adapter: vi.fn() };
      await gateway.afterInit(server);
      expect(server.adapter).not.toHaveBeenCalled();
    });

    it('falls back to single-instance mode when the Redis adapter cannot start', async () => {
      process.env.REDIS_URL = 'redis://127.0.0.1:1';
      const server: any = { adapter: vi.fn(() => { throw new Error('boom'); }) };
      await expect(gateway.afterInit(server)).resolves.toBeUndefined();
    });
  });
});
