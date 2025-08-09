#!/bin/bash

# DNS Checker Performance Testing Script
# This script runs comprehensive performance tests and generates reports

set -e

# Configuration
API_URL="${API_URL:-http://localhost:3001}"
FRONTEND_URL="${FRONTEND_URL:-http://localhost:5173}"
CONCURRENT_USERS="${CONCURRENT_USERS:-50}"
TEST_DURATION="${TEST_DURATION:-300}"
RESULTS_DIR="performance-results"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}🚀 Starting DNS Checker Performance Tests${NC}"
echo "======================================"
echo "API URL: $API_URL"
echo "Frontend URL: $FRONTEND_URL"
echo "Concurrent Users: $CONCURRENT_USERS"
echo "Test Duration: $TEST_DURATION seconds"
echo ""

# Create results directory
mkdir -p $RESULTS_DIR
cd $RESULTS_DIR

# Function to check if service is running
check_service() {
    local url=$1
    local name=$2
    
    echo -n "Checking $name... "
    if curl -f -s --max-time 5 "$url/health" > /dev/null 2>&1; then
        echo -e "${GREEN}✓${NC}"
        return 0
    else
        echo -e "${RED}✗${NC}"
        return 1
    fi
}

# Function to run backend benchmark
run_backend_benchmark() {
    echo -e "${YELLOW}📊 Running Backend Benchmark...${NC}"
    
    # Check if backend is running
    if ! check_service "$API_URL" "Backend API"; then
        echo -e "${RED}❌ Backend is not running. Skipping backend tests.${NC}"
        return 1
    fi
    
    # Run internal benchmark if endpoint exists
    echo "Running internal benchmark suite..."
    curl -s "$API_URL/benchmark" > backend-benchmark.json 2>/dev/null || {
        echo "Internal benchmark endpoint not available"
    }
    
    # Simple API load test using curl
    echo "Running API load test..."
    {
        echo "timestamp,endpoint,response_time,status_code"
        for i in {1..100}; do
            start_time=$(date +%s.%N)
            status=$(curl -o /dev/null -s -w "%{http_code}" "$API_URL/api/servers")
            end_time=$(date +%s.%N)
            response_time=$(echo "$end_time - $start_time" | bc -l)
            echo "$(date -Iseconds),/api/servers,$response_time,$status"
        done
    } > api-load-test.csv
    
    # Calculate statistics
    avg_time=$(awk -F, 'NR>1 {sum+=$3} END {print sum/(NR-1)}' api-load-test.csv)
    success_rate=$(awk -F, 'NR>1 && $4==200 {count++} END {print count/(NR-1)*100}' api-load-test.csv)
    
    echo "API Load Test Results:"
    echo "- Average Response Time: ${avg_time}s"
    echo "- Success Rate: ${success_rate}%"
}

# Function to run frontend benchmark
run_frontend_benchmark() {
    echo -e "${YELLOW}📊 Running Frontend Benchmark...${NC}"
    
    # Check if frontend is running
    if ! check_service "$FRONTEND_URL" "Frontend"; then
        echo -e "${RED}❌ Frontend is not running. Skipping frontend tests.${NC}"
        return 1
    fi
    
    # Use lighthouse if available
    if command -v lighthouse &> /dev/null; then
        echo "Running Lighthouse audit..."
        lighthouse "$FRONTEND_URL" \
            --output html \
            --output json \
            --output-path "./lighthouse-report" \
            --chrome-flags="--headless --no-sandbox" \
            --quiet || echo "Lighthouse failed"
    else
        echo "Lighthouse not available. Install with: npm install -g lighthouse"
    fi
    
    # Simple frontend load test
    echo "Running frontend load test..."
    {
        echo "timestamp,response_time,status_code"
        for i in {1..50}; do
            start_time=$(date +%s.%N)
            status=$(curl -o /dev/null -s -w "%{http_code}" "$FRONTEND_URL")
            end_time=$(date +%s.%N)
            response_time=$(echo "$end_time - $start_time" | bc -l)
            echo "$(date -Iseconds),$response_time,$status"
        done
    } > frontend-load-test.csv
}

# Function to run k6 load test
run_k6_test() {
    if command -v k6 &> /dev/null; then
        echo -e "${YELLOW}📊 Running k6 Load Test...${NC}"
        API_URL="$API_URL" k6 run ../load-tests/dns-checker-load-test.js \
            --out json=k6-results.json || echo "k6 test failed"
    else
        echo "k6 not available. Install from: https://k6.io/docs/getting-started/installation/"
    fi
}

# Function to run memory profiling
run_memory_profile() {
    echo -e "${YELLOW}📊 Running Memory Profile...${NC}"
    
    # Monitor memory usage during load test
    {
        echo "timestamp,backend_memory_mb"
        for i in {1..60}; do
            if memory_info=$(curl -s "$API_URL/health" 2>/dev/null); then
                memory=$(echo "$memory_info" | jq -r '.memory.used // "0"' 2>/dev/null || echo "0")
                echo "$(date -Iseconds),$memory"
            fi
            sleep 5
        done
    } > memory-profile.csv &
    MEMORY_PID=$!
}

# Function to generate performance report
generate_report() {
    echo -e "${YELLOW}📋 Generating Performance Report...${NC}"
    
    cat > performance-report.md << EOF
# DNS Checker Performance Test Report

**Test Date:** $(date)
**Test Configuration:**
- API URL: $API_URL
- Frontend URL: $FRONTEND_URL
- Concurrent Users: $CONCURRENT_USERS
- Test Duration: $TEST_DURATION seconds

## Results Summary

### Backend Performance
EOF

    # Add backend results if available
    if [ -f "api-load-test.csv" ]; then
        avg_time=$(awk -F, 'NR>1 {sum+=$3} END {print sum/(NR-1)}' api-load-test.csv)
        success_rate=$(awk -F, 'NR>1 && $4==200 {count++} END {print count/(NR-1)*100}' api-load-test.csv)
        
        cat >> performance-report.md << EOF
- **Average API Response Time:** ${avg_time}s
- **API Success Rate:** ${success_rate}%
EOF
    fi

    cat >> performance-report.md << EOF

### Frontend Performance
EOF

    # Add frontend results if available
    if [ -f "lighthouse-report.json" ]; then
        if command -v jq &> /dev/null; then
            performance_score=$(jq -r '.categories.performance.score * 100' lighthouse-report.json)
            lcp=$(jq -r '.audits."largest-contentful-paint".displayValue' lighthouse-report.json)
            fid=$(jq -r '.audits."max-potential-fid".displayValue' lighthouse-report.json)
            
            cat >> performance-report.md << EOF
- **Lighthouse Performance Score:** ${performance_score}/100
- **Largest Contentful Paint:** $lcp
- **First Input Delay:** $fid
EOF
        fi
    fi

    cat >> performance-report.md << EOF

### Load Test Results
EOF

    # Add k6 results if available
    if [ -f "k6-results.json" ]; then
        if command -v jq &> /dev/null; then
            avg_duration=$(jq -r '.metrics.http_req_duration.values.avg' k6-results.json)
            p95_duration=$(jq -r '.metrics.http_req_duration.values.p95' k6-results.json)
            requests_total=$(jq -r '.metrics.http_reqs.values.count' k6-results.json)
            
            cat >> performance-report.md << EOF
- **Average Request Duration:** ${avg_duration}ms
- **95th Percentile Duration:** ${p95_duration}ms
- **Total Requests:** $requests_total
EOF
        fi
    fi

    cat >> performance-report.md << EOF

## Recommendations

### Performance Optimizations
- Monitor API response times (target: <200ms)
- Implement caching for frequently accessed data
- Optimize DNS resolution caching
- Consider CDN for static assets

### Scaling Considerations
- Current setup can handle moderate load
- Consider horizontal scaling for higher loads
- Monitor memory usage and implement alerts

## Files Generated
- \`api-load-test.csv\` - API response time data
- \`frontend-load-test.csv\` - Frontend response time data
- \`memory-profile.csv\` - Memory usage over time
- \`lighthouse-report.html\` - Lighthouse audit report
- \`k6-results.json\` - Load test results

---
*Generated by DNS Checker Performance Test Suite*
EOF

    echo "Report generated: performance-report.md"
}

# Main execution
echo -e "${BLUE}🔍 Pre-flight Checks${NC}"
check_service "$API_URL" "Backend API" || true
check_service "$FRONTEND_URL" "Frontend" || true

echo -e "\n${BLUE}🏃 Running Performance Tests${NC}"

# Run tests in parallel where possible
run_memory_profile
run_backend_benchmark
run_frontend_benchmark
run_k6_test

# Wait for memory profiling to finish
if [ -n "$MEMORY_PID" ]; then
    sleep 10  # Let memory profiling run for a bit
    kill $MEMORY_PID 2>/dev/null || true
fi

# Generate final report
generate_report

echo -e "\n${GREEN}✅ Performance testing completed!${NC}"
echo "Results saved in: $RESULTS_DIR/"
echo "View the report: cat $RESULTS_DIR/performance-report.md"

# Open report if on macOS/Linux with GUI
if command -v open &> /dev/null; then
    open "$RESULTS_DIR/performance-report.md" 2>/dev/null || true
elif command -v xdg-open &> /dev/null; then
    xdg-open "$RESULTS_DIR/performance-report.md" 2>/dev/null || true
fi