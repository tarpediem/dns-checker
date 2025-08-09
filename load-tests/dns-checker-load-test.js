import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('error_rate');
const dnsResolutionTime = new Trend('dns_resolution_time');
const apiResponseTime = new Trend('api_response_time');
const concurrentUsers = new Counter('concurrent_users');

// Test configuration
export const options = {
  stages: [
    // Ramp-up
    { duration: '30s', target: 10 },   // Ramp to 10 users
    { duration: '1m', target: 50 },    // Ramp to 50 users
    { duration: '2m', target: 100 },   // Ramp to 100 users
    
    // Sustained load
    { duration: '5m', target: 100 },   // Stay at 100 users
    
    // Peak load
    { duration: '30s', target: 200 },  // Spike to 200 users
    { duration: '1m', target: 200 },   // Stay at peak
    
    // Ramp-down
    { duration: '30s', target: 0 },    // Ramp down to 0
  ],
  
  thresholds: {
    http_req_duration: ['p(95)<2000'], // 95% of requests under 2s
    error_rate: ['rate<0.05'],          // Error rate under 5%
    dns_resolution_time: ['p(95)<3000'], // DNS resolution under 3s
  },
};

const BASE_URL = __ENV.API_URL || 'http://localhost:3001';

// Test data
const testServers = [
  { name: 'Google DNS', ip: '8.8.8.8' },
  { name: 'Cloudflare DNS', ip: '1.1.1.1' },
  { name: 'OpenDNS', ip: '208.67.222.222' },
];

const testDomains = [
  'google.com',
  'github.com',
  'stackoverflow.com',
  'npmjs.com',
  'nodejs.org',
  'cloudflare.com',
  'amazon.com',
  'microsoft.com',
];

export default function() {
  concurrentUsers.add(1);
  
  // Test 1: Health check
  const healthResponse = http.get(`${BASE_URL}/health`);
  check(healthResponse, {
    'health check status is 200': (r) => r.status === 200,
    'health check response time < 500ms': (r) => r.timings.duration < 500,
  });
  
  // Test 2: Get servers list
  const serversResponse = http.get(`${BASE_URL}/api/servers`);
  check(serversResponse, {
    'servers list status is 200': (r) => r.status === 200,
    'servers response time < 200ms': (r) => r.timings.duration < 200,
  });
  
  apiResponseTime.add(serversResponse.timings.duration);
  
  // Test 3: Add a server (random to avoid conflicts)
  const randomServer = testServers[Math.floor(Math.random() * testServers.length)];
  const serverName = `${randomServer.name}-${Math.random().toString(36).substring(7)}`;
  
  const addServerResponse = http.post(`${BASE_URL}/api/servers`, 
    JSON.stringify({
      name: serverName,
      ip: randomServer.ip
    }), 
    {
      headers: { 'Content-Type': 'application/json' }
    }
  );
  
  const serverAdded = check(addServerResponse, {
    'server creation status is 201': (r) => r.status === 201,
    'server creation response time < 500ms': (r) => r.timings.duration < 500,
  });
  
  if (!serverAdded) {
    errorRate.add(1);
  }
  
  // Test 4: DNS resolution check
  const randomDomain = testDomains[Math.floor(Math.random() * testDomains.length)];
  const dnsCheckStart = Date.now();
  
  const dnsCheckResponse = http.post(`${BASE_URL}/api/dns/check`,
    JSON.stringify({
      domain: randomDomain,
      serverIds: [] // Check against all servers
    }),
    {
      headers: { 'Content-Type': 'application/json' }
    }
  );
  
  const dnsCheckTime = Date.now() - dnsCheckStart;
  dnsResolutionTime.add(dnsCheckTime);
  
  const dnsCheckSuccess = check(dnsCheckResponse, {
    'DNS check status is 200': (r) => r.status === 200,
    'DNS check response time < 3000ms': (r) => r.timings.duration < 3000,
    'DNS check returns results': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.results && Array.isArray(body.results);
      } catch {
        return false;
      }
    }
  });
  
  if (!dnsCheckSuccess) {
    errorRate.add(1);
  }
  
  // Test 5: Performance metrics endpoint
  const metricsResponse = http.get(`${BASE_URL}/metrics`);
  check(metricsResponse, {
    'metrics endpoint status is 200': (r) => r.status === 200,
    'metrics response time < 1000ms': (r) => r.timings.duration < 1000,
  });
  
  // Clean up: delete the server we created
  if (addServerResponse.status === 201) {
    try {
      const serverData = JSON.parse(addServerResponse.body);
      if (serverData.server && serverData.server.id) {
        const deleteResponse = http.del(`${BASE_URL}/api/servers/${serverData.server.id}`);
        check(deleteResponse, {
          'server deletion status is 200': (r) => r.status === 200,
        });
      }
    } catch (error) {
      // Ignore cleanup errors
    }
  }
  
  // Random sleep between 1-3 seconds to simulate real user behavior
  sleep(Math.random() * 2 + 1);
}

export function handleSummary(data) {
  return {
    'load-test-results.json': JSON.stringify(data, null, 2),
    'load-test-summary.html': generateHTMLReport(data),
  };
}

function generateHTMLReport(data) {
  const { metrics } = data;
  
  return `
<!DOCTYPE html>
<html>
<head>
    <title>DNS Checker Load Test Results</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .metric { margin: 10px 0; padding: 10px; background: #f5f5f5; border-radius: 5px; }
        .pass { background: #d4edda; border-left: 4px solid #28a745; }
        .fail { background: #f8d7da; border-left: 4px solid #dc3545; }
        .warn { background: #fff3cd; border-left: 4px solid #ffc107; }
    </style>
</head>
<body>
    <h1>DNS Checker Load Test Results</h1>
    <h2>Key Metrics</h2>
    
    <div class="metric ${metrics.http_req_duration.values.p95 < 2000 ? 'pass' : 'fail'}">
        <strong>Response Time (95th percentile):</strong> ${metrics.http_req_duration.values.p95.toFixed(2)}ms
        <br><em>Target: < 2000ms</em>
    </div>
    
    <div class="metric ${(metrics.error_rate?.values?.rate || 0) < 0.05 ? 'pass' : 'fail'}">
        <strong>Error Rate:</strong> ${((metrics.error_rate?.values?.rate || 0) * 100).toFixed(2)}%
        <br><em>Target: < 5%</em>
    </div>
    
    <div class="metric ${metrics.dns_resolution_time?.values?.p95 < 3000 ? 'pass' : 'warn'}">
        <strong>DNS Resolution Time (95th percentile):</strong> ${(metrics.dns_resolution_time?.values?.p95 || 0).toFixed(2)}ms
        <br><em>Target: < 3000ms</em>
    </div>
    
    <div class="metric">
        <strong>Total Requests:</strong> ${metrics.http_reqs.values.count}
    </div>
    
    <div class="metric">
        <strong>Requests per Second:</strong> ${metrics.http_reqs.values.rate.toFixed(2)}
    </div>
    
    <h2>Performance Summary</h2>
    <ul>
        <li>Average Response Time: ${metrics.http_req_duration.values.avg.toFixed(2)}ms</li>
        <li>Median Response Time: ${metrics.http_req_duration.values.p50.toFixed(2)}ms</li>
        <li>Maximum Response Time: ${metrics.http_req_duration.values.max.toFixed(2)}ms</li>
        <li>Total Test Duration: ${(data.state.testRunDurationMs / 1000).toFixed(2)}s</li>
    </ul>
    
    <p><em>Generated: ${new Date().toLocaleString()}</em></p>
</body>
</html>`;
}