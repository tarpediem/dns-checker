import { jest } from '@jest/globals';
import request from 'supertest';
import path from 'path';
import fs from 'fs';
import { 
  createTestServer,
  closeTestServer,
  createTestCSVFile,
  createInvalidCSVFile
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

describe('CSV Bulk Import API Integration Tests', () => {
  let server;
  let baseURL;
  let testCSVFiles = [];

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
  });

  describe('POST /api/servers/bulk-import', () => {
    test('should import valid servers from CSV file', async () => {
      const csvData = [
        ['name', 'ip'],
        ['Web Server 1', '192.168.1.10'],
        ['Web Server 2', '192.168.1.11'],
        ['Database Server', '192.168.1.20']
      ];
      
      const csvFile = await createTestCSVFile('valid-servers.csv', csvData);
      testCSVFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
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
              name: 'Web Server 1',
              ip: '192.168.1.10',
              id: expect.any(String)
            })
          }),
          expect.objectContaining({
            row: 3,
            success: true,
            data: expect.objectContaining({
              name: 'Web Server 2',
              ip: '192.168.1.11',
              id: expect.any(String)
            })
          }),
          expect.objectContaining({
            row: 4,
            success: true,
            data: expect.objectContaining({
              name: 'Database Server',
              ip: '192.168.1.20',
              id: expect.any(String)
            })
          })
        ])
      });

      // Verify servers were actually created
      const listResponse = await request(app)
        .get('/api/servers')
        .expect(200);

      expect(listResponse.body).toHaveLength(3);
    });

    test('should handle mixed valid and invalid rows', async () => {
      const csvData = [
        ['name', 'ip'],
        ['Valid Server', '192.168.1.10'],
        ['', '192.168.1.11'], // Missing name
        ['Invalid IP Server', '999.999.999.999'], // Invalid IP
        ['Valid Server 2', '192.168.1.12'],
        ['Valid Server', '192.168.1.13'] // Duplicate name
      ];
      
      const csvFile = await createTestCSVFile('mixed-servers.csv', csvData);
      testCSVFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body).toMatchObject({
        totalRows: 5,
        successCount: 2,
        errorCount: 3
      });

      // Check that valid servers were created
      const results = response.body.results;
      const successfulRows = results.filter(r => r.success);
      const failedRows = results.filter(r => !r.success);

      expect(successfulRows).toHaveLength(2);
      expect(failedRows).toHaveLength(3);

      // Verify error messages
      expect(failedRows[0].error).toMatch(/name.*required/i);
      expect(failedRows[1].error).toMatch(/invalid.*ip/i);
      expect(failedRows[2].error).toMatch(/duplicate.*name/i);
    });

    test('should validate CSV file format', async () => {
      const invalidCSVData = [
        ['wrong_header', 'another_wrong'],
        ['Server 1', '192.168.1.1']
      ];
      
      const csvFile = await createTestCSVFile('invalid-headers.csv', invalidCSVData);
      testCSVFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(400);

      expect(response.body.error).toMatch(/missing.*required.*headers/i);
      expect(response.body.error).toMatch(/name.*ip/i);
    });

    test('should reject empty CSV files', async () => {
      const emptyCSVFile = await createTestCSVFile('empty.csv', []);
      testCSVFiles.push(emptyCSVFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', emptyCSVFile)
        .expect(400);

      expect(response.body.error).toMatch(/empty/i);
    });

    test('should reject non-CSV files', async () => {
      const textFile = path.join(process.cwd(), 'test-file.txt');
      fs.writeFileSync(textFile, 'This is not a CSV file');
      testCSVFiles.push(textFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', textFile)
        .expect(400);

      expect(response.body.error).toMatch(/csv.*file/i);
    });

    test('should enforce file size limits', async () => {
      // Create a large CSV file (over 5MB)
      const largeCSVData = [['name', 'ip']];
      for (let i = 0; i < 200000; i++) {
        largeCSVData.push([`Server ${i}`, `10.${Math.floor(i/65536)}.${Math.floor(i/256)}.${i % 256}`]);
      }
      
      const largeCSVFile = await createTestCSVFile('large.csv', largeCSVData);
      testCSVFiles.push(largeCSVFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', largeCSVFile)
        .expect(413);

      expect(response.body.error).toMatch(/file.*too.*large/i);
    });

    test('should handle concurrent bulk imports', async () => {
      const csvData1 = [
        ['name', 'ip'],
        ['Concurrent Server 1', '192.168.1.100'],
        ['Concurrent Server 2', '192.168.1.101']
      ];
      
      const csvData2 = [
        ['name', 'ip'],
        ['Concurrent Server 3', '192.168.1.102'],
        ['Concurrent Server 4', '192.168.1.103']
      ];

      const csvFile1 = await createTestCSVFile('concurrent1.csv', csvData1);
      const csvFile2 = await createTestCSVFile('concurrent2.csv', csvData2);
      testCSVFiles.push(csvFile1, csvFile2);

      const [response1, response2] = await Promise.all([
        request(app)
          .post('/api/servers/bulk-import')
          .attach('csvFile', csvFile1),
        request(app)
          .post('/api/servers/bulk-import')
          .attach('csvFile', csvFile2)
      ]);

      expect(response1.status).toBe(207);
      expect(response2.status).toBe(207);
      expect(response1.body.successCount).toBe(2);
      expect(response2.body.successCount).toBe(2);

      // Verify all servers were created
      const listResponse = await request(app)
        .get('/api/servers')
        .expect(200);

      expect(listResponse.body).toHaveLength(4);
    });

    test('should handle malicious CSV content', async () => {
      const maliciousCSVData = [
        ['name', 'ip'],
        ['<script>alert("xss")</script>', '192.168.1.1'],
        ['Server"; DROP TABLE servers; --', '192.168.1.2'],
        ['Normal Server', '192.168.1.3']
      ];
      
      const csvFile = await createTestCSVFile('malicious.csv', maliciousCSVData);
      testCSVFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // Malicious entries should be rejected by validation
      const results = response.body.results;
      const maliciousResults = results.slice(0, 2);
      const validResult = results[2];

      maliciousResults.forEach(result => {
        expect(result.success).toBe(false);
        expect(result.error).toMatch(/validation/i);
      });

      expect(validResult.success).toBe(true);
      expect(validResult.data.name).toBe('Normal Server');
    });

    test('should enforce row limits per import', async () => {
      const csvData = [['name', 'ip']];
      // Create CSV with more than max allowed rows (assume 1000 is the limit)
      for (let i = 0; i < 1001; i++) {
        csvData.push([`Server ${i}`, `10.${Math.floor(i/65536)}.${Math.floor(i/256)}.${i % 256}`]);
      }
      
      const csvFile = await createTestCSVFile('too-many-rows.csv', csvData);
      testCSVFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(400);

      expect(response.body.error).toMatch(/too many.*rows|maximum.*rows/i);
    });

    test('should validate IP address ranges and formats', async () => {
      const csvData = [
        ['name', 'ip'],
        ['Valid Private IP', '192.168.1.1'],
        ['Valid Public IP', '8.8.8.8'],
        ['Invalid Range 1', '256.1.1.1'],
        ['Invalid Range 2', '192.168.1.256'],
        ['Invalid Format 1', '192.168.1'],
        ['Invalid Format 2', '192.168.1.1.1'],
        ['Invalid Format 3', 'not.an.ip.address'],
        ['Invalid Format 4', '192.168.-1.1']
      ];
      
      const csvFile = await createTestCSVFile('ip-validation.csv', csvData);
      testCSVFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(2);
      expect(response.body.errorCount).toBe(6);

      const failedRows = response.body.results.filter(r => !r.success);
      failedRows.forEach(row => {
        expect(row.error).toMatch(/invalid.*ip|ip.*address/i);
      });
    });

    test('should handle Unicode and special characters in server names', async () => {
      const csvData = [
        ['name', 'ip'],
        ['Server with émojis 🚀', '192.168.1.1'],
        ['Сервер с кириллицей', '192.168.1.2'],
        ['サーバー', '192.168.1.3'],
        ['Server with "quotes"', '192.168.1.4'],
        ['Server with, comma', '192.168.1.5']
      ];
      
      const csvFile = await createTestCSVFile('unicode.csv', csvData);
      testCSVFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // Should handle Unicode properly or reject with validation errors
      const results = response.body.results;
      results.forEach(result => {
        if (result.success) {
          expect(result.data.name).toBeTruthy();
          expect(result.data.ip).toBeTruthy();
        } else {
          expect(result.error).toMatch(/validation|character/i);
        }
      });
    });

    test('should provide detailed progress information', async () => {
      const csvData = [
        ['name', 'ip'],
        ['Server 1', '192.168.1.1'],
        ['Server 2', '192.168.1.2'],
        ['', '192.168.1.3'], // Invalid
        ['Server 4', '192.168.1.4']
      ];
      
      const csvFile = await createTestCSVFile('progress.csv', csvData);
      testCSVFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body).toHaveProperty('totalRows', 4);
      expect(response.body).toHaveProperty('successCount', 3);
      expect(response.body).toHaveProperty('errorCount', 1);
      expect(response.body).toHaveProperty('processingTimeMs');
      expect(response.body).toHaveProperty('results');
      expect(response.body.results).toHaveLength(4);

      // Verify row numbers are correct
      response.body.results.forEach((result, index) => {
        expect(result.row).toBe(index + 2); // +2 because row 1 is header
      });
    });

    test('should handle missing file upload', async () => {
      const response = await request(app)
        .post('/api/servers/bulk-import')
        .expect(400);

      expect(response.body.error).toMatch(/file.*required|no.*file/i);
    });

    test('should handle multiple file uploads (should reject)', async () => {
      const csvData = [['name', 'ip'], ['Server 1', '192.168.1.1']];
      const csvFile1 = await createTestCSVFile('file1.csv', csvData);
      const csvFile2 = await createTestCSVFile('file2.csv', csvData);
      testCSVFiles.push(csvFile1, csvFile2);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile1)
        .attach('csvFile', csvFile2)
        .expect(400);

      expect(response.body.error).toMatch(/single.*file|multiple.*files/i);
    });
  });

  describe('Rate Limiting for Bulk Import', () => {
    test('should allow bulk import under rate limit', async () => {
      const csvData = [
        ['name', 'ip'],
        ['Rate Test Server', '192.168.1.100']
      ];
      
      const csvFile = await createTestCSVFile('rate-test.csv', csvData);
      testCSVFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(1);
    });

    test('should block bulk import over rate limit', async () => {
      const csvData = [
        ['name', 'ip'],
        ['Rate Test Server', '192.168.1.100']
      ];

      // Create multiple requests rapidly
      const requests = [];
      for (let i = 0; i < 10; i++) {
        const csvFile = await createTestCSVFile(`rate-test-${i}.csv`, [
          ...csvData,
          [`Server ${i}`, `192.168.1.${100 + i}`]
        ]);
        testCSVFiles.push(csvFile);
        
        requests.push(
          request(app)
            .post('/api/servers/bulk-import')
            .attach('csvFile', csvFile)
        );
      }

      const responses = await Promise.all(requests);
      
      // Some should succeed, others should be rate limited
      const successful = responses.filter(r => r.status === 207);
      const rateLimited = responses.filter(r => r.status === 429);

      expect(successful.length).toBeGreaterThan(0);
      expect(rateLimited.length).toBeGreaterThan(0);
      
      rateLimited.forEach(response => {
        expect(response.body.error).toMatch(/rate limit|too many requests/i);
      });
    });
  });
});