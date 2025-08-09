#!/bin/bash

# DNS Checker Optimized Deployment Script
# This script deploys the DNS checker with performance optimizations

set -e

# Configuration
ENVIRONMENT="${ENVIRONMENT:-production}"
REPLICAS="${REPLICAS:-2}"
MEMORY_LIMIT="${MEMORY_LIMIT:-1G}"
CPU_LIMIT="${CPU_LIMIT:-1.0}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}🚀 DNS Checker Optimized Deployment${NC}"
echo "=================================="
echo "Environment: $ENVIRONMENT"
echo "Replicas: $REPLICAS"
echo "Memory Limit: $MEMORY_LIMIT"
echo "CPU Limit: $CPU_LIMIT"
echo ""

# Function to check if docker is running
check_docker() {
    if ! docker info > /dev/null 2>&1; then
        echo -e "${RED}❌ Docker is not running. Please start Docker and try again.${NC}"
        exit 1
    fi
    echo -e "${GREEN}✅ Docker is running${NC}"
}

# Function to check if docker-compose is available
check_docker_compose() {
    if ! command -v docker-compose &> /dev/null; then
        echo -e "${RED}❌ docker-compose is not installed.${NC}"
        exit 1
    fi
    echo -e "${GREEN}✅ docker-compose is available${NC}"
}

# Function to optimize system settings
optimize_system() {
    echo -e "${YELLOW}⚙️  Optimizing system settings...${NC}"
    
    # Increase file descriptor limits
    echo "* soft nofile 65536" | sudo tee -a /etc/security/limits.conf > /dev/null 2>&1 || true
    echo "* hard nofile 65536" | sudo tee -a /etc/security/limits.conf > /dev/null 2>&1 || true
    
    # Optimize network settings
    echo "net.core.somaxconn = 4096" | sudo tee -a /etc/sysctl.conf > /dev/null 2>&1 || true
    echo "net.core.netdev_max_backlog = 4096" | sudo tee -a /etc/sysctl.conf > /dev/null 2>&1 || true
    
    # Apply sysctl settings
    sudo sysctl -p > /dev/null 2>&1 || true
    
    echo -e "${GREEN}✅ System optimization completed${NC}"
}

# Function to build optimized images
build_images() {
    echo -e "${YELLOW}🔨 Building optimized Docker images...${NC}"
    
    # Build backend with production target
    echo "Building backend image..."
    docker build -t dns-checker-backend:optimized \
        --target production \
        --build-arg NODE_ENV=production \
        ./backend/
    
    # Build frontend with production target
    echo "Building frontend image..."
    docker build -t dns-checker-frontend:optimized \
        -f frontend/Dockerfile.prod \
        --target production \
        ./frontend/
    
    echo -e "${GREEN}✅ Images built successfully${NC}"
}

# Function to deploy services
deploy_services() {
    echo -e "${YELLOW}🚀 Deploying services...${NC}"
    
    # Stop existing services
    docker-compose -f docker-compose.prod.yml down 2>/dev/null || true
    
    # Deploy with production configuration
    REPLICAS=$REPLICAS \
    MEMORY_LIMIT=$MEMORY_LIMIT \
    CPU_LIMIT=$CPU_LIMIT \
    docker-compose -f docker-compose.prod.yml up -d
    
    echo -e "${GREEN}✅ Services deployed${NC}"
}

# Function to setup monitoring
setup_monitoring() {
    echo -e "${YELLOW}📊 Setting up monitoring...${NC}"
    
    # Deploy monitoring stack
    docker-compose -f docker-compose.prod.yml --profile monitoring up -d
    
    echo -e "${GREEN}✅ Monitoring setup completed${NC}"
    echo "Grafana available at: http://localhost:3000 (admin/admin)"
    echo "Prometheus available at: http://localhost:9090"
}

# Function to run health checks
run_health_checks() {
    echo -e "${YELLOW}🏥 Running health checks...${NC}"
    
    local max_attempts=30
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        echo -n "Attempt $attempt/$max_attempts: "
        
        # Check backend health
        if curl -f -s http://localhost/health > /dev/null 2>&1; then
            echo -e "${GREEN}✅ All services are healthy${NC}"
            return 0
        fi
        
        echo "Services not ready yet..."
        sleep 10
        ((attempt++))
    done
    
    echo -e "${RED}❌ Health checks failed after $max_attempts attempts${NC}"
    return 1
}

# Function to display service status
show_status() {
    echo -e "${BLUE}📊 Service Status${NC}"
    echo "=================="
    
    docker-compose -f docker-compose.prod.yml ps
    
    echo -e "\n${BLUE}📈 Resource Usage${NC}"
    echo "=================="
    docker stats --no-stream
    
    echo -e "\n${BLUE}🌐 Service URLs${NC}"
    echo "==============="
    echo "Frontend: http://localhost"
    echo "Backend API: http://localhost/api"
    echo "Health Check: http://localhost/health"
    echo "Metrics: http://localhost/metrics"
}

# Function to run performance tests
run_performance_tests() {
    echo -e "${YELLOW}🧪 Running performance tests...${NC}"
    
    if [ -f "scripts/performance-test.sh" ]; then
        ./scripts/performance-test.sh
    else
        echo "Performance test script not found. Skipping tests."
    fi
}

# Function to setup alerts
setup_alerts() {
    echo -e "${YELLOW}🚨 Setting up alerts...${NC}"
    
    # Create alerting configuration
    mkdir -p monitoring/alertmanager
    
    cat > monitoring/alertmanager/alertmanager.yml << EOF
global:
  smtp_smarthost: 'localhost:587'
  smtp_from: 'alerts@dns-checker.local'

route:
  group_by: ['alertname']
  group_wait: 10s
  group_interval: 10s
  repeat_interval: 1h
  receiver: 'web.hook'

receivers:
- name: 'web.hook'
  webhook_configs:
  - url: 'http://localhost:5001/'
    send_resolved: true
EOF

    echo -e "${GREEN}✅ Alerts configured${NC}"
}

# Main execution
echo -e "${BLUE}🔍 Pre-deployment Checks${NC}"
check_docker
check_docker_compose

echo -e "\n${BLUE}⚙️  System Optimization${NC}"
optimize_system

echo -e "\n${BLUE}🏗️  Building and Deploying${NC}"
build_images
deploy_services

echo -e "\n${BLUE}📊 Monitoring Setup${NC}"
setup_monitoring
setup_alerts

echo -e "\n${BLUE}🏥 Health Verification${NC}"
run_health_checks

echo -e "\n${BLUE}📊 Status Overview${NC}"
show_status

# Run performance tests if requested
if [ "$1" = "--with-tests" ]; then
    echo -e "\n${BLUE}🧪 Performance Testing${NC}"
    run_performance_tests
fi

echo -e "\n${GREEN}🎉 Deployment completed successfully!${NC}"
echo -e "\n${BLUE}📋 Next Steps:${NC}"
echo "1. Monitor the application at http://localhost:3000 (Grafana)"
echo "2. Check logs: docker-compose -f docker-compose.prod.yml logs -f"
echo "3. Scale services: docker-compose -f docker-compose.prod.yml up -d --scale backend=3"
echo "4. Run performance tests: ./scripts/performance-test.sh"
echo ""
echo -e "${YELLOW}💡 Performance Tips:${NC}"
echo "- Monitor CPU and memory usage regularly"
echo "- Set up log rotation for production"
echo "- Consider using a CDN for static assets"
echo "- Implement backup strategies for Redis data"