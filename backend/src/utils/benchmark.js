import { performance } from 'perf_hooks';
import logger from './logger.js';
import dnsService from '../services/dnsService.js';
import cacheService from '../services/cacheService.js';

class BenchmarkSuite {
  constructor() {
    this.results = [];
  }
  
  async runBenchmark(name, asyncFn, iterations = 100) {
    logger.info(`Starting benchmark: ${name} (${iterations} iterations)`);
    
    const times = [];
    const start = performance.now();
    
    for (let i = 0; i < iterations; i++) {
      const iterStart = performance.now();
      try {
        await asyncFn();
      } catch (error) {
        logger.warn(`Benchmark error in ${name}:`, error.message);
      }
      times.push(performance.now() - iterStart);
    }
    
    const totalTime = performance.now() - start;
    const avgTime = times.reduce((sum, time) => sum + time, 0) / times.length;
    const minTime = Math.min(...times);
    const maxTime = Math.max(...times);
    const p95Time = times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)];
    
    const result = {
      name,
      iterations,
      totalTime: totalTime.toFixed(2),
      avgTime: avgTime.toFixed(2),
      minTime: minTime.toFixed(2),
      maxTime: maxTime.toFixed(2),
      p95Time: p95Time.toFixed(2),
      throughput: ((iterations / totalTime) * 1000).toFixed(2) // ops/second
    };
    
    this.results.push(result);
    logger.info(`Benchmark ${name} completed:`, result);
    return result;
  }
  
  async benchmarkDNSResolution() {
    const testDomains = [
      'google.com',
      'github.com',
      'stackoverflow.com',
      'npmjs.com',
      'nodejs.org'
    ];
    
    for (const domain of testDomains) {
      await this.runBenchmark(`DNS Resolution: ${domain}`, async () => {
        await dnsService.resolveDomain(domain);
      }, 50);
    }
  }
  
  async benchmarkCacheOperations() {
    const testData = { result: 'test', timestamp: Date.now() };
    
    await this.runBenchmark('Cache Set Operations', async () => {
      await cacheService.set(`test-${Math.random()}`, testData);
    }, 1000);
    
    // Pre-populate cache for get benchmark
    await cacheService.set('benchmark-key', testData);
    
    await this.runBenchmark('Cache Get Operations', async () => {
      await cacheService.get('benchmark-key');
    }, 1000);
  }
  
  async benchmarkFullStack() {
    const testServers = [
      { id: '1', name: 'Test Server 1', ip: '8.8.8.8' },
      { id: '2', name: 'Test Server 2', ip: '1.1.1.1' }
    ];
    
    await this.runBenchmark('Full DNS Check Flow', async () => {
      await dnsService.checkDomainAgainstServers('google.com', testServers);
    }, 20);
  }
  
  async runAllBenchmarks() {
    logger.info('Starting comprehensive benchmark suite...');
    
    await this.benchmarkCacheOperations();
    await this.benchmarkDNSResolution();
    await this.benchmarkFullStack();
    
    logger.info('Benchmark suite completed. Results:', this.results);
    return this.results;
  }
  
  generateReport() {
    const report = {
      timestamp: new Date(),
      benchmarks: this.results,
      summary: {
        totalBenchmarks: this.results.length,
        fastestOperation: this.results.reduce((fastest, current) => 
          parseFloat(current.avgTime) < parseFloat(fastest.avgTime) ? current : fastest
        ),
        slowestOperation: this.results.reduce((slowest, current) => 
          parseFloat(current.avgTime) > parseFloat(slowest.avgTime) ? current : slowest
        )
      }
    };
    
    return report;
  }
}

// Memory usage profiler
export class MemoryProfiler {
  constructor() {
    this.snapshots = [];
    this.isMonitoring = false;
  }
  
  startMonitoring(interval = 5000) {
    if (this.isMonitoring) return;
    
    this.isMonitoring = true;
    this.monitoringInterval = setInterval(() => {
      this.takeSnapshot();
    }, interval);
    
    logger.info(`Memory monitoring started (interval: ${interval}ms)`);
  }
  
  stopMonitoring() {
    if (!this.isMonitoring) return;
    
    clearInterval(this.monitoringInterval);
    this.isMonitoring = false;
    logger.info('Memory monitoring stopped');
  }
  
  takeSnapshot() {
    const memUsage = process.memoryUsage();
    const snapshot = {
      timestamp: new Date(),
      rss: Math.round(memUsage.rss / 1024 / 1024), // MB
      heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024),
      heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
      external: Math.round(memUsage.external / 1024 / 1024),
      uptime: process.uptime()
    };
    
    this.snapshots.push(snapshot);
    
    // Keep only last 100 snapshots to prevent memory bloat
    if (this.snapshots.length > 100) {
      this.snapshots = this.snapshots.slice(-100);
    }
    
    return snapshot;
  }
  
  detectMemoryLeaks() {
    if (this.snapshots.length < 10) {
      return { hasLeak: false, reason: 'Insufficient data' };
    }
    
    const recent = this.snapshots.slice(-10);
    const growthRate = (recent[9].heapUsed - recent[0].heapUsed) / 10;
    
    const hasLeak = growthRate > 5; // More than 5MB growth per snapshot
    
    return {
      hasLeak,
      growthRate: growthRate.toFixed(2),
      currentUsage: recent[9].heapUsed,
      recommendation: hasLeak ? 'Investigate memory usage patterns' : 'Memory usage appears stable'
    };
  }
  
  getReport() {
    return {
      isMonitoring: this.isMonitoring,
      totalSnapshots: this.snapshots.length,
      currentUsage: this.snapshots.length > 0 ? this.snapshots[this.snapshots.length - 1] : null,
      memoryLeak: this.detectMemoryLeaks(),
      snapshots: this.snapshots.slice(-20) // Last 20 snapshots
    };
  }
}

export const benchmarkSuite = new BenchmarkSuite();
export const memoryProfiler = new MemoryProfiler();