import { jest } from '@jest/globals';
import request from 'supertest';
import { 
  createTestServer,
  closeTestServer,
  createTestCSVFile,
  createInvalidCSVFile,
  validateServerBulkResponse,
  validateDomainBulkResponse,
  expectValidationError,
  cleanupCSVFiles
} from '../utils/testHelpers.js';
import { 
  invalidServerCSVData,
  invalidDomainCSVData,
  edgeCaseCSVData,
  dnsResolutionMockData
} from '../fixtures/csvTestData.js';

// Mock DNS module
const mockResolve4 = jest.fn();
jest.unstable_mockModule('dns', () => ({
  promises: {
    resolve4: mockResolve4
  }
}));

// Import app after mocking
const { default: app } = await import('../../src/index.js');

describe('CSV Validation Error Scenarios', () => {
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

  describe('CSV Format Errors', () => {
    test('should handle completely empty CSV files', async () => {
      const emptyFile = await createTestCSVFile('empty.csv', edgeCaseCSVData.emptyFile.csvContent);
      testFiles.push(emptyFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', emptyFile)
        .expect(400);

      expect(response.body.error).toBe(edgeCaseCSVData.emptyFile.expectedError);
    });

    test('should handle CSV with only headers', async () => {
      const headersOnlyFile = await createTestCSVFile('headers-only.csv', edgeCaseCSVData.onlyHeaders.csvContent);
      testFiles.push(headersOnlyFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', headersOnlyFile)
        .expect(207);

      expect(response.body.totalRows).toBe(0);
      expect(response.body.successCount).toBe(0);
      expect(response.body.errorCount).toBe(0);
      expect(response.body.results).toEqual([]);
    });

    test('should handle malformed CSV with unclosed quotes', async () => {
      const malformedFile = await createInvalidCSVFile('malformed.csv', 'malformed');
      testFiles.push(malformedFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', malformedFile)
        .expect(207); // Should still process what it can

      // Should have some parsing errors
      expect(response.body.errorCount).toBeGreaterThan(0);
    });

    test('should handle CSV with inconsistent column counts', async () => {
      const inconsistentFile = await createTestCSVFile(
        'inconsistent.csv', 
        edgeCaseCSVData.csvWithInconsistentColumns.csvContent
      );
      testFiles.push(inconsistentFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', inconsistentFile)
        .expect(207);

      expectValidationError(response, edgeCaseCSVData.csvWithInconsistentColumns.expectedErrors);
      expect(response.body.successCount).toBe(edgeCaseCSVData.csvWithInconsistentColumns.expectedSuccessfulRows);
    });

    test('should handle CSV with missing required headers', async () => {
      const missingHeadersCSV = `server_name,server_ip
Web Server,192.168.1.1
Database,192.168.1.2`;

      const csvFile = await createTestCSVFile('missing-headers.csv', missingHeadersCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(400);

      expect(response.body.error).toMatch(/missing.*required.*headers/i);
      expect(response.body.error).toMatch(/name.*ip/i);
    });

    test('should handle CSV with wrong header case', async () => {
      const wrongCaseCSV = `NAME,IP
Web Server,192.168.1.1
Database,192.168.1.2`;

      const csvFile = await createTestCSVFile('wrong-case.csv', wrongCaseCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207); // Should work with case-insensitive headers

      expect(response.body.successCount).toBe(2);
      expect(response.body.errorCount).toBe(0);
    });

    test('should handle CSV with extra whitespace in headers', async () => {
      const whitespaceCSV = ` name , ip 
Web Server,192.168.1.1
Database,192.168.1.2`;

      const csvFile = await createTestCSVFile('whitespace-headers.csv', whitespaceCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(2);
      expect(response.body.errorCount).toBe(0);
    });
  });

  describe('Server Validation Errors', () => {
    test('should validate all server validation rules', async () => {
      const csvFile = await createTestCSVFile('invalid-servers.csv', invalidServerCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // Should have multiple validation errors
      expect(response.body.errorCount).toBeGreaterThan(0);
      expect(response.body.successCount).toBeGreaterThan(0);

      const errors = response.body.results.filter(r => !r.success).map(r => r.error);
      
      // Check for specific validation errors
      expect(errors.some(e => e.includes('name is required'))).toBe(true);
      expect(errors.some(e => e.includes('Invalid IP address'))).toBe(true);
      expect(errors.some(e => e.includes('Duplicate'))).toBe(true);
    });

    test('should handle empty server names', async () => {
      const emptyNameCSV = `name,ip
,192.168.1.1
"",192.168.1.2
   ,192.168.1.3`;

      const csvFile = await createTestCSVFile('empty-names.csv', emptyNameCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.errorCount).toBe(3);
      response.body.results.forEach(result => {
        expect(result.success).toBe(false);
        expect(result.error).toMatch(/name.*required/i);
      });
    });

    test('should handle invalid IP addresses', async () => {
      const invalidIPCSV = `name,ip
Server 1,999.999.999.999
Server 2,256.1.1.1
Server 3,192.168.1
Server 4,192.168.1.1.1
Server 5,not-an-ip
Server 6,192.168.-1.1
Server 7,192.168.1.256`;

      const csvFile = await createTestCSVFile('invalid-ips.csv', invalidIPCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.errorCount).toBe(7);
      expect(response.body.successCount).toBe(0);

      const errors = response.body.results.map(r => r.error);
      expect(errors.some(e => e.includes('999'))).toBe(true);
      expect(errors.some(e => e.includes('256'))).toBe(true);
      expect(errors.some(e => e.includes('format'))).toBe(true);
      expect(errors.some(e => e.includes('not-an-ip'))).toBe(true);
      expect(errors.some(e => e.includes('-1'))).toBe(true);
    });

    test('should handle duplicate server names (case insensitive)', async () => {
      const duplicateNamesCSV = `name,ip
Web Server,192.168.1.1
WEB SERVER,192.168.1.2
web server,192.168.1.3
Web-Server,192.168.1.4`;

      const csvFile = await createTestCSVFile('duplicate-names.csv', duplicateNamesCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(2); // First and last should succeed
      expect(response.body.errorCount).toBe(2);

      const errors = response.body.results.filter(r => !r.success).map(r => r.error);
      expect(errors.every(e => e.includes('Duplicate'))).toBe(true);
    });

    test('should handle duplicate IP addresses', async () => {
      const duplicateIPCSV = `name,ip
Server 1,192.168.1.1
Server 2,192.168.1.2
Server 3,192.168.1.1
Server 4,192.168.1.3
Server 5,192.168.1.2`;

      const csvFile = await createTestCSVFile('duplicate-ips.csv', duplicateIPCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(3); // First occurrence of each IP
      expect(response.body.errorCount).toBe(2);

      const errors = response.body.results.filter(r => !r.success).map(r => r.error);
      expect(errors.every(e => e.includes('Duplicate IP'))).toBe(true);
    });

    test('should handle very long server names', async () => {
      const longName = 'A'.repeat(256);
      const longNameCSV = `name,ip
${longName},192.168.1.1
Normal Server,192.168.1.2`;

      const csvFile = await createTestCSVFile('long-names.csv', longNameCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // Long name should be rejected, normal name accepted
      expect(response.body.successCount).toBe(1);
      expect(response.body.errorCount).toBe(1);

      const failedResult = response.body.results.find(r => !r.success);
      expect(failedResult.error).toMatch(/name.*too.*long|name.*length/i);
    });

    test('should handle server names with special characters', async () => {
      const specialCharsCSV = `name,ip
Server<script>,192.168.1.1
Server&nbsp;,192.168.1.2
Server"quotes",192.168.1.3
Server'apostrophe,192.168.1.4
Server\ttab,192.168.1.5
Server\nnewline,192.168.1.6
Normal-Server_123,192.168.1.7`;

      const csvFile = await createTestCSVFile('special-chars.csv', specialCharsCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // Should reject names with dangerous characters, accept safe ones
      expect(response.body.successCount).toBeGreaterThan(0);
      expect(response.body.errorCount).toBeGreaterThan(0);

      const errors = response.body.results.filter(r => !r.success).map(r => r.error);
      expect(errors.some(e => e.includes('invalid characters') || e.includes('validation'))).toBe(true);
    });
  });

  describe('Domain Validation Errors', () => {
    beforeEach(async () => {
      // Create some test servers for domain validation
      const servers = [
        { name: 'Web Server 1', ip: '192.168.1.10' },
        { name: 'Web Server 2', ip: '192.168.1.11' }
      ];

      for (const server of servers) {
        await request(app)
          .post('/api/servers')
          .send(server);
      }
    });

    test('should validate all domain validation rules', async () => {
      const csvFile = await createTestCSVFile('invalid-domains.csv', invalidDomainCSVData.csvContent);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expectValidationError(response, invalidDomainCSVData.expectedErrors);
    });

    test('should handle invalid domain formats', async () => {
      const invalidDomainsCSV = `domain,expected_server
invalid..domain.com,Web Server 1
.invalid.com,Web Server 1
invalid.com.,Web Server 1
domain with spaces.com,Web Server 1
short.c,Web Server 1
toolong${'a'.repeat(250)}.com,Web Server 1
-invalid.com,Web Server 1
invalid-.com,Web Server 1`;

      const csvFile = await createTestCSVFile('invalid-domain-formats.csv', invalidDomainsCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.errorCount).toBe(8);
      expect(response.body.successCount).toBe(0);

      const errors = response.body.results.map(r => r.error);
      expect(errors.every(e => e.includes('Invalid domain format'))).toBe(true);
    });

    test('should handle nonexistent servers in domain CSV', async () => {
      const nonexistentServerCSV = `domain,expected_server
example.com,Nonexistent Server 1
google.com,Another Fake Server
github.com,Web Server 1`;

      const csvFile = await createTestCSVFile('nonexistent-servers.csv', nonexistentServerCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(1); // Only github.com should succeed
      expect(response.body.errorCount).toBe(2);

      const errors = response.body.results.filter(r => !r.success).map(r => r.error);
      expect(errors.every(e => e.includes('does not exist'))).toBe(true);
      expect(errors.some(e => e.includes('Web Server 1, Web Server 2'))).toBe(true); // Available servers list
    });

    test('should handle empty domains and servers', async () => {
      const emptyFieldsCSV = `domain,expected_server
,Web Server 1
example.com,
,
" ",Web Server 1
example2.com,"  "`;

      const csvFile = await createTestCSVFile('empty-fields.csv', emptyFieldsCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.errorCount).toBe(5);
      expect(response.body.successCount).toBe(0);

      const errors = response.body.results.map(r => r.error);
      expect(errors.some(e => e.includes('Domain is required'))).toBe(true);
      expect(errors.some(e => e.includes('Expected server is required'))).toBe(true);
    });

    test('should handle duplicate domains (case insensitive)', async () => {
      const duplicateDomainsCSV = `domain,expected_server
example.com,Web Server 1
EXAMPLE.COM,Web Server 1
Example.Com,Web Server 2
another.com,Web Server 1
example.com,Web Server 2`;

      const csvFile = await createTestCSVFile('duplicate-domains.csv', duplicateDomainsCSV);
      testFiles.push(csvFile);

      mockResolve4.mockResolvedValue(['192.168.1.10']);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(2); // First example.com and another.com
      expect(response.body.errorCount).toBe(3);

      const errors = response.body.results.filter(r => !r.success).map(r => r.error);
      expect(errors.every(e => e.includes('Duplicate domain'))).toBe(true);
    });

    test('should handle international domain names', async () => {
      const internationalCSV = `domain,expected_server
xn--nxasmq6b.xn--j6w193g,Web Server 1
münchen.example.com,Web Server 1
测试.com,Web Server 1
тест.рф,Web Server 1`;

      const csvFile = await createTestCSVFile('international-domains.csv', internationalCSV);
      testFiles.push(csvFile);

      mockResolve4.mockResolvedValue(['192.168.1.10']);

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      // International domains may be accepted or rejected depending on validation rules
      expect(response.body.totalRows).toBe(4);
    });
  });

  describe('DNS Resolution Error Scenarios', () => {
    beforeEach(async () => {
      // Create test server
      await request(app)
        .post('/api/servers')
        .send({ name: 'Test Server', ip: '192.168.1.10' });
    });

    test('should handle DNS ENOTFOUND errors', async () => {
      const domainCSV = `domain,expected_server
nonexistent-domain-12345.com,Test Server
another-nonexistent.xyz,Test Server`;

      const csvFile = await createTestCSVFile('dns-notfound.csv', domainCSV);
      testFiles.push(csvFile);

      mockResolve4.mockImplementation((domain) => {
        const error = new Error(`ENOTFOUND ${domain}`);
        error.code = 'ENOTFOUND';
        return Promise.reject(error);
      });

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(2); // Processing succeeded
      expect(response.body.errorCount).toBe(0); // No validation errors
      expect(response.body.dnsErrorCount).toBe(2); // DNS resolution failed

      response.body.results.forEach(result => {
        expect(result.success).toBe(true);
        expect(result.data.actualIPs).toEqual([]);
        expect(result.data.matches).toBe(false);
        expect(result.data.error).toContain('ENOTFOUND');
      });
    });

    test('should handle DNS timeout errors', async () => {
      const domainCSV = `domain,expected_server
timeout-domain.com,Test Server`;

      const csvFile = await createTestCSVFile('dns-timeout.csv', domainCSV);
      testFiles.push(csvFile);

      mockResolve4.mockImplementation(() => {
        const error = new Error('DNS lookup timeout');
        error.code = 'ETIMEOUT';
        return Promise.reject(error);
      });

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.results[0].data.error).toContain('timeout');
    });

    test('should handle mixed DNS success and failure', async () => {
      const mixedCSV = `domain,expected_server
working-domain.com,Test Server
failing-domain.com,Test Server
another-working.com,Test Server`;

      const csvFile = await createTestCSVFile('mixed-dns.csv', mixedCSV);
      testFiles.push(csvFile);

      mockResolve4.mockImplementation((domain) => {
        if (domain.includes('failing')) {
          const error = new Error('DNS resolution failed');
          error.code = 'ENOTFOUND';
          return Promise.reject(error);
        }
        return Promise.resolve(['192.168.1.10']);
      });

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(3);
      expect(response.body.matchCount).toBe(2);
      expect(response.body.mismatchCount).toBe(0);
      expect(response.body.dnsErrorCount).toBe(1);

      const failedResult = response.body.results.find(r => r.data.error);
      expect(failedResult.data.error).toContain('DNS resolution failed');
    });

    test('should handle concurrent DNS resolution errors', async () => {
      const concurrentCSV = `domain,expected_server
${Array.from({ length: 10 }, (_, i) => `domain${i}.com,Test Server`).join('\n')}`;

      const csvFile = await createTestCSVFile('concurrent-dns.csv', concurrentCSV);
      testFiles.push(csvFile);

      // Mock alternating success/failure
      mockResolve4.mockImplementation((domain) => {
        const index = parseInt(domain.match(/domain(\d+)/)?.[1] || '0');
        if (index % 2 === 0) {
          return Promise.resolve(['192.168.1.10']);
        } else {
          const error = new Error(`ENOTFOUND ${domain}`);
          error.code = 'ENOTFOUND';
          return Promise.reject(error);
        }
      });

      const response = await request(app)
        .post('/api/dns/bulk-check')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(10);
      expect(response.body.matchCount).toBe(5);
      expect(response.body.dnsErrorCount).toBe(5);
    });
  });

  describe('Unicode and Character Encoding Errors', () => {
    test('should handle Unicode characters in server names', async () => {
      const unicodeCSV = edgeCaseCSVData.unicodeData.csvContent;
      const csvFile = await createTestCSVFile('unicode.csv', unicodeCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // May succeed or fail depending on validation rules
      expect(response.body.totalRows).toBe(edgeCaseCSVData.unicodeData.expectedRows);
    });

    test('should handle CSV with BOM (Byte Order Mark)', async () => {
      const bomCSV = '\ufeff' + `name,ip
Server 1,192.168.1.1
Server 2,192.168.1.2`;

      const csvFile = await createTestCSVFile('bom.csv', bomCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.successCount).toBe(2);
      expect(response.body.errorCount).toBe(0);
    });

    test('should handle different line endings', async () => {
      const windowsCSV = `name,ip\r\nServer 1,192.168.1.1\r\nServer 2,192.168.1.2`;
      const macCSV = `name,ip\rServer 1,192.168.1.1\rServer 2,192.168.1.2`;

      const windowsFile = await createTestCSVFile('windows.csv', windowsCSV);
      const macFile = await createTestCSVFile('mac.csv', macCSV);
      testFiles.push(windowsFile, macFile);

      const windowsResponse = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', windowsFile)
        .expect(207);

      const macResponse = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', macFile)
        .expect(207);

      expect(windowsResponse.body.successCount).toBe(2);
      expect(macResponse.body.successCount).toBe(2);
    });
  });

  describe('CSV Parsing Edge Cases', () => {
    test('should handle CSV with quotes and commas', async () => {
      const quotesCSV = edgeCaseCSVData.csvWithQuotes.csvContent;
      const csvFile = await createTestCSVFile('quotes.csv', quotesCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.totalRows).toBe(edgeCaseCSVData.csvWithQuotes.expectedRows);

      // Verify that quoted content is properly parsed
      const successfulResults = response.body.results.filter(r => r.success);
      const names = successfulResults.map(r => r.data.name);
      
      // Should properly handle commas and quotes in names
      expect(names).toContain('Server, Production');
      expect(names).toContain('Server "Test"');
    });

    test('should handle CSV with empty lines', async () => {
      const emptyLinesCSV = edgeCaseCSVData.csvWithEmptyLines.csvContent;
      const csvFile = await createTestCSVFile('empty-lines.csv', emptyLinesCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      expect(response.body.totalRows).toBe(edgeCaseCSVData.csvWithEmptyLines.expectedRows);
      expect(response.body.successCount).toBe(3);
    });

    test('should handle CSV with special characters in content', async () => {
      const specialCharsCSV = edgeCaseCSVData.csvWithSpecialCharacters.csvContent;
      const csvFile = await createTestCSVFile('special-chars.csv', specialCharsCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // Special characters should be handled appropriately
      expect(response.body.totalRows).toBe(edgeCaseCSVData.csvWithSpecialCharacters.expectedRows);
    });
  });

  describe('Resource and Memory Errors', () => {
    test('should handle CSV files approaching memory limits', async () => {
      // Create a CSV with many rows but still within limits
      const headers = 'name,ip\n';
      const manyRows = Array.from({ length: 5000 }, (_, i) => 
        `Server ${i},10.${Math.floor(i/65536)}.${Math.floor(i/256)}.${i % 256}`
      ).join('\n');
      const largeCSV = headers + manyRows;

      const csvFile = await createTestCSVFile('memory-test.csv', largeCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile);

      // Should either succeed or fail gracefully
      expect(response.status).toBeOneOf([207, 400, 413]);

      if (response.status === 207) {
        expect(response.body.totalRows).toBe(5000);
        expect(response.body.processingTimeMs).toBeDefined();
      }
    });

    test('should handle timeout during processing', async () => {
      // Create a CSV that might cause processing delays
      const slowCSV = `name,ip
${Array.from({ length: 100 }, (_, i) => `Very-Long-Server-Name-That-Requires-Processing-${i},192.168.${Math.floor(i/256)}.${i % 256}`).join('\n')}`;

      const csvFile = await createTestCSVFile('slow-processing.csv', slowCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile);

      // Should complete within reasonable time
      expect(response.status).toBeOneOf([207, 400, 408, 413]);

      if (response.status === 207) {
        expect(response.body.processingTimeMs).toBeLessThan(30000); // 30 seconds max
      }
    });
  });

  describe('Malicious Content Handling', () => {
    test('should handle potential CSV injection attacks', async () => {
      const csvInjectionCSV = `name,ip
=cmd|'/c calc'!A0,192.168.1.1
@SUM(1+9)*cmd|'/c calc'!A0,192.168.1.2
+cmd|'/c calc'!A0,192.168.1.3
-cmd|'/c calc'!A0,192.168.1.4
Normal Server,192.168.1.5`;

      const csvFile = await createTestCSVFile('csv-injection.csv', csvInjectionCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // Should reject malicious entries
      expect(response.body.errorCount).toBe(4);
      expect(response.body.successCount).toBe(1);

      const errors = response.body.results.filter(r => !r.success).map(r => r.error);
      expect(errors.every(e => e.includes('invalid characters') || e.includes('validation'))).toBe(true);
    });

    test('should handle XSS attempts in server names', async () => {
      const xssCSV = `name,ip
<script>alert('xss')</script>,192.168.1.1
javascript:alert('xss'),192.168.1.2
<img src=x onerror=alert('xss')>,192.168.1.3
Safe Server,192.168.1.4`;

      const csvFile = await createTestCSVFile('xss-attempt.csv', xssCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // Should reject XSS attempts
      expect(response.body.errorCount).toBe(3);
      expect(response.body.successCount).toBe(1);

      const successResult = response.body.results.find(r => r.success);
      expect(successResult.data.name).toBe('Safe Server');
    });

    test('should handle SQL injection attempts', async () => {
      const sqlInjectionCSV = `name,ip
'; DROP TABLE servers; --,192.168.1.1
OR 1=1,192.168.1.2
UNION SELECT * FROM users,192.168.1.3
Normal Server,192.168.1.4`;

      const csvFile = await createTestCSVFile('sql-injection.csv', sqlInjectionCSV);
      testFiles.push(csvFile);

      const response = await request(app)
        .post('/api/servers/bulk-import')
        .attach('csvFile', csvFile)
        .expect(207);

      // Should handle SQL injection attempts safely
      expect(response.body.errorCount).toBe(3);
      expect(response.body.successCount).toBe(1);

      const successResult = response.body.results.find(r => r.success);
      expect(successResult.data.name).toBe('Normal Server');
    });
  });

  describe('Concurrent Error Scenarios', () => {
    test('should handle errors in concurrent processing', async () => {
      const concurrentCSVs = Array.from({ length: 5 }, (_, i) => 
        `name,ip\nServer ${i}A,192.168.1.${10 + i}\nInvalid ${i},999.999.999.999`
      );

      const requests = [];
      for (let i = 0; i < concurrentCSVs.length; i++) {
        const csvFile = await createTestCSVFile(`concurrent-${i}.csv`, concurrentCSVs[i]);
        testFiles.push(csvFile);
        
        requests.push(
          request(app)
            .post('/api/servers/bulk-import')
            .attach('csvFile', csvFile)
        );
      }

      const responses = await Promise.all(requests);

      responses.forEach((response, index) => {
        expect(response.status).toBe(207);
        expect(response.body.totalRows).toBe(2);
        expect(response.body.successCount).toBe(1);
        expect(response.body.errorCount).toBe(1);
      });
    });

    test('should handle rate limiting with error responses', async () => {
      const csvData = `name,ip\nTest Server,192.168.1.1`;
      const requests = [];

      for (let i = 0; i < 25; i++) {
        const csvFile = await createTestCSVFile(`rate-test-${i}.csv`, csvData);
        testFiles.push(csvFile);
        
        requests.push(
          request(app)
            .post('/api/servers/bulk-import')
            .attach('csvFile', csvFile)
        );
      }

      const responses = await Promise.all(requests);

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
});