import { setupServer } from 'msw/node';
import { rest } from 'msw';
import { Server, DnsCheckResponse } from '../../types';

const API_BASE = 'http://localhost:3001';

// Mock data
const mockServers: Server[] = [
  { id: '1', name: 'Production Server', ip: '192.168.1.100' },
  { id: '2', name: 'Staging Server', ip: '192.168.1.101' },
  { id: '3', name: 'Development Server', ip: '10.0.0.50' },
];

let serverStore = [...mockServers];

export const handlers = [
  // GET /api/servers
  rest.get(`${API_BASE}/api/servers`, (req, res, ctx) => {
    return res(ctx.json(serverStore));
  }),

  // POST /api/servers
  rest.post(`${API_BASE}/api/servers`, async (req, res, ctx) => {
    const { name, ip } = await req.json() as { name: string; ip: string };
    
    // Validation
    if (!name || !ip) {
      return res(
        ctx.status(400),
        ctx.json({ error: 'Name and IP are required' })
      );
    }

    const newServer: Server = {
      id: Math.random().toString(36).substr(2, 9),
      name,
      ip,
    };

    serverStore.push(newServer);
    return res(ctx.status(201), ctx.json(newServer));
  }),

  // DELETE /api/servers/:id
  rest.delete(`${API_BASE}/api/servers/:id`, (req, res, ctx) => {
    const { id } = req.params as { id: string };
    const serverIndex = serverStore.findIndex(s => s.id === id);
    
    if (serverIndex === -1) {
      return res(
        ctx.status(404),
        ctx.json({ error: 'Server not found' })
      );
    }

    serverStore.splice(serverIndex, 1);
    return res(ctx.status(200), ctx.json({ success: true }));
  }),

  // POST /api/dns/check
  rest.post(`${API_BASE}/api/dns/check`, async (req, res, ctx) => {
    const { domain, serverIds } = await req.json() as { domain: string; serverIds: string[] };
    
    // Validation
    if (!domain || !serverIds?.length) {
      return res(
        ctx.status(400),
        ctx.json({ error: 'Domain and serverIds are required' })
      );
    }

    const servers = serverStore.filter(s => serverIds.includes(s.id));
    
    // Mock DNS responses based on domain
    const mockDnsResponses: Record<string, string[]> = {
      'example.com': ['93.184.216.34'],
      'google.com': ['142.250.191.14', '142.250.191.46'],
      'localhost': ['127.0.0.1'],
      'matching-server.com': ['192.168.1.100'], // Matches first mock server
      'multi-ip-domain.com': ['192.168.1.1', '192.168.1.2', '192.168.1.3'],
      'error-domain.com': null, // Will simulate DNS error
    };

    const actualIPs = mockDnsResponses[domain];

    if (actualIPs === null) {
      // Simulate DNS error
      const errorResponse: DnsCheckResponse = {
        domain,
        timestamp: new Date(),
        results: servers.map(server => ({
          serverId: server.id,
          serverName: server.name,
          expectedIP: server.ip,
          actualIPs: [],
          matches: false,
          error: 'ENOTFOUND: Domain not found',
        })),
      };
      return res(ctx.json(errorResponse));
    }

    const response: DnsCheckResponse = {
      domain,
      timestamp: new Date(),
      results: servers.map(server => ({
        serverId: server.id,
        serverName: server.name,
        expectedIP: server.ip,
        actualIPs: actualIPs || [],
        matches: actualIPs?.includes(server.ip) || false,
        error: null,
      })),
    };

    return res(ctx.json(response));
  }),

  // Health check endpoint
  rest.get(`${API_BASE}/health`, (req, res, ctx) => {
    return res(ctx.json({ status: 'healthy', timestamp: new Date() }));
  }),
];

export const server = setupServer(...handlers);

// Helper functions for tests
export const resetServerStore = () => {
  serverStore = [...mockServers];
};

export const addMockServer = (server: Server) => {
  serverStore.push(server);
};

export const getMockServers = () => [...serverStore];

export const clearMockServers = () => {
  serverStore = [];
};

// Error handlers for testing error scenarios
export const errorHandlers = {
  serverError: rest.get(`${API_BASE}/api/servers`, (req, res, ctx) => {
    return res(ctx.status(500), ctx.json({ error: 'Internal server error' }));
  }),

  networkError: rest.get(`${API_BASE}/api/servers`, (req, res, ctx) => {
    return res.networkError('Network connection failed');
  }),

  timeoutError: rest.get(`${API_BASE}/api/servers`, (req, res, ctx) => {
    return res(ctx.delay('infinite'));
  }),

  validationError: rest.post(`${API_BASE}/api/servers`, (req, res, ctx) => {
    return res(
      ctx.status(400),
      ctx.json({ error: 'Validation failed: Invalid IP address format' })
    );
  }),

  rateLimitError: rest.post(`${API_BASE}/api/dns/check`, (req, res, ctx) => {
    return res(
      ctx.status(429),
      ctx.json({ error: 'Too many requests' })
    );
  }),
};