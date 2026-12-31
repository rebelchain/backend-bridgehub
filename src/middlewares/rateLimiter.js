const rateLimit = require('express-rate-limit');

const buildHandler = (message) => (req, res) => {
  res.status(429).json({
    success: false,
    code: 429,
    message,
    requestId: req.id,
  });
};

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('Too many requests, please try again later'),
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('Too many authentication attempts, please try again in 15 minutes'),
});

const sensitiveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('Too many sensitive requests, please wait before retrying'),
});

module.exports = {
  globalLimiter,
  authLimiter,
  sensitiveLimiter,
};
