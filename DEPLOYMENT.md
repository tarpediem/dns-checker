# DNS Checker Production Deployment Guide

## Overview

This guide provides comprehensive instructions for deploying the DNS Checker application in production environments with automated CI/CD, monitoring, and backup strategies.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Infrastructure Setup](#infrastructure-setup)
- [CI/CD Pipeline](#cicd-pipeline)
- [Environment Configuration](#environment-configuration)
- [Deployment Methods](#deployment-methods)
- [Monitoring & Alerting](#monitoring--alerting)
- [Backup & Recovery](#backup--recovery)
- [Security Considerations](#security-considerations)
- [Troubleshooting](#troubleshooting)

## Prerequisites

### System Requirements

**Production Server:**
- **OS:** Linux (Ubuntu 20.04+ or CentOS 8+)
- **CPU:** 4+ cores
- **RAM:** 8GB+ (16GB recommended)
- **Storage:** 100GB+ SSD
- **Network:** Static IP with domain name

**Staging Server:**
- **CPU:** 2+ cores
- **RAM:** 4GB+
- **Storage:** 50GB+ SSD

### Software Dependencies

```bash
# Docker and Docker Compose
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Git
sudo apt-get install -y git

# AWS CLI (for S3 backups)
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
unzip awscliv2.zip
sudo ./aws/install

# jq (for JSON processing)
sudo apt-get install -y jq

# curl (for health checks)
sudo apt-get install -y curl
```

### Domain and SSL Setup

1. **Domain Configuration:**
   ```bash
   # Point your domain to the server IP
   # DNS A records:
   dns-checker.example.com -> YOUR_SERVER_IP
   staging.dns-checker.example.com -> YOUR_STAGING_IP
   ```

2. **SSL Certificate (Production):**
   ```bash
   # Using Let's Encrypt with Certbot
   sudo snap install --classic certbot
   sudo certbot certonly --standalone -d dns-checker.example.com
   
   # Copy certificates to project directory
   sudo cp /etc/letsencrypt/live/dns-checker.example.com/fullchain.pem /opt/dns-checker/nginx/ssl/cert.pem
   sudo cp /etc/letsencrypt/live/dns-checker.example.com/privkey.pem /opt/dns-checker/nginx/ssl/key.pem
   ```

## Infrastructure Setup

### 1. Server Preparation

```bash
# Create application user
sudo useradd -m -s /bin/bash dns-checker
sudo usermod -aG docker dns-checker

# Create directory structure
sudo mkdir -p /opt/dns-checker/{logs,backups,monitoring,nginx/ssl}
sudo chown -R dns-checker:dns-checker /opt/dns-checker

# Switch to application user
sudo su - dns-checker

# Clone repository
cd /opt/dns-checker
git clone https://github.com/your-org/dns-checker.git .
```

### 2. Environment Configuration

```bash
# Copy and customize environment files
cp .env.production.example .env.production
cp .env.staging.example .env.staging

# Edit production environment
nano .env.production
```

**Critical Environment Variables:**
```bash
# Production
FRONTEND_URL=https://dns-checker.example.com
GITHUB_REPOSITORY_OWNER=your-github-username
GRAFANA_ADMIN_PASSWORD=secure-random-password
REDIS_PASSWORD=secure-redis-password
SLACK_WEBHOOK=your-slack-webhook-url
S3_BUCKET=your-backup-bucket
```

### 3. GitHub Repository Setup

```bash
# Set up GitHub secrets for CI/CD
# Go to your repository -> Settings -> Secrets and Variables -> Actions

# Required secrets:
PRODUCTION_HOST=your-production-server-ip
PRODUCTION_USER=dns-checker
PRODUCTION_SSH_KEY=your-private-ssh-key
STAGING_HOST=your-staging-server-ip
STAGING_USER=dns-checker
STAGING_SSH_KEY=your-private-ssh-key
PRODUCTION_URL=https://dns-checker.example.com
STAGING_URL=https://staging.dns-checker.example.com
GRAFANA_ADMIN_PASSWORD=your-grafana-password
SLACK_WEBHOOK=your-slack-webhook
```

## CI/CD Pipeline

The GitHub Actions workflow automatically:

1. **Test Phase:**
   - Runs unit tests for backend and frontend
   - Performs security scans with Trivy
   - Executes E2E tests with Playwright

2. **Build Phase:**
   - Builds multi-arch Docker images
   - Pushes to GitHub Container Registry
   - Creates image tags based on branch/commit

3. **Deploy Phase:**
   - **Staging:** Auto-deploys on `develop` branch
   - **Production:** Auto-deploys on `main` branch
   - Performs health checks and rollback on failure

### Manual Deployment

```bash
# Production deployment
./scripts/deploy-production.sh production

# Staging deployment
./scripts/deploy-production.sh staging

# Dry run (validation only)
./scripts/deploy-production.sh production true
```

## Deployment Methods

### 1. Docker Compose (Recommended for Single Server)

**Production Deployment:**
```bash
# Deploy to production
docker-compose -f docker-compose.production.yml up -d

# View status
docker-compose -f docker-compose.production.yml ps

# View logs
docker-compose -f docker-compose.production.yml logs -f
```

**Key Features:**
- Load-balanced backend (2 instances)
- Redis caching
- Nginx reverse proxy with SSL
- Full monitoring stack (Prometheus, Grafana, AlertManager)
- Automated backups

### 2. Kubernetes (Recommended for Multi-Server)

**Prerequisites:**
```bash
# Install kubectl
curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
sudo install -o root -g root -m 0755 kubectl /usr/local/bin/kubectl

# Install Helm
curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash
```

**Deployment:**
```bash
# Create namespace
kubectl apply -f k8s/namespace.yaml

# Create secrets
kubectl create secret docker-registry ghcr-secret \
  --docker-server=ghcr.io \
  --docker-username=your-github-username \
  --docker-password=your-github-token \
  -n dns-checker

# Deploy with kubectl
kubectl apply -f k8s/ -n dns-checker

# Or deploy with Helm
helm install dns-checker ./helm/dns-checker -n dns-checker
```

### 3. Helm Chart Deployment

```bash
# Install from local chart
helm install dns-checker ./helm/dns-checker \
  --namespace dns-checker \
  --create-namespace \
  --values helm/dns-checker/values.production.yaml

# Upgrade deployment
helm upgrade dns-checker ./helm/dns-checker \
  --namespace dns-checker

# Rollback deployment
helm rollback dns-checker 1 --namespace dns-checker
```

## Monitoring & Alerting

### Monitoring Stack Components

1. **Prometheus** (Port 9090)
   - Metrics collection and storage
   - Recording rules for performance metrics
   - Alert rule evaluation

2. **Grafana** (Port 3000)
   - Visualization dashboards
   - Default admin user: `admin`
   - Password: Set via `GRAFANA_ADMIN_PASSWORD`

3. **AlertManager** (Port 9093)
   - Alert routing and notification
   - Slack, email, and PagerDuty integration

4. **Node Exporter** (Port 9100)
   - System metrics collection
   - CPU, memory, disk, network monitoring

### Key Metrics Monitored

- **Application Performance:**
  - Request rate and response time
  - Error rates (4xx, 5xx)
  - DNS resolution success rate
  - Cache hit/miss ratios

- **Infrastructure:**
  - CPU and memory usage
  - Disk space and I/O
  - Network traffic
  - Container health

- **Business Metrics:**
  - User activity patterns
  - API usage statistics
  - Service availability

### Alert Rules

**Critical Alerts (Immediate Response):**
- Service down (30 seconds)
- Error rate > 10% (1 minute)
- SSL certificate expiry (7 days)
- Website unreachable (1 minute)

**Warning Alerts:**
- High response time > 2s (5 minutes)
- Memory usage > 90% (5 minutes)
- Cache miss rate > 80% (10 minutes)
- DNS resolution failures > 10% (2 minutes)

### Setting Up Notifications

1. **Slack Integration:**
   ```bash
   # Configure in AlertManager
   slack_configs:
   - api_url: 'YOUR_SLACK_WEBHOOK_URL'
     channel: '#alerts-critical'
     title: 'DNS Checker Alert'
   ```

2. **Email Notifications:**
   ```bash
   # Configure SMTP in AlertManager
   global:
     smtp_smarthost: 'smtp.example.com:587'
     smtp_from: 'alerts@dns-checker.example.com'
   ```

3. **PagerDuty Integration:**
   ```bash
   # Configure PagerDuty in AlertManager
   pagerduty_configs:
   - service_key: 'YOUR_PAGERDUTY_SERVICE_KEY'
   ```

## Backup & Recovery

### Automated Backup Strategy

The backup script runs daily via cron and includes:

1. **Redis Data** - Application state and cache
2. **Prometheus Metrics** - Historical monitoring data
3. **Grafana Dashboards** - Custom dashboards and settings
4. **Configuration Files** - Docker Compose and environment files
5. **Application Logs** - Recent log files

### Backup Configuration

```bash
# Set up cron job for daily backups
crontab -e

# Add this line for 2 AM daily backups
0 2 * * * /opt/dns-checker/scripts/backup.sh >> /var/log/dns-checker-backup.log 2>&1
```

### Manual Backup

```bash
# Run backup manually
./scripts/backup.sh

# Backup with custom retention
RETENTION_DAYS=14 ./scripts/backup.sh

# Backup to S3
S3_BUCKET=my-backup-bucket ./scripts/backup.sh
```

### Recovery Procedures

1. **Service Recovery:**
   ```bash
   # Stop current services
   docker-compose -f docker-compose.production.yml down
   
   # Restore from latest backup
   BACKUP_DIR=/opt/dns-checker/backups/YYYYMMDD_HHMMSS
   
   # Restore Redis data
   docker volume create dns-checker_redis-data
   docker run --rm \
     -v dns-checker_redis-data:/data \
     -v $BACKUP_DIR:/backup \
     alpine:latest \
     tar xzf /backup/redis-data.tar.gz -C /data
   
   # Start services
   docker-compose -f docker-compose.production.yml up -d
   ```

2. **Configuration Recovery:**
   ```bash
   # Restore configuration files
   cp $BACKUP_DIR/configs/* /opt/dns-checker/
   ```

## Security Considerations

### Network Security

1. **Firewall Configuration:**
   ```bash
   # UFW firewall rules
   sudo ufw allow 22/tcp    # SSH
   sudo ufw allow 80/tcp    # HTTP
   sudo ufw allow 443/tcp   # HTTPS
   sudo ufw allow from 10.0.0.0/8 to any port 9090  # Prometheus (internal only)
   sudo ufw allow from 10.0.0.0/8 to any port 3000  # Grafana (internal only)
   sudo ufw enable
   ```

2. **Docker Network Isolation:**
   - Services communicate via internal Docker networks
   - Only necessary ports exposed to host
   - Non-root user execution in containers

### Application Security

1. **Rate Limiting:**
   - API endpoints: 100 requests per 15 minutes
   - Nginx level rate limiting
   - Application level rate limiting with Redis

2. **CORS Configuration:**
   - Strict origin validation
   - Production domain whitelist only

3. **Security Headers:**
   - HSTS, CSP, X-Frame-Options
   - X-Content-Type-Options: nosniff
   - Referrer-Policy: strict-origin-when-cross-origin

### Secret Management

1. **Environment Variables:**
   ```bash
   # Use strong, unique passwords
   REDIS_PASSWORD=$(openssl rand -base64 32)
   GRAFANA_ADMIN_PASSWORD=$(openssl rand -base64 24)
   ```

2. **SSL Certificate Management:**
   ```bash
   # Automated renewal with Certbot
   sudo crontab -e
   # 0 12 * * * /usr/bin/certbot renew --quiet
   ```

3. **Docker Registry Authentication:**
   - Use GitHub Personal Access Tokens
   - Regularly rotate credentials

## Troubleshooting

### Common Issues

1. **Service Won't Start:**
   ```bash
   # Check logs
   docker-compose logs -f service-name
   
   # Check resource usage
   docker stats
   
   # Verify environment variables
   docker-compose config
   ```

2. **High Memory Usage:**
   ```bash
   # Check container memory usage
   docker stats --no-stream
   
   # Restart services if needed
   docker-compose restart backend
   
   # Clear Redis cache if necessary
   docker exec dns-checker-redis redis-cli FLUSHALL
   ```

3. **SSL Certificate Issues:**
   ```bash
   # Check certificate validity
   openssl x509 -in /opt/dns-checker/nginx/ssl/cert.pem -text -noout
   
   # Test SSL configuration
   curl -I https://dns-checker.example.com
   ```

4. **DNS Resolution Problems:**
   ```bash
   # Test DNS resolution
   nslookup dns-checker.example.com
   dig dns-checker.example.com
   
   # Check DNS in container
   docker exec dns-checker-backend-1 nslookup google.com
   ```

### Performance Tuning

1. **Backend Optimization:**
   - Increase Redis memory limit for better caching
   - Adjust worker processes based on CPU cores
   - Monitor DNS timeout settings

2. **Database Tuning:**
   ```bash
   # Redis configuration
   # /opt/dns-checker/redis/redis.conf
   maxmemory 512mb
   maxmemory-policy allkeys-lru
   tcp-keepalive 60
   ```

3. **Nginx Optimization:**
   ```bash
   # Adjust worker processes
   worker_processes auto;
   worker_connections 4096;
   
   # Enable caching
   proxy_cache_path /var/cache/nginx;
   ```

### Monitoring Dashboard Access

- **Grafana:** https://dns-checker.example.com:3000
- **Prometheus:** https://dns-checker.example.com:9090
- **AlertManager:** https://dns-checker.example.com:9093

### Log Locations

```bash
# Application logs
/opt/dns-checker/logs/backend/
/opt/dns-checker/logs/nginx/

# Docker logs
docker logs dns-checker-backend-1
docker logs dns-checker-nginx

# System logs
/var/log/syslog
/var/log/docker.log
```

### Health Check Endpoints

- **Application:** `GET /api/health`
- **Ready Check:** `GET /api/ready`
- **Metrics:** `GET /metrics`

### Emergency Procedures

1. **Complete Service Restart:**
   ```bash
   docker-compose -f docker-compose.production.yml down
   docker system prune -f
   docker-compose -f docker-compose.production.yml up -d
   ```

2. **Rollback to Previous Version:**
   ```bash
   # Use deployment script rollback
   ./scripts/deploy-production.sh production rollback
   ```

3. **Emergency Maintenance Mode:**
   ```bash
   # Create maintenance page
   echo "Service temporarily unavailable" > /tmp/maintenance.html
   docker run -p 80:80 -v /tmp/maintenance.html:/usr/share/nginx/html/index.html nginx
   ```

## Support and Maintenance

### Regular Maintenance Tasks

1. **Weekly:**
   - Review monitoring dashboards
   - Check alert history
   - Verify backup integrity

2. **Monthly:**
   - Update dependencies
   - Review security logs
   - Performance optimization review

3. **Quarterly:**
   - Disaster recovery testing
   - Security audit
   - Capacity planning review

### Monitoring Checklist

- [ ] All services running and healthy
- [ ] Response times within acceptable limits
- [ ] Error rates below thresholds
- [ ] Disk space sufficient
- [ ] Backup jobs completing successfully
- [ ] SSL certificates not expiring soon
- [ ] Security updates applied

For additional support or questions, please refer to the project documentation or contact the development team.