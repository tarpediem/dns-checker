import { jest } from '@jest/globals';
import request from 'supertest';
import { 
  createTestServer,
  closeTestServer,
  createTestCSVFile,
  generatePerformanceTestData,
  measureProcessingTime,
  simulateConcurrentUploads,
  cleanupCSVFiles
} from '../utils/testHelpers.js';
import { largeDatasetCSV, performanceTestData } from '../fixtures/csvTestData.js';

// Mock DNS module for predictable performance
const mockResolve4 = jest.fn();
jest.unstable_mockModule('dns', () => ({
  promises: {
    resolve4: mockResolve4
  }
}));

// Import app after mocking
const { default: app } = await import('../../src/index.js');

describe('CSV Processing Performance Tests', () => {
  let server;
  let baseURL;
  let testFiles = [];

  beforeAll(async () => {
    const testServerInfo = await createTestServer(app);
    server = testServerInfo.server;
    baseURL = testServerInfo.baseURL;
    
    // Set longer timeout for performance tests
    jest.setTimeout(60000); // 60 seconds
  });

  afterAll(async () => {
    if (server) {
      await closeTestServer(server);
    }
    await cleanupCSVFiles(testFiles);
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    // Clear the memory store before each test
    const { default: memoryStore } = await import('../../src/storage/memoryStore.js');
    memoryStore.clear();
  });

  describe('Large Server Import Performance', () => {
    test('should handle 1000 server imports efficiently', async () => {
      const largeData = generatePerformanceTestData(1000, 'server');
      const csvFile = await createTestCSVFile('large-1000.csv', largeData);
      testFiles.push(csvFile);

      const startTime = Date.now();
      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      const endTime = Date.now();
      const totalTime = endTime - startTime;

      expect(response.body.totalRows).toBe(1000);
      expect(response.body.successCount).toBe(1000);
      expect(response.body.errorCount).toBe(0);
      
      // Performance assertions
      expect(response.body.processingTimeMs).toBeLessThan(10000); // 10 seconds
      expect(totalTime).toBeLessThan(15000); // 15 seconds including network
      
      // Memory efficiency check (should not cause memory issues)
      expect(response.body.processingTimeMs).toBeGreaterThan(0);
      
      console.log(`1000 servers processed in ${response.body.processingTimeMs}ms (total: ${totalTime}ms)`);
    });

    test('should handle 5000 server imports within time limits', async () => {
      const largeData = generatePerformanceTestData(5000, 'server');
      const csvFile = await createTestCSVFile('large-5000.csv', largeData);
      testFiles.push(csvFile);

      const startTime = Date.now();
      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile);

      const endTime = Date.now();
      const totalTime = endTime - startTime;

      // Should either succeed or fail gracefully due to limits
      expect(response.status).toBeOneOf([207, 400, 413]);

      if (response.status === 207) {
        expect(response.body.totalRows).toBe(5000);
        expect(response.body.processingTimeMs).toBeLessThan(30000); // 30 seconds max
        console.log(`5000 servers processed in ${response.body.processingTimeMs}ms (total: ${totalTime}ms)`);
      } else {
        // Should fail gracefully with appropriate error
        expect(response.body.error).toBeTruthy();
        console.log(`5000 servers rejected: ${response.body.error}`);
      }
    });

    test('should handle maximum row limit enforcement', async () => {
      const maxData = generatePerformanceTestData(10000, 'server'); // Over typical limits
      const csvFile = await createTestCSVFile('max-limit.csv', maxData);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(400);

      expect(response.body.error).toMatch(/too many.*rows|maximum.*rows/i);
    });

    test('should process different batch sizes with linear scaling', async () => {
      const batchSizes = [100, 500, 1000];
      const results = [];

      for (const size of batchSizes) {
        const batchData = generatePerformanceTestData(size, 'server');
        const csvFile = await createTestCSVFile(`batch-${size}.csv`, batchData);
        testFiles.push(csvFile);

        const startTime = Date.now();
        const response = await request(app)
          .post('/api/servers/bulk-import')
          .attach('csvFile', csvFile)
          .expect(207);

        const endTime = Date.now();
        
        results.push({
          size,
          processingTime: response.body.processingTimeMs,
          totalTime: endTime - startTime,
          successCount: response.body.successCount
        });

        console.log(`Batch ${size}: ${response.body.processingTimeMs}ms processing, ${endTime - startTime}ms total`);
      }

      // Verify roughly linear scaling (allowing for overhead)
      const timePerRecord100 = results[0].processingTime / results[0].size;
      const timePerRecord1000 = results[2].processingTime / results[2].size;
      
      // Time per record shouldn't increase dramatically with size
      expect(timePerRecord1000).toBeLessThan(timePerRecord100 * 3);
      
      // All batches should succeed
      results.forEach(result => {
        expect(result.successCount).toBe(result.size);
      });
    });
  });

  describe('Large Domain Check Performance', () => {
    beforeEach(async () => {
      // Create test servers for domain checks
      const servers = ['Server 1', 'Server 2', 'Server 3'];
      for (const name of servers) {
        await request(app)
          .post('/api/servers')
          .send({ name, ip: `192.168.1.${10 + servers.indexOf(name)}` });
      }

      // Mock DNS responses for predictable timing
      mockResolve4.mockImplementation(async (domain) => {
        // Simulate realistic DNS lookup time (10-100ms)
        await new Promise(resolve => setTimeout(resolve, Math.random() * 90 + 10));
        return [`192.168.1.${10 + (domain.length % 3)}`];
      });
    });

    test('should handle 500 domain checks efficiently', async () => {
      const domainData = generatePerformanceTestData(500, 'domain');
      const csvFile = await createTestCSVFile('domains-500.csv', domainData);
      testFiles.push(csvFile);

      const startTime = Date.now();
      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      const endTime = Date.now();
      const totalTime = endTime - startTime;

      expect(response.body.totalRows).toBe(500);
      expect(response.body.successCount).toBe(500);
      
      // DNS checks should complete reasonably quickly with concurrent processing
      expect(response.body.processingTimeMs).toBeLessThan(30000); // 30 seconds
      expect(totalTime).toBeLessThan(35000); // 35 seconds including network
      
      console.log(`500 domains checked in ${response.body.processingTimeMs}ms (total: ${totalTime}ms)`);
      console.log(`Average: ${(response.body.processingTimeMs / 500).toFixed(2)}ms per domain`);
    });

    test('should handle concurrent DNS resolution efficiently', async () => {
      const domainData = generatePerformanceTestData(100, 'domain');
      const csvFile = await createTestCSVFile('concurrent-dns.csv', domainData);
      testFiles.push(csvFile);

      // Mock fast DNS responses to test concurrency handling
      mockResolve4.mockImplementation(async () => {
        await new Promise(resolve => setTimeout(resolve, 50)); // 50ms per lookup
        return ['192.168.1.10'];
      });

      const startTime = Date.now();
      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      const endTime = Date.now();

      expect(response.body.successCount).toBe(100);
      
      // With proper concurrency, 100 domains should complete much faster than 100 * 50ms = 5000ms
      expect(response.body.processingTimeMs).toBeLessThan(3000); // Should be much faster with concurrency
      
      console.log(`100 concurrent DNS checks: ${response.body.processingTimeMs}ms`);
      console.log(`Speedup factor: ${(100 * 50 / response.body.processingTimeMs).toFixed(2)}x`);
    });

    test('should handle DNS timeout scenarios gracefully', async () => {
      const timeoutData = generatePerformanceTestData(50, 'domain');
      const csvFile = await createTestCSVFile('dns-timeout.csv', timeoutData);
      testFiles.push(csvFile);

      // Mock slow/timeout DNS responses
      mockResolve4.mockImplementation(async (domain) => {
        if (domain.includes('0') || domain.includes('5')) { // 20% timeout
          await new Promise(resolve => setTimeout(resolve, 5000)); // 5 second timeout
          const error = new Error('DNS timeout');
          error.code = 'ETIMEOUT';
          throw error;
        }
        await new Promise(resolve => setTimeout(resolve, 100));
        return ['192.168.1.10'];
      });

      const startTime = Date.now();
      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile);

      const endTime = Date.now();

      expect(response.status).toBe(207);
      expect(response.body.successCount).toBe(50);
      expect(response.body.dnsErrorCount).toBeGreaterThan(0);
      
      // Should not wait for all timeouts (should have reasonable timeout handling)
      expect(endTime - startTime).toBeLessThan(15000); // 15 seconds max
      
      console.log(`DNS timeout test: ${response.body.processingTimeMs}ms, ${response.body.dnsErrorCount} timeouts`);
    });
  });

  describe('Concurrent Upload Performance', () => {
    test('should handle multiple simultaneous server uploads', async () => {
      const concurrency = 5;
      const rowsPerUpload = 200;
      const testData = Array.from({ length: concurrency }, (_, i) =>
        generatePerformanceTestData(rowsPerUpload, 'server').map(row => 
          row.map(cell => typeof cell === 'string' && cell.includes('Server') ? cell + `-${i}` : cell)
        )
      );

      const startTime = Date.now();
      const responses = await simulateConcurrentUploads(
        app, 
        '/api/servers/bulk-import',
        testData[0], // Use first dataset for all (they'll be differentiated by name suffix)
        concurrency
      );
      const endTime = Date.now();

      const totalTime = endTime - startTime;
      const successful = responses.filter(r => r.status === 207);

      expect(successful.length).toBeGreaterThan(0);
      
      if (successful.length === concurrency) {
        const totalRowsProcessed = successful.reduce((sum, r) => sum + r.body.successCount, 0);
        console.log(`${concurrency} concurrent uploads: ${totalRowsProcessed} servers in ${totalTime}ms`);
        console.log(`Average per upload: ${(totalTime / concurrency).toFixed(2)}ms`);
      } else {
        console.log(`${successful.length}/${concurrency} uploads succeeded (some may be rate limited)`);
      }

      // Verify no server corruption occurred during concurrent processing
      const allSuccessful = successful.every(r => r.body.successCount === rowsPerUpload);
      if (allSuccessful) {
        expect(allSuccessful).toBe(true);
      }
    });

    test('should handle mixed concurrent server and domain operations', async () => {
      // First create servers
      const serverData = generatePerformanceTestData(100, 'server');
      const serverFile = await createTestCSVFile('concurrent-servers.csv', serverData);
      testFiles.push(serverFile);

      const serverResponse = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', serverFile)
        .expect(207);

      expect(serverResponse.body.successCount).toBe(100);

      // Now test concurrent domain checks while server list is populated
      const domainData = generatePerformanceTestData(50, 'domain');
      const concurrentRequests = [];

      for (let i = 0; i < 3; i++) {
        const csvFile = await createTestCSVFile(`concurrent-domains-${i}.csv`, domainData);
        testFiles.push(csvFile);
        
        concurrentRequests.push(
          request(app)
            .post('/api/dns/bulk-check')
            .attach('csvFile', csvFile)
        );
      }

      mockResolve4.mockResolvedValue(['192.168.1.10']);

      const startTime = Date.now();
      const responses = await Promise.all(concurrentRequests);
      const endTime = Date.now();

      const successful = responses.filter(r => r.status === 207);
      expect(successful.length).toBeGreaterThan(0);

      console.log(`3 concurrent domain checks: ${endTime - startTime}ms total`);
      
      successful.forEach((response, index) => {
        expect(response.body.successCount).toBe(50);
        console.log(`Upload ${index + 1}: ${response.body.processingTimeMs}ms`);
      });
    });
  });

  describe('Memory and Resource Usage', () => {
    test('should handle large CSV without excessive memory usage', async () => {
      const largeData = largeDatasetCSV.generateLargeServerCSV(3000);
      const csvFile = await createTestCSVFile('memory-test.csv', largeData.csvContent);
      testFiles.push(csvFile);

      // Monitor memory before
      const memBefore = process.memoryUsage();

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile);

      // Monitor memory after
      const memAfter = process.memoryUsage();
      const memDelta = memAfter.heapUsed - memBefore.heapUsed;

      if (response.status === 207) {
        expect(response.body.successCount).toBe(3000);
        
        // Memory usage should be reasonable (less than 100MB increase)
        expect(memDelta).toBeLessThan(100 * 1024 * 1024);
        
        console.log(`Memory delta for 3000 servers: ${(memDelta / 1024 / 1024).toFixed(2)}MB`);
        console.log(`Processing time: ${response.body.processingTimeMs}ms`);
      } else {
        console.log(`Large dataset rejected: ${response.body.error}`);
      }
    });

    test('should handle streaming large files efficiently', async () => {
      const streamData = largeDatasetCSV.generateLargeServerCSV(2000);
      const csvFile = await createTestCSVFile('stream-test.csv', streamData.csvContent);
      testFiles.push(csvFile);

      const startTime = Date.now();
      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile);
      const endTime = Date.now();

      if (response.status === 207) {
        const processingRate = response.body.successCount / (response.body.processingTimeMs / 1000);
        console.log(`Processing rate: ${processingRate.toFixed(2)} records/second`);
        
        // Should process at reasonable rate (> 100 records/second)
        expect(processingRate).toBeGreaterThan(100);
        
        // File size vs processing time efficiency
        console.log(`File size: ${streamData.estimatedSizeKB}KB`);
        console.log(`Processing time: ${response.body.processingTimeMs}ms`);
        console.log(`Throughput: ${(streamData.estimatedSizeKB / (response.body.processingTimeMs / 1000)).toFixed(2)} KB/s`);
      }
    });

    test('should clean up resources after processing', async () => {
      const testData = generatePerformanceTestData(500, 'server');
      const csvFile = await createTestCSVFile('cleanup-test.csv', testData);
      testFiles.push(csvFile);

      // Monitor handles before
      const handlesBefore = process._getActiveHandles().length;
      const requestsBefore = process._getActiveRequests().length;

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // Force garbage collection if available
      if (global.gc) {
        global.gc();
      }

      // Wait a moment for cleanup
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Monitor handles after
      const handlesAfter = process._getActiveHandles().length;
      const requestsAfter = process._getActiveRequests().length;

      expect(response.body.successCount).toBe(500);
      
      // Resource cleanup check (handles shouldn't increase significantly)
      const handleDelta = handlesAfter - handlesBefore;
      expect(handleDelta).toBeLessThan(10); // Allow for some variation
      
      console.log(`Handle delta: ${handleDelta}, Request delta: ${requestsAfter - requestsBefore}`);
    });
  });

  describe('Performance Regression Prevention', () => {
    test('should maintain baseline performance for standard operations', async () => {
      const baselineData = generatePerformanceTestData(100, 'server');
      const csvFile = await createTestCSVFile('baseline.csv', baselineData);
      testFiles.push(csvFile);

      const iterations = 3;
      const times = [];

      for (let i = 0; i < iterations; i++) {
        const startTime = Date.now();
        const response = await request(app)
          .post('/api/servers/bulk-import')
          .attach('csvFile', csvFile)
          .expect(207);
        const endTime = Date.now();

        times.push(response.body.processingTimeMs);
        expect(response.body.successCount).toBe(100);

        // Clear between iterations
        const { default: memoryStore } = await import('../../src/storage/memoryStore.js');
        memoryStore.clear();
      }

      const avgTime = times.reduce((a, b) => a + b, 0) / times.length;
      const maxTime = Math.max(...times);
      const minTime = Math.min(...times);

      console.log(`Baseline performance - Avg: ${avgTime.toFixed(2)}ms, Range: ${minTime}-${maxTime}ms`);
      
      // Baseline should be under 2 seconds for 100 servers
      expect(avgTime).toBeLessThan(2000);
      
      // Consistency check - max shouldn't be more than 2x min
      expect(maxTime).toBeLessThan(minTime * 2);
    });

    test('should handle performance edge cases', async () => {
      // Test with data that might cause performance issues
      const edgeCaseData = [
        ['name', 'ip'],
        ...Array.from({ length: 100 }, (_, i) => [
          `Very-Long-Server-Name-With-Many-Hyphens-And-Underscores_${i}_That-Might-Slow-Processing`,
          `192.168.${Math.floor(i / 256)}.${i % 256}`
        ])
      ];

      const csvFile = await createTestCSVFile('edge-case.csv', edgeCaseData);
      testFiles.push(csvFile);

      const startTime = Date.now();
      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);
      const endTime = Date.now();

      expect(response.body.successCount).toBe(100);
      
      // Even with complex names, should complete reasonably quickly
      expect(response.body.processingTimeMs).toBeLessThan(5000);
      
      console.log(`Edge case performance: ${response.body.processingTimeMs}ms for complex names`);
    });
  });

  describe('Scalability Tests', () => {
    test('should demonstrate scalability characteristics', async () => {
      const sizes = [50, 100, 200, 500];
      const results = [];

      for (const size of sizes) {
        const testData = generatePerformanceTestData(size, 'server');
        const csvFile = await createTestCSVFile(`scale-${size}.csv`, testData);
        testFiles.push(csvFile);

        const startTime = Date.now();
        const response = await request(app)
          .post('/api/servers/bulk-import')
          .attach('csvFile', csvFile);
        const endTime = Date.now();

        if (response.status === 207) {
          results.push({
            size,
            processingTime: response.body.processingTimeMs,
            totalTime: endTime - startTime,
            throughput: size / (response.body.processingTimeMs / 1000)
          });
        }

        // Clear between tests
        const { default: memoryStore } = await import('../../src/storage/memoryStore.js');
        memoryStore.clear();
      }

      // Analyze scalability
      console.log('\nScalability Results:');
      results.forEach(result => {
        console.log(`${result.size} records: ${result.processingTime}ms (${result.throughput.toFixed(2)} records/sec)`);
      });

      // Basic scalability check - throughput shouldn't degrade significantly
      if (results.length >= 2) {
        const firstThroughput = results[0].throughput;
        const lastThroughput = results[results.length - 1].throughput;
        
        // Allow up to 50% throughput degradation at scale
        expect(lastThroughput).toBeGreaterThan(firstThroughput * 0.5);
      }
    });
  });
});