import { jest } from '@jest/globals';
import { 
  validServerRequests,
  invalidServerRequests,
  maliciousInputs,
  edgeCaseInputs 
} from '../../tests/fixtures/testData.js';

// Import the validation service
const { default: validationService } = await import('./validationService.js');

describe('ValidationService', () => {
  describe('validateServerData', () => {
    test('should validate correct server data', () => {
      validServerRequests.forEach(serverData => {
        const result = validationService.validateServerData(serverData);
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });
    });

    test('should reject invalid server data', () => {
      invalidServerRequests.forEach(serverData => {
        const result = validationService.validateServerData(serverData);
        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
      });
    });

    test('should validate server name requirements', () => {
      // Empty name
      let result = validationService.validateServerData({ name: '', ip: '192.168.1.1' });
      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(expect.stringContaining('name'));

      // Missing name
      result = validationService.validateServerData({ ip: '192.168.1.1' });
      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(expect.stringContaining('name'));

      // Name too long (over 100 characters)
      const longName = 'A'.repeat(101);
      result = validationService.validateServerData({ name: longName, ip: '192.168.1.1' });
      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(expect.stringContaining('name'));

      // Valid name lengths
      result = validationService.validateServerData({ name: 'Valid Server Name', ip: '192.168.1.1' });
      expect(result.isValid).toBe(true);
    });

    test('should validate IP address format', () => {
      const invalidIPs = [
        '999.999.999.999',
        '256.1.1.1',
        '192.168.1',
        'not-an-ip',
        '192.168.1.1.1',
        '192.168.1.-1',
        '192.168.1.256',
        '',
        null,
        undefined
      ];

      invalidIPs.forEach(ip => {
        const result = validationService.validateServerData({ name: 'Test Server', ip });
        expect(result.isValid).toBe(false);
        expect(result.errors).toContainEqual(expect.stringContaining('IP'));
      });

      // Valid IP addresses
      const validIPs = [
        '0.0.0.0',
        '127.0.0.1',
        '192.168.1.1',
        '255.255.255.255',
        '10.0.0.1',
        '172.16.0.1'
      ];

      validIPs.forEach(ip => {
        const result = validationService.validateServerData({ name: 'Test Server', ip });
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });
    });

    test('should handle special characters in server names', () => {
      const validSpecialCharNames = [
        'Server-1',
        'Server_2',
        'Server (Production)',
        'Server-Prod-01',
        'Load Balancer #1'
      ];

      validSpecialCharNames.forEach(name => {
        const result = validationService.validateServerData({ name, ip: '192.168.1.1' });
        expect(result.isValid).toBe(true);
      });
    });

    test('should sanitize potentially malicious input', () => {
      maliciousInputs.forEach(maliciousData => {
        const result = validationService.validateServerData(maliciousData);
        
        // Should either be invalid or sanitized
        if (result.isValid) {
          expect(result.sanitizedData.name).not.toContain('<script>');
          expect(result.sanitizedData.name).not.toContain('rm -rf');
          expect(result.sanitizedData.ip).toMatch(/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/);
        }
      });
    });
  });

  describe('validateDomainName', () => {
    test('should validate correct domain names', () => {
      const validDomains = [
        'example.com',
        'subdomain.example.com',
        'test-domain.org',
        'my.domain.co.uk',
        'localhost',
        '127.0.0.1',
        'domain-with-dashes.com',
        'a.b.c.d.e.f.g.h'
      ];

      validDomains.forEach(domain => {
        const result = validationService.validateDomainName(domain);
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });
    });

    test('should reject invalid domain names', () => {
      const invalidDomains = [
        '',
        null,
        undefined,
        'domain with spaces',
        'domain..double-dot.com',
        '.starts-with-dot.com',
        'ends-with-dot.com.',
        'domain_with_underscores.com',
        'toolong'.repeat(50) + '.com', // Over 253 characters
        'http://example.com', // Should not include protocol
        'example.com/path' // Should not include path
      ];

      invalidDomains.forEach(domain => {
        const result = validationService.validateDomainName(domain);
        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
      });
    });

    test('should handle internationalized domain names', () => {
      // Note: This might need adjustment based on actual IDN support
      const idnDomains = [
        'xn--nxasmq6b.xn--j6w193g', // Chinese characters in punycode
        'example.xn--80akhbyknj4f' // Russian TLD in punycode
      ];

      idnDomains.forEach(domain => {
        const result = validationService.validateDomainName(domain);
        // Should be valid punycode domains
        expect(result.isValid).toBe(true);
      });
    });

    test('should validate IP addresses as domain names', () => {
      const ipAddresses = [
        '192.168.1.1',
        '127.0.0.1',
        '10.0.0.1',
        '172.16.0.1'
      ];

      ipAddresses.forEach(ip => {
        const result = validationService.validateDomainName(ip);
        expect(result.isValid).toBe(true);
      });
    });
  });

  describe('validateDnsCheckRequest', () => {
    test('should validate correct DNS check requests', () => {
      const validRequests = [
        { domain: 'example.com', serverIds: ['1', '2', '3'] },
        { domain: 'localhost', serverIds: ['1'] },
        { domain: 'test.domain.org', serverIds: ['server-1', 'server-2'] }
      ];

      validRequests.forEach(request => {
        const result = validationService.validateDnsCheckRequest(request);
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });
    });

    test('should reject invalid DNS check requests', () => {
      const invalidRequests = [
        { serverIds: ['1', '2'] }, // Missing domain
        { domain: 'example.com' }, // Missing serverIds
        { domain: '', serverIds: ['1'] }, // Empty domain
        { domain: 'example.com', serverIds: [] }, // Empty serverIds
        { domain: 'example.com', serverIds: 'not-an-array' }, // Invalid serverIds type
        { domain: 123, serverIds: ['1'] }, // Invalid domain type
        { domain: 'example.com', serverIds: [123, 456] }, // Invalid serverId types
        { domain: null, serverIds: ['1'] }, // Null domain
        { domain: 'example.com', serverIds: null } // Null serverIds
      ];

      invalidRequests.forEach(request => {
        const result = validationService.validateDnsCheckRequest(request);
        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
      });
    });

    test('should validate maximum number of servers', () => {
      const tooManyServerIds = Array.from({ length: 101 }, (_, i) => i.toString());
      const request = { domain: 'example.com', serverIds: tooManyServerIds };
      
      const result = validationService.validateDnsCheckRequest(request);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(expect.stringContaining('maximum'));
    });

    test('should validate server ID format', () => {
      const invalidServerIds = [
        [''], // Empty string
        [null], // Null value
        [undefined], // Undefined value
        ['valid', ''], // Mixed valid and invalid
        ['a'.repeat(101)], // Too long
        ['server id with spaces'], // Spaces not allowed
        ['server<script>'] // Potentially malicious
      ];

      invalidServerIds.forEach(serverIds => {
        const request = { domain: 'example.com', serverIds };
        const result = validationService.validateDnsCheckRequest(request);
        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
      });
    });
  });

  describe('sanitizeInput', () => {
    test('should remove dangerous HTML/script tags', () => {
      const dangerousInputs = [
        '<script>alert("xss")</script>',
        '<img src="x" onerror="alert(1)">',
        '<div onclick="badFunction()">content</div>',
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>'
      ];

      dangerousInputs.forEach(input => {
        const sanitized = validationService.sanitizeInput(input);
        expect(sanitized).not.toContain('<script');
        expect(sanitized).not.toContain('javascript:');
        expect(sanitized).not.toContain('onerror=');
        expect(sanitized).not.toContain('onclick=');
      });
    });

    test('should preserve safe content', () => {
      const safeInputs = [
        'Normal server name',
        'Server-01_Production',
        'Load Balancer (Primary)',
        'server.example.com',
        '192.168.1.100'
      ];

      safeInputs.forEach(input => {
        const sanitized = validationService.sanitizeInput(input);
        expect(sanitized).toBe(input);
      });
    });

    test('should handle special characters appropriately', () => {
      const result = validationService.sanitizeInput('Test & Server #1 @ Location');
      expect(result).toBe('Test &amp; Server #1 @ Location');
    });

    test('should trim whitespace', () => {
      const inputs = [
        '  server name  ',
        '\tserver\t',
        '\nserver\n',
        '  \t\n  server  \n\t  '
      ];

      inputs.forEach(input => {
        const sanitized = validationService.sanitizeInput(input);
        expect(sanitized).toBe('server name' || 'server');
        expect(sanitized.trim()).toBe(sanitized);
      });
    });
  });

  describe('isValidIPAddress', () => {
    test('should validate IPv4 addresses correctly', () => {
      const validIPs = [
        '0.0.0.0',
        '127.0.0.1',
        '192.168.1.1',
        '255.255.255.255',
        '10.0.0.1',
        '172.16.0.1',
        '8.8.8.8',
        '1.1.1.1'
      ];

      validIPs.forEach(ip => {
        expect(validationService.isValidIPAddress(ip)).toBe(true);
      });
    });

    test('should reject invalid IPv4 addresses', () => {
      const invalidIPs = [
        '256.1.1.1',
        '1.1.1',
        '1.1.1.1.1',
        '999.999.999.999',
        '192.168.1.-1',
        'not-an-ip',
        '',
        null,
        undefined,
        '192.168.01.1', // Leading zeros
        '192.168.1.1/24' // CIDR notation
      ];

      invalidIPs.forEach(ip => {
        expect(validationService.isValidIPAddress(ip)).toBe(false);
      });
    });

    test('should handle edge case IP addresses', () => {
      // Broadcast addresses
      expect(validationService.isValidIPAddress('255.255.255.255')).toBe(true);
      
      // Localhost
      expect(validationService.isValidIPAddress('127.0.0.1')).toBe(true);
      
      // Any address
      expect(validationService.isValidIPAddress('0.0.0.0')).toBe(true);
      
      // Private ranges
      expect(validationService.isValidIPAddress('10.255.255.254')).toBe(true);
      expect(validationService.isValidIPAddress('172.31.255.254')).toBe(true);
      expect(validationService.isValidIPAddress('192.168.255.254')).toBe(true);
    });
  });

  describe('rate limiting validation', () => {
    test('should validate rate limit parameters', () => {
      const rateLimitData = {
        windowMs: 60000,
        maxRequests: 10,
        skipSuccessfulRequests: false
      };

      // This test assumes there's a rate limit validation function
      // Adjust based on actual implementation
      expect(() => {
        validationService.validateRateLimitConfig(rateLimitData);
      }).not.toThrow();
    });
  });

  describe('edge cases and error handling', () => {
    test('should handle null and undefined inputs gracefully', () => {
      expect(() => {
        validationService.validateServerData(null);
      }).not.toThrow();

      expect(() => {
        validationService.validateDomainName(undefined);
      }).not.toThrow();
    });

    test('should handle malformed JSON-like inputs', () => {
      const malformedInputs = [
        '{"name": "server", "ip": "invalid"}',
        '[1,2,3]',
        'true',
        '123'
      ];

      malformedInputs.forEach(input => {
        expect(() => {
          validationService.sanitizeInput(input);
        }).not.toThrow();
      });
    });
  });
});