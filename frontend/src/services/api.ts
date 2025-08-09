import { Server, DnsCheckRequest, DnsCheckResponse, BulkServerResponse, BulkDomainResponse } from '../types';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

class ApiError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = 'ApiError';
  }
}

// Performance monitoring
class APIPerformanceMonitor {
  private metrics = new Map<string, number[]>();
  
  recordRequest(endpoint: string, duration: number) {
    if (!this.metrics.has(endpoint)) {
      this.metrics.set(endpoint, []);
    }
    this.metrics.get(endpoint)!.push(duration);
    
    // Keep only last 10 measurements per endpoint
    const measurements = this.metrics.get(endpoint)!;
    if (measurements.length > 10) {
      measurements.shift();
    }
  }
  
  getAverageTime(endpoint: string): number {
    const measurements = this.metrics.get(endpoint) || [];
    return measurements.length > 0 
      ? measurements.reduce((sum, time) => sum + time, 0) / measurements.length
      : 0;
  }
  
  getMetrics() {
    const result: Record<string, { avgTime: number, requests: number }> = {};
    this.metrics.forEach((times, endpoint) => {
      result[endpoint] = {
        avgTime: this.getAverageTime(endpoint),
        requests: times.length
      };
    });
    return result;
  }
}

// Simple cache implementation
class APICache {
  private cache = new Map<string, { data: any, timestamp: number, ttl: number }>();
  
  set(key: string, data: any, ttlMs = 300000) { // 5 minutes default
    this.cache.set(key, { data, timestamp: Date.now(), ttl: ttlMs });
    
    // Cleanup old entries occasionally
    if (Math.random() < 0.1) {
      this.cleanup();
    }
  }
  
  get(key: string) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      return null;
    }
    
    return entry.data;
  }
  
  delete(key: string) {
    this.cache.delete(key);
  }
  
  clear() {
    this.cache.clear();
  }
  
  private cleanup() {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > entry.ttl) {
        this.cache.delete(key);
      }
    }
  }
  
  getStats() {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys())
    };
  }
}

const performanceMonitor = new APIPerformanceMonitor();
const cache = new APICache();

// Enhanced fetch with performance monitoring, caching, and error handling
async function apiRequest<T>(
  endpoint: string, 
  options: RequestInit = {},
  cacheKey?: string,
  cacheTTL = 300000
): Promise<T> {
  const startTime = Date.now();
  const url = `${API_BASE}${endpoint}`;
  
  // Check cache for GET requests
  if (options.method === 'GET' || !options.method) {
    const cachedData = cacheKey ? cache.get(cacheKey) : null;
    if (cachedData) {
      console.debug(`Cache hit for ${endpoint}`);
      return cachedData;
    }
  }
  
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout
    
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });
    
    clearTimeout(timeoutId);
    const duration = Date.now() - startTime;
    performanceMonitor.recordRequest(endpoint, duration);
    
    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      throw new ApiError(
        errorText || `HTTP error! status: ${response.status}`,
        response.status
      );
    }
    
    const contentType = response.headers.get('content-type');
    let data: T;
    
    if (contentType && contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text() as unknown as T;
    }
    
    // Cache successful GET responses
    if (cacheKey && (!options.method || options.method === 'GET')) {
      cache.set(cacheKey, data, cacheTTL);
    }
    
    return data;
  } catch (error) {
    const duration = Date.now() - startTime;
    performanceMonitor.recordRequest(endpoint, duration);
    
    if (error instanceof ApiError) {
      throw error;
    }
    
    if (error instanceof Error) {
      if (error.name === 'AbortError') {
        throw new ApiError('Request timeout', 408);
      }
      throw new ApiError(error.message);
    }
    throw new ApiError('Network error occurred');
  }
}

export const api = {
  servers: {
    list: async (): Promise<Server[]> => {
      const response = await apiRequest<{success: boolean, data: Server[], count: number}>('/api/servers', { method: 'GET' }, 'servers-list', 60000); // 1 minute cache
      return response.data;
    },
    
    add: async (data: { name: string; ip: string }): Promise<Server> => {
      cache.delete('servers-list'); // Invalidate cache
      const response = await apiRequest<{success: boolean, data: Server}>('/api/servers', {
        method: 'POST',
        body: JSON.stringify(data)
      });
      return response.data;
    },
    
    delete: (id: string): Promise<void> => {
      cache.delete('servers-list'); // Invalidate cache
      return apiRequest(`/api/servers/${id}`, { method: 'DELETE' });
    },
    
    bulkImport: async (formData: FormData): Promise<BulkServerResponse> => {
      cache.delete('servers-list'); // Invalidate cache
      const response = await fetch(`${API_BASE}/api/servers/bulk-import`, {
        method: 'POST',
        body: formData
      });
      
      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new ApiError(errorText || `HTTP error! status: ${response.status}`, response.status);
      }
      
      return response.json();
    }
  },
  
  dns: {
    check: (data: DnsCheckRequest): Promise<DnsCheckResponse> => {
      const cacheKey = `dns-check-${JSON.stringify(data)}`;
      return apiRequest('/api/dns/check', {
        method: 'POST',
        body: JSON.stringify(data)
      }, cacheKey, 30000); // 30 second cache for DNS results
    },
    
    bulkCheck: async (formData: FormData): Promise<BulkDomainResponse> => {
      const response = await fetch(`${API_BASE}/api/dns/bulk-check`, {
        method: 'POST',
        body: formData
      });
      
      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new ApiError(errorText || `HTTP error! status: ${response.status}`, response.status);
      }
      
      return response.json();
    }
  },
  
  performance: {
    getMetrics: () => apiRequest('/metrics', { method: 'GET' }),
    getHealth: () => apiRequest('/health', { method: 'GET' }, 'health', 10000) // 10s cache
  }
};

// Export utilities for debugging and monitoring
export const apiUtils = {
  getPerformanceMetrics: () => performanceMonitor.getMetrics(),
  getCacheStats: () => cache.getStats(),
  clearCache: () => cache.clear(),
  monitor: performanceMonitor,
  cache
};

export { ApiError };