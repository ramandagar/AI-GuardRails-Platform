# =============================================================
# AI Guardrails Platform – Backend-only Dockerfile
# =============================================================
# Use this when the frontend is deployed separately (e.g., CDN)
# =============================================================

FROM node:20-alpine

RUN addgroup -g 1001 -S appgroup && \
    adduser -S appuser -u 1001 -G appgroup

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY src ./src
COPY data ./data

RUN mkdir -p /app/data && \
    chown -R appuser:appgroup /app/data

ENV NODE_ENV=production
ENV PORT=3001
ENV DB_PATH=/app/data/guardrails.db
ENV LOG_LEVEL=info
ENV JWT_SECRET=change-me-in-production
ENV RATE_LIMIT_WINDOW_MS=900000
ENV RATE_LIMIT_MAX=100

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3001/api/health || exit 1

USER appuser

CMD ["node", "src/index.js"]
