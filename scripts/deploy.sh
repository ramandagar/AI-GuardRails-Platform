#!/bin/bash
# =============================================================
# AI Guardrails Platform - Production Deployment Script
# =============================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
BACKUP_DIR="$PROJECT_DIR/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log_info() { echo -e "${GREEN}[INFO]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# Check prerequisites
check_prerequisites() {
    log_info "Checking prerequisites..."
    
    if ! command -v docker &> /dev/null; then
        log_error "Docker is not installed"
        exit 1
    fi
    
    if ! command -v docker-compose &> /dev/null; then
        log_error "Docker Compose is not installed"
        exit 1
    fi
    
    if [ ! -f "$PROJECT_DIR/.env.production" ]; then
        log_error ".env.production file not found"
        log_error "Copy .env.production and update with your values"
        exit 1
    fi
    
    # Check JWT_SECRET is not default
    JWT_SECRET=$(grep JWT_SECRET "$PROJECT_DIR/.env.production" | cut -d= -f2)
    if [ "$JWT_SECRET" = "CHANGE_ME_IN_PRODUCTION" ] || [ ${#JWT_SECRET} -lt 32 ]; then
        log_error "JWT_SECRET must be changed and be at least 32 characters"
        log_error "Generate one with: openssl rand -hex 64"
        exit 1
    fi
    
    log_info "Prerequisites check passed"
}

# Backup database before deployment
pre_deploy_backup() {
    log_info "Creating pre-deployment backup..."
    mkdir -p "$BACKUP_DIR"
    
    if docker ps --format '{{.Names}}' | grep -q 'ai-guardrails-postgres'; then
        docker exec ai-guardrails-postgres pg_dump -U guardrails guardrails_platform > "$BACKUP_DIR/pre_deploy_${TIMESTAMP}.sql"
        log_info "Backup saved to $BACKUP_DIR/pre_deploy_${TIMESTAMP}.sql"
    else
        log_warn "PostgreSQL container not running, skipping backup"
    fi
}

# Build and deploy
deploy() {
    log_info "Starting deployment..."
    
    cd "$PROJECT_DIR"
    
    # Pull latest images
    log_info "Pulling latest base images..."
    docker-compose pull postgres redis
    
    # Build application
    log_info "Building application..."
    docker-compose build --no-cache app
    
    # Start services with health checks
    log_info "Starting services..."
    docker-compose up -d
    
    # Wait for healthy services
    log_info "Waiting for services to be healthy..."
    local retries=30
    local count=0
    while [ $count -lt $retries ]; do
        if docker-compose ps | grep -q "(healthy)"; then
            log_info "Services are healthy"
            break
        fi
        count=$((count + 1))
        sleep 2
    done
    
    if [ $count -eq $retries ]; then
        log_error "Services failed to become healthy within timeout"
        log_error "Check logs with: docker-compose logs"
        exit 1
    fi
}

# Run post-deployment checks
post_deploy_checks() {
    log_info "Running post-deployment checks..."
    
    # Health check
    local health_response
    health_response=$(curl -sf http://localhost:3001/api/health 2>/dev/null || echo "FAILED")
    
    if echo "$health_response" | grep -q '"status":"ok"'; then
        log_info "Health check: PASSED"
    else
        log_error "Health check: FAILED"
        log_error "Response: $health_response"
        exit 1
    fi
    
    # Check security headers
    local headers
    headers=$(curl -sf -I http://localhost:3001/api/health 2>/dev/null || echo "FAILED")
    
    if echo "$headers" | grep -qi "x-content-type-options: nosniff"; then
        log_info "Security headers: PRESENT"
    else
        log_warn "Security headers: MISSING or different"
    fi
    
    log_info "Post-deployment checks complete"
}

# Main
main() {
    log_info "=== AI Guardrails Platform Deployment ==="
    log_info "Timestamp: $TIMESTAMP"
    
    check_prerequisites
    pre_deploy_backup
    deploy
    post_deploy_checks
    
    log_info "=== Deployment Complete ==="
    log_info "Application: http://localhost:3001"
    log_info "Health: http://localhost:3001/api/health"
    log_info "Logs: docker-compose logs -f"
}

main "$@"
