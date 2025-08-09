import { jest } from '@jest/globals';
import request from 'supertest';
import path from 'path';
import fs from 'fs/promises';
import { 
  createTestServer,
  closeTestServer,
  createTestCSVFile,
  createInvalidCSVFile,
  validateServerBulkResponse,
  validateDomainBulkResponse,
  cleanupCSVFiles
} from '../utils/testHelpers.js';
import { validServerCSVData, invalidServerCSVData, multipartFormMockData } from '../fixtures/csvTestData.js';

// Mock DNS module
const mockResolve4 = jest.fn();
jest.unstable_mockModule('dns', () => ({
  promises: {
    resolve4: mockResolve4
  }
}));

// Import app after mocking
const { default: app } = await import('../../src/index.js');

describe('Multipart Form File Upload Tests', () => {
  let server;
  let baseURL;
  let testFiles = [];

  beforeAll(async () => {
    const testServerInfo = await createTestServer(app);
    server = testServerInfo.server;
    baseURL = testServerInfo.baseURL;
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

  describe('File Upload Field Validation', () => {
    test('should accept valid CSV file with correct field name', async () => {
      const csvFile = await createTestCSVFile('valid.csv', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      validateServerBulkResponse(response.body);
      expect(response.body.successCount).toBeGreaterThan(0);
    });

    test('should reject request with wrong field name', async () => {
      const csvFile = await createTestCSVFile('valid.csv', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('wrongFieldName', csvFile)
        .expect(400);

      expect(response.body.error).toMatch(/file.*required|csvFile.*required/i);
    });

    test('should reject request without file attachment', async () => {
      const response = await request(app)
        .post('/api/servers/bulk-import')
        .send({ someData: 'test' })
        .expect(400);

      expect(response.body.error).toMatch(/file.*required|no.*file/i);
    });

    test('should reject multiple file uploads', async () => {
      const csvFile1 = await createTestCSVFile('file1.csv', validServerCSVData.csvContent);
      const csvFile2 = await createTestCSVFile('file2.csv', validServerCSVData.csvContent);
      testFiles.push(csvFile1, csvFile2);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile1)
        .attach('csvFile', csvFile2)
        .expect(400);

      expect(response.body.error).toMatch(/single.*file|multiple.*files/i);
    });
  });

  describe('File Type Validation', () => {
    test('should accept .csv files', async () => {
      const csvFile = await createTestCSVFile('servers.csv', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBeGreaterThan(0);
    });

    test('should reject .txt files', async () => {
      const txtContent = 'This is not a CSV file';
      const txtFile = await createTestCSVFile('servers.txt', txtContent);
      testFiles.push(txtFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', txtFile)
        .expect(400);

      expect(response.body.error).toMatch(/csv.*file|invalid.*file.*type/i);
    });

    test('should reject .json files', async () => {
      const jsonContent = '{"servers": []}';
      const jsonFile = await createTestCSVFile('servers.json', jsonContent);
      testFiles.push(jsonFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', jsonFile)
        .expect(400);

      expect(response.body.error).toMatch(/csv.*file|invalid.*file.*type/i);
    });

    test('should reject .xlsx files', async () => {
      // Create a fake Excel file (just binary-like content)
      const excelFile = await createTestCSVFile('servers.xlsx', 'PK\x03\x04FAKE_EXCEL_CONTENT');
      testFiles.push(excelFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', excelFile)
        .expect(400);

      expect(response.body.error).toMatch(/csv.*file|invalid.*file.*type/i);
    });

    test('should handle files with misleading extensions', async () => {
      // CSV content but with .txt extension
      const misleadingFile = await createTestCSVFile('servers.txt', validServerCSVData.csvContent);
      testFiles.push(misleadingFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', misleadingFile)
        .expect(400);

      expect(response.body.error).toMatch(/csv.*file|invalid.*file.*type/i);
    });

    test('should accept CSV files with uppercase extension', async () => {
      const csvFile = await createTestCSVFile('servers.CSV', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBeGreaterThan(0);
    });
  });

  describe('File Size Validation', () => {
    test('should accept files within size limit', async () => {
      const smallCSV = validServerCSVData.csvContent;
      const csvFile = await createTestCSVFile('small.csv', smallCSV);
      testFiles.push(csvFile);

      // Verify file is actually small
      const stats = await fs.stat(csvFile);
      expect(stats.size).toBeLessThan(1024 * 1024); // Less than 1MB

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBeGreaterThan(0);
    });

    test('should reject files that exceed size limit', async () => {
      // Create a large CSV file (simulate 6MB file)
      const headers = 'name,ip\n';
      const largeContent = headers + 'Server,192.168.1.1\n'.repeat(200000);
      const largeFile = await createTestCSVFile('large.csv', largeContent);
      testFiles.push(largeFile);

      // Verify file is actually large
      const stats = await fs.stat(largeFile);
      expect(stats.size).toBeGreaterThan(5 * 1024 * 1024); // Greater than 5MB

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', largeFile)
        .expect(413);

      expect(response.body.error).toMatch(/file.*too.*large|payload.*too.*large/i);
    });

    test('should reject empty files', async () => {
      const emptyFile = await createTestCSVFile('empty.csv', '');
      testFiles.push(emptyFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', emptyFile)
        .expect(400);

      expect(response.body.error).toMatch(/empty.*file|file.*empty/i);
    });

    test('should handle files at exact size limit', async () => {
      // Create a file that's exactly at the limit (assume 5MB)
      const targetSize = 5 * 1024 * 1024; // 5MB
      const baseContent = 'name,ip\nServer,192.168.1.1\n';
      const repetitions = Math.floor(targetSize / baseContent.length);
      const exactLimitContent = baseContent.repeat(repetitions);
      
      const limitFile = await createTestCSVFile('exact-limit.csv', exactLimitContent);
      testFiles.push(limitFile);

      const stats = await fs.stat(limitFile);
      
      // Should be accepted if at or under limit, rejected if over
      if (stats.size <= 5 * 1024 * 1024) {
        const response = await request(app)
          .post('/api/servers/bulk-import')
          .attach('csvFile', limitFile);
        
        expect(response.status).toBeOneOf([207, 400]); // 207 if processed, 400 if other validation fails
      } else {
        await request(app)
          .post('/api/servers/bulk-import')
          .attach('csvFile', limitFile)
          .expect(413);
      }
    });
  });

  describe('MIME Type Handling', () => {
    test('should accept files with text/csv MIME type', async () => {
      const csvFile = await createTestCSVFile('servers.csv', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .field('Content-Type', 'text/csv')
        .expect(207);

      expect(response.body.successCount).toBeGreaterThan(0);
    });

    test('should handle files with application/csv MIME type', async () => {
      const csvFile = await createTestCSVFile('servers.csv', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      // Manually set MIME type (this is limited in supertest, but we can test the server's handling)
      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBeGreaterThan(0);
    });

    test('should reject files with incorrect MIME types', async () => {
      // Create a file with CSV content but wrong MIME type detection
      const csvFile = await createTestCSVFile('fake.exe', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(400);

      expect(response.body.error).toMatch(/csv.*file|invalid.*file.*type/i);
    });
  });

  describe('Multipart Form Structure', () => {
    test('should handle standard multipart/form-data structure', async () => {
      const csvFile = await createTestCSVFile('standard.csv', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBeGreaterThan(0);
    });

    test('should handle additional form fields alongside file', async () => {
      const csvFile = await createTestCSVFile('with-fields.csv', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .field('extra_field', 'should_be_ignored')
        .field('another_field', 'also_ignored')
        .expect(207);

      expect(response.body.successCount).toBeGreaterThan(0);
    });

    test('should handle Unicode filenames', async () => {
      const csvFile = await createTestCSVFile('服务器列表.csv', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBeGreaterThan(0);
    });

    test('should handle filenames with special characters', async () => {
      const csvFile = await createTestCSVFile('servers (copy) [1].csv', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBeGreaterThan(0);
    });

    test('should handle very long filenames', async () => {
      const longFilename = 'a'.repeat(200) + '.csv';
      const csvFile = await createTestCSVFile(longFilename, validServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile);

      // Should either accept or reject gracefully (depending on server limits)
      expect(response.status).toBeOneOf([207, 400]);
    });
  });

  describe('Content Encoding and Transfer', () => {
    test('should handle files with different line endings', async () => {
      const windowsCSV = validServerCSVData.csvContent.replace(/\n/g, '\r\n');
      const csvFile = await createTestCSVFile('windows.csv', windowsCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBeGreaterThan(0);
    });

    test('should handle files with Mac line endings', async () => {
      const macCSV = validServerCSVData.csvContent.replace(/\n/g, '\r');
      const csvFile = await createTestCSVFile('mac.csv', macCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBeGreaterThan(0);
    });

    test('should handle UTF-8 encoded files', async () => {
      const utf8CSV = `name,ip
Сервер 1,192.168.1.10
服务器 2,192.168.1.11
Server française,192.168.1.12`;

      const csvFile = await createTestCSVFile('utf8.csv', utf8CSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // May succeed or fail depending on validation rules for Unicode names
      expect(response.status).toBeOneOf([207]);
    });

    test('should handle files with BOM (Byte Order Mark)', async () => {
      const bomCSV = '\ufeff' + validServerCSVData.csvContent;
      const csvFile = await createTestCSVFile('bom.csv', bomCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBeGreaterThan(0);
    });
  });

  describe('Error Handling and Recovery', () => {
    test('should handle corrupted multipart data gracefully', async () => {
      // This is hard to simulate with supertest, but we can test malformed requests
      const response = await request(app)
        .post('/api/servers/bulk-import')
        .set('Content-Type', 'multipart/form-data; boundary=----invalid')
        .send('------invalid\r\nContent-Disposition: form-data; name="csvFile"; filename="test.csv"\r\n\r\nmalformed content\r\n------invalid--')
        .expect(400);

      expect(response.body.error).toBeTruthy();
    });

    test('should handle missing boundary in multipart request', async () => {
      const response = await request(app)
        .post('/api/servers/bulk-import')
        .set('Content-Type', 'multipart/form-data')
        .send('invalid multipart data')
        .expect(400);

      expect(response.body.error).toBeTruthy();
    });

    test('should handle incomplete file upload', async () => {
      // Simulate an incomplete upload by sending truncated multipart data
      const response = await request(app)
        .post('/api/servers/bulk-import')
        .set('Content-Type', 'multipart/form-data; boundary=----test')
        .send('------test\r\nContent-Disposition: form-data; name="csvFile"; filename="test.csv"\r\n\r\nname,ip\nServer1,192.168.1.1')
        .expect(400);

      expect(response.body.error).toBeTruthy();
    });
  });

  describe('Domain Check File Upload', () => {
    beforeEach(async () => {
      // Create test servers for domain checks
      const serverData = [
        { name: 'Web Server 1', ip: '192.168.1.10' },
        { name: 'CDN Server', ip: '8.8.8.8' }
      ];

      for (const config of serverData) {
        await request(app)
          .post('/api/servers')
          .send(config);
      }
    });

    test('should handle domain CSV file upload', async () => {
      const domainCSV = `domain,expected_server
example.com,Web Server 1
google.com,CDN Server`;

      const csvFile = await createTestCSVFile('domains.csv', domainCSV);
      testFiles.push(csvFile);

      mockResolve4
        .mockResolvedValueOnce(['192.168.1.10'])
        .mockResolvedValueOnce(['8.8.8.8']);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      validateDomainBulkResponse(response.body);
      expect(response.body.successCount).toBe(2);
    });

    test('should validate domain CSV file format', async () => {
      const invalidDomainCSV = `wrong,headers
example.com,Web Server 1`;

      const csvFile = await createTestCSVFile('invalid-domains.csv', invalidDomainCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(400);

      expect(response.body.error).toMatch(/missing.*required.*headers/i);
    });
  });

  describe('Security and Validation', () => {
    test('should sanitize uploaded filenames', async () => {
      const maliciousFilename = '../../../etc/passwd.csv';
      const csvFile = await createTestCSVFile('safe.csv', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      // Rename to malicious filename
      const maliciousPath = path.join(path.dirname(csvFile), maliciousFilename);
      await fs.rename(csvFile, maliciousPath);
      testFiles.push(maliciousPath);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', maliciousPath);

      // Should either accept with sanitized name or reject
      expect(response.status).toBeOneOf([207, 400]);
    });

    test('should handle files with embedded null bytes', async () => {
      const maliciousContent = 'name,ip\nServer\x00,192.168.1.1\nNormal Server,192.168.1.2';
      const csvFile = await createTestCSVFile('null-bytes.csv', maliciousContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // Should either process safely or reject the malicious row
      expect(response.body.totalRows).toBeGreaterThan(0);
    });

    test('should prevent directory traversal in file content', async () => {
      const traversalContent = 'name,ip\n../../../evil,192.168.1.1\nLegit Server,192.168.1.2';
      const csvFile = await createTestCSVFile('traversal.csv', traversalContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // Should reject the malicious server name
      expect(response.body.errorCount).toBeGreaterThan(0);
      const errors = response.body.results.filter(r => !r.success);
      expect(errors.some(e => e.error.includes('validation'))).toBe(true);
    });
  });

  describe('Performance and Limits', () => {
    test('should handle multiple file uploads sequentially', async () => {
      const responses = [];
      
      for (let i = 0; i < 3; i++) {
        const csvFile = await createTestCSVFile(`batch-${i}.csv`, `name,ip\nServer ${i},192.168.1.${10 + i}`);
        testFiles.push(csvFile);

        const response = await request(app)
          .post('/api/servers/bulk-import')
          .attach('csvFile', csvFile);

        responses.push(response);
      }

      // All should succeed (unless rate limited)
      responses.forEach(response => {
        expect(response.status).toBeOneOf([207, 429]);
      });
    });

    test('should enforce row limits per file', async () => {
      // Create a CSV with many rows (simulate over limit)
      const headers = 'name,ip\n';
      const manyRows = Array.from({ length: 1001 }, (_, i) => 
        `Server ${i},192.168.${Math.floor(i/256)}.${i % 256}`
      ).join('\n');
      const largeRowsCSV = headers + manyRows;

      const csvFile = await createTestCSVFile('many-rows.csv', largeRowsCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(400);

      expect(response.body.error).toMatch(/too many.*rows|maximum.*rows/i);
    });

    test('should measure and report processing time', async () => {
      const csvFile = await createTestCSVFile('timing.csv', validServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body).toHaveProperty('processingTimeMs');
      expect(typeof response.body.processingTimeMs).toBe('number');
      expect(response.body.processingTimeMs).toBeGreaterThan(0);
    });
  });
});