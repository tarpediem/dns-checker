#!/bin/bash
# DNS Checker EC2 User Data Script

set -euo pipefail

# Variables from Terraform
ENVIRONMENT="${environment}"
DOMAIN_NAME="${domain_name}"

# System configuration
export DEBIAN_FRONTEND=noninteractive

# Update system
apt-get update -y
apt-get upgrade -y

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sh get-docker.sh

# Install Docker Compose
curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
chmod +x /usr/local/bin/docker-compose

# Install additional packages
apt-get install -y \
    git \
    curl \
    jq \
    htop \
    awscli \
    certbot \
    nginx \
    fail2ban \
    ufw

# Configure firewall
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow from 10.0.0.0/8 to any port 3000
ufw allow from 10.0.0.0/8 to any port 9090
ufw --force enable

# Configure fail2ban
systemctl enable fail2ban
systemctl start fail2ban

# Create application user
useradd -m -s /bin/bash dns-checker
usermod -aG docker dns-checker

# Create directory structure
mkdir -p /opt/dns-checker/{logs,backups,monitoring,nginx/ssl}
chown -R dns-checker:dns-checker /opt/dns-checker

# Clone application repository
cd /opt/dns-checker
git clone https://github.com/YOUR_ORG/dns-checker.git .
chown -R dns-checker:dns-checker /opt/dns-checker

# Configure environment
cp .env.$${ENVIRONMENT}.example .env.$${ENVIRONMENT}

# Generate SSL certificate with Let's Encrypt
if [ "$ENVIRONMENT" = "production" ]; then
    certbot certonly --standalone -d $${DOMAIN_NAME} --non-interactive --agree-tos --email admin@$${DOMAIN_NAME}
    
    # Copy certificates
    cp /etc/letsencrypt/live/$${DOMAIN_NAME}/fullchain.pem /opt/dns-checker/nginx/ssl/cert.pem
    cp /etc/letsencrypt/live/$${DOMAIN_NAME}/privkey.pem /opt/dns-checker/nginx/ssl/key.pem
    chown dns-checker:dns-checker /opt/dns-checker/nginx/ssl/*
    chmod 600 /opt/dns-checker/nginx/ssl/*
    
    # Setup automatic renewal
    echo "0 12 * * * /usr/bin/certbot renew --quiet --post-hook 'systemctl reload nginx'" | crontab -
else
    # Generate self-signed certificate for staging
    openssl req -x509 -newkey rsa:4096 -keyout /opt/dns-checker/nginx/ssl/key.pem -out /opt/dns-checker/nginx/ssl/cert.pem -days 365 -nodes -subj "/C=US/ST=State/L=City/O=Organization/CN=$${DOMAIN_NAME}"
    chown dns-checker:dns-checker /opt/dns-checker/nginx/ssl/*
    chmod 600 /opt/dns-checker/nginx/ssl/*
fi

# Configure log rotation
cat > /etc/logrotate.d/dns-checker << EOF
/opt/dns-checker/logs/*/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    copytruncate
}
EOF

# Setup backup cron job
echo "0 2 * * * /opt/dns-checker/scripts/backup.sh >> /var/log/dns-checker-backup.log 2>&1" | crontab -u dns-checker -

# Create systemd service for DNS Checker
cat > /etc/systemd/system/dns-checker.service << EOF
[Unit]
Description=DNS Checker Application
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
RemainAfterExit=true
WorkingDirectory=/opt/dns-checker
ExecStart=/usr/local/bin/docker-compose -f docker-compose.$${ENVIRONMENT}.yml up -d
ExecStop=/usr/local/bin/docker-compose -f docker-compose.$${ENVIRONMENT}.yml down
User=dns-checker
Group=dns-checker

[Install]
WantedBy=multi-user.target
EOF

# Enable and start the service
systemctl daemon-reload
systemctl enable dns-checker.service

# Configure CloudWatch agent
cat > /opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json << EOF
{
    "metrics": {
        "namespace": "DNS-Checker/$${ENVIRONMENT}",
        "metrics_collected": {
            "cpu": {
                "measurement": [
                    "cpu_usage_idle",
                    "cpu_usage_iowait",
                    "cpu_usage_user",
                    "cpu_usage_system"
                ],
                "metrics_collection_interval": 60,
                "totalcpu": false
            },
            "disk": {
                "measurement": [
                    "used_percent"
                ],
                "metrics_collection_interval": 60,
                "resources": [
                    "*"
                ]
            },
            "diskio": {
                "measurement": [
                    "io_time"
                ],
                "metrics_collection_interval": 60,
                "resources": [
                    "*"
                ]
            },
            "mem": {
                "measurement": [
                    "mem_used_percent"
                ],
                "metrics_collection_interval": 60
            },
            "netstat": {
                "measurement": [
                    "tcp_established",
                    "tcp_time_wait"
                ],
                "metrics_collection_interval": 60
            },
            "swap": {
                "measurement": [
                    "swap_used_percent"
                ],
                "metrics_collection_interval": 60
            }
        }
    },
    "logs": {
        "logs_collected": {
            "files": {
                "collect_list": [
                    {
                        "file_path": "/opt/dns-checker/logs/backend/*.log",
                        "log_group_name": "/aws/ec2/dns-checker/$${ENVIRONMENT}/backend",
                        "log_stream_name": "{instance_id}",
                        "timezone": "UTC"
                    },
                    {
                        "file_path": "/opt/dns-checker/logs/nginx/*.log",
                        "log_group_name": "/aws/ec2/dns-checker/$${ENVIRONMENT}/nginx",
                        "log_stream_name": "{instance_id}",
                        "timezone": "UTC"
                    },
                    {
                        "file_path": "/var/log/syslog",
                        "log_group_name": "/aws/ec2/dns-checker/$${ENVIRONMENT}/system",
                        "log_stream_name": "{instance_id}",
                        "timezone": "UTC"
                    }
                ]
            }
        }
    }
}
EOF

# Install and configure CloudWatch agent
wget https://s3.amazonaws.com/amazoncloudwatch-agent/ubuntu/amd64/latest/amazon-cloudwatch-agent.deb
dpkg -i amazon-cloudwatch-agent.deb

/opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
    -a fetch-config \
    -m ec2 \
    -c file:/opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json \
    -s

# Configure monitoring
mkdir -p /opt/dns-checker/monitoring/{prometheus,grafana,alertmanager}

# Start the application
sudo -u dns-checker bash -c "cd /opt/dns-checker && docker-compose -f docker-compose.$${ENVIRONMENT}.yml pull"
systemctl start dns-checker.service

# Health check and status
sleep 30
curl -f http://localhost/api/health || echo "Health check failed"

# Log completion
echo "DNS Checker deployment completed at $(date)" | tee -a /var/log/user-data.log
echo "Environment: $${ENVIRONMENT}" | tee -a /var/log/user-data.log
echo "Domain: $${DOMAIN_NAME}" | tee -a /var/log/user-data.log

# Final status
systemctl status dns-checker.service | tee -a /var/log/user-data.log