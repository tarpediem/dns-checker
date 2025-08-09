#!/bin/bash
# DNS Checker Production Deployment Script
set -euo pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
DEPLOYMENT_TYPE="${1:-production}"
DRY_RUN="${2:-false}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Pre-deployment checks
check_prerequisites() {
    log_info "Checking prerequisites..."
    
    # Check Docker
    if ! command -v docker &> /dev/null; then
        log_error "Docker is not installed or not in PATH"
        exit 1
    fi
    
    # Check Docker Compose
    if ! command -v docker-compose &> /dev/null; then
        log_error "Docker Compose is not installed or not in PATH"
        exit 1
    fi
    
    # Check if Docker daemon is running
    if ! docker info &> /dev/null; then
        log_error "Docker daemon is not running"
        exit 1
    fi
    
    # Check environment variables
    case $DEPLOYMENT_TYPE in
        "production")
            required_vars=("GITHUB_REPOSITORY_OWNER" "FRONTEND_URL" "GRAFANA_ADMIN_PASSWORD")
            ;;
        "staging")
            required_vars=("GITHUB_REPOSITORY_OWNER" "STAGING_FRONTEND_URL" "GRAFANA_ADMIN_PASSWORD")
            ;;
        *)
            log_error "Invalid deployment type: $DEPLOYMENT_TYPE"
            exit 1
            ;;
    esac
    
    for var in "${required_vars[@]}"; do
        if [[ -z "${!var:-}" ]]; then
            log_error "Required environment variable $var is not set"
            exit 1
        fi
    done
    
    log_success "Prerequisites check passed"
}

# Backup current deployment
backup_current_deployment() {
    log_info "Creating backup of current deployment..."
    
    backup_dir="/opt/dns-checker/backups/$(date +%Y%m%d_%H%M%S)"
    mkdir -p "$backup_dir"
    
    # Backup docker-compose configuration
    if [[ -f "/opt/dns-checker/docker-compose.${DEPLOYMENT_TYPE}.yml" ]]; then
        cp "/opt/dns-checker/docker-compose.${DEPLOYMENT_TYPE}.yml" "$backup_dir/"
    fi
    
    # Backup environment files
    if [[ -f "/opt/dns-checker/.env.${DEPLOYMENT_TYPE}" ]]; then
        cp "/opt/dns-checker/.env.${DEPLOYMENT_TYPE}" "$backup_dir/"
    fi
    
    # Export data volumes
    docker run --rm \
        -v "dns-checker_redis-data:/data" \
        -v "$backup_dir:/backup" \
        alpine:latest \
        tar czf /backup/redis-data.tar.gz -C /data .
    
    docker run --rm \
        -v "dns-checker_prometheus-data:/data" \
        -v "$backup_dir:/backup" \
        alpine:latest \
        tar czf /backup/prometheus-data.tar.gz -C /data .
    
    log_success "Backup created at $backup_dir"
    echo "$backup_dir" > /tmp/dns-checker-backup-path
}

# Health check function
health_check() {
    local service_url="$1"
    local max_attempts=30
    local attempt=1
    
    log_info "Performing health check on $service_url..."
    
    while [[ $attempt -le $max_attempts ]]; do
        if curl -f -s "$service_url/api/health" > /dev/null; then
            log_success "Health check passed (attempt $attempt/$max_attempts)"
            return 0
        fi
        
        log_info "Health check attempt $attempt/$max_attempts failed, retrying in 10 seconds..."
        sleep 10
        ((attempt++))
    done
    
    log_error "Health check failed after $max_attempts attempts"
    return 1
}

# Rollback function
rollback_deployment() {
    log_warning "Rolling back deployment..."
    
    backup_path=$(cat /tmp/dns-checker-backup-path 2>/dev/null || echo "")
    if [[ -z "$backup_path" || ! -d "$backup_path" ]]; then
        log_error "No backup path found, cannot rollback"
        return 1
    fi
    
    # Stop current services
    docker-compose -f "/opt/dns-checker/docker-compose.${DEPLOYMENT_TYPE}.yml" down || true
    
    # Restore configuration files
    if [[ -f "$backup_path/docker-compose.${DEPLOYMENT_TYPE}.yml" ]]; then
        cp "$backup_path/docker-compose.${DEPLOYMENT_TYPE}.yml" "/opt/dns-checker/"
    fi
    
    if [[ -f "$backup_path/.env.${DEPLOYMENT_TYPE}" ]]; then
        cp "$backup_path/.env.${DEPLOYMENT_TYPE}" "/opt/dns-checker/"
    fi
    
    # Restore data volumes
    if [[ -f "$backup_path/redis-data.tar.gz" ]]; then
        docker run --rm \
            -v "dns-checker_redis-data:/data" \
            -v "$backup_path:/backup" \
            alpine:latest \
            sh -c "cd /data && tar xzf /backup/redis-data.tar.gz"
    fi
    
    # Start services with previous configuration
    docker-compose -f "/opt/dns-checker/docker-compose.${DEPLOYMENT_TYPE}.yml" up -d
    
    log_success "Rollback completed"
}

# Main deployment function
deploy() {
    log_info "Starting deployment for $DEPLOYMENT_TYPE environment..."
    
    cd "$PROJECT_ROOT"
    
    # Pull latest images
    log_info "Pulling latest Docker images..."
    docker-compose -f "docker-compose.${DEPLOYMENT_TYPE}.yml" pull
    
    if [[ "$DRY_RUN" == "true" ]]; then
        log_info "DRY RUN: Would deploy with docker-compose.${DEPLOYMENT_TYPE}.yml"
        docker-compose -f "docker-compose.${DEPLOYMENT_TYPE}.yml" config
        return 0
    fi
    
    # Start services
    log_info "Starting services..."
    docker-compose -f "docker-compose.${DEPLOYMENT_TYPE}.yml" up -d
    
    # Wait for services to be ready
    sleep 30
    
    # Perform health checks
    case $DEPLOYMENT_TYPE in
        "production")
            health_check "$FRONTEND_URL" || {
                log_error "Production health check failed"
                rollback_deployment
                exit 1
            }
            ;;
        "staging")
            health_check "$STAGING_FRONTEND_URL" || {
                log_error "Staging health check failed"
                rollback_deployment
                exit 1
            }
            ;;
    esac
    
    # Cleanup old images
    log_info "Cleaning up old Docker images..."
    docker image prune -f
    
    log_success "Deployment completed successfully!"
}

# Monitoring setup
setup_monitoring() {
    log_info "Setting up monitoring..."
    
    # Ensure monitoring directories exist
    mkdir -p /opt/dns-checker/monitoring/{prometheus,grafana,alertmanager}
    
    # Copy monitoring configurations
    cp "$PROJECT_ROOT/monitoring/prometheus.${DEPLOYMENT_TYPE}.yml" /opt/dns-checker/monitoring/prometheus/
    cp "$PROJECT_ROOT/monitoring/alerts.yml" /opt/dns-checker/monitoring/prometheus/
    cp "$PROJECT_ROOT/monitoring/alertmanager.yml" /opt/dns-checker/monitoring/alertmanager/
    
    # Copy Grafana dashboards
    mkdir -p /opt/dns-checker/monitoring/grafana/dashboards
    cp -r "$PROJECT_ROOT/monitoring/grafana/dashboards/"* /opt/dns-checker/monitoring/grafana/dashboards/
    
    log_success "Monitoring setup completed"
}

# SSL certificate setup
setup_ssl() {
    if [[ "$DEPLOYMENT_TYPE" == "production" ]]; then
        log_info "Setting up SSL certificates..."
        
        # Create SSL directory if it doesn't exist
        mkdir -p /opt/dns-checker/nginx/ssl
        
        # Generate self-signed certificate if none exists (for testing)
        if [[ ! -f "/opt/dns-checker/nginx/ssl/cert.pem" ]]; then
            log_warning "No SSL certificate found, generating self-signed certificate for testing"
            openssl req -x509 -newkey rsa:4096 -keyout /opt/dns-checker/nginx/ssl/key.pem -out /opt/dns-checker/nginx/ssl/cert.pem -days 365 -nodes -subj "/C=US/ST=State/L=City/O=Organization/CN=dns-checker.example.com"
        fi
        
        # Set proper permissions
        chmod 600 /opt/dns-checker/nginx/ssl/*
        
        log_success "SSL setup completed"
    fi
}

# Log aggregation setup
setup_log_aggregation() {
    log_info "Setting up log aggregation..."
    
    # Create log directories
    mkdir -p /opt/dns-checker/logs/{backend-1,backend-2,nginx}
    
    # Set proper permissions
    chmod 755 /opt/dns-checker/logs
    chmod 755 /opt/dns-checker/logs/*
    
    log_success "Log aggregation setup completed"
}

# Main execution
main() {
    log_info "DNS Checker Production Deployment"
    log_info "Deployment Type: $DEPLOYMENT_TYPE"
    log_info "Dry Run: $DRY_RUN"
    echo
    
    # Run deployment steps
    check_prerequisites
    
    if [[ "$DRY_RUN" != "true" ]]; then
        backup_current_deployment
        setup_ssl
        setup_monitoring
        setup_log_aggregation
    fi
    
    deploy
    
    if [[ "$DRY_RUN" != "true" ]]; then
        log_info "Deployment summary:"
        docker-compose -f "docker-compose.${DEPLOYMENT_TYPE}.yml" ps
        
        case $DEPLOYMENT_TYPE in
            "production")
                log_info "Production URL: $FRONTEND_URL"
                log_info "Monitoring: $FRONTEND_URL:3000 (Grafana)"
                log_info "Metrics: $FRONTEND_URL:9090 (Prometheus)"
                ;;
            "staging")
                log_info "Staging URL: $STAGING_FRONTEND_URL"
                log_info "Monitoring: $STAGING_FRONTEND_URL:3000 (Grafana)"
                ;;
        esac
    fi
    
    log_success "All operations completed successfully!"
}

# Handle script interruption
trap 'log_error "Deployment interrupted"; exit 130' INT TERM

# Execute main function
main "$@"