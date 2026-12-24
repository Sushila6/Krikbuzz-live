// Sliding window: at most `limit` accepted hits per `windowMs`, per key.
export class SlidingWindowLimiter {
  private hits = new Map<string, number[]>();

  constructor(private limit: number, private windowMs: number) {}

  check(key: string, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > cutoff);

    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      const wait = Math.ceil((recent[0] + this.windowMs - now) / 1000);
      return { allowed: false, retryAfterSec: Math.max(1, wait) };
    }
    recent.push(now); // only accepted hits are recorded, so waiting always works
    this.hits.set(key, recent);
    return { allowed: true, retryAfterSec: 0 };
  }

  // Drops idle users so the map cannot grow forever
  sweep(now = Date.now()) {
    for (const [key, times] of this.hits) {
      const fresh = times.filter((t) => t > now - this.windowMs);
      if (fresh.length) this.hits.set(key, fresh);
      else this.hits.delete(key);
    }
  }
}

export const chatLimiter = new SlidingWindowLimiter(5, 10_000); // 5 messages per 10 s
setInterval(() => chatLimiter.sweep(), 60_000).unref();

export const askLimiter = new SlidingWindowLimiter(30, 60_000); // 30 questions per minute
setInterval(() => askLimiter.sweep(), 60_000).unref();

// Email OTP: protects your mailbox quota and stops code guessing
export const otpRequestLimiter = new SlidingWindowLimiter(10, 10 * 60_000); // 10 code requests per 10 min per IP
export const otpVerifyLimiter = new SlidingWindowLimiter(40, 10 * 60_000); // 40 verify attempts per 10 min per IP
setInterval(() => {
  otpRequestLimiter.sweep();
  otpVerifyLimiter.sweep();
}, 60_000).unref();