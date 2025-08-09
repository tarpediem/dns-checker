// Test data fixtures for DNS Checker tests

export const validServers = [
  { id: '1', name: 'Production Server', ip: '192.168.1.100' },
  { id: '2', name: 'Staging Server', ip: '192.168.1.101' },
  { id: '3', name: 'Development Server', ip: '10.0.0.50' }
];

export const validServerRequests = [
  { name: 'Test Server 1', ip: '192.168.1.200' },
  { name: 'Test Server 2', ip: '10.0.0.100' },
  { name: 'Load Balancer', ip: '203.0.113.10' }
];

export const invalidServerRequests = [
  { name: '', ip: '192.168.1.1' }, // Empty name
  { name: 'Server', ip: '999.999.999.999' }, // Invalid IP
  { name: 'Server', ip: 'not-an-ip' }, // Non-IP string
  { name: 'Server', ip: '192.168.1' }, // Incomplete IP
  { ip: '192.168.1.1' }, // Missing name
  { name: 'Server' } // Missing IP
];

export const mockDnsResponses = {
  'example.com': ['93.184.216.34'],
  'google.com': ['142.250.191.14', '142.250.191.46'],
  'localhost': ['127.0.0.1'],
  'multi-ip-domain.com': ['192.168.1.1', '192.168.1.2', '192.168.1.3'],
  'nonexistent-domain-12345.com': null // Will throw DNS error
};

export const dnsCheckRequests = [
  {
    domain: 'example.com',
    serverIds: ['1', '2']
  },
  {
    domain: 'google.com',
    serverIds: ['1', '2', '3']
  },
  {
    domain: 'localhost',
    serverIds: ['1']
  }
];

export const expectedDnsResults = {
  'example.com': {
    domain: 'example.com',
    results: [
      {
        serverId: '1',
        serverName: 'Production Server',
        expectedIP: '192.168.1.100',
        actualIPs: ['93.184.216.34'],
        matches: false,
        error: null
      },
      {
        serverId: '2',
        serverName: 'Staging Server', 
        expectedIP: '192.168.1.101',
        actualIPs: ['93.184.216.34'],
        matches: false,
        error: null
      }
    ]
  }
};

export const rateLimitTestData = {
  domain: 'test-domain.com',
  serverIds: ['1'],
  requestCount: 15 // Exceeds typical rate limit of 10
};

export const maliciousInputs = [
  { name: '<script>alert("xss")</script>', ip: '192.168.1.1' },
  { name: 'Server', ip: '192.168.1.1; rm -rf /' },
  { name: '../../etc/passwd', ip: '192.168.1.1' },
  { name: 'Server'.repeat(1000), ip: '192.168.1.1' } // Very long name
];

export const edgeCaseInputs = [
  { name: 'Server-With-Dashes', ip: '0.0.0.0' },
  { name: 'Server_With_Underscores', ip: '255.255.255.255' },
  { name: 'Server With Spaces', ip: '127.0.0.1' },
  { name: 'Sërver-Ünïcode', ip: '192.168.1.1' }
];

// Helper function to create server with random UUID
export function createMockServer(overrides = {}) {
  return {
    id: Math.random().toString(36).substr(2, 9),
    name: 'Mock Server',
    ip: '192.168.1.100',
    ...overrides
  };
}

// Helper function to create DNS check response
export function createMockDnsResponse(domain, servers, actualIPs = []) {
  return {
    domain,
    timestamp: new Date(),
    results: servers.map(server => ({
      serverId: server.id,
      serverName: server.name,
      expectedIP: server.ip,
      actualIPs,
      matches: actualIPs.includes(server.ip),
      error: null
    }))
  };
}

// Helper function to simulate DNS errors
export function createDnsErrorResponse(domain, servers, errorMessage = 'DNS resolution failed') {
  return {
    domain,
    timestamp: new Date(),
    results: servers.map(server => ({
      serverId: server.id,
      serverName: server.name,
      expectedIP: server.ip,
      actualIPs: [],
      matches: false,
      error: errorMessage
    }))
  };
}