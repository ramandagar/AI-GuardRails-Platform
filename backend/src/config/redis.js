const { createClient } = require('redis');
const logger = require('../utils/logger');

let redisClient = null;

async function initializeRedis() {
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

  try {
    redisClient = createClient({ url: redisUrl });

    redisClient.on('error', (err) => {
      logger.error('Redis client error:', err.message);
    });

    redisClient.on('connect', () => {
      logger.info('Redis connected');
    });

    redisClient.on('reconnecting', () => {
      logger.info('Redis reconnecting...');
    });

    await redisClient.connect();
    logger.info(`Redis initialized at ${redisUrl}`);
    return redisClient;
  } catch (err) {
    logger.warn(`Redis initialization failed (${err.message}). Rate limiting will fall back to in-memory store.`);
    redisClient = null;
    return null;
  }
}

function getRedisClient() {
  return redisClient;
}

async function closeRedis() {
  if (redisClient) {
    try {
      await redisClient.quit();
      logger.info('Redis connection closed');
    } catch (err) {
      logger.error('Error closing Redis:', err.message);
    }
    redisClient = null;
  }
}

/**
 * Simple Redis-based rate limiter store for express-rate-limit.
 * Falls back gracefully if Redis is unavailable.
 */
function createRedisRateLimitStore() {
  if (!redisClient) return undefined;

  // Use a simple in-memory store with Redis backing
  // express-rate-limit v7 uses a different store interface
  return {
    increment: async (key) => {
      try {
        const current = await redisClient.incr(key);
        if (current === 1) {
          // Set expiry on first hit
          const windowMs = parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000;
          await redisClient.expire(key, Math.ceil(windowMs / 1000));
        }
        return { totalHits: current, resetTime: null };
      } catch (err) {
        logger.warn('Redis rate limit increment failed, falling back:', err.message);
        return { totalHits: 1, resetTime: null };
      }
    },
    decrement: async (key) => {
      try {
        await redisClient.decr(key);
      } catch (err) {
        // ignore
      }
    },
    resetKey: async (key) => {
      try {
        await redisClient.del(key);
      } catch (err) {
        // ignore
      }
    },
  };
}

module.exports = {
  initializeRedis,
  getRedisClient,
  closeRedis,
  createRedisRateLimitStore,
};
