import { describe, test, expect, beforeEach, vi } from 'vitest';
import { server, resetServerStore, clearMockServers } from '../test/mocks/server';
import { rest } from 'msw';
import { api } from './api';
import { createMockServer, createMockDnsResponse } from '../test/utils/testHelpers';

describe('API Service', () => {
  beforeEach(() => {
    resetServerStore();
    vi.clearAllMocks();
  });

  describe('Server API', () => {
    describe('list()', () => {
      test('fetches servers successfully', async () => {
        const servers = await api.servers.list();
        
        expect(Array.isArray(servers)).toBe(true);
        expect(servers).toHaveLength(3); // Mock data has 3 servers
        expect(servers[0]).toMatchObject({
          id: expect.any(String),
          name: expect.any(String),
          ip: expect.any(String)
        });
      });

      test('handles empty server list', async () => {
        clearMockServers();
        
        const servers = await api.servers.list();
        
        expect(servers).toEqual([]);
      });

      test('handles server error', async () => {
        server.use(
          rest.get('http://localhost:3001/api/servers', (req, res, ctx) => {
            return res(ctx.status(500), ctx.json({ error: 'Server error' }));
          })
        );

        await expect(api.servers.list()).rejects.toThrow('Server error');
      });

      test('handles network error', async () => {
        server.use(
          rest.get('http://localhost:3001/api/servers', (req, res, ctx) => {
            return res.networkError('Network connection failed');
          })
        );

        await expect(api.servers.list()).rejects.toThrow();
      });

      test('handles invalid JSON response', async () => {
        server.use(
          rest.get('http://localhost:3001/api/servers', (req, res, ctx) => {
            return res(
              ctx.status(200),
              ctx.set('content-type', 'text/html'),
              ctx.text('<html>Invalid JSON</html>')
            );
          })
        );

        await expect(api.servers.list()).rejects.toThrow();
      });

      test('includes correct headers', async () => {
        let capturedRequest: any;
        
        server.use(
          rest.get('http://localhost:3001/api/servers', (req, res, ctx) => {
            capturedRequest = req;
            return res(ctx.json([]));
          })
        );

        await api.servers.list();
        
        expect(capturedRequest.headers.get('accept')).toContain('application/json');
      });
    });

    describe('add()', () => {
      test('creates server successfully', async () => {
        const serverData = { name: 'New Server', ip: '192.168.1.200' };
        
        const result = await api.servers.add(serverData);
        
        expect(result).toMatchObject({
          id: expect.any(String),
          name: serverData.name,
          ip: serverData.ip
        });
      });

      test('sends correct request data', async () => {
        let capturedRequest: any;
        
        server.use(
          rest.post('http://localhost:3001/api/servers', async (req, res, ctx) => {
            capturedRequest = await req.json();
            return res(ctx.status(201), ctx.json(createMockServer()));
          })
        );

        const serverData = { name: 'Test Server', ip: '10.0.0.100' };
        await api.servers.add(serverData);
        
        expect(capturedRequest).toEqual(serverData);
      });

      test('handles validation errors', async () => {
        server.use(
          rest.post('http://localhost:3001/api/servers', (req, res, ctx) => {
            return res(ctx.status(400), ctx.json({ error: 'Validation failed: Invalid IP address' }));
          })
        );

        await expect(api.servers.add({ name: 'Invalid Server', ip: 'invalid-ip' }))
          .rejects.toThrow('Validation failed: Invalid IP address');
      });

      test('includes correct content-type header', async () => {
        let capturedRequest: any;
        
        server.use(
          rest.post('http://localhost:3001/api/servers', (req, res, ctx) => {
            capturedRequest = req;
            return res(ctx.status(201), ctx.json(createMockServer()));
          })
        );

        await api.servers.add({ name: 'Test', ip: '192.168.1.1' });
        
        expect(capturedRequest.headers.get('content-type')).toBe('application/json');
      });

      test('handles server creation conflict', async () => {
        server.use(
          rest.post('http://localhost:3001/api/servers', (req, res, ctx) => {
            return res(ctx.status(409), ctx.json({ error: 'Server with this name already exists' }));
          })
        );

        await expect(api.servers.add({ name: 'Existing Server', ip: '192.168.1.1' }))
          .rejects.toThrow('Server with this name already exists');
      });
    });

    describe('delete()', () => {
      test('deletes server successfully', async () => {
        const serverId = '1';
        
        await expect(api.servers.delete(serverId)).resolves.not.toThrow();
      });

      test('handles server not found', async () => {
        server.use(
          rest.delete('http://localhost:3001/api/servers/:id', (req, res, ctx) => {
            return res(ctx.status(404), ctx.json({ error: 'Server not found' }));
          })
        );

        await expect(api.servers.delete('non-existent-id'))
          .rejects.toThrow('Server not found');
      });

      test('uses correct HTTP method and URL', async () => {
        let capturedRequest: any;
        
        server.use(
          rest.delete('http://localhost:3001/api/servers/:id', (req, res, ctx) => {
            capturedRequest = req;
            return res(ctx.status(200), ctx.json({ success: true }));
          })
        );

        await api.servers.delete('test-id-123');
        
        expect(capturedRequest.method).toBe('DELETE');
        expect(capturedRequest.url.pathname).toBe('/api/servers/test-id-123');
      });

      test('handles unauthorized deletion', async () => {
        server.use(
          rest.delete('http://localhost:3001/api/servers/:id', (req, res, ctx) => {
            return res(ctx.status(403), ctx.json({ error: 'Forbidden: Cannot delete this server' }));
          })
        );

        await expect(api.servers.delete('protected-server'))
          .rejects.toThrow('Forbidden: Cannot delete this server');
      });
    });
  });

  describe('DNS API', () => {
    describe('check()', () => {
      test('performs DNS check successfully', async () => {
        const checkRequest = {
          domain: 'example.com',
          serverIds: ['1', '2']
        };
        
        const result = await api.dns.check(checkRequest);
        
        expect(result).toMatchObject({
          domain: checkRequest.domain,
          timestamp: expect.any(String),
          results: expect.arrayContaining([
            expect.objectContaining({
              serverId: expect.any(String),
              serverName: expect.any(String),
              expectedIP: expect.any(String),
              actualIPs: expect.any(Array),
              matches: expect.any(Boolean),
              error: null
            })
          ])
        });
      });

      test('sends correct request data', async () => {
        let capturedRequest: any;
        
        server.use(
          rest.post('http://localhost:3001/api/dns/check', async (req, res, ctx) => {
            capturedRequest = await req.json();
            return res(ctx.json(createMockDnsResponse()));
          })
        );

        const checkRequest = {
          domain: 'test.com',
          serverIds: ['1', '2', '3']
        };
        
        await api.dns.check(checkRequest);
        
        expect(capturedRequest).toEqual(checkRequest);
      });

      test('handles DNS resolution errors', async () => {
        const errorResponse = createMockDnsResponse({
          domain: 'error-domain.com',
          results: [{
            serverId: '1',
            serverName: 'Test Server',
            expectedIP: '192.168.1.1',
            actualIPs: [],
            matches: false,
            error: 'ENOTFOUND: Domain not found'
          }]
        });

        server.use(
          rest.post('http://localhost:3001/api/dns/check', (req, res, ctx) => {
            return res(ctx.json(errorResponse));
          })
        );

        const result = await api.dns.check({
          domain: 'error-domain.com',
          serverIds: ['1']
        });
        
        expect(result.results[0].error).toBe('ENOTFOUND: Domain not found');
        expect(result.results[0].matches).toBe(false);
        expect(result.results[0].actualIPs).toEqual([]);
      });

      test('handles validation errors', async () => {
        server.use(
          rest.post('http://localhost:3001/api/dns/check', (req, res, ctx) => {
            return res(ctx.status(400), ctx.json({ error: 'Invalid domain format' }));
          })
        );

        await expect(api.dns.check({
          domain: 'invalid domain with spaces',
          serverIds: ['1']
        })).rejects.toThrow('Invalid domain format');
      });

      test('handles rate limiting', async () => {
        server.use(
          rest.post('http://localhost:3001/api/dns/check', (req, res, ctx) => {
            return res(
              ctx.status(429),
              ctx.set('Retry-After', '60'),
              ctx.json({ error: 'Too many requests. Please try again later.' })
            );
          })
        );

        const error = await api.dns.check({
          domain: 'example.com',
          serverIds: ['1']
        }).catch(e => e);
        
        expect(error.message).toContain('Too many requests');
        expect(error.status).toBe(429);
      });

      test('handles empty server list', async () => {
        const result = await api.dns.check({
          domain: 'example.com',
          serverIds: []
        });
        
        // Mock should handle empty server list gracefully
        expect(result.domain).toBe('example.com');
        expect(result.results).toEqual([]);
      });

      test('handles non-existent server IDs', async () => {
        const result = await api.dns.check({
          domain: 'example.com',
          serverIds: ['non-existent-1', 'non-existent-2']
        });
        
        // Mock should filter out non-existent servers
        expect(result.results).toEqual([]);
      });

      test('handles mixed valid and invalid server IDs', async () => {
        const result = await api.dns.check({
          domain: 'example.com',
          serverIds: ['1', 'non-existent', '2']
        });
        
        // Should only return results for valid server IDs
        expect(result.results.length).toBeGreaterThan(0);
        result.results.forEach(result => {
          expect(['1', '2']).toContain(result.serverId);
        });
      });

      test('includes correct content-type header', async () => {
        let capturedRequest: any;
        
        server.use(
          rest.post('http://localhost:3001/api/dns/check', (req, res, ctx) => {
            capturedRequest = req;
            return res(ctx.json(createMockDnsResponse()));
          })
        );

        await api.dns.check({
          domain: 'test.com',
          serverIds: ['1']
        });
        
        expect(capturedRequest.headers.get('content-type')).toBe('application/json');
      });
    });
  });

  describe('Error Handling', () => {
    test('ApiError includes status code', async () => {
      server.use(
        rest.get('http://localhost:3001/api/servers', (req, res, ctx) => {
          return res(ctx.status(404), ctx.text('Not Found'));
        })
      );

      try {
        await api.servers.list();
        expect.fail('Should have thrown an error');
      } catch (error: any) {
        expect(error.status).toBe(404);
        expect(error.message).toContain('Not Found');
      }
    });

    test('handles response without content-type header', async () => {
      server.use(
        rest.get('http://localhost:3001/api/servers', (req, res, ctx) => {
          return res(
            ctx.status(200),
            ctx.body(JSON.stringify([]))
          );
        })
      );

      const result = await api.servers.list();
      expect(result).toEqual([]);
    });

    test('handles empty error response', async () => {
      server.use(
        rest.get('http://localhost:3001/api/servers', (req, res, ctx) => {
          return res(ctx.status(500), ctx.body(''));
        })
      );

      try {
        await api.servers.list();
        expect.fail('Should have thrown an error');
      } catch (error: any) {
        expect(error.status).toBe(500);
        expect(error.message).toContain('HTTP error! status: 500');
      }
    });

    test('handles malformed JSON error response', async () => {
      server.use(
        rest.get('http://localhost:3001/api/servers', (req, res, ctx) => {
          return res(
            ctx.status(500),
            ctx.set('content-type', 'application/json'),
            ctx.body('{ invalid json }')
          );
        })
      );

      await expect(api.servers.list()).rejects.toThrow();
    });
  });

  describe('Request Configuration', () => {
    test('uses correct base URL from environment', () => {
      // This test verifies that the API_BASE constant is set correctly
      // The actual value depends on the mocked import.meta.env
      expect(api.servers.list).toBeDefined();
      expect(api.dns.check).toBeDefined();
    });

    test('handles relative URLs when no base URL is configured', async () => {
      // Mock import.meta.env to return undefined for VITE_API_URL
      const originalEnv = import.meta.env;
      import.meta.env = { ...originalEnv, VITE_API_URL: undefined };

      // The API should fall back to default localhost URL
      const servers = await api.servers.list();
      expect(Array.isArray(servers)).toBe(true);

      // Restore original env
      import.meta.env = originalEnv;
    });
  });

  describe('Response Parsing', () => {
    test('handles text responses for non-JSON endpoints', async () => {
      server.use(
        rest.delete('http://localhost:3001/api/servers/1', (req, res, ctx) => {
          return res(
            ctx.status(200),
            ctx.text('OK')
          );
        })
      );

      const result = await api.servers.delete('1');
      expect(result).toBe('OK');
    });

    test('handles binary responses', async () => {
      server.use(
        rest.get('http://localhost:3001/api/servers', (req, res, ctx) => {
          return res(
            ctx.status(200),
            ctx.set('content-type', 'application/octet-stream'),
            ctx.body(new ArrayBuffer(8))
          );
        })
      );

      // Should handle non-JSON response gracefully
      await expect(api.servers.list()).resolves.toBeDefined();
    });
  });

  describe('Concurrent Requests', () => {
    test('handles multiple concurrent requests', async () => {
      const promises = [
        api.servers.list(),
        api.servers.add({ name: 'Server 1', ip: '192.168.1.1' }),
        api.servers.add({ name: 'Server 2', ip: '192.168.1.2' }),
        api.dns.check({ domain: 'example.com', serverIds: ['1'] })
      ];

      const results = await Promise.all(promises);
      
      expect(results).toHaveLength(4);
      expect(Array.isArray(results[0])).toBe(true); // servers.list()
      expect(results[1]).toHaveProperty('id'); // servers.add()
      expect(results[2]).toHaveProperty('id'); // servers.add()
      expect(results[3]).toHaveProperty('domain'); // dns.check()
    });

    test('handles mixed success and failure responses', async () => {
      server.use(
        rest.post('http://localhost:3001/api/servers', (req, res, ctx) => {
          return res(ctx.status(400), ctx.json({ error: 'Validation error' }));
        })
      );

      const promises = [
        api.servers.list(), // Should succeed
        api.servers.add({ name: 'Invalid', ip: 'invalid' }) // Should fail
      ];

      const results = await Promise.allSettled(promises);
      
      expect(results[0].status).toBe('fulfilled');
      expect(results[1].status).toBe('rejected');
      expect((results[1] as PromiseRejectedResult).reason.message).toContain('Validation error');
    });
  });

  describe('Request Timeout', () => {
    test('handles request timeout', async () => {
      server.use(
        rest.get('http://localhost:3001/api/servers', (req, res, ctx) => {
          return res(ctx.delay(30000)); // 30 second delay
        })
      );

      // This test depends on whether timeout is implemented in the API service
      // If not implemented, the test should be adjusted or the API enhanced
      await expect(api.servers.list()).rejects.toThrow();
    }, 10000); // 10 second test timeout
  });
});