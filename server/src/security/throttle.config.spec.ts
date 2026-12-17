import { describe, expect, it } from 'vitest';
import {
  DEFAULT_THROTTLE_LIMIT,
  DEFAULT_THROTTLE_TTL_MS,
  getRouteThrottleLimit,
  getThrottleDefaultLimit,
  getThrottleTtlMs,
  isThrottleDisabled,
} from './throttle.config.js';

describe('throttle.config', () => {
  it('returns default TTL and limit when env vars are unset or invalid', () => {
    expect(getThrottleTtlMs({})).toBe(DEFAULT_THROTTLE_TTL_MS);
    expect(getThrottleTtlMs({ THROTTLE_TTL_MS: '0' })).toBe(
      DEFAULT_THROTTLE_TTL_MS,
    );
    expect(getThrottleTtlMs({ THROTTLE_TTL_MS: '-100' })).toBe(
      DEFAULT_THROTTLE_TTL_MS,
    );
    expect(getThrottleTtlMs({ THROTTLE_TTL_MS: 'abc' })).toBe(
      DEFAULT_THROTTLE_TTL_MS,
    );

    expect(getThrottleDefaultLimit({})).toBe(DEFAULT_THROTTLE_LIMIT);
    expect(getThrottleDefaultLimit({ THROTTLE_LIMIT: '0' })).toBe(
      DEFAULT_THROTTLE_LIMIT,
    );
    expect(getThrottleDefaultLimit({ THROTTLE_LIMIT: 'invalid' })).toBe(
      DEFAULT_THROTTLE_LIMIT,
    );
  });

  it('parses valid positive THROTTLE_TTL_MS and THROTTLE_LIMIT values', () => {
    expect(getThrottleTtlMs({ THROTTLE_TTL_MS: '250' })).toBe(250);
    expect(getThrottleDefaultLimit({ THROTTLE_LIMIT: '15' })).toBe(15);
  });

  it('keeps strict route limits unless THROTTLE_LIMIT exceeds the global default', () => {
    expect(getRouteThrottleLimit(5, {})).toBe(5);
    expect(getRouteThrottleLimit(5, { THROTTLE_LIMIT: '3' })).toBe(5);
    expect(getRouteThrottleLimit(5, { THROTTLE_LIMIT: '60' })).toBe(5);
    expect(getRouteThrottleLimit(5, { THROTTLE_LIMIT: '1000' })).toBe(1000);
    expect(getRouteThrottleLimit(5, { THROTTLE_LIMIT: 'bad' })).toBe(5);
  });

  it('checks THROTTLE_DISABLED flag case-insensitively', () => {
    expect(isThrottleDisabled({})).toBe(false);
    expect(isThrottleDisabled({ THROTTLE_DISABLED: 'false' })).toBe(false);
    expect(isThrottleDisabled({ THROTTLE_DISABLED: 'true' })).toBe(true);
    expect(isThrottleDisabled({ THROTTLE_DISABLED: ' TRUE ' })).toBe(true);
  });
});
