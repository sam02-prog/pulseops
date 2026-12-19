import rateLimit from 'express-rate-limit';

const skipInTest = () => process.env.NODE_ENV === 'test';

function limiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: skipInTest,
    handler: (req, res) => {
      res.status(429).json({ error: message });
    },
  });
}

// General API limit: 100 requests per 15 minutes per IP
export const apiLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Too many requests, please try again later',
});

// Stricter limit on manual health-check triggers
export const checkLimiter = limiter({
  windowMs: 60 * 1000,
  max: 10,
  message: 'Too many manual checks, please wait a minute',
});

// Stricter limit on auth endpoints (brute-force protection)
export const authLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many authentication attempts, please try again later',
});
