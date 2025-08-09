// Global test setup
import { jest } from '@jest/globals';

// Increase test timeout for DNS operations
jest.setTimeout(10000);

// Mock DNS module for consistent testing
export const mockDnsResolve4 = jest.fn();
export const mockDnsLookup = jest.fn();

jest.unstable_mockModule('dns', () => ({
  promises: {
    resolve4: mockDnsResolve4,
    lookup: mockDnsLookup
  }
}));

// Global test cleanup
afterEach(() => {
  jest.clearAllMocks();
});

// Silence console logs in tests unless DEBUG=true
if (!process.env.DEBUG) {
  global.console = {
    ...console,
    log: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };
}