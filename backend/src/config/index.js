require('dotenv').config();
const path = require('path');
const crypto = require('crypto');

// Validate JWT secret in production
function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    if (!secret || secret === 'change-me-in-production' || secret.length < 32) {
      console.error('FATAL ERROR: JWT_SECRET must be set to a strong secret (32+ chars) in production.');
      process.exit(1);
    }
    return secret;
  }
  return secret || crypto.randomBytes(64).toString('hex');
}

const config = {
  port: parseInt(process.env.PORT, 10) || 3001,
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // Database
  dbType: process.env.DB_TYPE || 'sqlite',
  dbPath: process.env.DB_PATH || path.join(__dirname, '..', '..', 'data', 'guardrails.db'),
  databaseUrl: process.env.DATABASE_URL || 'postgresql://guardrails:***@localhost:5432/guardrails_platform',
  
  // Auth
  jwtSecret: getJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  
  // Logging
  logLevel: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  
  // Rate limiting
  rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
  rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX, 10) || (process.env.NODE_ENV === 'production' ? 1000 : 10000),
  
  // Redis
  redisUrl: process.env.REDIS_URL || 'redis://localhost:***',
  
  // CORS
  corsOrigins: process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : ['http://localhost:5173', 'http://localhost:3000'],
  
  // DeepSeek
  deepseekApiKey: process.env.DEEPSEEK_API_KEY || '',
  
  // Stripe
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  
  // Sentry
  sentryDsn: process.env.SENTRY_DSN || '',
};

module.exports = config;
