#!/bin/bash

# Production Deployment Script for DNS Checker with CSV Upload Feature
# Usage: ./scripts/deploy-csv-production.sh [environment]

set -euo pipefail

ENVIRONMENT=${1:-production}
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging function
log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1" >&2
    exit 1
}

warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

# Check prerequisites
check_prerequisites() {
    log "Checking prerequisites..."
    
    # Check if Docker is running
    if ! docker info &> /dev/null; then
        error "Docker is not running. Please start Docker first."
    fi
    
    # Check if Docker Compose is available
    if ! command -v docker-compose &> /dev/null; then
        error "Docker Compose is not installed."
    fi
    
    # Check if required files exist
    local required_files=(
        "docker-compose.production.yml"
        ".env.production.csv"
        "nginx/nginx.prod.conf"
        "monitoring/alerts-csv.yml"
    )
    
    for file in "${required_files[@]}"; do
        if [[ ! -f "$PROJECT_ROOT/$file" ]]; then
            error "Required file not found: $file"
        fi
    done
    
    success "Prerequisites check passed"
}

# Backup existing deployment
backup_deployment() {
    log "Creating backup of existing deployment..."
    
    local backup_dir="/opt/backups/dns-checker/$(date +%Y%m%d_%H%M%S)"
    
    if [[ -d "/opt/dns-checker" ]]; then
        sudo mkdir -p "$backup_dir"
        sudo cp -r /opt/dns-checker/logs "$backup_dir/" 2>/dev/null || true
        sudo cp -r /opt/dns-checker/data "$backup_dir/" 2>/dev/null || true
        
        # Export current container state
        docker-compose -f /opt/dns-checker/docker-compose.production.yml ps > "$backup_dir/container_state.txt" 2>/dev/null || true
        
        success "Backup created at $backup_dir"
    else
        log "No existing deployment found, skipping backup"
    fi
}

# Deploy the application
deploy_application() {
    log "Starting deployment to $ENVIRONMENT environment..."
    
    cd "$PROJECT_ROOT"
    
    # Load environment variables
    if [[ -f ".env.production.csv" ]]; then
        set -a
        source .env.production.csv
        set +a
        log "Environment variables loaded"
    fi
    
    # Pull latest images
    log "Pulling latest Docker images..."
    docker-compose -f docker-compose.production.yml pull
    
    # Create necessary directories
    log "Creating necessary directories..."
    sudo mkdir -p /opt/dns-checker/{logs,data,backups,monitoring}
    sudo mkdir -p /opt/dns-checker/logs/{backend-1,backend-2,nginx}
    sudo mkdir -p /tmp/nginx_uploads
    sudo chown -R 1001:1001 /tmp/nginx_uploads
    
    # Start services with zero-downtime deployment
    log "Starting services..."
    
    # Start backend services one by one for zero-downtime
    if docker-compose -f docker-compose.production.yml ps dns-checker-backend-1 &>/dev/null; then
        log "Performing rolling update of backend services..."
        
        # Update backend-2 first
        docker-compose -f docker-compose.production.yml stop dns-checker-backend-2
        docker-compose -f docker-compose.production.yml rm -f dns-checker-backend-2
        docker-compose -f docker-compose.production.yml up -d dns-checker-backend-2
        
        # Wait for backend-2 to be healthy
        wait_for_health "dns-checker-backend-2" 60
        
        # Update backend-1
        docker-compose -f docker-compose.production.yml stop dns-checker-backend-1
        docker-compose -f docker-compose.production.yml rm -f dns-checker-backend-1
        docker-compose -f docker-compose.production.yml up -d dns-checker-backend-1
        
        # Wait for backend-1 to be healthy
        wait_for_health "dns-checker-backend-1" 60
    else
        # Fresh deployment
        docker-compose -f docker-compose.production.yml up -d
    fi
    
    # Wait for all services to be ready
    wait_for_services
    
    success "Deployment completed successfully!"
}

# Wait for a specific service to be healthy
wait_for_health() {
    local service_name=$1
    local timeout=${2:-30}
    local counter=0
    
    log "Waiting for $service_name to be healthy..."
    
    while [[ $counter -lt $timeout ]]; do
        if docker inspect --format='{{.State.Health.Status}}' "$service_name" 2>/dev/null | grep -q "healthy"; then
            success "$service_name is healthy"
            return 0
        fi
        
        sleep 2
        counter=$((counter + 2))
        echo -n "."
    done
    
    error "$service_name failed to become healthy within $timeout seconds"
}

# Wait for all services to be ready
wait_for_services() {
    log "Waiting for all services to be ready..."
    
    local services=(
        "dns-checker-backend-1"
        "dns-checker-backend-2" 
        "nginx"
        "redis"
        "prometheus"
        "grafana"
    )
    
    for service in "${services[@]}"; do
        local counter=0
        local max_attempts=30
        
        while [[ $counter -lt $max_attempts ]]; do
            if docker-compose -f docker-compose.production.yml ps "$service" | grep -q "Up"; then
                log "$service is running"
                break
            fi
            
            sleep 2
            counter=$((counter + 1))
            
            if [[ $counter -eq $max_attempts ]]; then
                warning "$service did not start within expected time"
            fi
        done
    done
}

# Run post-deployment checks
run_health_checks() {
    log "Running post-deployment health checks..."
    
    local base_url="https://dns-checker.example.com"
    local api_url="$base_url/api"
    
    # Check frontend
    if curl -sSf "$base_url" > /dev/null; then
        success "Frontend is accessible"
    else
        error "Frontend health check failed"
    fi
    
    # Check API health
    if curl -sSf "$api_url/health" > /dev/null; then
        success "Backend API is healthy"
    else
        error "Backend API health check failed"
    fi
    
    # Check CSV upload endpoints
    local csv_endpoints=(
        "/api/servers/bulk-import"
        "/api/dns/bulk-check"
    )
    
    for endpoint in "${csv_endpoints[@]}"; do
        # Test OPTIONS request (CORS preflight)
        if curl -sSf -X OPTIONS "$api_url$endpoint" > /dev/null; then
            success "CSV endpoint $endpoint is accessible"
        else
            warning "CSV endpoint $endpoint accessibility check failed"
        fi
    done
    
    # Check monitoring endpoints
    if curl -sSf "http://localhost:9090/-/healthy" > /dev/null; then
        success "Prometheus is healthy"
    else
        warning "Prometheus health check failed"
    fi
    
    if curl -sSf "http://localhost:3000/api/health" > /dev/null; then
        success "Grafana is healthy"
    else
        warning "Grafana health check failed"
    fi
}

# Test CSV upload functionality
test_csv_functionality() {
    log "Testing CSV upload functionality..."
    
    local test_csv="/tmp/test_servers.csv"
    local api_url="https://dns-checker.example.com/api"
    
    # Create a small test CSV file
    cat > "$test_csv" << EOF
name,ip
test-server-1,192.168.1.100
test-server-2,192.168.1.101
EOF
    
    # Test server bulk import
    if curl -sSf -X POST \
        -F "file=@$test_csv" \
        "$api_url/servers/bulk-import" > /dev/null; then
        success "CSV server import test passed"
    else
        warning "CSV server import test failed"
    fi
    
    # Create test domains CSV
    local test_domains_csv="/tmp/test_domains.csv"
    cat > "$test_domains_csv" << EOF
domain
example.com
google.com
EOF
    
    # Test bulk DNS check
    if curl -sSf -X POST \
        -F "file=@$test_domains_csv" \
        -F "serverIds=test-server-1" \
        "$api_url/dns/bulk-check" > /dev/null; then
        success "CSV bulk DNS check test passed"
    else
        warning "CSV bulk DNS check test failed"
    fi
    
    # Cleanup test files
    rm -f "$test_csv" "$test_domains_csv"
}

# Monitor deployment
monitor_deployment() {
    log "Starting deployment monitoring..."
    
    # Show container status
    echo ""
    log "Container Status:"
    docker-compose -f docker-compose.production.yml ps
    
    # Show resource usage
    echo ""
    log "Resource Usage:"
    docker stats --no-stream --format "table {{.Container}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.NetIO}}\t{{.BlockIO}}"
    
    # Show recent logs
    echo ""
    log "Recent logs (last 10 lines):"
    docker-compose -f docker-compose.production.yml logs --tail=10
}

# Rollback deployment
rollback_deployment() {
    local backup_dir=$1
    
    if [[ -z "$backup_dir" ]]; then
        error "Backup directory not specified for rollback"
    fi
    
    if [[ ! -d "$backup_dir" ]]; then
        error "Backup directory does not exist: $backup_dir"
    fi
    
    warning "Rolling back deployment..."
    
    # Stop current services
    docker-compose -f docker-compose.production.yml down
    
    # Restore backup (implementation depends on backup strategy)
    # This is a basic example - customize based on your backup strategy
    sudo cp -r "$backup_dir/logs" /opt/dns-checker/ 2>/dev/null || true
    sudo cp -r "$backup_dir/data" /opt/dns-checker/ 2>/dev/null || true
    
    success "Rollback completed. Please restart services manually."
}

# Main execution
main() {
    log "Starting DNS Checker deployment with CSV upload feature..."
    log "Environment: $ENVIRONMENT"
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --rollback)
                if [[ -n "${2-}" ]]; then
                    rollback_deployment "$2"
                    exit 0
                else
                    error "--rollback requires backup directory path"
                fi
                ;;
            --check-only)
                check_prerequisites
                run_health_checks
                exit 0
                ;;
            --test-csv)
                test_csv_functionality
                exit 0
                ;;
            *)
                # Skip unknown options
                shift
                ;;
        esac
    done
    
    # Regular deployment flow
    check_prerequisites
    backup_deployment
    deploy_application
    run_health_checks
    test_csv_functionality
    monitor_deployment
    
    success "Deployment completed successfully!"
    log "Access your application at: https://dns-checker.example.com"
    log "Monitoring dashboard: http://localhost:3000"
    log "Prometheus: http://localhost:9090"
}

# Handle script interruption
trap 'error "Deployment interrupted"' INT TERM

# Run main function
main "$@"