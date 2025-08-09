#!/bin/bash
# DNS Checker Backup Script
set -euo pipefail

# Configuration
BACKUP_DIR="${BACKUP_DIR:-/opt/dns-checker/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
S3_BUCKET="${S3_BUCKET:-}"
SLACK_WEBHOOK="${SLACK_WEBHOOK:-}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging
log_info() {
    echo -e "${BLUE}[INFO]${NC} $(date '+%Y-%m-%d %H:%M:%S') $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $(date '+%Y-%m-%d %H:%M:%S') $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $(date '+%Y-%m-%d %H:%M:%S') $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $(date '+%Y-%m-%d %H:%M:%S') $1"
}

# Send notification to Slack
send_slack_notification() {
    local status="$1"
    local message="$2"
    
    if [[ -n "$SLACK_WEBHOOK" ]]; then
        local color=""
        case $status in
            "success") color="good" ;;
            "warning") color="warning" ;;
            "error") color="danger" ;;
        esac
        
        curl -X POST -H 'Content-type: application/json' \
            --data "{\"attachments\":[{\"color\":\"$color\",\"title\":\"DNS Checker Backup\",\"text\":\"$message\",\"ts\":$(date +%s)}]}" \
            "$SLACK_WEBHOOK" || log_warning "Failed to send Slack notification"
    fi
}

# Create backup directory
create_backup_dir() {
    local timestamp=$(date '+%Y%m%d_%H%M%S')
    local backup_path="$BACKUP_DIR/$timestamp"
    
    mkdir -p "$backup_path"
    echo "$backup_path"
}

# Backup Redis data
backup_redis() {
    local backup_path="$1"
    
    log_info "Backing up Redis data..."
    
    # Create Redis backup using BGSAVE
    docker exec dns-checker-redis redis-cli BGSAVE
    
    # Wait for backup to complete
    while [[ "$(docker exec dns-checker-redis redis-cli LASTSAVE)" == "$(docker exec dns-checker-redis redis-cli LASTSAVE)" ]]; do
        sleep 1
    done
    
    # Copy Redis data
    docker run --rm \
        -v dns-checker_redis-data:/data \
        -v "$backup_path:/backup" \
        alpine:latest \
        tar czf /backup/redis-data.tar.gz -C /data .
    
    log_success "Redis backup completed: $(du -h "$backup_path/redis-data.tar.gz" | cut -f1)"
}

# Backup Prometheus data
backup_prometheus() {
    local backup_path="$1"
    
    log_info "Backing up Prometheus data..."
    
    # Create Prometheus snapshot
    curl -XPOST http://localhost:9090/api/v1/admin/tsdb/snapshot || {
        log_warning "Failed to create Prometheus snapshot, using direct data copy"
        
        # Fallback: direct copy of data
        docker run --rm \
            -v dns-checker_prometheus-data:/data \
            -v "$backup_path:/backup" \
            alpine:latest \
            tar czf /backup/prometheus-data.tar.gz -C /data .
        
        log_success "Prometheus backup completed: $(du -h "$backup_path/prometheus-data.tar.gz" | cut -f1)"
        return
    }
    
    # Get snapshot name
    local snapshot_name=$(curl -s http://localhost:9090/api/v1/admin/tsdb/snapshot | jq -r '.data.name')
    
    # Copy snapshot
    docker exec dns-checker-prometheus tar czf "/tmp/prometheus-snapshot.tar.gz" -C "/prometheus/snapshots/$snapshot_name" .
    docker cp "dns-checker-prometheus:/tmp/prometheus-snapshot.tar.gz" "$backup_path/prometheus-data.tar.gz"
    
    # Cleanup snapshot
    docker exec dns-checker-prometheus rm -rf "/prometheus/snapshots/$snapshot_name" "/tmp/prometheus-snapshot.tar.gz"
    
    log_success "Prometheus backup completed: $(du -h "$backup_path/prometheus-data.tar.gz" | cut -f1)"
}

# Backup Grafana data
backup_grafana() {
    local backup_path="$1"
    
    log_info "Backing up Grafana data..."
    
    # Backup Grafana database
    docker run --rm \
        -v dns-checker_grafana-data:/data \
        -v "$backup_path:/backup" \
        alpine:latest \
        tar czf /backup/grafana-data.tar.gz -C /data .
    
    log_success "Grafana backup completed: $(du -h "$backup_path/grafana-data.tar.gz" | cut -f1)"
}

# Backup configuration files
backup_configs() {
    local backup_path="$1"
    
    log_info "Backing up configuration files..."
    
    # Create configs directory
    mkdir -p "$backup_path/configs"
    
    # Backup docker-compose files
    cp /opt/dns-checker/docker-compose.*.yml "$backup_path/configs/" 2>/dev/null || true
    
    # Backup environment files
    cp /opt/dns-checker/.env.* "$backup_path/configs/" 2>/dev/null || true
    
    # Backup monitoring configs
    if [[ -d "/opt/dns-checker/monitoring" ]]; then
        cp -r /opt/dns-checker/monitoring "$backup_path/configs/"
    fi
    
    # Backup nginx configs
    if [[ -d "/opt/dns-checker/nginx" ]]; then
        cp -r /opt/dns-checker/nginx "$backup_path/configs/"
    fi
    
    log_success "Configuration backup completed"
}

# Backup application logs
backup_logs() {
    local backup_path="$1"
    
    log_info "Backing up application logs..."
    
    # Backup recent logs (last 7 days)
    if [[ -d "/opt/dns-checker/logs" ]]; then
        find /opt/dns-checker/logs -name "*.log" -mtime -7 -exec cp {} "$backup_path/" \; 2>/dev/null || true
        
        # Compress logs
        if ls "$backup_path"/*.log 1> /dev/null 2>&1; then
            tar czf "$backup_path/logs.tar.gz" -C "$backup_path" *.log
            rm "$backup_path"/*.log
            log_success "Logs backup completed: $(du -h "$backup_path/logs.tar.gz" | cut -f1)"
        else
            log_warning "No recent log files found"
        fi
    else
        log_warning "Logs directory not found"
    fi
}

# Create backup manifest
create_manifest() {
    local backup_path="$1"
    
    log_info "Creating backup manifest..."
    
    cat > "$backup_path/manifest.json" << EOF
{
    "backup_date": "$(date -Iseconds)",
    "backup_type": "full",
    "services": {
        "redis": "$(docker inspect dns-checker-redis --format='{{.Config.Image}}' 2>/dev/null || echo 'unknown')",
        "backend": "$(docker inspect dns-checker-backend-1 --format='{{.Config.Image}}' 2>/dev/null || echo 'unknown')",
        "nginx": "$(docker inspect dns-checker-nginx --format='{{.Config.Image}}' 2>/dev/null || echo 'unknown')"
    },
    "files": [
$(find "$backup_path" -type f -name "*.tar.gz" -printf '        "%f",\n' | sed '$s/,$//')
    ],
    "total_size": "$(du -sh "$backup_path" | cut -f1)"
}
EOF
    
    log_success "Backup manifest created"
}

# Upload to S3 (optional)
upload_to_s3() {
    local backup_path="$1"
    
    if [[ -n "$S3_BUCKET" ]]; then
        log_info "Uploading backup to S3..."
        
        if command -v aws &> /dev/null; then
            local backup_name=$(basename "$backup_path")
            aws s3 cp "$backup_path" "s3://$S3_BUCKET/dns-checker-backups/$backup_name/" --recursive
            log_success "Backup uploaded to S3: s3://$S3_BUCKET/dns-checker-backups/$backup_name/"
        else
            log_error "AWS CLI not found, skipping S3 upload"
        fi
    fi
}

# Cleanup old backups
cleanup_old_backups() {
    log_info "Cleaning up old backups (retention: $RETENTION_DAYS days)..."
    
    if [[ -d "$BACKUP_DIR" ]]; then
        find "$BACKUP_DIR" -type d -mtime +$RETENTION_DAYS -exec rm -rf {} \; 2>/dev/null || true
        
        # Also cleanup S3 if configured
        if [[ -n "$S3_BUCKET" ]] && command -v aws &> /dev/null; then
            aws s3 ls "s3://$S3_BUCKET/dns-checker-backups/" | \
                awk '{print $4}' | \
                while read -r backup; do
                    if [[ -n "$backup" ]]; then
                        # Check if backup is older than retention period
                        backup_date=$(echo "$backup" | cut -d'_' -f1)
                        if [[ $(date -d "$backup_date" +%s 2>/dev/null || echo 0) -lt $(date -d "$RETENTION_DAYS days ago" +%s) ]]; then
                            aws s3 rm "s3://$S3_BUCKET/dns-checker-backups/$backup/" --recursive
                            log_info "Deleted old S3 backup: $backup"
                        fi
                    fi
                done
        fi
    fi
    
    log_success "Old backups cleanup completed"
}

# Verify backup integrity
verify_backup() {
    local backup_path="$1"
    
    log_info "Verifying backup integrity..."
    
    local errors=0
    
    # Check if all expected files exist
    for file in "redis-data.tar.gz" "prometheus-data.tar.gz" "grafana-data.tar.gz" "manifest.json"; do
        if [[ ! -f "$backup_path/$file" ]]; then
            log_error "Missing backup file: $file"
            ((errors++))
        fi
    done
    
    # Verify tar archives
    for archive in "$backup_path"/*.tar.gz; do
        if [[ -f "$archive" ]]; then
            if ! tar -tzf "$archive" > /dev/null 2>&1; then
                log_error "Corrupted archive: $(basename "$archive")"
                ((errors++))
            fi
        fi
    done
    
    if [[ $errors -eq 0 ]]; then
        log_success "Backup integrity verification passed"
        return 0
    else
        log_error "Backup integrity verification failed with $errors errors"
        return 1
    fi
}

# Main backup function
main() {
    log_info "Starting DNS Checker backup process..."
    
    local backup_start_time=$(date +%s)
    local backup_path
    local backup_success=true
    
    # Create backup directory
    backup_path=$(create_backup_dir)
    
    # Perform backups
    backup_redis "$backup_path" || backup_success=false
    backup_prometheus "$backup_path" || backup_success=false
    backup_grafana "$backup_path" || backup_success=false
    backup_configs "$backup_path" || backup_success=false
    backup_logs "$backup_path" || backup_success=false
    
    # Create manifest
    create_manifest "$backup_path"
    
    # Verify backup
    if ! verify_backup "$backup_path"; then
        backup_success=false
    fi
    
    local backup_end_time=$(date +%s)
    local backup_duration=$((backup_end_time - backup_start_time))
    local backup_size=$(du -sh "$backup_path" | cut -f1)
    
    if $backup_success; then
        log_success "Backup completed successfully in ${backup_duration}s (size: $backup_size)"
        
        # Upload to S3 if configured
        upload_to_s3 "$backup_path"
        
        # Send success notification
        send_slack_notification "success" "Backup completed successfully\nLocation: $backup_path\nSize: $backup_size\nDuration: ${backup_duration}s"
        
        # Cleanup old backups
        cleanup_old_backups
        
        log_success "All backup operations completed"
        exit 0
    else
        log_error "Backup completed with errors"
        send_slack_notification "error" "Backup completed with errors\nLocation: $backup_path\nCheck logs for details"
        exit 1
    fi
}

# Handle script interruption
trap 'log_error "Backup interrupted"; exit 130' INT TERM

# Execute main function
main "$@"