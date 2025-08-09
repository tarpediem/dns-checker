// Test utility functions for DNS Checker tests

import { jest } from '@jest/globals';

/**
 * Creates a mock Express request object
 */
export function createMockReq(overrides = {}) {
  return {
    body: {},
    params: {},
    query: {},
    headers: {},
    ip: '127.0.0.1',
    method: 'GET',
    url: '/',
    ...overrides
  };
}

/**
 * Creates a mock Express response object with jest spies
 */
export function createMockRes() {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
    end: jest.fn().mockReturnThis(),
    setHeader: jest.fn().mockReturnThis()
  };
  
  return res;
}

/**
 * Creates a mock Express next function
 */
export function createMockNext() {
  return jest.fn();
}

/**
 * Mock DNS promises with custom responses
 */
export function mockDnsWithResponses(responses) {
  const dns = await import('dns');
  
  dns.promises.resolve4.mockImplementation(async (domain) => {
    if (responses[domain] === null) {
      const error = new Error(`ENOTFOUND ${domain}`);
      error.code = 'ENOTFOUND';
      throw error;
    }
    
    if (responses[domain]) {
      return responses[domain];
    }
    
    // Default response for unknown domains
    throw new Error(`ENOTFOUND ${domain}`);
  });
}

/**
 * Wait for a specified number of milliseconds
 */
export function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Creates multiple rapid API requests for rate limiting tests
 */
export function createRapidRequests(app, endpoint, count = 10, data = {}) {
  const requests = [];
  
  for (let i = 0; i < count; i++) {
    requests.push(
      request(app)
        .post(endpoint)
        .send(data)
    );
  }
  
  return Promise.all(requests);
}

/**
 * Validates server object structure
 */
export function validateServerStructure(server) {
  expect(server).toHaveProperty('id');
  expect(server).toHaveProperty('name');
  expect(server).toHaveProperty('ip');
  expect(typeof server.id).toBe('string');
  expect(typeof server.name).toBe('string');
  expect(typeof server.ip).toBe('string');
}

/**
 * Validates DNS check response structure
 */
export function validateDnsResponseStructure(response) {
  expect(response).toHaveProperty('domain');
  expect(response).toHaveProperty('timestamp');
  expect(response).toHaveProperty('results');
  expect(Array.isArray(response.results)).toBe(true);
  
  response.results.forEach(result => {
    expect(result).toHaveProperty('serverId');
    expect(result).toHaveProperty('serverName');
    expect(result).toHaveProperty('expectedIP');
    expect(result).toHaveProperty('actualIPs');
    expect(result).toHaveProperty('matches');
    expect(Array.isArray(result.actualIPs)).toBe(true);
    expect(typeof result.matches).toBe('boolean');
  });
}

/**
 * Generates a valid IP address for testing
 */
export function generateValidIP() {
  const octets = Array.from({ length: 4 }, () => 
    Math.floor(Math.random() * 256)
  );
  return octets.join('.');
}

/**
 * Generates an invalid IP address for testing
 */
export function generateInvalidIP() {
  const invalidPatterns = [
    '999.999.999.999',
    '256.1.1.1',
    '1.1.1',
    'not-an-ip',
    '1.1.1.1.1',
    '192.168.1.-1'
  ];
  
  return invalidPatterns[Math.floor(Math.random() * invalidPatterns.length)];
}

/**
 * Creates a temporary test server for integration tests
 */
export async function createTestServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const port = server.address().port;
      resolve({ server, port, baseURL: `http://localhost:${port}` });
    });
  });
}

/**
 * Closes a test server gracefully
 */
export function closeTestServer(server) {
  return new Promise((resolve) => {
    server.close(resolve);
  });
}

/**
 * Asserts that an error has the expected properties
 */
export function expectErrorWithMessage(error, expectedMessage, expectedCode = null) {
  expect(error).toBeInstanceOf(Error);
  expect(error.message).toContain(expectedMessage);
  
  if (expectedCode) {
    expect(error.code).toBe(expectedCode);
  }
}

/**
 * Mock logger to capture log calls in tests
 */
export function createMockLogger() {
  return {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn()
  };
}

/**
 * Reset all test data and mocks
 */
export function resetTestEnvironment() {
  jest.clearAllMocks();
  jest.restoreAllMocks();
}

/**
 * Creates a temporary CSV file for testing
 */
export async function createTestCSVFile(filename, data) {
  const fs = await import('fs/promises');
  const path = await import('path');
  const os = await import('os');
  
  let csvContent;
  if (typeof data === 'string') {
    csvContent = data;
  } else if (Array.isArray(data)) {
    csvContent = data.map(row => row.join(',')).join('\n');
  } else {
    throw new Error('Data must be a string or array of arrays');
  }
  
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'csv-test-'));
  const filePath = path.join(tempDir, filename);
  
  await fs.writeFile(filePath, csvContent, 'utf8');
  return filePath;
}

/**
 * Creates an invalid CSV file for testing
 */
export async function createInvalidCSVFile(filename, type = 'malformed') {
  let content;
  
  switch (type) {
    case 'malformed':
      content = 'name,ip\n"unclosed quote,192.168.1.1\nvalid,192.168.1.2';
      break;
    case 'empty':
      content = '';
      break;
    case 'invalid_headers':
      content = 'wrong,headers\nServer,192.168.1.1';
      break;
    case 'inconsistent_columns':
      content = 'name,ip\nServer1,192.168.1.1\nServer2\nServer3,192.168.1.2,extra';
      break;
    default:
      content = 'invalid content';
  }
  
  return await createTestCSVFile(filename, content);
}

/**
 * Validates bulk response structure
 */
export function validateBulkResponseStructure(response) {
  expect(response).toHaveProperty('totalRows');
  expect(response).toHaveProperty('successCount');
  expect(response).toHaveProperty('errorCount');
  expect(response).toHaveProperty('processingTimeMs');
  expect(response).toHaveProperty('results');
  
  expect(typeof response.totalRows).toBe('number');
  expect(typeof response.successCount).toBe('number');
  expect(typeof response.errorCount).toBe('number');
  expect(typeof response.processingTimeMs).toBe('number');
  expect(Array.isArray(response.results)).toBe(true);
  
  // Validate individual results
  response.results.forEach(result => {
    expect(result).toHaveProperty('row');
    expect(result).toHaveProperty('success');
    expect(typeof result.row).toBe('number');
    expect(typeof result.success).toBe('boolean');
    
    if (result.success) {
      expect(result).toHaveProperty('data');
      expect(result.data).toBeTruthy();
    } else {
      expect(result).toHaveProperty('error');
      expect(typeof result.error).toBe('string');
    }
  });
}

/**
 * Validates server bulk import response
 */
export function validateServerBulkResponse(response) {
  validateBulkResponseStructure(response);
  
  response.results.forEach(result => {
    if (result.success && result.data) {
      expect(result.data).toHaveProperty('id');
      expect(result.data).toHaveProperty('name');
      expect(result.data).toHaveProperty('ip');
      expect(typeof result.data.id).toBe('string');
      expect(typeof result.data.name).toBe('string');
      expect(typeof result.data.ip).toBe('string');
    }
  });
}

/**
 * Validates domain bulk check response
 */
export function validateDomainBulkResponse(response) {
  validateBulkResponseStructure(response);
  
  // Additional properties specific to domain checks
  expect(response).toHaveProperty('matchCount');
  expect(response).toHaveProperty('mismatchCount');
  expect(response).toHaveProperty('dnsErrorCount');
  
  response.results.forEach(result => {
    if (result.success && result.data) {
      expect(result.data).toHaveProperty('domain');
      expect(result.data).toHaveProperty('server');
      expect(result.data).toHaveProperty('actualIPs');
      expect(result.data).toHaveProperty('matches');
      
      expect(typeof result.data.domain).toBe('string');
      expect(typeof result.data.matches).toBe('boolean');
      expect(Array.isArray(result.data.actualIPs)).toBe(true);
      
      if (result.data.server) {
        expect(result.data.server).toHaveProperty('name');
        expect(result.data.server).toHaveProperty('ip');
      }
    }
  });
}

/**
 * Creates mock multipart request for CSV upload
 */
export function createMockMultipartReq(csvContent, filename = 'test.csv') {
  const mockFile = {
    fieldname: 'csvFile',
    originalname: filename,
    encoding: '7bit',
    mimetype: 'text/csv',
    buffer: Buffer.from(csvContent, 'utf8'),
    size: Buffer.byteLength(csvContent, 'utf8')
  };
  
  return {
    ...createMockReq(),
    file: mockFile,
    files: { csvFile: mockFile }
  };
}

/**
 * Simulates DNS resolution delays for testing
 */
export function createDelayedDnsMock(domain, ips, delayMs = 100) {
  return jest.fn().mockImplementation(() => 
    new Promise(resolve => setTimeout(() => resolve(ips), delayMs))
  );
}

/**
 * Creates DNS error mock for specific domains
 */
export function createDnsErrorMock(domain, errorCode = 'ENOTFOUND') {
  return jest.fn().mockImplementation((lookupDomain) => {
    if (lookupDomain === domain) {
      const error = new Error(`${errorCode} ${domain}`);
      error.code = errorCode;
      return Promise.reject(error);
    }
    return Promise.resolve(['127.0.0.1']);
  });
}

/**
 * Generates performance test data
 */
export function generatePerformanceTestData(rowCount = 1000, type = 'server') {
  const data = [];
  
  if (type === 'server') {
    data.push(['name', 'ip']);
    for (let i = 0; i < rowCount; i++) {
      const octet3 = Math.floor(i / 256);
      const octet4 = i % 256;
      data.push([`Server ${i + 1}`, `10.${octet3}.${octet4 === 0 ? 1 : octet4}.1`]);
    }
  } else if (type === 'domain') {
    data.push(['domain', 'expected_server']);
    const servers = ['Server 1', 'Server 2', 'Server 3'];
    for (let i = 0; i < rowCount; i++) {
      const server = servers[i % servers.length];
      data.push([`domain${i + 1}.example.com`, server]);
    }
  }
  
  return data;
}

/**
 * Measures processing time for performance tests
 */
export function measureProcessingTime(fn) {
  return async (...args) => {
    const start = process.hrtime.bigint();
    const result = await fn(...args);
    const end = process.hrtime.bigint();
    const durationMs = Number((end - start) / BigInt(1000000));
    
    return { result, durationMs };
  };
}

/**
 * Simulates concurrent CSV uploads
 */
export async function simulateConcurrentUploads(app, endpoint, csvData, concurrency = 5) {
  const uploads = [];
  
  for (let i = 0; i < concurrency; i++) {
    const csvFile = await createTestCSVFile(`concurrent-${i}.csv`, csvData);
    uploads.push(
      request(app)
        .post(endpoint)
        .attach('csvFile', csvFile)
    );
  }
  
  return Promise.all(uploads);
}

/**
 * Cleanup temporary CSV files
 */
export async function cleanupCSVFiles(filePaths) {
  const fs = await import('fs/promises');
  const path = await import('path');
  
  for (const filePath of filePaths) {
    try {
      await fs.unlink(filePath);
      // Also try to remove the temp directory if it's empty
      const dir = path.dirname(filePath);
      try {
        await fs.rmdir(dir);
      } catch (e) {
        // Directory not empty or doesn't exist, ignore
      }
    } catch (error) {
      // File might not exist, ignore
    }
  }
}

/**
 * Validates CSV parsing error messages
 */
export function expectValidationError(response, expectedErrors) {
  expect(response.status).toBeOneOf([400, 207]);
  
  if (response.status === 400) {
    expect(response.body).toHaveProperty('error');
    expect(response.body.error).toContain('validation');
  } else {
    expect(response.body.errorCount).toBeGreaterThan(0);
    
    const actualErrors = response.body.results
      .filter(r => !r.success)
      .map(r => r.error);
    
    expectedErrors.forEach(expectedError => {
      expect(actualErrors.some(error => 
        error.toLowerCase().includes(expectedError.toLowerCase())
      )).toBe(true);
    });
  }
}

/**
 * Creates rate limiting test scenario
 */
export async function testRateLimit(app, endpoint, csvData, requestCount = 20) {
  const requests = [];
  
  for (let i = 0; i < requestCount; i++) {
    const csvFile = await createTestCSVFile(`rate-test-${i}.csv`, csvData);
    requests.push(
      request(app)
        .post(endpoint)
        .attach('csvFile', csvFile)
    );
  }
  
  const responses = await Promise.all(requests.map(req => 
    req.catch(err => ({ status: err.status, body: err.response?.body }))
  ));
  
  const successful = responses.filter(r => r.status === 207);
  const rateLimited = responses.filter(r => r.status === 429);
  
  return { successful, rateLimited, total: responses };
}