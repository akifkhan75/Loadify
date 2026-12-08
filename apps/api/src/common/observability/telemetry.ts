/**
 * OpenTelemetry + Sentry bootstrap hooks.
 * Enabled when OTEL_EXPORTER_OTLP_ENDPOINT / SENTRY_DSN are set.
 */
export async function initObservability(serviceName: string): Promise<void> {
  if (process.env.SENTRY_DSN) {
    // Dynamic import keeps Sentry optional until dependency is added in deploy images.
    try {
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const sentry = await (Function('return import("@sentry/node")')() as Promise<any>).catch(
        () => null,
      );
      if (sentry?.init) {
        sentry.init({
          dsn: process.env.SENTRY_DSN,
          environment: process.env.NODE_ENV || 'development',
          tracesSampleRate: 0.1,
        });
      }
    } catch {
      // Sentry package not installed — skip
    }
  }

  if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
    // Placeholder for OTel NodeSDK wiring when @opentelemetry/* packages are installed.
    // Keep a clear log so operators know the endpoint was detected.
    // eslint-disable-next-line no-console
    console.info(
      `[telemetry] OTEL endpoint configured for ${serviceName}: ${process.env.OTEL_EXPORTER_OTLP_ENDPOINT}`,
    );
  }
}
