type Bucket = { timestamps: number[] };

const buckets = new Map<string, Bucket>();

/**
 * In-memory sliding window limiter (per server instance).
 * Prevents accidental API spend during demos; production should use Redis + user id.
 */
export function checkRateLimit(
  key: string,
  max: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);
  if (bucket.timestamps.length >= max) {
    buckets.set(key, bucket);
    return false;
  }
  bucket.timestamps.push(now);
  buckets.set(key, bucket);
  return true;
}
