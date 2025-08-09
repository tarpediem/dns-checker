import { createClient } from 'redis';
import NodeCache from 'node-cache';
import logger from '../utils/logger.js';

class CacheService {
  constructor() {
    this.localCache = new NodeCache({
      stdTTL: 60, // 1 minute for local cache
      checkperiod: 30,
      useClones: false,
      maxKeys: 1000
    });
    
    this.redisClient = null;
    this.isRedisAvailable = false;
    this.initRedis();
    
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0
    };
  }
  
  async initRedis() {
    try {
      const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
      this.redisClient = createClient({
        url: redisUrl,
        socket: {
          reconnectStrategy: (retries) => {
            if (retries > 10) {
              logger.error('Redis reconnection failed after 10 attempts');
              return false;
            }
            return Math.min(retries * 100, 3000);
          }
        }
      });
      
      this.redisClient.on('error', (err) => {
        logger.warn('Redis client error:', err.message);
        this.isRedisAvailable = false;
      });
      
      this.redisClient.on('connect', () => {
        logger.info('Redis connected successfully');
        this.isRedisAvailable = true;
      });
      
      await this.redisClient.connect();
    } catch (error) {
      logger.warn('Redis not available, using local cache only:', error.message);
      this.isRedisAvailable = false;
    }
  }
  
  async get(key) {
    try {
      // Try local cache first (fastest)
      const localResult = this.localCache.get(key);
      if (localResult !== undefined) {
        this.stats.hits++;
        return localResult;
      }
      
      // Try Redis if available
      if (this.isRedisAvailable && this.redisClient) {
        const redisResult = await this.redisClient.get(key);
        if (redisResult) {
          const parsed = JSON.parse(redisResult);
          // Update local cache
          this.localCache.set(key, parsed, 60);
          this.stats.hits++;
          return parsed;
        }
      }
      
      this.stats.misses++;
      return null;
    } catch (error) {
      logger.warn('Cache get error:', error.message);
      this.stats.misses++;
      return null;
    }
  }
  
  async set(key, value, ttl = 300) {
    try {
      this.stats.sets++;
      
      // Always set in local cache
      this.localCache.set(key, value, Math.min(ttl, 60));
      
      // Set in Redis if available
      if (this.isRedisAvailable && this.redisClient) {
        await this.redisClient.setEx(key, ttl, JSON.stringify(value));
      }
      
      return true;
    } catch (error) {
      logger.warn('Cache set error:', error.message);
      return false;
    }
  }
  
  async delete(key) {
    try {
      this.stats.deletes++;
      
      // Delete from local cache
      this.localCache.del(key);
      
      // Delete from Redis if available
      if (this.isRedisAvailable && this.redisClient) {
        await this.redisClient.del(key);
      }
      
      return true;
    } catch (error) {
      logger.warn('Cache delete error:', error.message);
      return false;
    }
  }
  
  async clear() {
    try {
      // Clear local cache
      this.localCache.flushAll();
      
      // Clear Redis if available
      if (this.isRedisAvailable && this.redisClient) {
        await this.redisClient.flushDb();
      }
      
      logger.info('Cache cleared successfully');
      return true;
    } catch (error) {
      logger.warn('Cache clear error:', error.message);
      return false;
    }
  }
  
  getStats() {
    const hitRate = this.stats.hits / (this.stats.hits + this.stats.misses) * 100;
    
    return {
      ...this.stats,
      hitRate: hitRate || 0,
      localCacheSize: this.localCache.keys().length,
      redisAvailable: this.isRedisAvailable
    };
  }
  
  // Middleware for automatic caching
  middleware() {
    return (req, res, next) => {
      const originalSend = res.send;
      const cacheKey = `${req.method}:${req.originalUrl}:${JSON.stringify(req.body)}`;
      
      // Check cache for GET requests
      if (req.method === 'GET') {
        this.get(cacheKey).then(cached => {
          if (cached) {
            logger.debug(`Cache hit for ${cacheKey}`);
            res.set('X-Cache', 'HIT');
            return res.json(cached);
          }
          next();
        }).catch(() => next());
      } else {
        next();
      }
      
      // Cache successful responses
      res.send = function(body) {
        if (res.statusCode < 400 && req.method === 'GET') {
          try {
            const parsed = JSON.parse(body);
            this.set(cacheKey, parsed, 300); // 5 minute TTL
            res.set('X-Cache', 'MISS');
          } catch (e) {
            // Body is not JSON, skip caching
          }
        }
        
        return originalSend.call(this, body);
      }.bind(this);
    };
  }
}

export default new CacheService();