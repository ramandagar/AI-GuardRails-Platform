# =============================================================
# AI Guardrails Platform - Multi-stage Production Dockerfile
# =============================================================

# ---- Stage 1: Frontend Build ----
FROM node:20-alpine AS frontend-build

WORKDIR /app/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --ignore-scripts

COPY frontend/ ./
RUN npm run build

# ---- Stage 2: Production Runtime ----
FROM node:20-alpine AS production

# Security: Create non-root user
RUN addgroup -g 1001 -S appgroup && \
    adduser -S appuser -u 1001 -G appgroup

# Install security updates and wget for healthcheck
RUN apk update && apk upgrade && apk add --no-cache wget && rm -rf /var/cache/apk/*

WORKDIR /app

# Copy backend dependencies and install production only
COPY backend/package.json backend/package-lock.json ./backend/
RUN cd backend && npm ci --omit=dev --ignore-scripts && npm cache clean --force

# Copy backend source
COPY backend/src ./backend/src
COPY backend/data ./backend/data

# Copy built frontend
COPY --from=frontend-build /app/frontend/dist ./backend/public

# Create data directory with proper permissions
RUN mkdir -p /app/backend/data && \
    chown -R appuser:appgroup /app/backend/data

# Production environment variables
ENV NODE_ENV=production
ENV PORT=3001
ENV DB_PATH=/app/backend/data/guardrails.db
ENV LOG_LEVEL=info

# DO NOT hardcode secrets - pass via docker-compose or runtime env
# JWT_SECRET must be provided at runtime
# ENV JWT_SECRET=

ENV RATE_LIMIT_WINDOW_MS=900000
ENV RATE_LIMIT_MAX=100

EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:3001/api/health || exit 1

# Switch to non-root user
USER appuser

CMD ["node", "backend/src/index.js"]
