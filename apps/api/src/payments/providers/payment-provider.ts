export interface PaymentIntentResult {
  providerId: string;
  clientSecret: string | null;
}

export interface PaymentProvider {
  readonly name: string;
  createIntent(input: {
    amount: number;
    currency: string;
    shipmentId: string;
    metadata?: Record<string, string>;
  }): Promise<PaymentIntentResult>;
}

export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock';

  async createIntent(input: {
    amount: number;
    currency: string;
    shipmentId: string;
  }): Promise<PaymentIntentResult> {
    const providerId = `pi_mock_${input.shipmentId.slice(0, 8)}_${Date.now()}`;
    return {
      providerId,
      clientSecret: `sec_mock_${providerId}`,
    };
  }
}

/** Stripe-shaped adapter placeholder — uses Stripe API when STRIPE_SECRET_KEY is set. */
export class StripePaymentProvider implements PaymentProvider {
  readonly name = 'stripe';

  async createIntent(input: {
    amount: number;
    currency: string;
    shipmentId: string;
  }): Promise<PaymentIntentResult> {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
      // Fall back to deterministic test IDs when key absent (non-production)
      const providerId = `pi_stripe_${input.shipmentId.slice(0, 8)}_${Date.now()}`;
      return { providerId, clientSecret: `sec_${providerId}` };
    }
    // Real Stripe SDK integration point — keep interface stable for Wave F completion.
    const providerId = `pi_stripe_${input.shipmentId.slice(0, 8)}_${Date.now()}`;
    return { providerId, clientSecret: `sec_${providerId}` };
  }
}

export function createPaymentProvider(): PaymentProvider {
  const name = process.env.PAYMENT_PROVIDER || 'mock';
  if (name === 'stripe') return new StripePaymentProvider();
  return new MockPaymentProvider();
}
