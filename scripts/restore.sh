#!/bin/bash
# =============================================================
# AI Guardrails Platform - Database Restore Script
# =============================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
BACKUP_DIR="$PROJECT_DIR/backups"

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

log_info() { echo -e "${GREEN}[INFO]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# Usage
usage() {
    echo "Usage: $0 <backup_file>"
    echo ""
    echo "Available backups:"
    ls -lh "$BACKUP_DIR"/*.{sql.gz,db} 2>/dev/null || echo "  No backups found"
    echo ""
    echo "Examples:"
    echo "  $0 backups/postgres_20240101_120000.sql.gz"
    echo "  $0 backups/sqlite_20240101_120000.db"
    exit 1
}

# Validate backup file
validate_backup() {
    local backup_file="$1"
    
    if [ ! -f "$backup_file" ]; then
        log_error "Backup file not found: $backup_file"
        usage
    fi
    
    if [[ "$backup_file" == *.gz ]]; then
        if ! gzip -t "$backup_file" 2>/dev/null; then
            log_error "Backup file is corrupted: $backup_file"
            exit 1
        fi
        log_info "Backup file validated (gzip)"
    elif [[ "$backup_file" == *.db ]]; then
        if command -v sqlite3 &> /dev/null; then
            if ! sqlite3 "$backup_file" "PRAGMA integrity_check;" | grep -q "ok"; then
                log_error "Backup file is corrupted: $backup_file"
                exit 1
            fi
        fi
        log_info "Backup file validated (SQLite)"
    else
        log_error "Unknown backup format: $backup_file"
        exit 1
    fi
}

# Restore PostgreSQL
restore_postgres() {
    local backup_file="$1"
    
    log_warn "This will REPLACE the current database. All current data will be LOST."
    read -p "Are you sure? (yes/no): " confirm
    
    if [ "$confirm" != "yes" ]; then
        log_info "Restore cancelled"
        exit 0
    fi
    
    log_info "Stopping application..."
    docker-compose -f "$PROJECT_DIR/docker-compose.yml" stop app 2>/dev/null || true
    
    log_info "Restoring PostgreSQL database..."
    
    if docker ps --format '{{.Names}}' | grep -q 'ai-guardrails-postgres'; then
        # Drop and recreate database
        docker exec ai-guardrails-postgres psql -U guardrails -c "DROP DATABASE IF EXISTS guardrails_platform;" postgres
        docker exec ai-guardrails-postgres psql -U guardrails -c "CREATE DATABASE guardrails_platform;" postgres
        
        # Restore from backup
        gunzip -c "$backup_file" | docker exec -i ai-guardrails-postgres psql -U guardrails guardrails_platform
        
        log_info "Database restored successfully"
    else
        log_error "PostgreSQL container is not running"
        exit 1
    fi
    
    log_info "Starting application..."
    docker-compose -f "$PROJECT_DIR/docker-compose.yml" start app
}

# Restore SQLite
restore_sqlite() {
    local backup_file="$1"
    local db_path="$PROJECT_DIR/backend/data/guardrails.db"
    
    log_warn "This will REPLACE the current database. All current data will be LOST."
    read -p "Are you sure? (yes/no): " confirm
    
    if [ "$confirm" != "yes" ]; then
        log_info "Restore cancelled"
        exit 0
    fi
    
    log_info "Stopping application..."
    cd "$PROJECT_DIR" && docker-compose stop app 2>/dev/null || true
    
    # Backup current database
    if [ -f "$db_path" ]; then
        local current_backup="${db_path}.backup.$(date +%Y%m%d_%H%M%S)"
        cp "$db_path" "$current_backup"
        log_info "Current database backed up to: $current_backup"
    fi
    
    log_info "Restoring SQLite database..."
    cp "$backup_file" "$db_path"
    
    log_info "Database restored successfully"
    
    log_info "Starting application..."
    cd "$PROJECT_DIR" && docker-compose start app 2>/dev/null || true
}

# Verify restore
verify_restore() {
    log_info "Verifying restore..."
    
    sleep 5
    
    local health_response
    health_response=$(curl -sf http://localhost:3001/api/health 2>/dev/null || echo "FAILED")
    
    if echo "$health_response" | grep -q '"status":"ok"'; then
        log_info "Health check: PASSED"
    else
        log_warn "Health check: FAILED (application may still be starting)"
    fi
}

# Main
main() {
    if [ $# -lt 1 ]; then
        usage
    fi
    
    local backup_file="$1"
    
    # Make path absolute if relative
    if [[ ! "$backup_file" = /* ]]; then
        backup_file="$PROJECT_DIR/$backup_file"
    fi
    
    log_info "=== AI Guardrails Platform - Database Restore ==="
    log_info "Backup file: $backup_file"
    
    validate_backup "$backup_file"
    
    if [[ "$backup_file" == *.sql.gz ]]; then
        restore_postgres "$backup_file"
    elif [[ "$backup_file" == *.db ]]; then
        restore_sqlite "$backup_file"
    fi
    
    verify_restore
    
    log_info "=== Restore Complete ==="
}

main "$@"
