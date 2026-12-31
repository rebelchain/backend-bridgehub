const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const passport = require('passport');
const config = require('./config/config');
const morgan = require('./config/morgan');
const { jwtStrategy } = require('./config/passport');
const requestId = require('./middlewares/requestId');
const { globalLimiter, authLimiter } = require('./middlewares/rateLimiter');
const routes = require('./routes/v1');
const { errorConverter, errorHandler } = require('./middlewares/error');
const ApiError = require('./utils/ApiError');

const app = express();

// Trust reverse proxy (Caddy/Nginx) for accurate client IP & rate limiting
app.set('trust proxy', 1);

// Attach correlation ID to every request
app.use(requestId);

if (config.env !== 'test') {
  app.use(morgan.successHandler);
  app.use(morgan.errorHandler);
}

// Security HTTP headers
app.use(helmet());

// Strict CORS whitelist
const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || config.corsOrigins.includes(origin) || config.env === 'test') {
      return callback(null, true);
    }
    return callback(new ApiError(403, 'Not allowed by CORS policy'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Idempotency-Key', 'X-Webhook-Signature'],
};
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Parse JSON and URL-encoded bodies with strict size limits
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// Gzip compression
app.use(compression());

// JWT authentication
app.use(passport.initialize());
passport.use('jwt', jwtStrategy);

// Rate limiting
if (config.env !== 'test') {
  app.use('/v1', globalLimiter);
  app.use('/v1/auth', authLimiter);
}

// v1 API routes
app.use('/v1', routes);

// 404 for unknown routes
app.use((req, res, next) => {
  next(new ApiError(404, 'Not found'));
});

// Convert error to ApiError if needed
app.use(errorConverter);

// Centralized error handler
app.use(errorHandler);

module.exports = app;
