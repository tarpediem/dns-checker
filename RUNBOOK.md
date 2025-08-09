# DNS Checker Operations Runbook

## Overview

This runbook provides step-by-step procedures for common operational tasks, troubleshooting, and incident response for the DNS Checker application.

## Table of Contents

- [Service Overview](#service-overview)
- [Emergency Procedures](#emergency-procedures)
- [Incident Response](#incident-response)
- [Troubleshooting Guides](#troubleshooting-guides)
- [Maintenance Procedures](#maintenance-procedures)
- [Monitoring and Alerting](#monitoring-and-alerting)
- [Backup and Recovery](#backup-and-recovery)

## Service Overview

### Architecture Components

```
[Users] → [Cloudflare] → [AWS ALB] → [EC2 Instances] → [Redis Cache]
                                         ↓
                            [Prometheus] → [Grafana] → [AlertManager]
```

### Key Services
- **Backend API**: Node.js/Express (Ports: 3001)
- **Frontend**: React SPA served by Nginx (Port: 80/443)
- **Cache**: Redis (Port: 6379)
- **Monitoring**: Prometheus (Port: 9090), Grafana (Port: 3000)
- **Reverse Proxy**: Nginx (Port: 80/443)

### Service Dependencies
- Redis → Backend API
- Backend API → Frontend
- Prometheus → All services
- Grafana → Prometheus

## Emergency Procedures

### 🚨 Complete Service Outage

**Symptoms**: All health checks failing, website unreachable

**Immediate Actions** (within 5 minutes):
1. **Check infrastructure status**:
   ```bash
   # AWS Console: Check ALB, EC2, Auto Scaling Group
   # Cloudflare: Check DNS and proxy status
   ```

2. **Verify service status**:
   ```bash
   ssh dns-checker@production-server
   docker-compose -f docker-compose.production.yml ps
   ```

3. **Restart all services**:
   ```bash
   sudo systemctl stop dns-checker
   docker-compose -f docker-compose.production.yml down
   docker-compose -f docker-compose.production.yml up -d
   sudo systemctl start dns-checker
   ```

4. **Check health endpoints**:
   ```bash
   curl -f https://dns-checker.example.com/api/health
   ```

**If still failing**: Execute rollback procedure

### 🔄 Rollback Procedure

**When to rollback**:
- New deployment causing critical issues
- Health checks failing after deployment
- Error rate > 50% for > 2 minutes

**Steps**:
1. **Stop current deployment**:
   ```bash
   docker-compose -f docker-compose.production.yml down
   ```

2. **Identify last known good backup**:
   ```bash
   ls -la /opt/dns-checker/backups/
   # Select most recent successful backup
   ```

3. **Restore configuration**:
   ```bash
   BACKUP_DIR="/opt/dns-checker/backups/YYYYMMDD_HHMMSS"
   cp $BACKUP_DIR/configs/* /opt/dns-checker/
   ```

4. **Restore data**:
   ```bash
   # Restore Redis data
   docker volume create dns-checker_redis-data
   docker run --rm \
     -v dns-checker_redis-data:/data \
     -v $BACKUP_DIR:/backup \
     alpine:latest \
     tar xzf /backup/redis-data.tar.gz -C /data
   ```

5. **Start services**:
   ```bash
   docker-compose -f docker-compose.production.yml up -d
   ```

6. **Verify rollback success**:
   ```bash
   curl -f https://dns-checker.example.com/api/health
   ```

### 🛡️ Security Incident Response

**High volume of 4xx/5xx errors or unusual traffic patterns**

1. **Immediate containment**:
   ```bash
   # Check current connections
   netstat -an | grep :80 | wc -l
   netstat -an | grep :443 | wc -l
   
   # Check nginx access logs for patterns
   tail -f /opt/dns-checker/logs/nginx/access.log
   ```

2. **Enable rate limiting**:
   ```bash
   # Modify nginx configuration to be more restrictive
   # Update rate limits in nginx.prod.conf
   # reload nginx: docker-compose restart nginx
   ```

3. **Block suspicious IPs**:
   ```bash
   # Add to UFW
   sudo ufw deny from SUSPICIOUS_IP
   
   # Or update Cloudflare rules
   ```

4. **Scale infrastructure**:
   ```bash
   # AWS Auto Scaling Group - increase desired capacity
   # Or manually launch additional instances
   ```

## Incident Response

### Severity Levels

**P0 - Critical (5 min response)**:
- Complete service outage
- Data loss
- Security breach
- Error rate > 50%

**P1 - High (15 min response)**:
- Partial service degradation
- Response time > 10s
- Error rate > 10%

**P2 - Medium (1 hour response)**:
- Performance degradation
- Non-critical feature issues
- Monitoring issues

**P3 - Low (24 hour response)**:
- Minor bugs
- Enhancement requests

### Communication Template

```
INCIDENT: DNS Checker Service Issue
SEVERITY: P0/P1/P2/P3
START TIME: YYYY-MM-DD HH:MM UTC
STATUS: INVESTIGATING/IDENTIFIED/MONITORING/RESOLVED

IMPACT:
- [Describe user impact]
- [Affected functionality]

ACTIONS TAKEN:
- [List actions taken]
- [Current status]

NEXT STEPS:
- [What will be done next]
- [ETA for resolution]
```

### Post-Incident Review

Within 24 hours of resolution:

1. **Timeline documentation**
2. **Root cause analysis**
3. **Action items for prevention**
4. **Process improvements**
5. **Communication review**

## Troubleshooting Guides

### High Response Time

**Alert**: `HighResponseTime` - 95th percentile > 2s

**Investigation steps**:
1. **Check system resources**:
   ```bash
   # CPU usage
   docker stats --no-stream
   
   # Memory usage
   free -h
   
   # Disk I/O
   iostat -x 1 5
   ```

2. **Check database performance**:
   ```bash
   # Redis performance
   docker exec dns-checker-redis redis-cli info stats
   docker exec dns-checker-redis redis-cli slowlog get 10
   ```

3. **Check DNS resolution performance**:
   ```bash
   # Test DNS resolution speed
   time nslookup google.com
   dig @8.8.8.8 google.com
   ```

4. **Review application logs**:
   ```bash
   docker logs dns-checker-backend-1 | grep -i error
   tail -f /opt/dns-checker/logs/backend/app.log
   ```

**Common solutions**:
- Restart backend services
- Clear Redis cache
- Scale up infrastructure
- Check DNS server health

### High Error Rate

**Alert**: `HighErrorRate` - Error rate > 5%

**Investigation steps**:
1. **Identify error types**:
   ```bash
   # Check nginx logs for HTTP status codes
   tail -1000 /opt/dns-checker/logs/nginx/access.log | awk '{print $9}' | sort | uniq -c
   
   # Check application error logs
   docker logs dns-checker-backend-1 | grep -i error | tail -20
   ```

2. **Check external dependencies**:
   ```bash
   # Test external DNS servers
   nslookup google.com 8.8.8.8
   nslookup google.com 1.1.1.1
   
   # Check Redis connectivity
   docker exec dns-checker-backend-1 redis-cli -h redis ping
   ```

3. **Verify configuration**:
   ```bash
   # Check environment variables
   docker exec dns-checker-backend-1 printenv | grep -E "(NODE_ENV|REDIS_URL|LOG_LEVEL)"
   
   # Validate configuration files
   docker-compose -f docker-compose.production.yml config
   ```

### Memory Issues

**Alert**: `HighMemoryUsage` - Memory usage > 90%

**Investigation steps**:
1. **Identify memory consumers**:
   ```bash
   # System memory usage
   ps aux --sort=-%mem | head -20
   
   # Docker container memory
   docker stats --no-stream --format "table {{.Container}}\t{{.MemUsage}}\t{{.MemPerc}}"
   ```

2. **Check for memory leaks**:
   ```bash
   # Node.js heap usage
   docker exec dns-checker-backend-1 node -e "console.log(process.memoryUsage())"
   
   # Redis memory usage
   docker exec dns-checker-redis redis-cli info memory
   ```

3. **Clear caches**:
   ```bash
   # Clear Redis cache
   docker exec dns-checker-redis redis-cli FLUSHDB
   
   # Restart services
   docker-compose restart backend
   ```

### DNS Resolution Failures

**Alert**: `DNSResolutionFailures` - Success rate < 90%

**Investigation steps**:
1. **Test DNS resolution**:
   ```bash
   # Test various DNS servers
   nslookup google.com 8.8.8.8
   nslookup google.com 1.1.1.1
   nslookup google.com 208.67.222.222  # OpenDNS
   
   # Test from application container
   docker exec dns-checker-backend-1 nslookup google.com
   ```

2. **Check DNS configuration**:
   ```bash
   # System DNS configuration
   cat /etc/resolv.conf
   
   # Container DNS configuration
   docker exec dns-checker-backend-1 cat /etc/resolv.conf
   ```

3. **Network connectivity**:
   ```bash
   # Test network connectivity
   ping -c 3 8.8.8.8
   traceroute 8.8.8.8
   
   # Check firewall rules
   sudo ufw status
   iptables -L
   ```

### Database Connection Issues

**Alert**: `RedisConnectionFailure`

**Investigation steps**:
1. **Check Redis service**:
   ```bash
   # Redis service status
   docker ps | grep redis
   docker logs dns-checker-redis
   
   # Redis connectivity
   docker exec dns-checker-redis redis-cli ping
   ```

2. **Check network connectivity**:
   ```bash
   # Test connection from backend
   docker exec dns-checker-backend-1 redis-cli -h redis ping
   
   # Check Redis configuration
   docker exec dns-checker-redis redis-cli config get "*"
   ```

3. **Resource issues**:
   ```bash
   # Check Redis memory usage
   docker exec dns-checker-redis redis-cli info memory
   
   # Check Redis performance
   docker exec dns-checker-redis redis-cli info stats
   ```

## Maintenance Procedures

### Planned Maintenance

**Pre-maintenance checklist**:
- [ ] Backup current state
- [ ] Notify users (maintenance page)
- [ ] Prepare rollback plan
- [ ] Schedule during low-traffic hours
- [ ] Verify all team members availability

**Maintenance window procedure**:
1. **Enable maintenance mode**:
   ```bash
   # Deploy maintenance page
   echo "Service temporarily unavailable for maintenance" > /tmp/maintenance.html
   docker run -d -p 8080:80 -v /tmp/maintenance.html:/usr/share/nginx/html/index.html nginx
   
   # Update load balancer to point to maintenance page
   ```

2. **Perform maintenance tasks**
3. **Test functionality**
4. **Disable maintenance mode**
5. **Monitor for issues**

### Regular Maintenance Tasks

**Daily**:
- Review monitoring dashboards
- Check backup completion
- Review error logs

**Weekly**:
- Check system updates
- Review capacity metrics
- Verify SSL certificate status

**Monthly**:
- Update dependencies
- Review security logs
- Disaster recovery testing
- Performance optimization review

### SSL Certificate Renewal

**Automated renewal** (Let's Encrypt):
```bash
# Check certificate status
sudo certbot certificates

# Manual renewal (if needed)
sudo certbot renew --dry-run
sudo certbot renew

# Update application certificates
sudo cp /etc/letsencrypt/live/dns-checker.example.com/fullchain.pem /opt/dns-checker/nginx/ssl/cert.pem
sudo cp /etc/letsencrypt/live/dns-checker.example.com/privkey.pem /opt/dns-checker/nginx/ssl/key.pem
sudo chown dns-checker:dns-checker /opt/dns-checker/nginx/ssl/*

# Restart nginx
docker-compose restart nginx
```

## Monitoring and Alerting

### Key Dashboards

1. **Application Dashboard** (Grafana):
   - Request rate and response time
   - Error rates by endpoint
   - DNS resolution performance
   - Cache performance metrics

2. **Infrastructure Dashboard**:
   - CPU, memory, disk usage
   - Network I/O
   - Container health status
   - System load averages

3. **Business Dashboard**:
   - User activity metrics
   - API usage patterns
   - Feature adoption rates

### Alert Response Procedures

**ServiceDown** (Critical):
1. Verify service status: `docker-compose ps`
2. Check logs: `docker-compose logs`
3. Restart services: `docker-compose restart`
4. If persistent, escalate to on-call engineer

**HighErrorRate** (Critical):
1. Identify error source from logs
2. Check external dependencies
3. Consider rollback if recent deployment
4. Scale resources if capacity issue

**HighResponseTime** (Warning):
1. Check system resources
2. Verify database performance
3. Check DNS resolution speed
4. Consider scaling if persistent

### Prometheus Query Examples

```promql
# Request rate
rate(http_requests_total[5m])

# Error rate
rate(http_requests_total{status=~"5.."}[5m]) / rate(http_requests_total[5m])

# Response time 95th percentile
histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))

# Memory usage
(process_resident_memory_bytes / 1024 / 1024)

# DNS resolution success rate
rate(dns_resolutions_total{status="success"}[5m]) / rate(dns_resolutions_total[5m])
```

## Backup and Recovery

### Backup Verification

**Daily verification**:
```bash
# Check latest backup
ls -la /opt/dns-checker/backups/ | tail -5

# Verify backup integrity
LATEST_BACKUP=$(ls -t /opt/dns-checker/backups/ | head -1)
tar -tzf "/opt/dns-checker/backups/$LATEST_BACKUP/redis-data.tar.gz" > /dev/null
echo "Backup integrity: OK"
```

### Recovery Testing

**Monthly recovery test**:
1. **Create test environment**
2. **Restore from backup**
3. **Verify functionality**
4. **Document results**

### Data Recovery Scenarios

**Scenario 1: Redis data corruption**
```bash
# Stop services
docker-compose stop backend

# Restore Redis data
BACKUP_DIR="/opt/dns-checker/backups/LATEST"
docker run --rm \
  -v dns-checker_redis-data:/data \
  -v $BACKUP_DIR:/backup \
  alpine:latest \
  tar xzf /backup/redis-data.tar.gz -C /data

# Start services
docker-compose start
```

**Scenario 2: Configuration corruption**
```bash
# Restore configuration files
BACKUP_DIR="/opt/dns-checker/backups/LATEST"
cp $BACKUP_DIR/configs/* /opt/dns-checker/

# Restart services
docker-compose restart
```

## Contact Information

### Escalation Matrix

**Level 1**: On-call engineer
- Response time: 15 minutes
- Contact: [on-call rotation]

**Level 2**: Senior engineer
- Response time: 30 minutes
- Contact: [senior engineer contact]

**Level 3**: Engineering manager
- Response time: 1 hour
- Contact: [manager contact]

### External Contacts

- **Cloud Provider Support**: [AWS Support case URL]
- **DNS Provider Support**: [Cloudflare support]
- **Monitoring Vendor**: [Vendor support contact]

## Documentation Links

- [Deployment Guide](DEPLOYMENT.md)
- [Architecture Documentation](README.md)
- [API Documentation](API.md)
- [Performance Optimization](PERFORMANCE-OPTIMIZATION.md)
- [Security Guidelines](SECURITY.md)

---

**Last Updated**: [Current Date]
**Document Owner**: [Team Name]
**Review Schedule**: Monthly