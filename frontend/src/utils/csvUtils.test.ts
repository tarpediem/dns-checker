import { describe, it, expect, beforeEach } from 'vitest';
import {
  parseCSV,
  validateServerCSV,
  validateDomainCSV,
  generateSampleCSV,
  estimateProcessingTime,
  formatFileSize,
  validateCSVFile,
  CSVParseResult
} from './csvUtils';

describe('csvUtils', () => {
  describe('parseCSV', () => {
    it('should parse valid CSV content correctly', () => {
      const csvContent = 'name,ip\nServer 1,192.168.1.1\nServer 2,192.168.1.2';
      const result = parseCSV(csvContent);

      expect(result).toEqual({
        success: true,
        data: [
          { name: 'Server 1', ip: '192.168.1.1' },
          { name: 'Server 2', ip: '192.168.1.2' }
        ],
        errors: [],
        headers: ['name', 'ip']
      });
    });

    it('should handle CSV with quotes and commas', () => {
      const csvContent = 'name,description\n"Server, Production","A server with, commas"\n"Test ""Server""","Server with ""quotes"""';
      const result = parseCSV(csvContent);

      expect(result.success).toBe(true);
      expect(result.data).toEqual([
        { name: 'Server, Production', description: 'A server with, commas' },
        { name: 'Test "Server"', description: 'Server with "quotes"' }
      ]);
    });

    it('should handle empty CSV file', () => {
      const csvContent = '';
      const result = parseCSV(csvContent);

      expect(result).toEqual({
        success: false,
        data: [],
        errors: ['CSV file is empty'],
        headers: []
      });
    });

    it('should handle CSV with only headers', () => {
      const csvContent = 'name,ip';
      const result = parseCSV(csvContent);

      expect(result).toEqual({
        success: true,
        data: [],
        errors: [],
        headers: ['name', 'ip']
      });
    });

    it('should skip empty lines', () => {
      const csvContent = 'name,ip\nServer 1,192.168.1.1\n\nServer 2,192.168.1.2\n';
      const result = parseCSV(csvContent);

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
      expect(result.data).toEqual([
        { name: 'Server 1', ip: '192.168.1.1' },
        { name: 'Server 2', ip: '192.168.1.2' }
      ]);
    });

    it('should handle inconsistent column counts', () => {
      const csvContent = 'name,ip\nServer 1,192.168.1.1\nServer 2\nServer 3,192.168.1.3,extra';
      const result = parseCSV(csvContent);

      expect(result.success).toBe(false);
      expect(result.errors).toContain('Row 3: Expected 2 columns, got 1');
      expect(result.errors).toContain('Row 4: Expected 2 columns, got 3');
      expect(result.data).toEqual([
        { name: 'Server 1', ip: '192.168.1.1' }
      ]);
    });

    it('should normalize headers to lowercase', () => {
      const csvContent = 'NAME,IP_ADDRESS\nServer 1,192.168.1.1';
      const result = parseCSV(csvContent);

      expect(result.headers).toEqual(['name', 'ip_address']);
      expect(result.data[0]).toEqual({ name: 'Server 1', ip_address: '192.168.1.1' });
    });

    it('should validate expected headers', () => {
      const csvContent = 'server_name,server_ip\nServer 1,192.168.1.1';
      const result = parseCSV(csvContent, ['name', 'ip']);

      expect(result.success).toBe(false);
      expect(result.errors).toContain('Missing required headers: name, ip');
    });

    it('should handle whitespace in headers and values', () => {
      const csvContent = ' name , ip \n Server 1 , 192.168.1.1 \n Server 2 , 192.168.1.2 ';
      const result = parseCSV(csvContent);

      expect(result.headers).toEqual(['name', 'ip']);
      expect(result.data).toEqual([
        { name: 'Server 1', ip: '192.168.1.1' },
        { name: 'Server 2', ip: '192.168.1.2' }
      ]);
    });

    it('should handle Unicode characters', () => {
      const csvContent = 'name,ip\nСервер,192.168.1.1\n服务器,192.168.1.2\nServer 🚀,192.168.1.3';
      const result = parseCSV(csvContent);

      expect(result.success).toBe(true);
      expect(result.data).toEqual([
        { name: 'Сервер', ip: '192.168.1.1' },
        { name: '服务器', ip: '192.168.1.2' },
        { name: 'Server 🚀', ip: '192.168.1.3' }
      ]);
    });

    it('should handle different line endings', () => {
      const csvContent = 'name,ip\r\nServer 1,192.168.1.1\r\nServer 2,192.168.1.2';
      const result = parseCSV(csvContent);

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
    });

    it('should handle very large CSV content', () => {
      const headers = 'name,ip\n';
      const rows = Array.from({ length: 10000 }, (_, i) => `Server ${i},192.168.${Math.floor(i/256)}.${i % 256}`);
      const csvContent = headers + rows.join('\n');
      
      const result = parseCSV(csvContent);

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(10000);
      expect(result.data[0]).toEqual({ name: 'Server 0', ip: '192.168.0.0' });
      expect(result.data[9999]).toEqual({ name: 'Server 9999', ip: '192.168.39.15' });
    });
  });

  describe('validateServerCSV', () => {
    it('should validate correct server data', () => {
      const data = [
        { name: 'Server 1', ip: '192.168.1.1' },
        { name: 'Server 2', ip: '192.168.1.2' },
        { name: 'Server 3', ip: '10.0.0.1' }
      ];

      const errors = validateServerCSV(data);
      expect(errors).toEqual([]);
    });

    it('should detect missing server names', () => {
      const data = [
        { name: '', ip: '192.168.1.1' },
        { name: null, ip: '192.168.1.2' },
        { name: undefined, ip: '192.168.1.3' },
        { ip: '192.168.1.4' } // Missing name property
      ];

      const errors = validateServerCSV(data);
      expect(errors).toHaveLength(4);
      expect(errors[0]).toMatch(/Row 2: Server name is required/);
      expect(errors[1]).toMatch(/Row 3: Server name is required/);
      expect(errors[2]).toMatch(/Row 4: Server name is required/);
      expect(errors[3]).toMatch(/Row 5: Server name is required/);
    });

    it('should detect duplicate server names', () => {
      const data = [
        { name: 'Server 1', ip: '192.168.1.1' },
        { name: 'server 1', ip: '192.168.1.2' }, // Case insensitive duplicate
        { name: 'Server 2', ip: '192.168.1.3' },
        { name: 'Server 1', ip: '192.168.1.4' } // Exact duplicate
      ];

      const errors = validateServerCSV(data);
      expect(errors).toContain('Row 3: Duplicate server name "server 1"');
      expect(errors).toContain('Row 5: Duplicate server name "Server 1"');
    });

    it('should validate IP address format', () => {
      const data = [
        { name: 'Valid IP 1', ip: '192.168.1.1' },
        { name: 'Valid IP 2', ip: '0.0.0.0' },
        { name: 'Valid IP 3', ip: '255.255.255.255' },
        { name: 'Invalid IP 1', ip: '256.1.1.1' },
        { name: 'Invalid IP 2', ip: '192.168.1' },
        { name: 'Invalid IP 3', ip: '192.168.1.1.1' },
        { name: 'Invalid IP 4', ip: 'not-an-ip' },
        { name: 'Empty IP', ip: '' },
        { name: 'Null IP', ip: null }
      ];

      const errors = validateServerCSV(data);
      expect(errors).toContain('Row 5: IP address "256.1.1.1" contains invalid octet "256"');
      expect(errors).toContain('Row 6: Invalid IP address format "192.168.1"');
      expect(errors).toContain('Row 7: Invalid IP address format "192.168.1.1.1"');
      expect(errors).toContain('Row 8: Invalid IP address format "not-an-ip"');
      expect(errors).toContain('Row 9: IP address is required');
      expect(errors).toContain('Row 10: IP address is required');
    });

    it('should detect duplicate IP addresses', () => {
      const data = [
        { name: 'Server 1', ip: '192.168.1.1' },
        { name: 'Server 2', ip: '192.168.1.2' },
        { name: 'Server 3', ip: '192.168.1.1' } // Duplicate IP
      ];

      const errors = validateServerCSV(data);
      expect(errors).toContain('Row 4: Duplicate IP address "192.168.1.1"');
    });

    it('should validate IP octet ranges', () => {
      const data = [
        { name: 'Valid', ip: '192.168.1.1' },
        { name: 'Invalid Negative', ip: '192.168.-1.1' },
        { name: 'Invalid High', ip: '192.168.256.1' },
        { name: 'Invalid NaN', ip: '192.168.abc.1' }
      ];

      const errors = validateServerCSV(data);
      expect(errors).toContain('Row 3: IP address "192.168.-1.1" contains invalid octet "-1"');
      expect(errors).toContain('Row 4: IP address "192.168.256.1" contains invalid octet "256"');
      expect(errors).toContain('Row 5: IP address "192.168.abc.1" contains invalid octet "abc"');
    });

    it('should handle edge cases in IP validation', () => {
      const data = [
        { name: 'Leading zeros', ip: '192.168.001.001' }, // Should be valid
        { name: 'All zeros', ip: '0.0.0.0' }, // Should be valid
        { name: 'All max', ip: '255.255.255.255' }, // Should be valid
        { name: 'Whitespace IP', ip: ' 192.168.1.1 ' }, // Should trim and validate
        { name: 'Empty octets', ip: '192..1.1' } // Should be invalid
      ];

      const errors = validateServerCSV(data);
      
      // Leading zeros, all zeros, all max should be valid (no errors for rows 2-4)
      const errorRows = errors.map(e => parseInt(e.match(/Row (\d+):/)?.[1] || '0'));
      expect(errorRows).not.toContain(2);
      expect(errorRows).not.toContain(3);
      expect(errorRows).not.toContain(4);
      expect(errorRows).not.toContain(5);
      
      // Empty octets should be invalid
      expect(errors).toContain('Row 6: Invalid IP address format "192..1.1"');
    });

    it('should handle large datasets efficiently', () => {
      const data = Array.from({ length: 10000 }, (_, i) => ({
        name: `Server ${i}`,
        ip: `10.${Math.floor(i/65536)}.${Math.floor(i/256)}.${i % 256}`
      }));

      const start = performance.now();
      const errors = validateServerCSV(data);
      const duration = performance.now() - start;

      expect(errors).toEqual([]);
      expect(duration).toBeLessThan(1000); // Should complete within 1 second
    });
  });

  describe('validateDomainCSV', () => {
    const availableServers = ['Server 1', 'Server 2', 'Database Server'];

    it('should validate correct domain data', () => {
      const data = [
        { domain: 'example.com', expected_server: 'Server 1' },
        { domain: 'google.com', expected_server: 'Server 2' },
        { domain: 'github.com', expected_server: 'Database Server' }
      ];

      const errors = validateDomainCSV(data, availableServers);
      expect(errors).toEqual([]);
    });

    it('should detect invalid domain formats', () => {
      const data = [
        { domain: 'valid-domain.com', expected_server: 'Server 1' },
        { domain: 'invalid..domain.com', expected_server: 'Server 1' },
        { domain: '.invalid-domain.com', expected_server: 'Server 1' },
        { domain: 'invalid-domain.com.', expected_server: 'Server 1' },
        { domain: 'domain with spaces.com', expected_server: 'Server 1' },
        { domain: 'short.c', expected_server: 'Server 1' }, // TLD too short
        { domain: '', expected_server: 'Server 1' }, // Empty domain
        { domain: null, expected_server: 'Server 1' } // Null domain
      ];

      const errors = validateDomainCSV(data, availableServers);
      expect(errors).toContain('Row 3: Invalid domain format "invalid..domain.com"');
      expect(errors).toContain('Row 4: Invalid domain format ".invalid-domain.com"');
      expect(errors).toContain('Row 5: Invalid domain format "invalid-domain.com."');
      expect(errors).toContain('Row 6: Invalid domain format "domain with spaces.com"');
      expect(errors).toContain('Row 7: Invalid domain format "short.c"');
      expect(errors).toContain('Row 8: Domain is required');
      expect(errors).toContain('Row 9: Domain is required');
    });

    it('should detect duplicate domains', () => {
      const data = [
        { domain: 'example.com', expected_server: 'Server 1' },
        { domain: 'google.com', expected_server: 'Server 2' },
        { domain: 'EXAMPLE.COM', expected_server: 'Server 1' }, // Case insensitive duplicate
        { domain: 'example.com', expected_server: 'Server 2' } // Exact duplicate
      ];

      const errors = validateDomainCSV(data, availableServers);
      expect(errors).toContain('Row 4: Duplicate domain "EXAMPLE.COM"');
      expect(errors).toContain('Row 5: Duplicate domain "example.com"');
    });

    it('should validate server existence', () => {
      const data = [
        { domain: 'example.com', expected_server: 'Server 1' },
        { domain: 'google.com', expected_server: 'Nonexistent Server' },
        { domain: 'github.com', expected_server: '' },
        { domain: 'stackoverflow.com', expected_server: null },
        { expected_server: 'Server 1' } // Missing domain but checking server
      ];

      const errors = validateDomainCSV(data, availableServers);
      expect(errors).toContain('Row 3: Server "Nonexistent Server" does not exist. Available servers: Server 1, Server 2, Database Server');
      expect(errors).toContain('Row 4: Expected server is required');
      expect(errors).toContain('Row 5: Expected server is required');
      expect(errors).toContain('Row 6: Domain is required');
    });

    it('should handle international domain names', () => {
      const data = [
        { domain: 'xn--nxasmq6b.xn--j6w193g', expected_server: 'Server 1' }, // Punycode
        { domain: 'example.co.uk', expected_server: 'Server 2' }, // Multiple TLD
        { domain: 'sub.domain.example.org', expected_server: 'Database Server' }, // Subdomain
        { domain: 'very-long-domain-name-that-should-still-be-valid.com', expected_server: 'Server 1' }
      ];

      const errors = validateDomainCSV(data, availableServers);
      expect(errors).toEqual([]);
    });

    it('should handle edge cases in domain validation', () => {
      const data = [
        { domain: 'a.co', expected_server: 'Server 1' }, // Minimum length
        { domain: '123.com', expected_server: 'Server 1' }, // Numeric start
        { domain: 'test-123.example.com', expected_server: 'Server 1' }, // Hyphens and numbers
        { domain: 'UPPERCASE.COM', expected_server: 'Server 1' }, // Uppercase
        { domain: ' example.com ', expected_server: 'Server 1' }, // Whitespace (should trim)
        { domain: 'example-.com', expected_server: 'Server 1' }, // Invalid: ends with hyphen
        { domain: '-example.com', expected_server: 'Server 1' } // Invalid: starts with hyphen
      ];

      const errors = validateDomainCSV(data, availableServers);
      
      // First 5 should be valid (or trimmed and validated)
      const errorRows = errors.map(e => parseInt(e.match(/Row (\d+):/)?.[1] || '0'));
      expect(errorRows).not.toContain(2);
      expect(errorRows).not.toContain(3);
      expect(errorRows).not.toContain(4);
      expect(errorRows).not.toContain(5);
      expect(errorRows).not.toContain(6);
      
      // Last 2 should be invalid
      expect(errors).toContain('Row 7: Invalid domain format "example-.com"');
      expect(errors).toContain('Row 8: Invalid domain format "-example.com"');
    });

    it('should handle empty available servers list', () => {
      const data = [
        { domain: 'example.com', expected_server: 'Server 1' }
      ];

      const errors = validateDomainCSV(data, []);
      expect(errors).toContain('Row 2: Server "Server 1" does not exist. Available servers: ');
    });

    it('should handle large datasets efficiently', () => {
      const data = Array.from({ length: 10000 }, (_, i) => ({
        domain: `domain${i}.com`,
        expected_server: availableServers[i % availableServers.length]
      }));

      const start = performance.now();
      const errors = validateDomainCSV(data, availableServers);
      const duration = performance.now() - start;

      expect(errors).toEqual([]);
      expect(duration).toBeLessThan(1000); // Should complete within 1 second
    });
  });

  describe('generateSampleCSV', () => {
    it('should generate basic CSV content', () => {
      const data = [
        ['name', 'ip'],
        ['Server 1', '192.168.1.1'],
        ['Server 2', '192.168.1.2']
      ];

      const csv = generateSampleCSV(data);
      expect(csv).toBe('name,ip\nServer 1,192.168.1.1\nServer 2,192.168.1.2');
    });

    it('should handle cells with commas', () => {
      const data = [
        ['name', 'description'],
        ['Server, Production', 'Main production server'],
        ['Test Server', 'Server for testing, staging']
      ];

      const csv = generateSampleCSV(data);
      expect(csv).toBe('name,description\n"Server, Production",Main production server\nTest Server,"Server for testing, staging"');
    });

    it('should handle cells with quotes', () => {
      const data = [
        ['name', 'description'],
        ['Server "Alpha"', 'The "main" server'],
        ['Server Beta', 'Secondary server']
      ];

      const csv = generateSampleCSV(data);
      expect(csv).toBe('name,description\n"Server ""Alpha""","The ""main"" server"\nServer Beta,Secondary server');
    });

    it('should handle empty cells', () => {
      const data = [
        ['name', 'description', 'notes'],
        ['Server 1', 'Main server', ''],
        ['Server 2', '', 'Test server']
      ];

      const csv = generateSampleCSV(data);
      expect(csv).toBe('name,description,notes\nServer 1,Main server,\nServer 2,,Test server');
    });

    it('should handle special characters and Unicode', () => {
      const data = [
        ['name', 'location'],
        ['Server München', 'Deutschland'],
        ['Server 東京', '日本'],
        ['Server with emoji 🚀', 'Cloud ☁️']
      ];

      const csv = generateSampleCSV(data);
      expect(csv).toBe('name,location\nServer München,Deutschland\nServer 東京,日本\nServer with emoji 🚀,Cloud ☁️');
    });
  });

  describe('estimateProcessingTime', () => {
    it('should estimate time for small files', () => {
      expect(estimateProcessingTime(1024)).toBe('< 1 second'); // 1KB
      expect(estimateProcessingTime(5 * 1024)).toBe('< 1 second'); // 5KB
    });

    it('should estimate time for medium files', () => {
      expect(estimateProcessingTime(50 * 1024)).toBe('1-2 seconds'); // 50KB
      expect(estimateProcessingTime(100 * 1024)).toBe('2-5 seconds'); // 100KB
    });

    it('should estimate time for large files', () => {
      expect(estimateProcessingTime(500 * 1024)).toBe('2-5 seconds'); // 500KB
      expect(estimateProcessingTime(2 * 1024 * 1024)).toBe('5+ seconds'); // 2MB
      expect(estimateProcessingTime(10 * 1024 * 1024)).toBe('5+ seconds'); // 10MB
    });

    it('should handle zero file size', () => {
      expect(estimateProcessingTime(0)).toBe('< 1 second');
    });

    it('should handle very large file sizes', () => {
      expect(estimateProcessingTime(100 * 1024 * 1024)).toBe('5+ seconds'); // 100MB
    });
  });

  describe('formatFileSize', () => {
    it('should format bytes correctly', () => {
      expect(formatFileSize(0)).toBe('0 B');
      expect(formatFileSize(512)).toBe('512 B');
      expect(formatFileSize(1023)).toBe('1023 B');
    });

    it('should format kilobytes correctly', () => {
      expect(formatFileSize(1024)).toBe('1 KB');
      expect(formatFileSize(1536)).toBe('1.5 KB');
      expect(formatFileSize(2048)).toBe('2 KB');
      expect(formatFileSize(1048575)).toBe('1024 KB');
    });

    it('should format megabytes correctly', () => {
      expect(formatFileSize(1048576)).toBe('1 MB');
      expect(formatFileSize(1572864)).toBe('1.5 MB');
      expect(formatFileSize(10485760)).toBe('10 MB');
    });

    it('should format gigabytes correctly', () => {
      expect(formatFileSize(1073741824)).toBe('1 GB');
      expect(formatFileSize(2147483648)).toBe('2 GB');
      expect(formatFileSize(5368709120)).toBe('5 GB');
    });

    it('should handle very large sizes', () => {
      expect(formatFileSize(1099511627776)).toBe('1024 GB'); // 1TB shown as GB
    });

    it('should round to one decimal place', () => {
      expect(formatFileSize(1234567)).toBe('1.2 MB');
      expect(formatFileSize(9876543)).toBe('9.4 MB');
      expect(formatFileSize(1555555)).toBe('1.5 MB');
    });
  });

  describe('validateCSVFile', () => {
    // Create mock File objects for testing
    const createMockFile = (name: string, size: number, type: string = 'text/csv'): File => {
      const file = new File([''], name, { type });
      Object.defineProperty(file, 'size', { value: size });
      return file;
    };

    it('should validate correct CSV files', () => {
      const validFile = createMockFile('servers.csv', 1024, 'text/csv');
      const result = validateCSVFile(validFile);
      
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should accept files with .csv extension even without CSV MIME type', () => {
      const csvFile = createMockFile('servers.csv', 1024, 'application/octet-stream');
      const result = validateCSVFile(csvFile);
      
      expect(result.valid).toBe(true);
    });

    it('should reject non-CSV files', () => {
      const txtFile = createMockFile('servers.txt', 1024, 'text/plain');
      const result = validateCSVFile(txtFile);
      
      expect(result.valid).toBe(false);
      expect(result.error).toBe('File must be a CSV file');
    });

    it('should reject files that are too large', () => {
      const largeFile = createMockFile('large.csv', 10 * 1024 * 1024, 'text/csv'); // 10MB
      const result = validateCSVFile(largeFile);
      
      expect(result.valid).toBe(false);
      expect(result.error).toBe('File size must be less than 5MB');
    });

    it('should reject empty files', () => {
      const emptyFile = createMockFile('empty.csv', 0, 'text/csv');
      const result = validateCSVFile(emptyFile);
      
      expect(result.valid).toBe(false);
      expect(result.error).toBe('File cannot be empty');
    });

    it('should allow custom max file size', () => {
      const file = createMockFile('large.csv', 8 * 1024 * 1024, 'text/csv'); // 8MB
      
      const resultWith5MB = validateCSVFile(file, 5 * 1024 * 1024);
      expect(resultWith5MB.valid).toBe(false);
      
      const resultWith10MB = validateCSVFile(file, 10 * 1024 * 1024);
      expect(resultWith10MB.valid).toBe(true);
    });

    it('should handle files with CSV in MIME type', () => {
      const csvFile = createMockFile('data.txt', 1024, 'text/csv');
      const result = validateCSVFile(csvFile);
      
      expect(result.valid).toBe(false); // Filename doesn't end with .csv
      expect(result.error).toBe('File must be a CSV file');
    });

    it('should handle files with CSV MIME type but wrong extension', () => {
      const file = createMockFile('data.txt', 1024, 'text/csv');
      const result = validateCSVFile(file);
      
      expect(result.valid).toBe(false);
      expect(result.error).toBe('File must be a CSV file');
    });

    it('should handle edge case file sizes', () => {
      const exactLimit = createMockFile('exact.csv', 5 * 1024 * 1024, 'text/csv'); // Exactly 5MB
      const overLimit = createMockFile('over.csv', 5 * 1024 * 1024 + 1, 'text/csv'); // 5MB + 1 byte
      
      const exactResult = validateCSVFile(exactLimit);
      const overResult = validateCSVFile(overLimit);
      
      expect(exactResult.valid).toBe(true);
      expect(overResult.valid).toBe(false);
    });

    it('should handle various CSV file extensions', () => {
      const extensions = ['file.CSV', 'file.Csv', 'file.csv'];
      
      extensions.forEach(filename => {
        const file = createMockFile(filename, 1024, 'text/csv');
        const result = validateCSVFile(file);
        expect(result.valid).toBe(true);
      });
    });
  });

  describe('Type Safety and Error Handling', () => {
    it('should handle malformed CSV data gracefully', () => {
      const malformedCSV = 'name,ip\n"unclosed quote,192.168.1.1\nnormal,192.168.1.2';
      const result = parseCSV(malformedCSV);
      
      // Should still parse what it can
      expect(result.data).toHaveLength(2);
      expect(result.data[1]).toEqual({ name: 'normal', ip: '192.168.1.2' });
    });

    it('should handle null and undefined values in data', () => {
      const data = [
        { name: null, ip: undefined },
        { name: 'Valid', ip: '192.168.1.1' }
      ];
      
      const errors = validateServerCSV(data);
      expect(errors).toContain('Row 2: Server name is required');
      expect(errors).toContain('Row 2: IP address is required');
    });

    it('should handle arrays instead of strings', () => {
      const data = [
        { name: ['Server', '1'], ip: '192.168.1.1' } as any
      ];
      
      const errors = validateServerCSV(data);
      expect(errors).toContain('Row 2: Server name is required');
    });

    it('should handle numeric values', () => {
      const data = [
        { name: 12345, ip: 192.168 } as any
      ];
      
      const errors = validateServerCSV(data);
      expect(errors).toContain('Row 2: Server name is required');
      expect(errors).toContain('Row 2: IP address is required');
    });
  });
});