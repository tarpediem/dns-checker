# CSV Upload Feature - Production Deployment Guide

## Overview

This guide covers the complete production deployment of the DNS Checker application with the new CSV upload feature. The CSV functionality allows users to bulk upload server configurations and perform bulk DNS checks through file uploads.

## New Features Deployed

### Backend Endpoints
- `POST /api/servers/bulk-import` - Bulk server import from CSV
- `POST /api/dns/bulk-check` - Bulk DNS checking from CSV

### Frontend Components  
- `CSVUploadModal` - File upload interface with validation
- `BulkResultsModal` - Display results from bulk operations

### Dependencies Added
- `multer@^1.4.5-lts.1` - Multipart file upload handling
- `csv-parser@^3.0.0` - CSV parsing and validation
- `joi@^17.11.0` - Input validation and sanitization

## Deployment Architecture

### Load Balancing & Scaling
- **2 Backend Instances**: Load-balanced for high availability
- **Nginx Reverse Proxy**: Handles file uploads with optimized configuration
- **Horizontal Pod Autoscaler**: Scales based on CPU, memory, and concurrent uploads

### Security Features
- **Rate Limiting**: 5 CSV uploads per minute per IP
- **File Validation**: MIME type, size, and content validation
- **Input Sanitization**: Comprehensive validation using Joi schemas
- **Temporary File Handling**: Secure cleanup and retention policies

### Monitoring & Observability
- **CSV-Specific Metrics**: Upload counts, processing time, failure rates
- **Custom Alerts**: High failure rates, processing timeouts, memory spikes
- **Log Aggregation**: Structured logging with security event tracking

## Pre-Deployment Requirements

### System Requirements
- **Docker**: Version 20.10+
- **Docker Compose**: Version 2.0+
- **Available Disk Space**: 2GB+ for images and logs
- **Memory**: 4GB+ RAM for production workload
- **CPU**: 2+ cores recommended

### Network Requirements
- **Port 80/443**: HTTP/HTTPS traffic (Nginx)
- **Port 3001**: Backend API (internal)
- **Port 6379**: Redis cache (internal)
- **Port 9090**: Prometheus monitoring (optional, can be internal)
- **Port 3000**: Grafana dashboard (optional, can be internal)

### File System Requirements
```bash
# Create required directories
sudo mkdir -p /opt/dns-checker/{logs,data,backups,monitoring}
sudo mkdir -p /tmp/nginx_uploads /tmp/uploads
sudo chown -R 1001:1001 /tmp/uploads /tmp/nginx_uploads
```

## Environment Configuration

### 1. CSV Upload Configuration (.env.production.csv)
```bash
# Copy and customize the CSV environment file
cp .env.production.csv .env.production.csv.local

# Key settings to customize:
# - MAX_FILE_SIZE_SERVERS: Server CSV file size limit (default: 5MB)
# - MAX_FILE_SIZE_DOMAINS: Domain CSV file size limit (default: 2MB) 
# - MAX_CSV_ROWS_SERVERS: Max rows in server CSV (default: 1000)
# - MAX_CSV_ROWS_DOMAINS: Max rows in domain CSV (default: 500)
# - CSV_RATE_LIMIT_MAX_REQUESTS: Uploads per minute (default: 5)
```

### 2. Security Configuration
```bash
# Generate secure keys for production
export CSV_ENCRYPTION_KEY=$(openssl rand -base64 32)
export REDIS_PASSWORD=$(openssl rand -base64 16)

# Update docker-compose.production.yml with your keys
```

### 3. SSL/TLS Configuration
```bash
# Place SSL certificates in nginx/ssl/
# - cert.pem (certificate)
# - key.pem (private key)

# For Let's Encrypt, use certbot:
sudo certbot certonly --standalone -d dns-checker.example.com
sudo cp /etc/letsencrypt/live/dns-checker.example.com/fullchain.pem nginx/ssl/cert.pem
sudo cp /etc/letsencrypt/live/dns-checker.example.com/privkey.pem nginx/ssl/key.pem
```

## Deployment Methods

### Method 1: Docker Compose (Recommended for single-server)

#### Step 1: Prepare Environment
```bash
# Clone repository and navigate to project
cd /opt/dns-checker

# Load environment variables
source .env.production.csv.local
export GITHUB_REPOSITORY_OWNER="your-github-username"
export FRONTEND_URL="https://dns-checker.example.com"
```

#### Step 2: Deploy with Script
```bash
# Make deployment script executable
chmod +x scripts/deploy-csv-production.sh

# Deploy with health checks and CSV testing
./scripts/deploy-csv-production.sh production

# For rollback (if needed):
# ./scripts/deploy-csv-production.sh --rollback /opt/backups/dns-checker/TIMESTAMP
```

#### Step 3: Manual Deployment (Alternative)
```bash
# Pull latest images
docker-compose -f docker-compose.production.yml pull

# Start all services
docker-compose -f docker-compose.production.yml up -d

# Check service status
docker-compose -f docker-compose.production.yml ps

# View logs
docker-compose -f docker-compose.production.yml logs -f
```

### Method 2: Kubernetes (Recommended for multi-server)

#### Step 1: Create Namespace
```bash
kubectl create namespace dns-checker
kubectl label namespace dns-checker name=dns-checker
```

#### Step 2: Deploy Configurations
```bash
# Apply CSV upload configurations
kubectl apply -f k8s/csv-upload-config.yaml

# Apply base application configs (if not already done)
kubectl apply -f k8s/

# Check pod status
kubectl get pods -n dns-checker
kubectl get services -n dns-checker
```

#### Step 3: Configure Ingress
```bash
# Update k8s/csv-upload-config.yaml with your domain
# Then apply ingress configuration
kubectl apply -f k8s/csv-upload-config.yaml

# Check ingress status
kubectl get ingress -n dns-checker
kubectl describe ingress dns-checker-csv-ingress -n dns-checker
```

## Post-Deployment Verification

### 1. Health Checks
```bash
# Frontend accessibility
curl -sSf https://dns-checker.example.com/

# Backend API health
curl -sSf https://dns-checker.example.com/api/health

# CSV endpoints (CORS preflight)
curl -sSf -X OPTIONS https://dns-checker.example.com/api/servers/bulk-import
curl -sSf -X OPTIONS https://dns-checker.example.com/api/dns/bulk-check
```

### 2. CSV Upload Testing
```bash
# Create test CSV file
cat > test_servers.csv << EOF
name,ip
test-server-1,192.168.1.100
test-server-2,192.168.1.101
EOF

# Test server bulk import
curl -X POST -F "file=@test_servers.csv" \
  https://dns-checker.example.com/api/servers/bulk-import

# Test with invalid data (should fail gracefully)
cat > invalid_servers.csv << EOF
invalid,data,here
not-an-ip,invalid-ip-format
EOF

curl -X POST -F "file=@invalid_servers.csv" \
  https://dns-checker.example.com/api/servers/bulk-import
```

### 3. Performance Testing
```bash
# Test with larger CSV file (within limits)
# Generate 500 server entries
for i in {1..500}; do
  echo "server-$i,192.168.1.$((i % 255 + 1))" >> large_servers.csv
done

# Upload and measure time
time curl -X POST -F "file=@large_servers.csv" \
  https://dns-checker.example.com/api/servers/bulk-import
```

### 4. Security Testing
```bash
# Test file size limits
dd if=/dev/zero of=large_file.csv bs=6M count=1
curl -X POST -F "file=@large_file.csv" \
  https://dns-checker.example.com/api/servers/bulk-import
# Should return 413 Payload Too Large

# Test rate limiting (run quickly multiple times)
for i in {1..10}; do
  curl -X POST -F "file=@test_servers.csv" \
    https://dns-checker.example.com/api/servers/bulk-import &
done
# Some requests should be rate limited (429 Too Many Requests)
```

## Monitoring Setup

### 1. Grafana Dashboards
```bash
# Access Grafana
open http://localhost:3000
# Default credentials: admin / (check GRAFANA_ADMIN_PASSWORD env var)

# Import CSV-specific dashboard
# Dashboard JSON available in monitoring/grafana/dashboards/csv-upload-metrics.json
```

### 2. Prometheus Metrics
Key metrics to monitor:
- `csv_uploads_total` - Total uploads by status
- `csv_processing_duration_seconds` - Processing time distribution
- `csv_file_size_bytes` - Upload file sizes
- `csv_concurrent_uploads` - Active concurrent uploads
- `csv_validation_errors_total` - Validation failure count

### 3. Custom Alerts
Alerting rules in `monitoring/alerts-csv.yml`:
- High upload failure rate (>10% for 2+ minutes)
- Slow processing (95th percentile >30 seconds)
- High concurrent uploads (>5 simultaneous)
- Memory spikes during processing
- Rate limiting frequently triggered

## Operational Procedures

### Log Management
```bash
# View CSV-specific logs
docker-compose -f docker-compose.production.yml logs -f | grep -i csv

# Monitor upload activity
tail -f /opt/dns-checker/logs/backend-1/csv-uploads.log

# Check error logs
grep ERROR /opt/dns-checker/logs/backend-*/application.log
```

### File System Maintenance
```bash
# Check temporary file usage
du -sh /tmp/uploads /tmp/nginx_uploads

# Manual cleanup (automatic cleanup runs every 5 minutes)
find /tmp/uploads -type f -mtime +1 -delete
find /tmp/nginx_uploads -type f -mtime +1 -delete

# Monitor disk space
df -h /tmp /opt/dns-checker
```

### Database/Cache Maintenance
```bash
# Redis cache status
docker exec dns-checker-redis redis-cli info memory
docker exec dns-checker-redis redis-cli info clients

# Clear cache if needed
docker exec dns-checker-redis redis-cli FLUSHALL
```

## Troubleshooting

### Common Issues

#### 1. Upload Fails with 413 Error
**Cause**: File size exceeds configured limits
**Solution**:
```bash
# Check current limits
grep MAX_FILE_SIZE .env.production.csv.local

# Increase limits if needed (restart required)
MAX_FILE_SIZE_SERVERS=10485760  # 10MB
docker-compose -f docker-compose.production.yml restart
```

#### 2. CSV Processing Timeouts
**Cause**: Large files or slow processing
**Solution**:
```bash
# Increase timeout values
UPLOAD_TIMEOUT=60000  # 60 seconds
CSV_VALIDATION_TIMEOUT=20000  # 20 seconds

# Scale backend instances
docker-compose -f docker-compose.production.yml up -d --scale dns-checker-backend=3
```

#### 3. High Memory Usage During Uploads
**Cause**: Large CSV files loaded into memory
**Solution**:
```bash
# Enable streaming processing
CSV_STREAM_PROCESSING=true
CSV_CHUNK_SIZE=50  # Process in smaller chunks

# Increase container memory limits
# Edit docker-compose.production.yml
memory: 1024M  # Increase from 512M
```

#### 4. CORS Issues with File Uploads
**Cause**: Incorrect CORS configuration
**Solution**:
```bash
# Verify CORS settings
curl -v -X OPTIONS -H "Origin: https://dns-checker.example.com" \
  https://dns-checker.example.com/api/servers/bulk-import

# Check for proper headers in response:
# Access-Control-Allow-Origin: https://dns-checker.example.com
# Access-Control-Allow-Methods: POST
# Access-Control-Allow-Headers: Content-Type
```

### Log Analysis
```bash
# Check for specific error patterns
grep -E "(CSV|upload|bulk)" /opt/dns-checker/logs/*/application.log | \
  grep -E "(ERROR|WARN)"

# Monitor upload performance
grep "csv_processing_duration" /opt/dns-checker/logs/*/metrics.log | \
  tail -20

# Check rate limiting activity
grep "rate_limit" /opt/dns-checker/logs/nginx/access.log | \
  tail -10
```

## Security Considerations

### File Upload Security
- **MIME Type Validation**: Only text/csv, application/csv accepted
- **Content Validation**: CSV structure and data validation
- **File Size Limits**: Configurable per file type
- **Temporary Storage**: Automatic cleanup with retention policies
- **Rate Limiting**: Per-IP upload frequency limits

### Network Security
- **HTTPS Only**: All traffic encrypted in transit
- **CORS Restrictions**: Origin-based access control
- **Network Policies**: Kubernetes network segmentation
- **Firewall Rules**: Minimal port exposure

### Data Security
- **Input Sanitization**: Joi validation schemas
- **SQL Injection Prevention**: Parameterized queries
- **XSS Prevention**: Content Security Policy headers
- **File Path Traversal**: Secure file handling

## Scaling Considerations

### Horizontal Scaling
```yaml
# Kubernetes HPA configuration
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
spec:
  minReplicas: 2
  maxReplicas: 6
  metrics:
  - type: Pods
    pods:
      metric:
        name: csv_concurrent_uploads
      target:
        type: AverageValue
        averageValue: "3"  # Scale when avg uploads > 3
```

### Performance Tuning
```bash
# Optimize for high-throughput scenarios
CSV_CONCURRENT_PROCESSING=5  # Allow more concurrent processing
CSV_CHUNK_SIZE=200          # Process larger chunks
UPLOAD_TIMEOUT=90000        # Allow longer processing time

# Database connection pooling
DB_POOL_SIZE=20
DB_MAX_CONNECTIONS=50

# Redis optimization
REDIS_MAX_MEMORY=512mb
REDIS_MEMORY_POLICY=allkeys-lru
```

## Backup and Recovery

### Automated Backups
```bash
# Database backup (if using persistent storage)
docker exec dns-checker-redis redis-cli BGSAVE

# Application logs backup
tar -czf dns-checker-logs-$(date +%Y%m%d).tar.gz /opt/dns-checker/logs/

# Configuration backup
tar -czf dns-checker-config-$(date +%Y%m%d).tar.gz \
  docker-compose.production.yml .env.production.csv.local nginx/
```

### Recovery Procedures
```bash
# Service restoration
docker-compose -f docker-compose.production.yml down
docker-compose -f docker-compose.production.yml up -d

# Configuration restoration
tar -xzf dns-checker-config-YYYYMMDD.tar.gz

# Log analysis post-recovery
./scripts/deploy-csv-production.sh --check-only
```

## Performance Benchmarks

### Expected Performance
- **Small CSV files** (<100 rows): 1-2 seconds processing
- **Medium CSV files** (100-500 rows): 3-5 seconds processing  
- **Large CSV files** (500-1000 rows): 8-15 seconds processing
- **Concurrent uploads**: Up to 3 simultaneous per backend instance
- **Throughput**: 50-100 uploads per minute (depending on size)

### Load Testing
```bash
# Use provided load test script
cd load-tests/
npm install
npm run test:csv-upload

# Or manual load testing with curl
for i in {1..10}; do
  curl -X POST -F "file=@test_servers.csv" \
    https://dns-checker.example.com/api/servers/bulk-import &
done
wait
```

## Support and Maintenance

### Regular Maintenance Tasks
- **Weekly**: Review logs for errors and performance issues
- **Monthly**: Clean up old temporary files and logs  
- **Quarterly**: Update dependencies and security patches
- **Annually**: Review and update SSL certificates

### Contact Information
- **DevOps Team**: devops@yourcompany.com
- **Security Team**: security@yourcompany.com
- **On-call Support**: +1-XXX-XXX-XXXX

### Documentation Updates
This deployment guide should be updated when:
- New CSV features are added
- Configuration options change
- Security policies are updated
- Performance characteristics change

---

**Last Updated**: 2025-01-14  
**Version**: 1.0.0  
**Deployment Environment**: Production  
**Next Review Date**: 2025-04-14