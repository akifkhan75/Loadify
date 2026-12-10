import { BadRequestException } from '@nestjs/common';
import { PaymentsController } from './payments.controller.js';
import { PERMISSIONS_KEY } from '../common/decorators/permissions.decorator.js';
import { ROLES_KEY } from '../common/decorators/roles.decorator.js';
import { hasPermission } from '../common/permissions/permissions.js';

describe('PaymentsController', () => {
  let svc: any;
  let controller: PaymentsController;

  beforeEach(() => {
    svc = {
      createPaymentIntent: vi.fn().mockResolvedValue({ id: 'p' }),
      handleWebhook: vi.fn().mockResolvedValue({ received: true }),
      recordCashCollection: vi.fn().mockResolvedValue({}),
      reconcileCashPayment: vi.fn().mockResolvedValue({}),
      settleCashPayment: vi.fn().mockResolvedValue({}),
      getLedgerBalance: vi.fn().mockResolvedValue(1234),
    };
    controller = new PaymentsController(svc);
  });

  it('creates intents for the authenticated user, passing the client amount only for server-side comparison', async () => {
    await controller.createIntent({ id: 'u1' }, { shipmentId: 's1', method: 'ONLINE' as any, amount: 5 });
    expect(svc.createPaymentIntent).toHaveBeenCalledWith('u1', 's1', 'ONLINE', 5);
  });

  describe('webhook', () => {
    it('rejects requests with no signature header', async () => {
      await expect(controller.handleWebhook('stripe', undefined, undefined, { rawBody: Buffer.from('x') }, {})).rejects.toThrow(BadRequestException);
      expect(svc.handleWebhook).not.toHaveBeenCalled();
    });

    it('prefers stripe-signature, falls back to x-signature, and forwards the raw body', async () => {
      const raw = Buffer.from('{"id":"e"}');
      await controller.handleWebhook('stripe', 'sig-stripe', 'sig-x', { rawBody: raw }, { id: 'e' });
      expect(svc.handleWebhook).toHaveBeenLastCalledWith('stripe', { id: 'e' }, 'sig-stripe', raw);
      await controller.handleWebhook('other', undefined, 'sig-x', { rawBody: raw }, { id: 'e' });
      expect(svc.handleWebhook).toHaveBeenLastCalledWith('other', { id: 'e' }, 'sig-x', raw);
    });

    it('tolerates a missing request object', async () => {
      await controller.handleWebhook('stripe', 's', undefined, undefined, { id: 'e' });
      expect(svc.handleWebhook).toHaveBeenLastCalledWith('stripe', { id: 'e' }, 's', undefined);
    });
  });

  it('records cash collection as the authenticated driver', async () => {
    await controller.collectCash({ id: 'drv' }, { shipmentId: 's1' });
    expect(svc.recordCashCollection).toHaveBeenCalledWith('s1', 'drv');
  });

  it('returns the caller’s own ledger balance', async () => {
    expect(await controller.getLedgerBalance({ id: 'u1' })).toEqual({ balance: 1234 });
    expect(svc.getLedgerBalance).toHaveBeenCalledWith('u1');
  });

  describe('cash reconcile / settle (finance actions)', () => {
    it('delegate with the acting admin recorded for the audit trail', async () => {
      await controller.reconcileCash({ id: 'adm' }, 'pay-1');
      expect(svc.reconcileCashPayment).toHaveBeenCalledWith('pay-1', 'adm');
      await controller.settleCash({ id: 'adm' }, 'pay-1');
      expect(svc.settleCashPayment).toHaveBeenCalledWith('pay-1', 'adm');
    });

    it.each(['reconcileCash', 'settleCash'] as const)('%s is ADMIN-only, permission-gated, and fully guarded', (fn) => {
      const handler = (PaymentsController.prototype as any)[fn];
      expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['ADMIN']);
      expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual(['finance.cash_reconcile']);
      const guards = Reflect.getMetadata('__guards__', handler).map((g: any) => g.name);
      expect(guards).toEqual(['JwtAuthGuard', 'RolesGuard', 'PermissionsGuard', 'AdminIpAllowlistGuard', 'MfaGuard']);
    });

    it('only the ADMIN role holds the cash-reconcile permission', () => {
      expect(hasPermission('ADMIN' as any, 'finance.cash_reconcile' as any)).toBe(true);
      expect(hasPermission('DRIVER' as any, 'finance.cash_reconcile' as any)).toBe(false);
      expect(hasPermission('USER' as any, 'finance.cash_reconcile' as any)).toBe(false);
    });
  });
});
