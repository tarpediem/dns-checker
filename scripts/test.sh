#!/bin/bash

# DNS Checker Test Runner Script
# This script provides various testing scenarios for the DNS Checker application

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to check if Docker is running
check_docker() {
    if ! docker info > /dev/null 2>&1; then
        print_error "Docker is not running. Please start Docker and try again."
        exit 1
    fi
}

# Function to check if docker-compose is available
check_docker_compose() {
    if ! command -v docker-compose > /dev/null 2>&1; then
        print_error "docker-compose is not installed. Please install docker-compose and try again."
        exit 1
    fi
}

# Function to cleanup test containers
cleanup() {
    print_status "Cleaning up test containers..."
    docker-compose -f docker-compose.test.yml down --remove-orphans --volumes 2>/dev/null || true
    print_success "Cleanup completed"
}

# Function to run unit tests only
run_unit_tests() {
    print_status "Running unit tests..."
    
    print_status "Starting backend unit tests..."
    docker-compose -f docker-compose.test.yml run --rm backend-test npm run test:coverage
    
    print_status "Starting frontend unit tests..."
    docker-compose -f docker-compose.test.yml run --rm frontend-test npm run test:coverage
    
    print_success "Unit tests completed"
}

# Function to run integration tests
run_integration_tests() {
    print_status "Running integration tests..."
    
    # Start backend for integration tests
    docker-compose -f docker-compose.test.yml --profile integration up -d backend-integration
    
    # Wait for backend to be healthy
    print_status "Waiting for backend to be ready..."
    timeout=60
    while [ $timeout -gt 0 ]; do
        if docker-compose -f docker-compose.test.yml ps backend-integration | grep -q "healthy"; then
            break
        fi
        sleep 2
        timeout=$((timeout - 2))
    done
    
    if [ $timeout -le 0 ]; then
        print_error "Backend failed to start within timeout"
        cleanup
        exit 1
    fi
    
    # Run integration tests
    docker-compose -f docker-compose.test.yml --profile integration run --rm frontend-integration
    
    print_success "Integration tests completed"
}

# Function to run E2E tests
run_e2e_tests() {
    print_status "Running E2E tests..."
    
    # Start full stack for E2E tests
    docker-compose -f docker-compose.test.yml --profile integration up -d
    
    # Wait for services to be ready
    print_status "Waiting for services to be ready..."
    sleep 30
    
    # Run E2E tests
    docker-compose -f docker-compose.test.yml --profile e2e run --rm e2e-test
    
    print_success "E2E tests completed"
}

# Function to generate test report
generate_report() {
    print_status "Generating test reports..."
    
    # Create reports directory
    mkdir -p test-reports
    
    # Run test reporter service
    docker-compose -f docker-compose.test.yml --profile report run --rm test-reporter
    
    print_success "Test reports generated in test-reports/ directory"
}

# Function to run all tests
run_all_tests() {
    print_status "Running full test suite..."
    
    run_unit_tests
    run_integration_tests
    run_e2e_tests
    generate_report
    
    print_success "All tests completed successfully!"
}

# Function to run tests with coverage
run_coverage_tests() {
    print_status "Running tests with coverage analysis..."
    
    # Backend coverage
    print_status "Generating backend coverage..."
    docker-compose -f docker-compose.test.yml run --rm backend-test npm run test:coverage
    
    # Frontend coverage
    print_status "Generating frontend coverage..."
    docker-compose -f docker-compose.test.yml run --rm frontend-test npm run test:coverage
    
    # Copy coverage reports to host
    print_status "Collecting coverage reports..."
    
    # Create coverage directory
    mkdir -p coverage
    
    # Extract coverage from containers (this might need adjustment based on actual setup)
    docker-compose -f docker-compose.test.yml run --rm --entrypoint="" backend-test cp -r /app/coverage /tmp/backend-coverage || true
    docker-compose -f docker-compose.test.yml run --rm --entrypoint="" frontend-test cp -r /app/coverage /tmp/frontend-coverage || true
    
    print_success "Coverage reports generated"
    print_status "Backend coverage: backend/coverage/lcov-report/index.html"
    print_status "Frontend coverage: frontend/coverage/index.html"
}

# Function to run smoke tests
run_smoke_tests() {
    print_status "Running smoke tests..."
    
    # Start minimal stack
    docker-compose up -d backend frontend
    
    # Wait for services
    sleep 10
    
    # Basic health checks
    print_status "Checking backend health..."
    if curl -f http://localhost:3001/health > /dev/null 2>&1; then
        print_success "Backend health check passed"
    else
        print_error "Backend health check failed"
        docker-compose down
        exit 1
    fi
    
    print_status "Checking frontend accessibility..."
    if curl -f http://localhost:5173 > /dev/null 2>&1; then
        print_success "Frontend accessibility check passed"
    else
        print_error "Frontend accessibility check failed"
        docker-compose down
        exit 1
    fi
    
    # Stop services
    docker-compose down
    
    print_success "Smoke tests completed"
}

# Function to run performance tests
run_performance_tests() {
    print_status "Running performance tests..."
    
    # Start the stack
    docker-compose up -d
    
    # Wait for services
    sleep 15
    
    # Basic performance checks (would need additional tools like wrk, ab, etc.)
    print_status "Testing API response time..."
    
    # Simple response time check
    response_time=$(curl -o /dev/null -s -w '%{time_total}\n' http://localhost:3001/health)
    
    if (( $(echo "$response_time < 1.0" | bc -l) )); then
        print_success "API response time: ${response_time}s (Good)"
    else
        print_warning "API response time: ${response_time}s (Slow)"
    fi
    
    # Stop services
    docker-compose down
    
    print_success "Performance tests completed"
}

# Function to watch tests (development mode)
watch_tests() {
    print_status "Starting test watch mode..."
    
    # Run backend tests in watch mode
    docker-compose -f docker-compose.test.yml run --rm backend-test npm run test:watch &
    
    # Run frontend tests in watch mode
    docker-compose -f docker-compose.test.yml run --rm frontend-test npm run test &
    
    # Wait for user interrupt
    print_status "Tests running in watch mode. Press Ctrl+C to stop..."
    wait
}

# Function to show help
show_help() {
    echo "DNS Checker Test Runner"
    echo ""
    echo "Usage: $0 [COMMAND]"
    echo ""
    echo "Commands:"
    echo "  all          Run all tests (unit, integration, e2e)"
    echo "  unit         Run unit tests only"
    echo "  integration  Run integration tests only"
    echo "  e2e          Run end-to-end tests only"
    echo "  coverage     Run tests with coverage analysis"
    echo "  smoke        Run smoke tests (quick health checks)"
    echo "  performance  Run performance tests"
    echo "  watch        Run tests in watch mode (development)"
    echo "  report       Generate test reports from existing results"
    echo "  cleanup      Clean up test containers and volumes"
    echo "  help         Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0 all                # Run full test suite"
    echo "  $0 unit               # Run only unit tests"
    echo "  $0 coverage           # Run tests with coverage"
    echo "  $0 watch              # Run tests in watch mode"
    echo ""
}

# Main script logic
main() {
    # Check prerequisites
    check_docker
    check_docker_compose
    
    # Set trap for cleanup on exit
    trap cleanup EXIT
    
    case "${1:-help}" in
        "all")
            run_all_tests
            ;;
        "unit")
            run_unit_tests
            ;;
        "integration")
            run_integration_tests
            ;;
        "e2e")
            run_e2e_tests
            ;;
        "coverage")
            run_coverage_tests
            ;;
        "smoke")
            run_smoke_tests
            ;;
        "performance")
            run_performance_tests
            ;;
        "watch")
            watch_tests
            ;;
        "report")
            generate_report
            ;;
        "cleanup")
            cleanup
            ;;
        "help"|*)
            show_help
            ;;
    esac
}

# Run main function with all arguments
main "$@"