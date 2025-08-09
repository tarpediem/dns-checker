import { jest } from '@jest/globals';
import { mockDnsWithResponses, wait } from '../../tests/utils/testHelpers.js';
import { 
  validServers, 
  mockDnsResponses, 
  createMockDnsResponse,
  createDnsErrorResponse 
} from '../../tests/fixtures/testData.js';

// Mock DNS module
const mockResolve4 = jest.fn();
jest.unstable_mockModule('dns', () => ({
  promises: {
    resolve4: mockResolve4
  }
}));

// Import after mocking
const { default: dnsService } = await import('./dnsService.js');

describe('DNSService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    dnsService.clearCache();
  });

  describe('resolveDomain', () => {
    test('should resolve domain successfully', async () => {
      const domain = 'example.com';
      const expectedIPs = ['93.184.216.34'];
      
      mockResolve4.mockResolvedValueOnce(expectedIPs);
      
      const result = await dnsService.resolveDomain(domain);
      
      expect(result).toEqual(expectedIPs);
      expect(mockResolve4).toHaveBeenCalledWith(domain);
    });

    test('should cache DNS resolution results', async () => {
      const domain = 'google.com';
      const expectedIPs = ['142.250.191.14'];
      
      mockResolve4.mockResolvedValueOnce(expectedIPs);
      
      // First call - should hit DNS
      const result1 = await dnsService.resolveDomain(domain);
      expect(result1).toEqual(expectedIPs);
      expect(mockResolve4).toHaveBeenCalledTimes(1);
      
      // Second call - should use cache
      const result2 = await dnsService.resolveDomain(domain);
      expect(result2).toEqual(expectedIPs);
      expect(mockResolve4).toHaveBeenCalledTimes(1); // Still 1, cache hit
    });

    test('should handle DNS resolution errors', async () => {
      const domain = 'nonexistent-domain.com';
      const dnsError = new Error('ENOTFOUND nonexistent-domain.com');
      dnsError.code = 'ENOTFOUND';
      
      mockResolve4.mockRejectedValueOnce(dnsError);
      
      await expect(dnsService.resolveDomain(domain)).rejects.toThrow('ENOTFOUND');
      expect(mockResolve4).toHaveBeenCalledWith(domain);
    });

    test('should normalize domain names to lowercase for caching', async () => {
      const expectedIPs = ['192.168.1.1'];
      mockResolve4.mockResolvedValue(expectedIPs);
      
      // Call with uppercase domain
      await dnsService.resolveDomain('EXAMPLE.COM');
      expect(mockResolve4).toHaveBeenCalledWith('EXAMPLE.COM');
      
      // Call with lowercase domain - should hit cache
      const result = await dnsService.resolveDomain('example.com');
      expect(result).toEqual(expectedIPs);
      expect(mockResolve4).toHaveBeenCalledTimes(1); // Cache hit
    });

    test('should clean cache periodically', async () => {
      const domain = 'test-cache-cleaning.com';
      const expectedIPs = ['1.2.3.4'];
      
      mockResolve4.mockResolvedValue(expectedIPs);
      
      // Stub Math.random to always trigger cache cleaning
      const originalRandom = Math.random;
      Math.random = jest.fn(() => 0.05); // Less than 0.1 threshold
      
      const cleanCacheSpy = jest.spyOn(dnsService, 'cleanCache');
      
      await dnsService.resolveDomain(domain);
      
      expect(cleanCacheSpy).toHaveBeenCalled();
      
      // Restore Math.random
      Math.random = originalRandom;
      cleanCacheSpy.mockRestore();
    });
  });

  describe('checkDomainAgainstServers', () => {
    test('should check domain against servers successfully', async () => {
      const domain = 'example.com';
      const servers = validServers.slice(0, 2);
      const actualIPs = ['93.184.216.34'];
      
      mockResolve4.mockResolvedValueOnce(actualIPs);
      
      const result = await dnsService.checkDomainAgainstServers(domain, servers);
      
      expect(result).toMatchObject({
        domain,
        results: expect.arrayContaining([
          expect.objectContaining({
            serverId: servers[0].id,
            serverName: servers[0].name,
            expectedIP: servers[0].ip,
            actualIPs,
            matches: false, // 93.184.216.34 doesn't match 192.168.1.100
            error: null
          })
        ])
      });
      
      expect(result.timestamp).toBeInstanceOf(Date);
      expect(result.results).toHaveLength(servers.length);
    });

    test('should detect matching IPs correctly', async () => {
      const domain = 'localhost';
      const servers = [{ id: '1', name: 'Local Server', ip: '127.0.0.1' }];
      const actualIPs = ['127.0.0.1'];
      
      mockResolve4.mockResolvedValueOnce(actualIPs);
      
      const result = await dnsService.checkDomainAgainstServers(domain, servers);
      
      expect(result.results[0].matches).toBe(true);
      expect(result.results[0].actualIPs).toEqual(actualIPs);
    });

    test('should handle multiple actual IPs', async () => {
      const domain = 'multi-ip.com';
      const servers = [
        { id: '1', name: 'Server 1', ip: '192.168.1.1' },
        { id: '2', name: 'Server 2', ip: '192.168.1.2' }
      ];
      const actualIPs = ['192.168.1.1', '192.168.1.3'];
      
      mockResolve4.mockResolvedValueOnce(actualIPs);
      
      const result = await dnsService.checkDomainAgainstServers(domain, servers);
      
      expect(result.results[0].matches).toBe(true);  // 192.168.1.1 matches
      expect(result.results[1].matches).toBe(false); // 192.168.1.2 doesn't match
      expect(result.results[0].actualIPs).toEqual(actualIPs);
      expect(result.results[1].actualIPs).toEqual(actualIPs);
    });

    test('should handle DNS resolution failures gracefully', async () => {
      const domain = 'nonexistent.com';
      const servers = validServers.slice(0, 1);
      const dnsError = new Error('ENOTFOUND nonexistent.com');
      dnsError.code = 'ENOTFOUND';
      
      mockResolve4.mockRejectedValueOnce(dnsError);
      
      const result = await dnsService.checkDomainAgainstServers(domain, servers);
      
      expect(result.domain).toBe(domain);
      expect(result.results).toHaveLength(servers.length);
      expect(result.results[0]).toMatchObject({
        serverId: servers[0].id,
        serverName: servers[0].name,
        expectedIP: servers[0].ip,
        actualIPs: [],
        matches: false,
        error: expect.stringContaining('ENOTFOUND')
      });
    });

    test('should handle empty server list', async () => {
      const domain = 'example.com';
      const servers = [];
      const actualIPs = ['1.2.3.4'];
      
      mockResolve4.mockResolvedValueOnce(actualIPs);
      
      const result = await dnsService.checkDomainAgainstServers(domain, servers);
      
      expect(result.domain).toBe(domain);
      expect(result.results).toHaveLength(0);
    });
  });

  describe('cache management', () => {
    test('should expire cached entries after timeout', async () => {
      const domain = 'cache-timeout-test.com';
      const expectedIPs = ['1.2.3.4'];
      
      mockResolve4.mockResolvedValue(expectedIPs);
      
      // Set a very short cache timeout for testing
      const originalTimeout = dnsService.cacheTimeout;
      dnsService.cacheTimeout = 50; // 50ms
      
      // First call
      await dnsService.resolveDomain(domain);
      expect(mockResolve4).toHaveBeenCalledTimes(1);
      
      // Wait for cache to expire
      await wait(60);
      
      // Second call after expiration - should hit DNS again
      await dnsService.resolveDomain(domain);
      expect(mockResolve4).toHaveBeenCalledTimes(2);
      
      // Restore original timeout
      dnsService.cacheTimeout = originalTimeout;
    });

    test('should clear cache manually', async () => {
      const domain = 'manual-clear-test.com';
      const expectedIPs = ['5.6.7.8'];
      
      mockResolve4.mockResolvedValue(expectedIPs);
      
      // Add entry to cache
      await dnsService.resolveDomain(domain);
      expect(mockResolve4).toHaveBeenCalledTimes(1);
      
      // Clear cache
      dnsService.clearCache();
      
      // Should hit DNS again after manual clear
      await dnsService.resolveDomain(domain);
      expect(mockResolve4).toHaveBeenCalledTimes(2);
    });

    test('should clean only expired entries', async () => {
      const domain1 = 'fresh-entry.com';
      const domain2 = 'expired-entry.com';
      const expectedIPs = ['1.1.1.1'];
      
      mockResolve4.mockResolvedValue(expectedIPs);
      
      // Set short timeout
      const originalTimeout = dnsService.cacheTimeout;
      dnsService.cacheTimeout = 50;
      
      // Add first entry
      await dnsService.resolveDomain(domain1);
      
      // Wait and add second entry (first should expire)
      await wait(60);
      await dnsService.resolveDomain(domain2);
      
      // Clean cache
      dnsService.cleanCache();
      
      // Fresh entry should still be cached
      await dnsService.resolveDomain(domain2);
      expect(mockResolve4).toHaveBeenCalledTimes(2); // Still cached
      
      // Expired entry should require new DNS lookup
      await dnsService.resolveDomain(domain1);
      expect(mockResolve4).toHaveBeenCalledTimes(3); // New lookup
      
      // Restore timeout
      dnsService.cacheTimeout = originalTimeout;
    });
  });

  describe('error handling edge cases', () => {
    test('should handle DNS timeout errors', async () => {
      const domain = 'timeout-test.com';
      const timeoutError = new Error('Timeout');
      timeoutError.code = 'ETIMEDOUT';
      
      mockResolve4.mockRejectedValueOnce(timeoutError);
      
      await expect(dnsService.resolveDomain(domain)).rejects.toThrow('Timeout');
    });

    test('should handle network errors', async () => {
      const domain = 'network-error-test.com';
      const networkError = new Error('Network unreachable');
      networkError.code = 'ENETUNREACH';
      
      mockResolve4.mockRejectedValueOnce(networkError);
      
      await expect(dnsService.resolveDomain(domain)).rejects.toThrow('Network unreachable');
    });

    test('should handle malformed DNS responses', async () => {
      const domain = 'malformed-response.com';
      
      // Mock a non-array response (should not happen but test resilience)
      mockResolve4.mockResolvedValueOnce(null);
      
      const result = await dnsService.resolveDomain(domain);
      expect(result).toBeNull();
    });
  });
});