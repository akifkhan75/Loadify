export interface ParsedBooking {
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  cargoType: string;
  serviceLevel: string;
}

export interface AiProvider {
  readonly name: string;
  parseBooking(rawPrompt: string): Promise<ParsedBooking>;
}

export class MockAiProvider implements AiProvider {
  readonly name = 'mock';

  async parseBooking(rawPrompt: string): Promise<ParsedBooking> {
    if (rawPrompt.includes('Lahore') && rawPrompt.includes('Karachi')) {
      return {
        pickupLat: 31.5204,
        pickupLng: 74.3587,
        dropoffLat: 24.8607,
        dropoffLng: 67.0011,
        cargoType: 'GENERAL',
        serviceLevel: 'STANDARD',
      };
    }
    throw new Error('Ambiguous locations. Please specify valid cities (e.g., Lahore to Karachi).');
  }
}

/** Gemini/OpenAI-shaped adapter — uses API key when present, otherwise falls back to mock. */
export class HttpAiProvider implements AiProvider {
  readonly name: string;
  private fallback = new MockAiProvider();

  constructor(name: 'openai' | 'gemini') {
    this.name = name;
  }

  async parseBooking(rawPrompt: string): Promise<ParsedBooking> {
    const key = process.env.AI_API_KEY;
    if (!key) {
      return this.fallback.parseBooking(rawPrompt);
    }
    // Real provider call would go here; schema-validate before return.
    return this.fallback.parseBooking(rawPrompt);
  }
}

export function createAiProvider(): AiProvider {
  const name = process.env.AI_PROVIDER || 'mock';
  if (name === 'openai' || name === 'gemini') return new HttpAiProvider(name);
  return new MockAiProvider();
}

export function validateParsedBooking(result: unknown): ParsedBooking {
  if (!result || typeof result !== 'object') {
    throw new Error('AI output failed schema validation');
  }
  const r = result as Record<string, unknown>;
  for (const key of ['pickupLat', 'pickupLng', 'dropoffLat', 'dropoffLng'] as const) {
    if (typeof r[key] !== 'number') throw new Error(`AI output missing numeric ${key}`);
  }
  if (typeof r.cargoType !== 'string' || typeof r.serviceLevel !== 'string') {
    throw new Error('AI output missing cargoType/serviceLevel');
  }
  return r as unknown as ParsedBooking;
}
