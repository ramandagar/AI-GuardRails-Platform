const Sentry = require('@sentry/node');
const config = require('./index');

function initSentry(app) {
  if (!config.sentryDsn || config.sentryDsn === 'your-sentry-dsn') {
    console.log('Sentry DSN not configured, skipping Sentry initialization');
    return;
  }

  Sentry.init({
    dsn: config.sentryDsn,
    environment: config.nodeEnv,
    tracesSampleRate: config.nodeEnv === 'production' ? 0.1 : 1.0,
    integrations: [
      new Sentry.Integrations.Http({ tracing: true }),
      new Sentry.Integrations.Express({ app }),
    ],
    beforeSend(event) {
      // Sanitize sensitive data from error events
      if (event.request) {
        delete event.request.cookies;
        delete event.request.headers?.authorization;
        delete event.request.headers?.cookie;
      }
      if (event.user) {
        delete event.user.email;
      }
      return event;
    },
  });

  console.log('Sentry initialized');
}

function captureError(error, context = {}) {
  if (!config.sentryDsn || config.sentryDsn === 'your-sentry-dsn') {
    console.error('Error (Sentry not configured):', error.message, context);
    return;
  }
  Sentry.withScope((scope) => {
    Object.entries(context).forEach(([key, value]) => {
      scope.setExtra(key, value);
    });
    Sentry.captureException(error);
  });
}

function captureMessage(message, level = 'info') {
  if (!config.sentryDsn || config.sentryDsn === 'your-sentry-dsn') {
    console.log(`[${level}] ${message}`);
    return;
  }
  Sentry.captureMessage(message, level);
}

module.exports = { initSentry, captureError, captureMessage, Sentry };
