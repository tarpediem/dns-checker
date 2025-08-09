import { jest } from '@jest/globals';
import request from 'supertest';
import { 
  validServerRequests,
  invalidServerRequests,
  dnsCheckRequests,
  mockDnsResponses,
  rateLimitTestData 
} from '../fixtures/testData.js';
import { 
  createTestServer,
  closeTestServer,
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

describe('API Integration Tests', () => {
  let server;
  let baseURL;

  beforeAll(async () => {
    const testServerInfo = await createTestServer(app);
    server = testServerInfo.server;
    baseURL = testServerInfo.baseURL;
  });

  afterAll(async () => {
    if (server) {
      await closeTestServer(server);
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Clear the memory store before each test
    const { default: memoryStore } = await import('../../src/storage/memoryStore.js');
    memoryStore.clear();
  });

  describe('Health Check Endpoint', () => {
    test('GET /health should return healthy status', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body).toMatchObject({
        status: 'healthy',
        timestamp: expect.any(String)
      });
    });

    test('GET /health should have proper headers', async () => {
      const response = await request(app)
        .get('/health')
        .expect('Content-Type', /json/);

      expect(response.headers['access-control-allow-origin']).toBeDefined();
    });
  });

  describe('Server Management API', () => {
    describe('GET /api/servers', () => {
      test('should return empty array when no servers exist', async () => {
        const response = await request(app)
          .get('/api/servers')
          .expect(200);

        expect(response.body).toEqual([]);
      });

      test('should return all servers', async () => {
        // Add some servers first
        const addedServers = [];
        for (const serverData of validServerRequests.slice(0, 3)) {
          const addResponse = await request(app)
            .post('/api/servers')
            .send(serverData)
            .expect(201);
          addedServers.push(addResponse.body);
        }

        const response = await request(app)
          .get('/api/servers')
          .expect(200);

        expect(response.body).toHaveLength(3);
        addedServers.forEach(server => {
          expect(response.body).toContainEqual(server);
        });
      });

      test('should handle CORS preflight requests', async () => {
        await request(app)
          .options('/api/servers')
          .expect(204);
      });
    });

    describe('POST /api/servers', () => {
      test('should create server with valid data', async () => {
        const serverData = validServerRequests[0];

        const response = await request(app)
          .post('/api/servers')
          .send(serverData)
          .expect(201);

        expect(response.body).toMatchObject({
          id: expect.any(String),
          name: serverData.name,
          ip: serverData.ip
        });

        expect(response.body.id).toMatch(/^[0-9a-f-]{36}$/); // UUID format
      });

      test('should reject invalid server data', async () => {
        for (const invalidData of invalidServerRequests) {
          const response = await request(app)
            .post('/api/servers')
            .send(invalidData)
            .expect(400);

          expect(response.body).toHaveProperty('error');
          expect(response.body.error).toMatch(/validation/i);
        }
      });

      test('should validate required fields', async () => {
        const testCases = [
          { name: 'Server' }, // Missing IP
          { ip: '192.168.1.1' }, // Missing name
          {}, // Both missing
        ];

        for (const testCase of testCases) {
          const response = await request(app)
            .post('/api/servers')
            .send(testCase)
            .expect(400);

          expect(response.body.error).toMatch(/required|validation/i);
        }
      });

      test('should validate IP address format', async () => {
        const invalidIPs = [
          '999.999.999.999',
          '256.1.1.1',
          'not-an-ip',
          '192.168.1',
          ''
        ];

        for (const ip of invalidIPs) {
          const response = await request(app)
            .post('/api/servers')
            .send({ name: 'Test Server', ip })
            .expect(400);

          expect(response.body.error).toMatch(/IP|address/i);
        }
      });

      test('should handle malicious input', async () => {
        const maliciousData = {
          name: '<script>alert("xss")</script>',
          ip: '192.168.1.1'
        };

        const response = await request(app)
          .post('/api/servers')
          .send(maliciousData)
          .expect(400); // Should be rejected by validation

        // Or if it's sanitized and accepted:
        // expect(response.body.name).not.toContain('<script>');
      });

      test('should handle large request bodies', async () => {
        const largeData = {
          name: 'A'.repeat(1000), // Very long name
          ip: '192.168.1.1'
        };

        const response = await request(app)
          .post('/api/servers')
          .send(largeData)
          .expect(400);

        expect(response.body.error).toMatch(/name|length|validation/i);
      });
    });

    describe('DELETE /api/servers/:id', () => {
      test('should delete existing server', async () => {
        // Create a server first
        const createResponse = await request(app)
          .post('/api/servers')
          .send(validServerRequests[0])
          .expect(201);

        const serverId = createResponse.body.id;

        // Delete the server
        await request(app)
          .delete(`/api/servers/${serverId}`)
          .expect(200);

        // Verify it's deleted
        const listResponse = await request(app)
          .get('/api/servers')
          .expect(200);

        expect(listResponse.body).toHaveLength(0);
      });

      test('should return 404 for non-existent server', async () => {
        const nonExistentId = '00000000-0000-0000-0000-000000000000';

        const response = await request(app)
          .delete(`/api/servers/${nonExistentId}`)
          .expect(404);

        expect(response.body.error).toMatch(/not found|exist/i);
      });

      test('should validate server ID format', async () => {
        const invalidIds = ['invalid-id', '123', '', 'not-a-uuid'];

        for (const invalidId of invalidIds) {
          const response = await request(app)
            .delete(`/api/servers/${invalidId}`)
            .expect(400);

          expect(response.body.error).toMatch(/ID|invalid|format/i);
        }
      });
    });
  });

  describe('DNS Check API', () => {
    let testServers = [];

    beforeEach(async () => {
      // Create test servers for DNS checks
      testServers = [];
      for (const serverData of validServerRequests.slice(0, 3)) {
        const response = await request(app)
          .post('/api/servers')
          .send(serverData);
        testServers.push(response.body);
      }
    });

    describe('POST /api/dns/check', () => {
      test('should check domain against servers successfully', async () => {
        const domain = 'example.com';
        const actualIPs = ['93.184.216.34'];
        mockResolve4.mockResolvedValueOnce(actualIPs);

        const checkRequest = {
          domain,
          serverIds: [testServers[0].id, testServers[1].id]
        };

        const response = await request(app)
          .post('/api/dns/check')
          .send(checkRequest)
          .expect(200);

        expect(response.body).toMatchObject({
          domain,
          timestamp: expect.any(String),
          results: expect.arrayContaining([
            expect.objectContaining({
              serverId: testServers[0].id,
              serverName: testServers[0].name,
              expectedIP: testServers[0].ip,
              actualIPs,
              matches: expect.any(Boolean),
              error: null
            })
          ])
        });

        expect(response.body.results).toHaveLength(2);
        expect(mockResolve4).toHaveBeenCalledWith(domain);
      });

      test('should handle DNS resolution failures', async () => {
        const domain = 'nonexistent-domain.com';
        const dnsError = new Error('ENOTFOUND nonexistent-domain.com');
        dnsError.code = 'ENOTFOUND';
        mockResolve4.mockRejectedValueOnce(dnsError);

        const checkRequest = {
          domain,
          serverIds: [testServers[0].id]
        };

        const response = await request(app)
          .post('/api/dns/check')
          .send(checkRequest)
          .expect(200);

        expect(response.body.results[0]).toMatchObject({
          serverId: testServers[0].id,
          actualIPs: [],
          matches: false,
          error: expect.stringContaining('ENOTFOUND')
        });
      });

      test('should validate DNS check request format', async () => {
        const invalidRequests = [
          { serverIds: [testServers[0].id] }, // Missing domain
          { domain: 'example.com' }, // Missing serverIds
          { domain: '', serverIds: [testServers[0].id] }, // Empty domain
          { domain: 'example.com', serverIds: [] }, // Empty serverIds
          { domain: 123, serverIds: [testServers[0].id] }, // Invalid domain type
          { domain: 'example.com', serverIds: 'not-array' }, // Invalid serverIds type
        ];

        for (const invalidRequest of invalidRequests) {
          const response = await request(app)
            .post('/api/dns/check')
            .send(invalidRequest)
            .expect(400);

          expect(response.body.error).toMatch(/validation|required/i);
        }
      });

      test('should validate domain name format', async () => {
        const invalidDomains = [
          'domain with spaces',
          'domain..com',
          '.domain.com',
          'domain.com.',
          'very-long-domain-name'.repeat(20) + '.com'
        ];

        for (const domain of invalidDomains) {
          const response = await request(app)
            .post('/api/dns/check')
            .send({ domain, serverIds: [testServers[0].id] })
            .expect(400);

          expect(response.body.error).toMatch(/domain|validation/i);
        }
      });

      test('should handle non-existent server IDs', async () => {
        const nonExistentId = '00000000-0000-0000-0000-000000000000';
        mockResolve4.mockResolvedValueOnce(['1.2.3.4']);

        const response = await request(app)
          .post('/api/dns/check')
          .send({
            domain: 'example.com',
            serverIds: [testServers[0].id, nonExistentId]
          })
          .expect(200);

        // Should only return results for existing servers
        expect(response.body.results).toHaveLength(1);
        expect(response.body.results[0].serverId).toBe(testServers[0].id);
      });

      test('should handle mixed valid and invalid server IDs', async () => {
        mockResolve4.mockResolvedValueOnce(['1.2.3.4']);
        const invalidIds = ['invalid', 'also-invalid'];

        const response = await request(app)
          .post('/api/dns/check')
          .send({
            domain: 'example.com',
            serverIds: [...testServers.slice(0, 2).map(s => s.id), ...invalidIds]
          })
          .expect(200);

        expect(response.body.results).toHaveLength(2); // Only valid servers
      });

      test('should limit number of servers per check', async () => {
        // Create many servers
        const manyServerIds = [];
        for (let i = 0; i < 101; i++) {
          const server = await request(app)
            .post('/api/servers')
            .send({ name: `Server ${i}`, ip: `192.168.1.${i % 256}` });
          manyServerIds.push(server.body.id);
        }

        const response = await request(app)
          .post('/api/dns/check')
          .send({
            domain: 'example.com',
            serverIds: manyServerIds
          })
          .expect(400);

        expect(response.body.error).toMatch(/too many|limit|maximum/i);
      });
    });
  });

  describe('Error Handling', () => {
    test('should handle 404 for unknown endpoints', async () => {
      const response = await request(app)
        .get('/api/unknown-endpoint')
        .expect(404);

      expect(response.body.error).toMatch(/not found/i);
    });

    test('should handle malformed JSON', async () => {
      const response = await request(app)
        .post('/api/servers')
        .set('Content-Type', 'application/json')
        .send('{ invalid json }')
        .expect(400);

      expect(response.body.error).toMatch(/JSON|parse|invalid/i);
    });

    test('should handle large request bodies', async () => {
      const largeData = { data: 'x'.repeat(11 * 1024 * 1024) }; // 11MB

      const response = await request(app)
        .post('/api/servers')
        .send(largeData)
        .expect(413);

      expect(response.body.error).toMatch(/too large|payload/i);
    });

    test('should handle missing Content-Type header', async () => {
      const response = await request(app)
        .post('/api/servers')
        .send('name=server&ip=192.168.1.1')
        .expect(400);

      expect(response.body.error).toMatch(/content-type|JSON/i);
    });
  });

  describe('CORS Configuration', () => {
    test('should include CORS headers in responses', async () => {
      const response = await request(app)
        .get('/api/servers')
        .expect(200);

      expect(response.headers['access-control-allow-origin']).toBeDefined();
      expect(response.headers['access-control-allow-methods']).toMatch(/GET|POST|DELETE/);
    });

    test('should handle preflight requests', async () => {
      const response = await request(app)
        .options('/api/servers')
        .set('Origin', 'http://localhost:5173')
        .set('Access-Control-Request-Method', 'POST')
        .expect(204);

      expect(response.headers['access-control-allow-origin']).toBeDefined();
      expect(response.headers['access-control-allow-methods']).toBeDefined();
    });
  });

  describe('Rate Limiting', () => {
    test('should allow requests under rate limit', async () => {
      mockResolve4.mockResolvedValue(['1.2.3.4']);
      
      const requests = [];
      for (let i = 0; i < 5; i++) {
        requests.push(
          request(app)
            .post('/api/dns/check')
            .send({
              domain: 'rate-limit-test.com',
              serverIds: [testServers[0].id]
            })
        );
      }

      const responses = await Promise.all(requests);
      responses.forEach(response => {
        expect(response.status).toBe(200);
      });
    });

    test('should block requests over rate limit', async () => {
      mockResolve4.mockResolvedValue(['1.2.3.4']);
      
      const requests = [];
      for (let i = 0; i < 20; i++) { // Assuming rate limit is 10 per minute
        requests.push(
          request(app)
            .post('/api/dns/check')
            .send({
              domain: 'rate-limit-test.com',
              serverIds: [testServers[0].id]
            })
        );
      }

      const responses = await Promise.all(requests);
      
      // Some requests should be successful
      const successful = responses.filter(r => r.status === 200);
      expect(successful.length).toBeGreaterThan(0);
      
      // Some should be rate limited
      const rateLimited = responses.filter(r => r.status === 429);
      expect(rateLimited.length).toBeGreaterThan(0);
      
      // Rate limited responses should have proper error
      rateLimited.forEach(response => {
        expect(response.body.error).toMatch(/rate limit|too many requests/i);
      });
    });

    test('should include rate limit headers', async () => {
      mockResolve4.mockResolvedValue(['1.2.3.4']);
      
      const response = await request(app)
        .post('/api/dns/check')
        .send({
          domain: 'header-test.com',
          serverIds: [testServers[0].id]
        })
        .expect(200);

      // Check for rate limit headers (if implemented)
      expect(response.headers['x-ratelimit-limit']).toBeDefined();
      expect(response.headers['x-ratelimit-remaining']).toBeDefined();
    });
  });

  describe('Security Features', () => {
    test('should sanitize input data', async () => {
      const maliciousData = {
        name: 'Server<script>alert("xss")</script>',
        ip: '192.168.1.1'
      };

      // This test depends on how sanitization is implemented
      // It might reject the request or sanitize it
      const response = await request(app)
        .post('/api/servers')
        .send(maliciousData);

      if (response.status === 201) {
        // If accepted, should be sanitized
        expect(response.body.name).not.toContain('<script>');
      } else {
        // If rejected, should have validation error
        expect(response.status).toBe(400);
      }
    });

    test('should prevent SQL injection attempts', async () => {
      // Even though we use memory store, test that injection attempts are handled
      const injectionAttempts = [
        "'; DROP TABLE servers; --",
        'OR 1=1',
        'UNION SELECT * FROM users'
      ];

      for (const attempt of injectionAttempts) {
        const response = await request(app)
          .post('/api/servers')
          .send({ name: attempt, ip: '192.168.1.1' });

        // Should either be rejected or safely handled
        if (response.status === 201) {
          expect(response.body.name).not.toContain('DROP TABLE');
          expect(response.body.name).not.toContain('UNION SELECT');
        }
      }
    });
  });

  describe('Performance Tests', () => {
    test('should handle concurrent server operations', async () => {
      const concurrentRequests = 50;
      const requests = [];

      for (let i = 0; i < concurrentRequests; i++) {
        requests.push(
          request(app)
            .post('/api/servers')
            .send({ name: `Concurrent Server ${i}`, ip: `192.168.1.${i % 256}` })
        );
      }

      const responses = await Promise.all(requests);
      
      // All requests should succeed
      responses.forEach(response => {
        expect(response.status).toBe(201);
        expect(response.body).toHaveProperty('id');
      });

      // Verify all servers were created
      const listResponse = await request(app)
        .get('/api/servers')
        .expect(200);

      expect(listResponse.body).toHaveLength(concurrentRequests);
    });

    test('should handle large server list retrieval', async () => {
      // Create many servers
      const serverCount = 1000;
      const requests = [];

      for (let i = 0; i < serverCount; i++) {
        requests.push(
          request(app)
            .post('/api/servers')
            .send({ name: `Server ${i}`, ip: `10.${Math.floor(i/256)}.${Math.floor(i/256)}.${i % 256}` })
        );
      }

      await Promise.all(requests);

      // Measure response time for large list
      const start = Date.now();
      const response = await request(app)
        .get('/api/servers')
        .expect(200);
      const duration = Date.now() - start;

      expect(response.body).toHaveLength(serverCount);
      expect(duration).toBeLessThan(1000); // Should respond within 1 second
    });
  });
});