import logger from '../utils/logger.js';

// Request timing middleware
export function requestTimer(req, res, next) {
  req.startTime = Date.now();
  
  const originalSend = res.send;
  res.send = function(...args) {
    const duration = Date.now() - req.startTime;
    
    // Log slow requests
    if (duration > 1000) {
      logger.warn(`Slow request: ${req.method} ${req.path} took ${duration}ms`);
    }
    
    // Add performance header
    res.set('X-Response-Time', `${duration}ms`);
    
    return originalSend.apply(this, args);
  };
  
  next();
}

// Memory monitoring middleware
export function memoryMonitor(req, res, next) {
  const memUsage = process.memoryUsage();
  const memUsageMB = {
    rss: Math.round(memUsage.rss / 1024 / 1024),
    heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024),
    heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
    external: Math.round(memUsage.external / 1024 / 1024)
  };
  
  // Log memory usage for monitoring
  if (memUsageMB.heapUsed > 400) { // Alert if using more than 400MB
    logger.warn('High memory usage detected:', memUsageMB);
  }
  
  // Add memory headers for debugging
  res.set({
    'X-Memory-RSS': `${memUsageMB.rss}MB`,
    'X-Memory-Heap': `${memUsageMB.heapUsed}MB`
  });
  
  next();
}

// Performance metrics collection
class PerformanceMetrics {
  constructor() {
    this.metrics = {
      requests: 0,
      responses: 0,
      errors: 0,
      totalResponseTime: 0,
      averageResponseTime: 0,
      slowRequests: 0,
      memoryLeaks: 0
    };
    
    // Log metrics every minute
    setInterval(() => {
      this.logMetrics();
    }, 60000);
  }
  
  recordRequest(duration, isError = false, isSlow = false) {
    this.metrics.requests++;
    this.metrics.totalResponseTime += duration;
    this.metrics.averageResponseTime = this.metrics.totalResponseTime / this.metrics.requests;
    
    if (isError) this.metrics.errors++;
    if (isSlow) this.metrics.slowRequests++;
  }
  
  getMetrics() {
    return {
      ...this.metrics,
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
      cpuUsage: process.cpuUsage()
    };
  }
  
  logMetrics() {
    const memUsage = process.memoryUsage();
    logger.info('Performance Metrics:', {
      requests: this.metrics.requests,
      averageResponseTime: `${this.metrics.averageResponseTime.toFixed(2)}ms`,
      errorRate: `${(this.metrics.errors / this.metrics.requests * 100).toFixed(2)}%`,
      slowRequestRate: `${(this.metrics.slowRequests / this.metrics.requests * 100).toFixed(2)}%`,
      memoryUsage: `${Math.round(memUsage.heapUsed / 1024 / 1024)}MB`,
      uptime: `${Math.round(process.uptime())}s`
    });
  }
}

export const performanceMetrics = new PerformanceMetrics();

export function metricsCollector(req, res, next) {
  const startTime = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const isError = res.statusCode >= 400;
    const isSlow = duration > 1000;
    
    performanceMetrics.recordRequest(duration, isError, isSlow);
  });
  
  next();
}