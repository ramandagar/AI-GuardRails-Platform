const { createLogger, format, transports } = require('winston');
const config = require('../config');

const isProduction = config.nodeEnv === 'production';

const logger = createLogger({
  level: config.logLevel,
  format: isProduction
    ? format.combine(
        format.timestamp(),
        format.errors({ stack: true }),
        format.json()
      )
    : format.combine(
        format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        format.errors({ stack: true }),
        format.printf(({ timestamp, level, message, stack, ...meta }) => {
          let output = `${timestamp} [${level.toUpperCase()}]: ${message}`;
          if (Object.keys(meta).length > 0) {
            try {
              output += ` ${JSON.stringify(meta)}`;
            } catch {
              output += ' [meta: unserializable]';
            }
          }
          if (stack) {
            output += `\n${stack}`;
          }
          return output;
        })
      ),
  defaultMeta: { service: 'ai-guardrails' },
  transports: [
    new transports.Console({
      format: isProduction
        ? format.json()
        : format.combine(
            format.colorize(),
            format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
            format.printf(({ timestamp, level, message, stack, ...meta }) => {
              let output = `${timestamp} [${level}]: ${message}`;
              if (Object.keys(meta).length > 0) {
                try {
                  output += ` ${JSON.stringify(meta)}`;
                } catch {
                  output += ' [meta: unserializable]';
                }
              }
              if (stack) {
                output += `\n${stack}`;
              }
              return output;
            })
          ),
    }),
  ],
  exitOnError: false,
});

module.exports = logger;
