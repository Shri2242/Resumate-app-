/**
 * Unit tests for rate-limit.ts
 *
 * Tests the sliding-window rate limiter: allow, block, window reset,
 * remaining counter, resetAt timestamp, and independent key namespacing.
 */

import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { checkRateLimit } from "../rate-limit";

describe("checkRateLimit — sliding window", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows requests within the limit", () => {
    const opts = { windowMs: 60_000, max: 3 };
    const r1 = checkRateLimit("key-a", opts);
    const r2 = checkRateLimit("key-a", opts);
    const r3 = checkRateLimit("key-a", opts);
    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(true);
  });

  it("blocks the request at max+1", () => {
    const opts = { windowMs: 60_000, max: 3 };
    checkRateLimit("key-b", opts);
    checkRateLimit("key-b", opts);
    checkRateLimit("key-b", opts);
    const blocked = checkRateLimit("key-b", opts);
    expect(blocked.allowed).toBe(false);
  });

  it("tracks remaining correctly", () => {
    const opts = { windowMs: 60_000, max: 5 };
    const r1 = checkRateLimit("key-c", opts);
    expect(r1.remaining).toBe(4);
    const r2 = checkRateLimit("key-c", opts);
    expect(r2.remaining).toBe(3);
  });

  it("resets after the window expires", () => {
    const opts = { windowMs: 10_000, max: 2 };
    checkRateLimit("key-d", opts);
    checkRateLimit("key-d", opts);
    const blocked = checkRateLimit("key-d", opts);
    expect(blocked.allowed).toBe(false);

    // Advance time past the window
    vi.advanceTimersByTime(11_000);

    const allowed = checkRateLimit("key-d", opts);
    expect(allowed.allowed).toBe(true);
  });

  it("uses independent buckets per key", () => {
    const opts = { windowMs: 60_000, max: 1 };
    checkRateLimit("key-e", opts);
    const blocked = checkRateLimit("key-e", opts);
    expect(blocked.allowed).toBe(false);

    // Different key should still be allowed
    const otherKey = checkRateLimit("key-f", opts);
    expect(otherKey.allowed).toBe(true);
  });

  it("provides a resetAt timestamp in the future", () => {
    const opts = { windowMs: 30_000, max: 5 };
    const now = Date.now();
    const { resetAt } = checkRateLimit("key-g", opts);
    expect(resetAt).toBeGreaterThanOrEqual(now);
    expect(resetAt).toBeLessThanOrEqual(now + 30_000 + 100);
  });

  it("remaining is 0 when blocked", () => {
    const opts = { windowMs: 60_000, max: 1 };
    checkRateLimit("key-h", opts);
    const blocked = checkRateLimit("key-h", opts);
    expect(blocked.remaining).toBe(0);
  });
});
