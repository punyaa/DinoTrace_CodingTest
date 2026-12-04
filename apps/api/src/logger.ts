/**
 * Logging policy for this service.
 *
 * Allowed:   request ids, generation ids, workspace ids, status, timings.
 * Forbidden: prompts, generated media, tokens, idempotency keys.
 *
 * The rule that keeps this true in practice: never log a row object. Log named
 * fields only. Spreading a row is how a prompt ends up in a log line.
 */
export const loggerOptions = {
  level: process.env.LOG_LEVEL ?? 'info',
  redact: {
    paths: ['req.headers.authorization', 'req.headers["idempotency-key"]', '*.prompt', '*.resultUrl'],
    censor: '[redacted]',
  },
  serializers: {
    req(request: { id: string; method: string; url: string }) {
      return { id: request.id, method: request.method, url: request.url }
    },
  },
}
