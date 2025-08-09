# DNS Checker - Testing Guide

This document provides comprehensive information about testing the DNS Checker application, including setup, running tests, and understanding test coverage.

## Table of Contents

1. [Testing Overview](#testing-overview)
2. [Test Architecture](#test-architecture)
3. [Quick Start](#quick-start)
4. [Backend Testing](#backend-testing)
5. [Frontend Testing](#frontend-testing)
6. [Integration Testing](#integration-testing)
7. [End-to-End Testing](#end-to-end-testing)
8. [Docker Test Environment](#docker-test-environment)
9. [Test Coverage](#test-coverage)
10. [CI/CD Integration](#cicd-integration)
11. [Troubleshooting](#troubleshooting)
12. [Best Practices](#best-practices)

## Testing Overview

The DNS Checker application uses a comprehensive testing strategy following the test pyramid:

- **Unit Tests (Base)**: Fast, isolated tests for individual functions and components
- **Integration Tests (Middle)**: API endpoint testing with real HTTP calls
- **End-to-End Tests (Top)**: Full user workflow testing with Playwright

### Testing Stack

**Backend Testing:**
- **Framework**: Jest 29.7.0
- **HTTP Testing**: Supertest 6.3.3
- **Mocking**: Jest built-in mocks
- **Coverage**: Jest coverage with v8 provider

**Frontend Testing:**
- **Framework**: Vitest 1.6.0
- **Component Testing**: React Testing Library 14.3.1
- **User Interactions**: Testing Library User Event 14.5.2
- **Mocking**: MSW (Mock Service Worker) 2.3.1
- **Coverage**: Vitest with v8 provider

**End-to-End Testing:**
- **Framework**: Playwright 1.40.0
- **Browsers**: Chromium, Firefox, WebKit
- **Mobile Testing**: iOS Safari, Android Chrome

## Test Architecture

```
dns-checker/
├── backend/
│   ├── src/
│   │   ├── services/
│   │   │   ├── dnsService.test.js
│   │   │   ├── validationService.test.js
│   │   │   └── ...
│   │   └── storage/
│   │       └── memoryStore.test.js
│   ├── tests/
│   │   ├── fixtures/
│   │   │   └── testData.js
│   │   ├── integration/
│   │   │   └── api.test.js
│   │   └── utils/
│   │       └── testHelpers.js
│   ├── jest.config.js
│   └── Dockerfile.test
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ServerList.test.tsx
│   │   │   ├── DomainChecker.test.tsx
│   │   │   └── ResultsPanel.test.tsx
│   │   ├── services/
│   │   │   └── api.test.ts
│   │   └── test/
│   │       ├── mocks/
│   │       │   └── server.ts
│   │       └── utils/
│   │           └── testHelpers.tsx
│   ├── vitest.config.ts
│   └── Dockerfile.test
├── tests/
│   └── e2e/
│       ├── tests/
│       │   └── dns-checker.spec.ts
│       ├── playwright.config.ts
│       └── package.json
├── scripts/
│   └── test.sh
└── docker-compose.test.yml
```

## Quick Start

### Prerequisites

- Docker and Docker Compose installed
- Node.js 18+ (for local development)
- 8GB+ RAM recommended for full test suite

### Run All Tests

```bash
# Using the test script (recommended)
./scripts/test.sh all

# Or using Docker Compose directly
docker-compose -f docker-compose.test.yml --profile test up --abort-on-container-exit
```

### Run Specific Test Suites

```bash
# Unit tests only
./scripts/test.sh unit

# Integration tests only
./scripts/test.sh integration

# E2E tests only
./scripts/test.sh e2e

# With coverage
./scripts/test.sh coverage

# Quick smoke tests
./scripts/test.sh smoke
```

## Backend Testing

### Test Structure

Backend tests are organized by type:
- **Unit Tests**: Co-located with source files (e.g., `dnsService.test.js`)
- **Integration Tests**: In `tests/integration/`
- **Test Fixtures**: In `tests/fixtures/`
- **Test Utilities**: In `tests/utils/`

### Running Backend Tests

```bash
# In backend directory
cd backend

# Install dependencies
npm install

# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run in watch mode
npm run test:watch

# Run specific test file
npm test -- dnsService.test.js
```

### Backend Test Coverage Areas

1. **DNS Service** (`src/services/dnsService.test.js`)
   - DNS resolution with caching
   - Error handling (ENOTFOUND, timeout, network errors)
   - Cache management and expiration
   - Domain checking against multiple servers

2. **Validation Service** (`src/services/validationService.test.js`)
   - Server data validation (name, IP format)
   - Domain name validation
   - DNS check request validation
   - Input sanitization and XSS prevention

3. **Memory Store** (`src/storage/memoryStore.test.js`)
   - CRUD operations for servers
   - Unique ID generation
   - Concurrent operations handling
   - Performance with large datasets

4. **API Integration** (`tests/integration/api.test.js`)
   - Server management endpoints
   - DNS check endpoints
   - Error handling and status codes
   - Rate limiting
   - CORS configuration

### Example Backend Test

```javascript
// DNS Service unit test example
test('should resolve domain successfully', async () => {
  const domain = 'example.com';
  const expectedIPs = ['93.184.216.34'];
  
  mockResolve4.mockResolvedValueOnce(expectedIPs);
  
  const result = await dnsService.resolveDomain(domain);
  
  expect(result).toEqual(expectedIPs);
  expect(mockResolve4).toHaveBeenCalledWith(domain);
});
```

## Frontend Testing

### Test Structure

Frontend tests use Vitest and React Testing Library:
- **Component Tests**: Test React components in isolation
- **Service Tests**: Test API service and utility functions
- **Integration Tests**: Test component interactions
- **Mock Server**: MSW for API mocking

### Running Frontend Tests

```bash
# In frontend directory
cd frontend

# Install dependencies
npm install

# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run with UI
npm run test:ui

# Run specific test
npm test ServerList.test.tsx
```

### Frontend Test Coverage Areas

1. **ServerList Component** (`src/components/ServerList.test.tsx`)
   - Server form validation and submission
   - Server deletion with confirmation
   - Loading states and error handling
   - Accessibility and keyboard navigation

2. **DomainChecker Component** (`src/components/DomainChecker.test.tsx`)
   - Domain input validation
   - Server selection (individual and "Check All")
   - DNS check execution and loading states
   - Results handling and error states

3. **ResultsPanel Component** (`src/components/ResultsPanel.test.tsx`)
   - Results display and formatting
   - Export functionality
   - Copy-to-clipboard features
   - Empty states and error handling

4. **API Service** (`src/services/api.test.ts`)
   - HTTP request/response handling
   - Error parsing and status codes
   - Network error handling
   - Concurrent request handling

### Example Frontend Test

```typescript
// Component test example
test('should add server successfully', async () => {
  const { user } = render(<ServerList servers={[]} onServersChange={mockOnChange} />);
  
  await fillServerForm(user, 'Test Server', '192.168.1.1');
  await submitForm(user);
  
  await waitFor(() => {
    expect(mockOnChange).toHaveBeenCalled();
  });
  
  expectToastSuccess();
});
```

## Integration Testing

Integration tests verify API endpoints with real HTTP calls using supertest.

### Running Integration Tests

```bash
# Using test script
./scripts/test.sh integration

# Using Docker Compose
docker-compose -f docker-compose.test.yml --profile integration up --abort-on-container-exit
```

### Integration Test Scenarios

1. **Server Management API**
   - GET /api/servers (list servers)
   - POST /api/servers (create server)
   - DELETE /api/servers/:id (delete server)

2. **DNS Check API**
   - POST /api/dns/check (perform DNS check)
   - Error handling and validation
   - Rate limiting behavior

3. **Error Handling**
   - 404 for unknown endpoints
   - Malformed JSON requests
   - Large payload handling
   - CORS preflight requests

## End-to-End Testing

E2E tests use Playwright to test complete user workflows across multiple browsers.

### Running E2E Tests

```bash
# Using test script
./scripts/test.sh e2e

# Using Docker Compose
docker-compose -f docker-compose.test.yml --profile e2e up --abort-on-container-exit

# In e2e directory (local development)
cd tests/e2e
npm test

# Run with UI
npm run test:ui

# Run in headed mode
npm run test:headed
```

### E2E Test Scenarios

1. **Application Layout**
   - Main application elements rendering
   - Responsive design on mobile devices
   - Navigation and accessibility

2. **Server Management Workflow**
   - Add new servers with validation
   - Delete servers with confirmation
   - Form validation and error handling

3. **DNS Checking Workflow**
   - Domain input and validation
   - Server selection (individual and bulk)
   - DNS check execution and results display

4. **Error Handling**
   - Network errors and timeouts
   - Invalid input handling
   - Server connection issues

5. **Performance and Usability**
   - Page load times
   - Keyboard navigation
   - Large dataset handling

### Example E2E Test

```typescript
// E2E test example
test('should perform complete DNS check workflow', async ({ page }) => {
  await page.goto('/');
  
  // Add a server
  await page.getByLabel(/server name/i).fill('Test Server');
  await page.getByLabel(/ip address/i).fill('192.168.1.100');
  await page.getByRole('button', { name: /add server/i }).click();
  
  // Perform DNS check
  await page.getByLabel(/domain name/i).fill('example.com');
  await page.getByLabel('Test Server').check();
  await page.getByRole('button', { name: /check dns/i }).click();
  
  // Verify results
  await expect(page.getByText('DNS Check Results')).toBeVisible();
  await expect(page.getByText('Test Server')).toBeVisible();
});
```

## Docker Test Environment

The Docker test environment provides isolated, reproducible testing across different scenarios.

### Test Profiles

- **test**: Unit tests only
- **integration**: Integration tests with services
- **e2e**: End-to-end tests with full stack
- **report**: Test report generation

### Docker Commands

```bash
# Run unit tests
docker-compose -f docker-compose.test.yml --profile test up --abort-on-container-exit

# Run integration tests
docker-compose -f docker-compose.test.yml --profile integration up --abort-on-container-exit

# Run E2E tests
docker-compose -f docker-compose.test.yml --profile e2e up --abort-on-container-exit

# Generate reports
docker-compose -f docker-compose.test.yml --profile report up --abort-on-container-exit

# Clean up
docker-compose -f docker-compose.test.yml down --volumes --remove-orphans
```

### Test Container Features

- **Isolated networks** for test environments
- **Health checks** for service readiness
- **Volume mounts** for live code updates
- **Coverage collection** and report generation
- **Parallel execution** support

## Test Coverage

### Coverage Targets

- **Backend**: ≥85% code coverage (lines, functions, branches, statements)
- **Frontend**: ≥80% component and service coverage
- **Integration**: 100% API endpoint coverage

### Viewing Coverage Reports

```bash
# Generate coverage
./scripts/test.sh coverage

# View reports
open backend/coverage/lcov-report/index.html
open frontend/coverage/index.html
```

### Coverage Configuration

**Backend** (`jest.config.js`):
```javascript
coverageThreshold: {
  global: {
    branches: 85,
    functions: 85,
    lines: 85,
    statements: 85
  }
}
```

**Frontend** (`vitest.config.ts`):
```typescript
coverage: {
  thresholds: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80
    }
  }
}
```

## CI/CD Integration

### GitHub Actions Example

```yaml
name: Test Suite

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Docker
        uses: docker/setup-buildx-action@v2
      
      - name: Run Unit Tests
        run: ./scripts/test.sh unit
      
      - name: Run Integration Tests
        run: ./scripts/test.sh integration
      
      - name: Run E2E Tests
        run: ./scripts/test.sh e2e
      
      - name: Upload Coverage
        uses: codecov/codecov-action@v3
        with:
          files: backend/coverage/lcov.info,frontend/coverage/lcov.info
```

### Jenkins Pipeline Example

```groovy
pipeline {
  agent any
  
  stages {
    stage('Unit Tests') {
      steps {
        sh './scripts/test.sh unit'
      }
      post {
        always {
          publishHTML([
            allowMissing: false,
            alwaysLinkToLastBuild: true,
            keepAll: true,
            reportDir: 'backend/coverage/lcov-report',
            reportFiles: 'index.html',
            reportName: 'Backend Coverage Report'
          ])
        }
      }
    }
    
    stage('Integration Tests') {
      steps {
        sh './scripts/test.sh integration'
      }
    }
    
    stage('E2E Tests') {
      steps {
        sh './scripts/test.sh e2e'
      }
      post {
        always {
          publishHTML([
            allowMissing: false,
            alwaysLinkToLastBuild: true,
            keepAll: true,
            reportDir: 'playwright-report',
            reportFiles: 'index.html',
            reportName: 'E2E Test Report'
          ])
        }
      }
    }
  }
}
```

## Troubleshooting

### Common Issues

1. **Docker Permission Issues**
   ```bash
   # Add user to docker group
   sudo usermod -aG docker $USER
   # Logout and login again
   ```

2. **Port Conflicts**
   ```bash
   # Check for processes using ports
   ss -tulpn | grep :3001
   ss -tulpn | grep :5173
   
   # Kill processes if needed
   sudo pkill -f "node"
   ```

3. **DNS Resolution in Docker**
   ```bash
   # Check DNS resolution
   docker run --rm alpine nslookup example.com
   
   # Use host network mode if needed
   docker run --network host ...
   ```

4. **Memory Issues**
   ```bash
   # Check Docker memory limits
   docker system df
   docker system prune
   
   # Increase Docker memory allocation
   # Docker Desktop: Settings > Resources > Memory
   ```

5. **Test Timeouts**
   ```javascript
   // Increase test timeout
   test('slow test', async () => {
     // test code
   }, 30000); // 30 seconds
   
   // Or globally in config
   testTimeout: 30000
   ```

### Debug Mode

```bash
# Run tests with debug output
DEBUG=* ./scripts/test.sh unit

# Run specific test in debug mode
npm test -- --verbose dnsService.test.js

# E2E debug mode
cd tests/e2e
npm run test:debug
```

## Best Practices

### Writing Tests

1. **Descriptive Test Names**
   ```javascript
   // Good
   test('should return validation error for invalid IP address format', () => {})
   
   // Bad
   test('validation test', () => {})
   ```

2. **AAA Pattern** (Arrange, Act, Assert)
   ```javascript
   test('should add server successfully', async () => {
     // Arrange
     const serverData = { name: 'Test', ip: '192.168.1.1' };
     
     // Act
     const result = await api.servers.add(serverData);
     
     // Assert
     expect(result).toHaveProperty('id');
     expect(result.name).toBe(serverData.name);
   });
   ```

3. **Test Independence**
   ```javascript
   beforeEach(() => {
     // Reset state before each test
     memoryStore.clear();
     jest.clearAllMocks();
   });
   ```

4. **Meaningful Assertions**
   ```javascript
   // Good
   expect(response.status).toBe(201);
   expect(response.body).toMatchObject({
     id: expect.any(String),
     name: 'Test Server'
   });
   
   // Bad
   expect(response).toBeDefined();
   ```

### Mock Strategy

1. **Mock External Dependencies**
   ```javascript
   // Mock DNS module
   jest.mock('dns', () => ({
     promises: {
       resolve4: jest.fn()
     }
   }));
   ```

2. **Use MSW for HTTP Mocking**
   ```typescript
   // Setup MSW handlers
   const handlers = [
     rest.get('/api/servers', (req, res, ctx) => {
       return res(ctx.json(mockServers));
     })
   ];
   ```

3. **Avoid Over-Mocking**
   - Mock only what you need to isolate the unit under test
   - Use real implementations when possible for integration tests

### Performance Optimization

1. **Parallel Test Execution**
   ```javascript
   // Jest
   module.exports = {
     maxWorkers: '50%'
   };
   
   // Vitest
   export default defineConfig({
     test: {
       threads: true
     }
   });
   ```

2. **Test Data Management**
   ```javascript
   // Use factories for test data
   const createMockServer = (overrides = {}) => ({
     id: uuid(),
     name: 'Default Server',
     ip: '192.168.1.1',
     ...overrides
   });
   ```

3. **Cleanup Resources**
   ```javascript
   afterEach(async () => {
     await cleanup();
     jest.clearAllMocks();
   });
   ```

### Maintenance

1. **Regular Test Review**
   - Remove obsolete tests
   - Update tests when requirements change
   - Refactor duplicated test code

2. **Coverage Monitoring**
   - Monitor coverage trends
   - Investigate coverage drops
   - Add tests for uncovered code paths

3. **Performance Monitoring**
   - Track test execution times
   - Optimize slow tests
   - Parallelize where possible

## Conclusion

This testing guide provides a comprehensive approach to testing the DNS Checker application. The multi-layered testing strategy ensures reliability, maintainability, and confidence in deployments.

For questions or improvements to this testing guide, please refer to the project documentation or create an issue in the project repository.