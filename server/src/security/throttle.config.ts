export const DEFAULT_THROTTLE_TTL_MS = 60_000;
export const DEFAULT_THROTTLE_LIMIT = 60;

function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getThrottleTtlMs(
  env: NodeJS.ProcessEnv = process.env,
): number {
  return parsePositiveInt(env.THROTTLE_TTL_MS, DEFAULT_THROTTLE_TTL_MS);
}

export function getThrottleDefaultLimit(
  env: NodeJS.ProcessEnv = process.env,
): number {
  return parsePositiveInt(env.THROTTLE_LIMIT, DEFAULT_THROTTLE_LIMIT);
}

export function getRouteThrottleLimit(
  routeDefault: number,
  env: NodeJS.ProcessEnv = process.env,
): number {
  if (!env.THROTTLE_LIMIT) return routeDefault;
  const parsed = Number.parseInt(env.THROTTLE_LIMIT.trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return routeDefault;
  // Khi tăng THROTTLE_LIMIT lên cao hơn ngưỡng mặc định (ví dụ E2E/dev), nới theo để tránh chặn nhầm.
  return parsed > DEFAULT_THROTTLE_LIMIT
    ? Math.max(routeDefault, parsed)
    : routeDefault;
}

export function isThrottleDisabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return env.THROTTLE_DISABLED?.trim().toLowerCase() === 'true';
}

export function routeThrottle(limit: number) {
  return {
    default: {
      limit: () => getRouteThrottleLimit(limit),
      ttl: () => getThrottleTtlMs(),
    },
  };
}
