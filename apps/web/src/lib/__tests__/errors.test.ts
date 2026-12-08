import { describe, it, expect } from 'vitest';
import { errorMessage } from '../errors';

describe('errorMessage', () => {
  it('prefers the API envelope message', () => {
    expect(errorMessage({ response: { data: { message: 'Account temporarily locked' } } }, 'fb')).toBe('Account temporarily locked');
  });
  it('uses the first validation message when the API returns a list', () => {
    expect(errorMessage({ response: { data: { message: ['mobile must not be empty', 'x'] } } }, 'fb')).toBe('mobile must not be empty');
  });
  it('falls back to the Error message, then to the default', () => {
    expect(errorMessage(new Error('Network Error'), 'fb')).toBe('Network Error');
    expect(errorMessage(new Error(''), 'fb')).toBe('fb');
    expect(errorMessage('nope', 'fb')).toBe('fb');
    expect(errorMessage(undefined, 'fb')).toBe('fb');
    expect(errorMessage({ response: { data: { message: 42 } } }, 'fb')).toBe('fb');
  });
});
