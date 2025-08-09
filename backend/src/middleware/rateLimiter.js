import logger from '../utils/logger.js';

class RateLimiter {
  constructor() {
    this.requests = new Map();
    this.windowMs = 60000; // 1 minute
    this.maxRequests = 10;
  }

  middleware() {
    return (req, res, next) => {
      const ip = req.ip || req.connection.remoteAddress || 'unknown';
      const now = Date.now();
      const windowStart = now - this.windowMs;

      // Get existing requests for this IP
      let requests = this.requests.get(ip) || [];
      
      // Filter out old requests
      requests = requests.filter(timestamp => timestamp > windowStart);

      if (requests.length >= this.maxRequests) {
        logger.warn(`Rate limit exceeded for IP: ${ip}`);
        return res.status(429).json({
          success: false,
          error: 'Rate limit exceeded',
          message: 'Too many DNS check requests. Please try again later.',
          retryAfter: Math.ceil(this.windowMs / 1000)
        });
      }

      // Add current request
      requests.push(now);
      this.requests.set(ip, requests);

      // Clean up old entries periodically
      if (Math.random() < 0.1) {
        this.cleanup();
      }

      next();
    };
  }

  cleanup() {
    const now = Date.now();
    const windowStart = now - this.windowMs;
    let cleaned = 0;

    for (const [ip, requests] of this.requests.entries()) {
      const validRequests = requests.filter(timestamp => timestamp > windowStart);
      if (validRequests.length === 0) {
        this.requests.delete(ip);
        cleaned++;
      } else {
        this.requests.set(ip, validRequests);
      }
    }
    
    if (cleaned > 0) {
      logger.debug(`Rate limiter cleanup: removed ${cleaned} IP entries`);
    }
  }
}

export default new RateLimiter();