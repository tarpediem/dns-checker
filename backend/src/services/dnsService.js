import { promises as dns } from 'dns';
import NodeCache from 'node-cache';
import logger from '../utils/logger.js';

class DNSService {
  constructor() {
    // Enhanced caching with TTL and statistics
    this.cache = new NodeCache({ 
      stdTTL: 300, // 5 minutes default
      checkperiod: 60, // Check for expired keys every 60 seconds
      useClones: false, // Better performance by not cloning values
      maxKeys: 10000 // Prevent memory bloat
    });
    
    // Performance metrics
    this.metrics = {
      cacheHits: 0,
      cacheMisses: 0,
      dnsResolutions: 0,
      averageResolutionTime: 0,
      errors: 0
    };

    // DNS resolver configuration for better performance
    dns.setServers([
      '8.8.8.8', // Google DNS
      '8.8.4.4',
      '1.1.1.1', // Cloudflare DNS
      '1.0.0.1'
    ]);

    // Periodically log performance metrics
    setInterval(() => {
      this.logPerformanceMetrics();
    }, 60000); // Every minute
  }

  async resolveDomain(domain, ttl = 300) {
    const cacheKey = domain.toLowerCase();
    const startTime = Date.now();
    
    // Check cache first
    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.metrics.cacheHits++;
      logger.debug(`Cache hit for ${domain}`);
      return cached;
    }

    this.metrics.cacheMisses++;
    this.metrics.dnsResolutions++;

    try {
      logger.debug(`Resolving DNS for ${domain}`);
      
      // Parallel resolution for better performance
      const [ipv4Results] = await Promise.allSettled([
        dns.resolve4(domain)
      ]);

      let ips = [];
      if (ipv4Results.status === 'fulfilled') {
        ips = ipv4Results.value;
      }

      if (ips.length === 0) {
        throw new Error('No A records found');
      }

      // Cache the result with specified TTL
      this.cache.set(cacheKey, ips, ttl);
      
      // Update performance metrics
      const resolutionTime = Date.now() - startTime;
      this.updateAverageResolutionTime(resolutionTime);
      
      logger.debug(`Resolved ${domain} to ${ips.length} IPs in ${resolutionTime}ms`);
      return ips;
    } catch (error) {
      this.metrics.errors++;
      logger.warn(`DNS resolution failed for ${domain}:`, error.message);
      
      // Cache negative results for a shorter time to avoid repeated failures
      this.cache.set(cacheKey, [], 60); // 1 minute TTL for failures
      throw error;
    }
  }

  async checkDomainAgainstServers(domain, servers) {
    const startTime = Date.now();
    
    try {
      const actualIPs = await this.resolveDomain(domain);
      logger.info(`Resolved ${domain} to IPs: ${actualIPs.join(', ')} in ${Date.now() - startTime}ms`);
      
      return {
        domain,
        timestamp: new Date(),
        resolvedIPs: actualIPs,
        resolutionTime: Date.now() - startTime,
        results: servers.map(server => ({
          serverId: server.id,
          serverName: server.name,
          expectedIP: server.ip,
          actualIPs,
          matches: actualIPs.includes(server.ip),
          error: null
        }))
      };
    } catch (error) {
      logger.error(`Failed to resolve ${domain}:`, error);
      return {
        domain,
        timestamp: new Date(),
        resolvedIPs: [],
        resolutionTime: Date.now() - startTime,
        results: servers.map(server => ({
          serverId: server.id,
          serverName: server.name,
          expectedIP: server.ip,
          actualIPs: [],
          matches: false,
          error: error.message || 'DNS resolution failed'
        }))
      };
    }
  }

  // Batch DNS resolution for multiple domains
  async checkMultipleDomains(domains, servers) {
    const startTime = Date.now();
    
    try {
      // Resolve all domains in parallel
      const resolutionPromises = domains.map(domain => 
        this.checkDomainAgainstServers(domain, servers)
          .catch(error => ({
            domain,
            error: error.message,
            results: []
          }))
      );

      const results = await Promise.all(resolutionPromises);
      
      logger.info(`Batch resolved ${domains.length} domains in ${Date.now() - startTime}ms`);
      
      return {
        timestamp: new Date(),
        totalResolutionTime: Date.now() - startTime,
        results
      };
    } catch (error) {
      logger.error('Batch DNS resolution failed:', error);
      throw error;
    }
  }

  updateAverageResolutionTime(resolutionTime) {
    // Simple moving average calculation
    const alpha = 0.1; // Weight for new measurement
    this.metrics.averageResolutionTime = 
      (1 - alpha) * this.metrics.averageResolutionTime + alpha * resolutionTime;
  }

  logPerformanceMetrics() {
    const cacheHitRate = this.metrics.cacheHits / 
      (this.metrics.cacheHits + this.metrics.cacheMisses) * 100;
    
    logger.info('DNS Service Performance Metrics:', {
      cacheHitRate: `${cacheHitRate.toFixed(2)}%`,
      cacheSize: this.cache.keys().length,
      totalResolutions: this.metrics.dnsResolutions,
      averageResolutionTime: `${this.metrics.averageResolutionTime.toFixed(2)}ms`,
      errors: this.metrics.errors
    });
  }

  getMetrics() {
    const cacheHitRate = this.metrics.cacheHits / 
      (this.metrics.cacheHits + this.metrics.cacheMisses) * 100;
    
    return {
      ...this.metrics,
      cacheHitRate: cacheHitRate || 0,
      cacheSize: this.cache.keys().length,
      cacheKeys: this.cache.keys().length
    };
  }

  clearCache() {
    this.cache.flushAll();
    logger.info('DNS cache cleared');
  }

  // Preload common domains for better performance
  async preloadDomains(domains) {
    logger.info(`Preloading ${domains.length} domains into cache`);
    const promises = domains.map(domain => 
      this.resolveDomain(domain).catch(() => null)
    );
    
    await Promise.allSettled(promises);
    logger.info('Domain preloading completed');
  }
}

export default new DNSService();