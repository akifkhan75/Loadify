/** Prefers the API's own error message (standard envelope) over axios' generic text. */
export function errorMessage(err: unknown, fallback: string): string {
  const serverMessage = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (typeof serverMessage === 'string' && serverMessage) return serverMessage;
  if (Array.isArray(serverMessage) && typeof serverMessage[0] === 'string') return serverMessage[0];
  return err instanceof Error && err.message ? err.message : fallback;
}
