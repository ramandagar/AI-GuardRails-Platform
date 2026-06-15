#!/bin/bash
# =============================================================
# AI Guardrails Platform - Database Backup Script
# =============================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
BACKUP_DIR="$PROJECT_DIR/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
RETENTION_DAYS=${RETENTION_DAYS:-30}

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

log_info() { echo -e "${GREEN}[INFO]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

mkdir -p "$BACKUP_DIR"

# Determine database type
DB_TYPE=${DB_TYPE:-sqlite}
if grep -q "DB_TYPE=postgres" "$PROJECT_DIR/.env.production" 2>/dev/null; then
    DB_TYPE=postgres
fi

backup_postgres() {
    log_info "Backing up PostgreSQL database..."
    
    local backup_file="$BACKUP_DIR/postgres_${TIMESTAMP}.sql.gz"
    
    if docker ps --format '{{.Names}}' | grep -q 'ai-guardrails-postgres'; then
        docker exec ai-guardrails-postgres pg_dump -U guardrails guardrails_platform | gzip > "$backup_file"
        local size
        size=$(du -h "$backup_file" | cut -f1)
        log_info "Backup saved: $backup_file ($size)"
    else
        log_error "PostgreSQL container is not running"
        exit 1
    fi
}

backup_sqlite() {
    log_info "Backing up SQLite database..."
    
    local db_path="$PROJECT_DIR/backend/data/guardrails.db"
    local backup_file="$BACKUP_DIR/sqlite_${TIMESTAMP}.db"
    
    if [ ! -f "$db_path" ]; then
        log_error "SQLite database not found at $db_path"
        exit 1
    fi
    
    # Use SQLite's backup command for consistent backup
    if command -v sqlite3 &> /dev/null; then
        sqlite3 "$db_path" ".backup '$backup_file'"
    else
        cp "$db_path" "$backup_file"
    fi
    
    local size
    size=$(du -h "$backup_file" | cut -f1)
    log_info "Backup saved: $backup_file ($size)"
}

# Cleanup old backups
cleanup_old_backups() {
    log_info "Cleaning up backups older than $RETENTION_DAYS days..."
    local count
    count=$(find "$BACKUP_DIR" -name "*.sql.gz" -o -name "*.db" -mtime +$RETENTION_DAYS | wc -l)
    
    if [ "$count" -gt 0 ]; then
        find "$BACKUP_DIR" -name "*.sql.gz" -mtime +$RETENTION_DAYS -delete
        find "$BACKUP_DIR" -name "*.db" -mtime +$RETENTION_DAYS -delete
        log_info "Removed $count old backup(s)"
    else
        log_info "No old backups to clean up"
    fi
}

# Verify backup integrity
verify_backup() {
    local backup_file="$1"
    
    if [[ "$backup_file" == *.gz ]]; then
        if gzip -t "$backup_file" 2>/dev/null; then
            log_info "Backup integrity: VERIFIED"
        else
            log_error "Backup integrity: FAILED"
            exit 1
        fi
    elif [[ "$backup_file" == *.db ]]; then
        if command -v sqlite3 &> /dev/null; then
            if sqlite3 "$backup_file" "PRAGMA integrity_check;" | grep -q "ok"; then
                log_info "Backup integrity: VERIFIED"
            else
                log_error "Backup integrity: FAILED"
                exit 1
            fi
        else
            log_warn "sqlite3 not found, skipping integrity check"
        fi
    fi
}

# Main
main() {
    log_info "=== AI Guardrails Platform - Database Backup ==="
    log_info "Timestamp: $TIMESTAMP"
    log_info "Database type: $DB_TYPE"
    
    if [ "$DB_TYPE" = "postgres" ]; then
        backup_postgres
        verify_backup "$BACKUP_DIR/postgres_${TIMESTAMP}.sql.gz"
    else
        backup_sqlite
        verify_backup "$BACKUP_DIR/sqlite_${TIMESTAMP}.db"
    fi
    
    cleanup_old_backups
    
    log_info "=== Backup Complete ==="
    log_info "Backup directory: $BACKUP_DIR"
    log_info "Total backups: $(ls -1 "$BACKUP_DIR"/*.{sql.gz,db} 2>/dev/null | wc -l)"
}

main "$@"
