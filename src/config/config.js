const dotenv = require('dotenv');
const path = require('path');
const Joi = require('joi');

dotenv.config({ path: path.join(__dirname, '../../.env') });

const envVarsSchema = Joi.object()
  .keys({
    NODE_ENV: Joi.string().valid('production', 'development', 'test').default('development'),
    PORT: Joi.number().integer().min(1).max(65535).default(5000),
    DATABASE_URL: Joi.string().required().description('PostgreSQL connection string'),
    TEST_DATABASE_URL: Joi.string().optional().description('PostgreSQL test connection string'),
    FRONTEND_URL: Joi.string().uri().default('http://localhost:5173'),
    CORS_ORIGINS: Joi.string().default('http://localhost:5173'),
    JWT_SECRET: Joi.string()
      .required()
      .when('NODE_ENV', {
        is: 'production',
        then: Joi.string().min(32),
      })
      .description('JWT secret key'),
    JWT_ACCESS_EXPIRATION_MINUTES: Joi.number().integer().min(1).default(15),
    JWT_REFRESH_EXPIRATION_DAYS: Joi.number().integer().min(1).default(7),
    JWT_RESET_PASSWORD_EXPIRATION_MINUTES: Joi.number().integer().min(1).default(15),
    JWT_VERIFY_EMAIL_EXPIRATION_MINUTES: Joi.number().integer().min(1).default(30),
    PAYMENT_WEBHOOK_SECRET: Joi.string().default('dev-payment-webhook-secret-change-in-prod'),
    RESERVATION_HOLD_MINUTES: Joi.number().integer().min(1).max(120).default(15),
    ENABLE_SWAGGER_DOCS: Joi.boolean().default(false),
    SMTP_HOST: Joi.string().allow('').optional(),
    SMTP_PORT: Joi.number().integer().default(587),
    SMTP_SECURE: Joi.boolean().default(false),
    SMTP_USERNAME: Joi.string().allow('').optional(),
    SMTP_PASSWORD: Joi.string().allow('').optional(),
    EMAIL_FROM: Joi.string().default('noreply@bridgehubspaces.duckdns.org'),
  })
  .unknown();

const { value: envVars, error } = envVarsSchema.prefs({ errors: { label: 'key' } }).validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

const corsOrigins = envVars.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

module.exports = {
  env: envVars.NODE_ENV,
  port: envVars.PORT,
  frontendUrl: envVars.FRONTEND_URL.replace(/\/+$/, ''),
  corsOrigins,
  enableSwaggerDocs: envVars.ENABLE_SWAGGER_DOCS || envVars.NODE_ENV === 'development',
  database: {
    url: envVars.NODE_ENV === 'test' && envVars.TEST_DATABASE_URL ? envVars.TEST_DATABASE_URL : envVars.DATABASE_URL,
  },
  jwt: {
    secret: envVars.JWT_SECRET,
    accessExpirationMinutes: envVars.JWT_ACCESS_EXPIRATION_MINUTES,
    refreshExpirationDays: envVars.JWT_REFRESH_EXPIRATION_DAYS,
    resetPasswordExpirationMinutes: envVars.JWT_RESET_PASSWORD_EXPIRATION_MINUTES,
    verifyEmailExpirationMinutes: envVars.JWT_VERIFY_EMAIL_EXPIRATION_MINUTES,
  },
  payment: {
    webhookSecret: envVars.PAYMENT_WEBHOOK_SECRET,
    holdMinutes: envVars.RESERVATION_HOLD_MINUTES,
  },
  email: {
    smtp: {
      host: envVars.SMTP_HOST,
      port: envVars.SMTP_PORT,
      secure: envVars.SMTP_SECURE,
      auth:
        envVars.SMTP_USERNAME && envVars.SMTP_PASSWORD
          ? {
              user: envVars.SMTP_USERNAME,
              pass: envVars.SMTP_PASSWORD,
            }
          : undefined,
    },
    from: envVars.EMAIL_FROM,
  },
};
