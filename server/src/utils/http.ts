const UPSTREAM_TIMEOUT_MS = 10_000;

/** fetch() that gives up after a timeout, or as soon as the caller's signal aborts. */
export function fetchWithTimeout(
  url: string,
  { signal, ...init }: { headers?: Record<string, string>; signal?: AbortSignal } = {},
): Promise<Response> {
  const timeout = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS);
  return fetch(url, { ...init, signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
}
