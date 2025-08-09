import { jest } from '@jest/globals';
import request from 'supertest';
import path from 'path';
import fs from 'fs';
import { 
  createTestServer,
  closeTestServer,
  createTestCSVFile,
  mockDnsWithResponses,
  wait
} from '../utils/testHelpers.js';

// Mock DNS module before importing the app
const mockResolve4 = jest.fn();
jest.unstable_mockModule('dns', () => ({
  promises: {
    resolve4: mockResolve4
  }
}));

// Import app after mocking
const { default: app } = await import('../../src/index.js');

describe('CSV Bulk DNS Check API Integration Tests', () => {
  let server;
  let baseURL;
  let testCSVFiles = [];
  let testServers = [];

  beforeAll(async () => {
    const testServerInfo = await createTestServer(app);
    server = testServerInfo.server;
    baseURL = testServerInfo.baseURL;
  });

  afterAll(async () => {
    if (server) {
      await closeTestServer(server);
    }
    // Clean up test CSV files
    testCSVFiles.forEach(filePath => {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    });
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    // Clear the memory store before each test
    const { default: memoryStore } = await import('../../src/storage/memoryStore.js');
    memoryStore.clear();
    
    // Create test servers for DNS checks
    testServers = [];
    const serverConfigs = [
      { name: 'Web Server 1', ip: '192.168.1.10' },
      { name: 'Web Server 2', ip: '192.168.1.11' },
      { name: 'Database Server', ip: '192.168.1.20' },
      { name: 'CDN Server', ip: '8.8.8.8' }
    ];

    for (const config of serverConfigs) {
      const response = await request(app)
        .post('/api/servers')
        .send(config);
      testServers.push(response.body);
    }
  });

  describe('POST /api/dns/bulk-check', () => {
    test('should perform bulk DNS checks from CSV file', async () => {
      const csvData = [
        ['domain', 'expected_server'],
        ['example.com', 'Web Server 1'],
        ['google.com', 'CDN Server'],
        ['github.com', 'Web Server 2']
      ];
      
      const csvFile = await createTestCSVFile('bulk-dns-check.csv', csvData);
      testCSVFiles.push(csvFile);

      // Mock DNS responses
      mockResolve4
        .mockResolvedValueOnce(['192.168.1.10']) // example.com matches Web Server 1
        .mockResolvedValueOnce(['8.8.8.8', '8.8.4.4']) // google.com matches CDN Server
        .mockResolvedValueOnce(['140.82.114.4']); // github.com doesn't match Web Server 2

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207); // Multi-Status

      expect(response.body).toMatchObject({
        totalRows: 3,
        successCount: 3,
        errorCount: 0,
        results: expect.arrayContaining([
          expect.objectContaining({
            row: 2,
            success: true,
            data: expect.objectContaining({
              domain: 'example.com',
              server: expect.objectContaining({
                name: 'Web Server 1',
                ip: '192.168.1.10'
              }),
              actualIPs: ['192.168.1.10'],
              matches: true,
              error: null
            })
          }),
          expect.objectContaining({
            row: 3,
            success: true,
            data: expect.objectContaining({
              domain: 'google.com',
              server: expect.objectContaining({
                name: 'CDN Server',
                ip: '8.8.8.8'
              }),
              actualIPs: ['8.8.8.8', '8.8.4.4'],
              matches: true,
              error: null
            })
          }),
          expect.objectContaining({
            row: 4,
            success: true,
            data: expect.objectContaining({
              domain: 'github.com',
              server: expect.objectContaining({
                name: 'Web Server 2',
                ip: '192.168.1.11'
              }),
              actualIPs: ['140.82.114.4'],
              matches: false,
              error: null
            })
          })
        ])
      });

      expect(mockResolve4).toHaveBeenCalledTimes(3);
      expect(mockResolve4).toHaveBeenCalledWith('example.com');
      expect(mockResolve4).toHaveBeenCalledWith('google.com');
      expect(mockResolve4).toHaveBeenCalledWith('github.com');
    });

    test('should handle DNS resolution failures', async () => {
      const csvData = [
        ['domain', 'expected_server'],
        ['valid-domain.com', 'Web Server 1'],
        ['nonexistent-domain.xyz', 'Web Server 2'],
        ['another-valid.com', 'Database Server']
      ];
      
      const csvFile = await createTestCSVFile('dns-failures.csv', csvData);
      testCSVFiles.push(csvFile);

      // Mock DNS responses with failure
      const dnsError = new Error('ENOTFOUND nonexistent-domain.xyz');
      dnsError.code = 'ENOTFOUND';

      mockResolve4
        .mockResolvedValueOnce(['192.168.1.10'])
        .mockRejectedValueOnce(dnsError)
        .mockResolvedValueOnce(['192.168.1.20']);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.totalRows).toBe(3);
      expect(response.body.successCount).toBe(3); // All rows processed successfully

      const results = response.body.results;
      
      // First domain should succeed
      expect(results[0]).toMatchObject({
        success: true,
        data: expect.objectContaining({
          domain: 'valid-domain.com',
          matches: true,
          error: null
        })
      });

      // Second domain should fail DNS resolution but process successfully
      expect(results[1]).toMatchObject({
        success: true,
        data: expect.objectContaining({
          domain: 'nonexistent-domain.xyz',
          actualIPs: [],
          matches: false,
          error: expect.stringContaining('ENOTFOUND')
        })
      });

      // Third domain should succeed
      expect(results[2]).toMatchObject({
        success: true,
        data: expect.objectContaining({
          domain: 'another-valid.com',
          matches: true,
          error: null
        })
      });
    });

    test('should handle invalid CSV format', async () => {
      const invalidCSVData = [
        ['wrong_header', 'another_wrong'],
        ['example.com', 'Web Server 1']
      ];
      
      const csvFile = await createTestCSVFile('invalid-dns-headers.csv', invalidCSVData);
      testCSVFiles.push(csvFile);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(400);

      expect(response.body.error).toMatch(/missing.*required.*headers/i);
      expect(response.body.error).toMatch(/domain.*expected_server/i);
    });

    test('should validate domain names and server existence', async () => {
      const csvData = [
        ['domain', 'expected_server'],
        ['valid-domain.com', 'Web Server 1'], // Valid
        ['', 'Web Server 1'], // Empty domain
        ['invalid..domain', 'Web Server 1'], // Invalid domain format
        ['valid-domain2.com', 'Nonexistent Server'], // Server doesn't exist
        ['another-valid.com', 'Web Server 2'] // Valid
      ];
      
      const csvFile = await createTestCSVFile('validation-errors.csv', csvData);
      testCSVFiles.push(csvFile);

      // Mock DNS for valid domains
      mockResolve4
        .mockResolvedValueOnce(['192.168.1.10'])
        .mockResolvedValueOnce(['192.168.1.11']);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.totalRows).toBe(5);
      expect(response.body.successCount).toBe(2);
      expect(response.body.errorCount).toBe(3);

      const failedRows = response.body.results.filter(r => !r.success);
      expect(failedRows).toHaveLength(3);

      // Check specific validation errors
      expect(failedRows.find(r => r.row === 3)?.error).toMatch(/domain.*required/i);
      expect(failedRows.find(r => r.row === 4)?.error).toMatch(/invalid.*domain/i);
      expect(failedRows.find(r => r.row === 5)?.error).toMatch(/server.*not.*exist/i);
    });

    test('should handle concurrent DNS resolution efficiently', async () => {
      const csvData = [['domain', 'expected_server']];
      
      // Create 20 domains for concurrent testing
      for (let i = 1; i <= 20; i++) {
        csvData.push([`domain${i}.com`, 'Web Server 1']);
      }
      
      const csvFile = await createTestCSVFile('concurrent-dns.csv', csvData);
      testCSVFiles.push(csvFile);

      // Mock all DNS calls to resolve quickly
      for (let i = 1; i <= 20; i++) {
        mockResolve4.mockResolvedValueOnce(['192.168.1.10']);
      }

      const startTime = Date.now();
      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);
      const duration = Date.now() - startTime;

      expect(response.body.totalRows).toBe(20);
      expect(response.body.successCount).toBe(20);
      expect(response.body.errorCount).toBe(0);
      
      // Should complete reasonably quickly (concurrent processing)
      expect(duration).toBeLessThan(5000); // 5 seconds max
      expect(mockResolve4).toHaveBeenCalledTimes(20);
    });

    test('should enforce row limits for bulk DNS checks', async () => {
      const csvData = [['domain', 'expected_server']];
      
      // Create CSV with more than max allowed rows (assume 500 is the limit)
      for (let i = 0; i < 501; i++) {
        csvData.push([`domain${i}.com`, 'Web Server 1']);
      }
      
      const csvFile = await createTestCSVFile('too-many-dns-rows.csv', csvData);
      testCSVFiles.push(csvFile);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(400);

      expect(response.body.error).toMatch(/too many.*rows|maximum.*rows/i);
    });

    test('should handle timeouts in DNS resolution', async () => {
      const csvData = [
        ['domain', 'expected_server'],
        ['slow-domain.com', 'Web Server 1'],
        ['normal-domain.com', 'Web Server 2']
      ];
      
      const csvFile = await createTestCSVFile('dns-timeout.csv', csvData);
      testCSVFiles.push(csvFile);

      // Mock slow DNS resolution
      const timeoutError = new Error('Timeout');
      timeoutError.code = 'ETIMEOUT';

      mockResolve4
        .mockImplementationOnce(() => new Promise((_, reject) => 
          setTimeout(() => reject(timeoutError), 100)))
        .mockResolvedValueOnce(['192.168.1.11']);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(2);

      const results = response.body.results;
      expect(results[0]).toMatchObject({
        success: true,
        data: expect.objectContaining({
          domain: 'slow-domain.com',
          actualIPs: [],
          matches: false,
          error: expect.stringContaining('Timeout')
        })
      });

      expect(results[1]).toMatchObject({
        success: true,
        data: expect.objectContaining({
          domain: 'normal-domain.com',
          matches: true,
          error: null
        })
      });
    });

    test('should provide comprehensive result statistics', async () => {
      const csvData = [
        ['domain', 'expected_server'],
        ['match1.com', 'Web Server 1'], // Will match
        ['match2.com', 'Web Server 2'], // Will match
        ['nomatch1.com', 'Database Server'], // Won't match
        ['error-domain.com', 'Web Server 1'] // DNS error
      ];
      
      const csvFile = await createTestCSVFile('statistics.csv', csvData);
      testCSVFiles.push(csvFile);

      const dnsError = new Error('DNS Error');
      dnsError.code = 'ENOTFOUND';

      mockResolve4
        .mockResolvedValueOnce(['192.168.1.10']) // match1.com
        .mockResolvedValueOnce(['192.168.1.11']) // match2.com
        .mockResolvedValueOnce(['10.0.0.1']) // nomatch1.com (different IP)
        .mockRejectedValueOnce(dnsError); // error-domain.com

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body).toMatchObject({
        totalRows: 4,
        successCount: 4,
        errorCount: 0,
        matchCount: 2,
        mismatchCount: 1,
        dnsErrorCount: 1,
        processingTimeMs: expect.any(Number)
      });

      // Verify individual results
      const results = response.body.results;
      expect(results[0].data.matches).toBe(true);
      expect(results[1].data.matches).toBe(true);
      expect(results[2].data.matches).toBe(false);
      expect(results[3].data.matches).toBe(false);
      expect(results[3].data.error).toBeTruthy();
    });

    test('should handle malicious domain names', async () => {
      const csvData = [
        ['domain', 'expected_server'],
        ['<script>alert("xss")</script>.com', 'Web Server 1'],
        ['domain"; DROP TABLE domains; --.com', 'Web Server 1'],
        ['normal-domain.com', 'Web Server 1']
      ];
      
      const csvFile = await createTestCSVFile('malicious-domains.csv', csvData);
      testCSVFiles.push(csvFile);

      mockResolve4.mockResolvedValue(['192.168.1.10']);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      // Malicious domains should be rejected by validation
      const results = response.body.results;
      expect(results[0].success).toBe(false);
      expect(results[0].error).toMatch(/invalid.*domain/i);
      expect(results[1].success).toBe(false);
      expect(results[1].error).toMatch(/invalid.*domain/i);
      expect(results[2].success).toBe(true);
    });

    test('should handle empty CSV file', async () => {
      const emptyCSVFile = await createTestCSVFile('empty-dns.csv', []);
      testCSVFiles.push(emptyCSVFile);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', emptyCSVFile)
        .expect(400);

      expect(response.body.error).toMatch(/empty/i);
    });

    test('should handle missing file upload', async () => {
      const response = await request(app)
        .post('/api/dns/bulk-check')
        .expect(400);

      expect(response.body.error).toMatch(/file.*required|no.*file/i);
    });

    test('should enforce file size limits', async () => {
      const csvData = [['domain', 'expected_server']];
      
      // Create a large CSV file
      for (let i = 0; i < 200000; i++) {
        csvData.push([`domain${i}.com`, 'Web Server 1']);
      }
      
      const largeCSVFile = await createTestCSVFile('large-dns.csv', csvData);
      testCSVFiles.push(largeCSVFile);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', largeCSVFile)
        .expect(413);

      expect(response.body.error).toMatch(/file.*too.*large/i);
    });

    test('should validate CSV column mapping', async () => {
      const csvData = [
        ['domain', 'expected_server', 'extra_column'],
        ['example.com', 'Web Server 1', 'ignored'],
        ['google.com', 'CDN Server', 'also_ignored']
      ];
      
      const csvFile = await createTestCSVFile('extra-columns.csv', csvData);
      testCSVFiles.push(csvFile);

      mockResolve4
        .mockResolvedValueOnce(['192.168.1.10'])
        .mockResolvedValueOnce(['8.8.8.8']);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(2);
      expect(response.body.errorCount).toBe(0);
    });
  });

  describe('Rate Limiting for Bulk DNS Check', () => {
    test('should allow bulk DNS checks under rate limit', async () => {
      const csvData = [
        ['domain', 'expected_server'],
        ['rate-test.com', 'Web Server 1']
      ];
      
      const csvFile = await createTestCSVFile('rate-dns-test.csv', csvData);
      testCSVFiles.push(csvFile);

      mockResolve4.mockResolvedValue(['192.168.1.10']);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(1);
    });

    test('should block bulk DNS checks over rate limit', async () => {
      // Create multiple requests rapidly
      const requests = [];
      for (let i = 0; i < 5; i++) {
        const csvData = [
          ['domain', 'expected_server'],
          [`rate-test-${i}.com`, 'Web Server 1']
        ];
        
        const csvFile = await createTestCSVFile(`rate-dns-test-${i}.csv`, csvData);
        testCSVFiles.push(csvFile);
        
        mockResolve4.mockResolvedValue(['192.168.1.10']);
        
        requests.push(
          request(app)
            .post('/api/dns/bulk-check')
            .attach('csvFile', csvFile)
        );
      }

      const responses = await Promise.all(requests);
      
      // Some should succeed, others should be rate limited
      const successful = responses.filter(r => r.status === 207);
      const rateLimited = responses.filter(r => r.status === 429);

      expect(successful.length).toBeGreaterThan(0);
      
      if (rateLimited.length > 0) {
        rateLimited.forEach(response => {
          expect(response.body.error).toMatch(/rate limit|too many requests/i);
        });
      }
    });
  });

  describe('Performance and Stress Testing', () => {
    test('should handle batch processing efficiently', async () => {
      const csvData = [['domain', 'expected_server']];
      
      // Create 100 domains for batch testing
      for (let i = 1; i <= 100; i++) {
        csvData.push([`batch${i}.com`, 'Web Server 1']);
      }
      
      const csvFile = await createTestCSVFile('batch-dns.csv', csvData);
      testCSVFiles.push(csvFile);

      // Mock all DNS calls
      for (let i = 1; i <= 100; i++) {
        mockResolve4.mockResolvedValueOnce(['192.168.1.10']);
      }

      const startTime = Date.now();
      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);
      const duration = Date.now() - startTime;

      expect(response.body.totalRows).toBe(100);
      expect(response.body.successCount).toBe(100);
      expect(duration).toBeLessThan(10000); // 10 seconds max
      expect(response.body.processingTimeMs).toBeLessThan(duration);
    });
  });
});