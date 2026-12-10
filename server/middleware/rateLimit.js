// Process-local guard for endpoints also protected by challenge/database rules.
// Use a shared store (e.g. Redis) when deploying multiple backend instances.
export const rateLimit = ({ windowMs, max, key = (req) => req.ip }) => {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const bucketKey = key(req);
    let bucket = buckets.get(bucketKey);
    if (!bucket || bucket.resetAt <= now) bucket = { count: 0, resetAt: now + windowMs };
    bucket.count += 1;
    buckets.set(bucketKey, bucket);

    if (buckets.size > 5000) {
      for (const [id, value] of buckets) {
        if (value.resetAt <= now) buckets.delete(id);
      }
    }
    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, max - bucket.count)));
    res.setHeader("RateLimit-Reset", String(Math.ceil(bucket.resetAt / 1000)));
    if (bucket.count > max) {
      return res.status(429).json({ message: "Too many requests. Please try again later." });
    }
    return next();
  };
};
