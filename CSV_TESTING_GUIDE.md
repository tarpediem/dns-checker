# CSV Upload Feature - Comprehensive Testing Guide

This document outlines the complete testing strategy for the CSV upload feature in the DNS Checker application, covering unit tests, integration tests, E2E tests, and performance testing.

## Test Architecture Overview

The testing pyramid follows these layers:

1. **Unit Tests** (70%): Fast, isolated tests for individual components
2. **Integration Tests** (20%): API endpoint testing and component integration
3. **E2E Tests** (10%): Complete user workflow testing with real browsers

## Test Coverage Areas

### 1. Backend API Tests

#### Server Bulk Import Tests (`/api/servers/bulk-import`)
- **File**: `/backend/tests/integration/csv-bulk-import.test.js`
- **Coverage**: 
  - Valid CSV processing with multiple servers
  - Mixed valid/invalid data handling
  - CSV format validation (headers, structure)
  - File size and type validation
  - Concurrent upload handling
  - Rate limiting
  - Security (malicious content, XSS, SQL injection)
  - Row limits and performance boundaries

#### Domain Bulk Check Tests (`/api/dns/bulk-check`)
- **File**: `/backend/tests/integration/csv-bulk-dns-check.test.js`
- **Coverage**:
  - DNS resolution with multiple domains
  - DNS failure handling (ENOTFOUND, ETIMEOUT)
  - Domain validation (format, server existence)
  - Concurrent DNS resolution
  - Performance with large domain lists
  - Match/mismatch detection accuracy

#### Multipart File Upload Tests
- **File**: `/backend/tests/integration/multipart-file-upload.test.js`
- **Coverage**:
  - File field validation (`csvFile` field name)
  - MIME type handling (text/csv, application/csv)
  - File size limits (5MB default)
  - Filename sanitization and security
  - Content encoding (UTF-8, BOM, line endings)
  - Malformed multipart data handling

#### Error Scenarios Tests
- **File**: `/backend/tests/integration/csv-error-scenarios.test.js`
- **Coverage**:
  - CSV format errors (malformed, empty, inconsistent)
  - Server validation errors (duplicates, invalid IPs)
  - Domain validation errors (invalid formats, nonexistent servers)
  - DNS resolution failures
  - Unicode and special character handling
  - Security threat mitigation

#### Performance Tests
- **File**: `/backend/tests/integration/csv-performance.test.js`
- **Coverage**:
  - Large dataset processing (1000-5000+ records)
  - Concurrent upload handling
  - Memory usage optimization
  - Processing time scaling
  - DNS resolution performance
  - Resource cleanup verification

### 2. Frontend Component Tests

#### CSV Utility Functions
- **File**: `/frontend/src/utils/csvUtils.test.ts`
- **Coverage**:
  - CSV parsing with various formats
  - Server data validation
  - Domain data validation
  - File size formatting
  - Sample CSV generation
  - Unicode and special character handling

#### CSV Upload Modal
- **File**: `/frontend/src/components/CSVUploadModal.test.tsx`
- **Coverage**:
  - File selection (input and drag-drop)
  - File validation (type, size)
  - Upload progress and error states
  - Sample CSV download
  - Modal interactions (open/close)
  - Accessibility features

#### Bulk Results Modal
- **File**: `/frontend/src/components/BulkResultsModal.test.tsx`
- **Coverage**:
  - Results display (servers and domains)
  - Expandable row details
  - Statistics summary
  - Export functionality
  - Copy to clipboard
  - Error message display

### 3. Integration Tests

#### CSV Upload Flow
- **File**: `/frontend/src/test/integration/csv-upload-flow.test.tsx`
- **Coverage**:
  - Complete server import workflow
  - Complete domain check workflow
  - API integration with mock responses
  - Error handling and recovery
  - Network failure scenarios
  - Concurrent operations

### 4. End-to-End Tests

#### Complete User Workflows
- **File**: `/frontend/src/test/e2e/csv-upload.spec.ts`
- **Coverage**:
  - Full server import workflow
  - Full domain check workflow
  - File drag-and-drop functionality
  - Results modal interactions
  - Error feedback and recovery
  - Cross-browser compatibility
  - Accessibility compliance
  - Performance under load

## Test Data and Fixtures

### Test Data Files
- **`csvTestData.js`**: Comprehensive test data fixtures
  - Valid server and domain CSV data
  - Invalid data with expected errors
  - Edge cases (Unicode, quotes, large files)
  - Mock DNS responses
  - Performance test datasets

### Helper Functions
- **`testHelpers.js`**: Utility functions for testing
  - CSV file creation and cleanup
  - Mock request/response objects
  - DNS mocking utilities
  - Performance measurement tools
  - Validation helpers

## Running Tests

### Backend Tests
```bash
# Run all backend tests
cd backend && npm test

# Run specific test suites
npm test -- csv-bulk-import.test.js
npm test -- csv-bulk-dns-check.test.js
npm test -- multipart-file-upload.test.js
npm test -- csv-error-scenarios.test.js
npm test -- csv-performance.test.js

# Run with coverage
npm run test:coverage

# Run in watch mode
npm run test:watch
```

### Frontend Tests
```bash
# Run all frontend tests
cd frontend && npm test

# Run specific test files
npm test csvUtils.test.ts
npm test CSVUploadModal.test.tsx
npm test BulkResultsModal.test.tsx

# Run with coverage
npm run test:coverage

# Run in UI mode
npm run test:ui
```

### E2E Tests
```bash
# Run E2E tests with Playwright
npx playwright test csv-upload.spec.ts

# Run with UI
npx playwright test --ui

# Run specific browsers
npx playwright test --project=chromium
npx playwright test --project=firefox
npx playwright test --project=webkit
```

## Test Configuration

### Jest Configuration (Backend)
```javascript
// backend/jest.config.js
export default {
  testEnvironment: 'node',
  setupFilesAfterEnv: ['<rootDir>/tests/setup.js'],
  testMatch: ['**/*.test.js'],
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/index.js',
    '!src/**/*.test.js'
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80
    }
  }
};
```

### Vitest Configuration (Frontend)
```typescript
// frontend/vitest.config.ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    coverage: {
      reporter: ['text', 'json', 'html'],
      threshold: {
        global: {
          branches: 80,
          functions: 80,
          lines: 80,
          statements: 80
        }
      }
    }
  }
});
```

### Playwright Configuration
```typescript
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './src/test/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
  },
});
```

## Performance Benchmarks

### Expected Performance Metrics

#### Server Import Performance
- **100 servers**: < 500ms processing
- **1000 servers**: < 2s processing
- **5000 servers**: < 10s processing (or rejected with appropriate error)

#### Domain Check Performance
- **10 domains**: < 2s processing
- **50 domains**: < 10s processing
- **100 domains**: < 20s processing

#### Concurrent Operations
- **3 simultaneous uploads**: Should handle gracefully
- **10+ simultaneous uploads**: Rate limiting should engage

#### Memory Usage
- **1000 servers**: < 50MB memory increase
- **5000 servers**: < 200MB memory increase

## Security Testing Checklist

- [ ] File type validation (only .csv accepted)
- [ ] File size limits enforced (5MB default)
- [ ] CSV injection prevention (=, +, -, @ prefixes)
- [ ] XSS prevention in server names
- [ ] SQL injection prevention
- [ ] Path traversal prevention
- [ ] Unicode handling safety
- [ ] Input sanitization
- [ ] Rate limiting functional
- [ ] CORS configuration correct

## Accessibility Testing

- [ ] Keyboard navigation works
- [ ] Screen reader compatibility
- [ ] Color contrast sufficient
- [ ] Error messages clear and descriptive
- [ ] Loading states announced
- [ ] Success/failure feedback provided

## Browser Compatibility

### Supported Browsers
- **Chrome**: Latest 2 versions
- **Firefox**: Latest 2 versions
- **Safari**: Latest 2 versions
- **Edge**: Latest 2 versions

### Mobile Support
- **iOS Safari**: Latest version
- **Android Chrome**: Latest version

## CI/CD Integration

### Test Pipeline
```yaml
# Example GitHub Actions workflow
name: CSV Upload Tests
on: [push, pull_request]

jobs:
  backend-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: cd backend && npm ci
      - run: cd backend && npm run test:coverage

  frontend-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: cd frontend && npm ci
      - run: cd frontend && npm run test:coverage

  e2e-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: cd frontend && npm ci
      - run: cd backend && npm ci
      - run: npx playwright install
      - run: npm run test:e2e
```

## Monitoring and Alerts

### Key Metrics to Monitor
- Upload success/failure rates
- Processing time trends
- Memory usage patterns
- DNS resolution performance
- Error rate by validation type

### Alert Thresholds
- **Error rate > 5%**: Investigation needed
- **Processing time > 2x baseline**: Performance issue
- **Memory usage > 500MB**: Memory leak potential
- **DNS timeout rate > 10%**: Network issues

## Troubleshooting Common Issues

### Test Failures
1. **Timeout errors**: Increase Jest/Playwright timeouts for performance tests
2. **Memory errors**: Check for proper cleanup in test helpers
3. **Network errors**: Verify mock DNS responses are configured
4. **File system errors**: Ensure test file cleanup is working

### Performance Issues
1. **Slow CSV processing**: Check for N+1 queries in validation
2. **High memory usage**: Verify streaming is implemented correctly
3. **DNS bottlenecks**: Check concurrent resolution limits

### Setup Issues
1. **Missing dependencies**: Run `npm install` in all directories
2. **Port conflicts**: Check that test servers use available ports
3. **Permission errors**: Ensure test directories are writable

## Future Enhancements

### Planned Test Improvements
- [ ] Visual regression testing for UI components
- [ ] Load testing with realistic user patterns
- [ ] Chaos engineering for resilience testing
- [ ] A/B testing framework for UX improvements
- [ ] Automated security scanning integration
- [ ] Performance regression detection

### Monitoring Enhancements
- [ ] Real-time performance dashboards
- [ ] User experience metrics (Core Web Vitals)
- [ ] Error tracking and alerting
- [ ] Usage analytics and insights