/**
 * Test fixtures for CSV upload functionality
 */

export const validServerCSVData = {
  headers: ['name', 'ip'],
  rows: [
    ['Web Server 1', '192.168.1.10'],
    ['Web Server 2', '192.168.1.11'],
    ['Database Server', '192.168.1.20'],
    ['Load Balancer', '192.168.1.30'],
    ['API Gateway', '10.0.0.5']
  ],
  csvContent: `name,ip
Web Server 1,192.168.1.10
Web Server 2,192.168.1.11
Database Server,192.168.1.20
Load Balancer,192.168.1.30
API Gateway,10.0.0.5`,
  expectedResults: [
    {
      row: 2,
      success: true,
      data: {
        name: 'Web Server 1',
        ip: '192.168.1.10'
      }
    },
    {
      row: 3,
      success: true,
      data: {
        name: 'Web Server 2',
        ip: '192.168.1.11'
      }
    },
    {
      row: 4,
      success: true,
      data: {
        name: 'Database Server',
        ip: '192.168.1.20'
      }
    },
    {
      row: 5,
      success: true,
      data: {
        name: 'Load Balancer',
        ip: '192.168.1.30'
      }
    },
    {
      row: 6,
      success: true,
      data: {
        name: 'API Gateway',
        ip: '10.0.0.5'
      }
    }
  ]
};

export const invalidServerCSVData = {
  headers: ['name', 'ip'],
  rows: [
    ['Valid Server', '192.168.1.10'],
    ['', '192.168.1.11'], // Missing name
    ['Invalid IP Server', '999.999.999.999'], // Invalid IP
    ['Negative IP', '192.168.-1.1'], // Negative octet
    ['Duplicate Name', '192.168.1.12'],
    ['Duplicate Name', '192.168.1.13'], // Duplicate name
    ['Unique Server', '192.168.1.10'], // Duplicate IP
    ['Special Chars <>', '192.168.1.14'], // Special characters in name
    ['Toolong'.repeat(20), '192.168.1.15'], // Very long name
    ['Empty IP Server', ''] // Empty IP
  ],
  csvContent: `name,ip
Valid Server,192.168.1.10
,192.168.1.11
Invalid IP Server,999.999.999.999
Negative IP,192.168.-1.1
Duplicate Name,192.168.1.12
Duplicate Name,192.168.1.13
Unique Server,192.168.1.10
Special Chars <>,192.168.1.14
${'Toolong'.repeat(20)},192.168.1.15
Empty IP Server,`,
  expectedErrors: [
    'Row 3: Server name is required',
    'Row 4: IP address "999.999.999.999" contains invalid octet "999"',
    'Row 5: IP address "192.168.-1.1" contains invalid octet "-1"',
    'Row 7: Duplicate server name "Duplicate Name"',
    'Row 8: Duplicate IP address "192.168.1.10"',
    'Row 9: Server name contains invalid characters',
    'Row 10: Server name is too long',
    'Row 11: IP address is required'
  ]
};

export const validDomainCSVData = {
  headers: ['domain', 'expected_server'],
  rows: [
    ['example.com', 'Web Server 1'],
    ['google.com', 'CDN Server'],
    ['github.com', 'Web Server 2'],
    ['stackoverflow.com', 'Web Server 1'],
    ['subdomain.example.org', 'Load Balancer']
  ],
  csvContent: `domain,expected_server
example.com,Web Server 1
google.com,CDN Server
github.com,Web Server 2
stackoverflow.com,Web Server 1
subdomain.example.org,Load Balancer`,
  availableServers: ['Web Server 1', 'Web Server 2', 'CDN Server', 'Load Balancer'],
  expectedResults: [
    {
      row: 2,
      success: true,
      data: {
        domain: 'example.com',
        expectedServer: 'Web Server 1'
      }
    },
    {
      row: 3,
      success: true,
      data: {
        domain: 'google.com',
        expectedServer: 'CDN Server'
      }
    },
    {
      row: 4,
      success: true,
      data: {
        domain: 'github.com',
        expectedServer: 'Web Server 2'
      }
    },
    {
      row: 5,
      success: true,
      data: {
        domain: 'stackoverflow.com',
        expectedServer: 'Web Server 1'
      }
    },
    {
      row: 6,
      success: true,
      data: {
        domain: 'subdomain.example.org',
        expectedServer: 'Load Balancer'
      }
    }
  ]
};

export const invalidDomainCSVData = {
  headers: ['domain', 'expected_server'],
  rows: [
    ['valid-domain.com', 'Web Server 1'],
    ['invalid..domain.com', 'Web Server 1'], // Double dots
    ['.invalid-domain.com', 'Web Server 1'], // Leading dot
    ['invalid-domain.com.', 'Web Server 1'], // Trailing dot
    ['domain with spaces.com', 'Web Server 1'], // Spaces
    ['short.c', 'Web Server 1'], // TLD too short
    ['', 'Web Server 1'], // Empty domain
    ['valid-domain2.com', 'Nonexistent Server'], // Server doesn't exist
    ['valid-domain3.com', ''], // Empty server
    ['duplicate.com', 'Web Server 1'],
    ['DUPLICATE.COM', 'Web Server 1'] // Case insensitive duplicate
  ],
  csvContent: `domain,expected_server
valid-domain.com,Web Server 1
invalid..domain.com,Web Server 1
.invalid-domain.com,Web Server 1
invalid-domain.com.,Web Server 1
domain with spaces.com,Web Server 1
short.c,Web Server 1
,Web Server 1
valid-domain2.com,Nonexistent Server
valid-domain3.com,
duplicate.com,Web Server 1
DUPLICATE.COM,Web Server 1`,
  availableServers: ['Web Server 1', 'Web Server 2'],
  expectedErrors: [
    'Row 3: Invalid domain format "invalid..domain.com"',
    'Row 4: Invalid domain format ".invalid-domain.com"',
    'Row 5: Invalid domain format "invalid-domain.com."',
    'Row 6: Invalid domain format "domain with spaces.com"',
    'Row 7: Invalid domain format "short.c"',
    'Row 8: Domain is required',
    'Row 9: Server "Nonexistent Server" does not exist',
    'Row 10: Expected server is required',
    'Row 12: Duplicate domain "DUPLICATE.COM"'
  ]
};

export const csvHeaderVariations = [
  {
    description: 'Standard headers',
    headers: ['name', 'ip'],
    valid: true
  },
  {
    description: 'Uppercase headers',
    headers: ['NAME', 'IP'],
    valid: true
  },
  {
    description: 'Mixed case headers',
    headers: ['Name', 'IP_Address'],
    valid: false // Exact match required
  },
  {
    description: 'Wrong headers',
    headers: ['server_name', 'server_ip'],
    valid: false
  },
  {
    description: 'Missing IP header',
    headers: ['name'],
    valid: false
  },
  {
    description: 'Missing name header',
    headers: ['ip'],
    valid: false
  },
  {
    description: 'Extra headers',
    headers: ['name', 'ip', 'description', 'location'],
    valid: true // Extra headers should be ignored
  },
  {
    description: 'Headers with whitespace',
    headers: [' name ', ' ip '],
    valid: true // Should be trimmed
  }
];

export const edgeCaseCSVData = {
  emptyFile: {
    csvContent: '',
    expectedError: 'CSV file is empty'
  },
  
  onlyHeaders: {
    csvContent: 'name,ip',
    expectedResult: {
      totalRows: 0,
      successCount: 0,
      errorCount: 0,
      results: []
    }
  },
  
  unicodeData: {
    csvContent: `name,ip
Sever München,192.168.1.10
服务器,192.168.1.11
Сервер,192.168.1.12
Server 🚀,192.168.1.13`,
    expectedRows: 4
  },
  
  csvWithQuotes: {
    csvContent: `name,ip
"Server, Production",192.168.1.10
"Server ""Test""",192.168.1.11
"Server with, commas and ""quotes""",192.168.1.12`,
    expectedRows: 3,
    expectedNames: [
      'Server, Production',
      'Server "Test"',
      'Server with, commas and "quotes"'
    ]
  },
  
  csvWithSpecialCharacters: {
    csvContent: `name,ip
Server@Production,192.168.1.10
Server#Test,192.168.1.11
Server$Dev,192.168.1.12
Server%Stage,192.168.1.13`,
    expectedRows: 4
  },
  
  csvWithEmptyLines: {
    csvContent: `name,ip
Server 1,192.168.1.10

Server 2,192.168.1.11


Server 3,192.168.1.12
`,
    expectedRows: 3 // Empty lines should be skipped
  },
  
  csvWithInconsistentColumns: {
    csvContent: `name,ip
Server 1,192.168.1.10
Server 2
Server 3,192.168.1.11,extra_column
Server 4,192.168.1.12`,
    expectedErrors: [
      'Row 3: Expected 2 columns, got 1',
      'Row 4: Expected 2 columns, got 3'
    ],
    expectedSuccessfulRows: 2
  }
};

export const largeDatasetCSV = {
  generateLargeServerCSV: (rowCount = 10000) => {
    const headers = 'name,ip\n';
    const rows = Array.from({ length: rowCount }, (_, i) => {
      const octet3 = Math.floor(i / 256);
      const octet4 = i % 256;
      return `Server ${i + 1},192.168.${octet3}.${octet4 === 0 ? 1 : octet4}`;
    }).join('\n');
    
    return {
      csvContent: headers + rows,
      expectedRows: rowCount,
      estimatedSizeKB: Math.ceil((headers + rows).length / 1024)
    };
  },
  
  generateLargeDomainCSV: (rowCount = 5000) => {
    const headers = 'domain,expected_server\n';
    const servers = ['Web Server 1', 'Web Server 2', 'Database Server', 'Load Balancer'];
    const rows = Array.from({ length: rowCount }, (_, i) => {
      const server = servers[i % servers.length];
      return `domain${i + 1}.example.com,${server}`;
    }).join('\n');
    
    return {
      csvContent: headers + rows,
      expectedRows: rowCount,
      estimatedSizeKB: Math.ceil((headers + rows).length / 1024),
      availableServers: servers
    };
  }
};

export const dnsResolutionMockData = {
  successfulResolutions: [
    {
      domain: 'example.com',
      ips: ['93.184.216.34']
    },
    {
      domain: 'google.com',
      ips: ['8.8.8.8', '8.8.4.4']
    },
    {
      domain: 'github.com',
      ips: ['140.82.114.4']
    },
    {
      domain: 'cloudflare.com',
      ips: ['104.16.124.96', '104.16.123.96']
    }
  ],
  
  failedResolutions: [
    {
      domain: 'nonexistent-domain-12345.com',
      error: {
        code: 'ENOTFOUND',
        message: 'ENOTFOUND nonexistent-domain-12345.com'
      }
    },
    {
      domain: 'timeout-domain.com',
      error: {
        code: 'ETIMEOUT',
        message: 'DNS lookup timeout'
      }
    },
    {
      domain: 'refused-domain.com',
      error: {
        code: 'ECONNREFUSED',
        message: 'Connection refused by DNS server'
      }
    }
  ],
  
  mixedResults: [
    {
      domain: 'working1.com',
      ips: ['1.2.3.4'],
      matches: (expectedIp) => expectedIp === '1.2.3.4'
    },
    {
      domain: 'working2.com',
      ips: ['5.6.7.8', '9.10.11.12'],
      matches: (expectedIp) => ['5.6.7.8', '9.10.11.12'].includes(expectedIp)
    },
    {
      domain: 'mismatch.com',
      ips: ['100.100.100.100'],
      matches: (expectedIp) => expectedIp === '100.100.100.100'
    },
    {
      domain: 'error.com',
      error: {
        code: 'ENOTFOUND',
        message: 'Domain not found'
      }
    }
  ]
};

export const multipartFormMockData = {
  validServerImportForm: {
    fieldName: 'csvFile',
    filename: 'servers.csv',
    mimetype: 'text/csv',
    content: validServerCSVData.csvContent
  },
  
  validDomainCheckForm: {
    fieldName: 'csvFile',
    filename: 'domains.csv',
    mimetype: 'text/csv',
    content: validDomainCSVData.csvContent
  },
  
  invalidFileTypes: [
    {
      fieldName: 'csvFile',
      filename: 'servers.txt',
      mimetype: 'text/plain',
      content: 'Not a CSV file'
    },
    {
      fieldName: 'csvFile',
      filename: 'servers.json',
      mimetype: 'application/json',
      content: '{"servers": []}'
    },
    {
      fieldName: 'csvFile',
      filename: 'servers.xlsx',
      mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      content: 'Binary Excel content'
    }
  ],
  
  oversizedFile: {
    fieldName: 'csvFile',
    filename: 'large.csv',
    mimetype: 'text/csv',
    // Generate a file larger than typical limits (e.g., 6MB)
    content: 'name,ip\n' + 'Server,192.168.1.1\n'.repeat(200000)
  },
  
  emptyFile: {
    fieldName: 'csvFile',
    filename: 'empty.csv',
    mimetype: 'text/csv',
    content: ''
  },
  
  malformedCSV: {
    fieldName: 'csvFile',
    filename: 'malformed.csv',
    mimetype: 'text/csv',
    content: 'name,ip\n"unclosed quote,192.168.1.1\nvalid,192.168.1.2'
  }
};

export const performanceTestData = {
  batchSizes: [10, 100, 500, 1000, 5000],
  
  concurrentUploadScenarios: [
    {
      description: 'Light load - 3 concurrent uploads',
      concurrentRequests: 3,
      rowsPerRequest: 100
    },
    {
      description: 'Medium load - 10 concurrent uploads',
      concurrentRequests: 10,
      rowsPerRequest: 500
    },
    {
      description: 'Heavy load - 20 concurrent uploads',
      concurrentRequests: 20,
      rowsPerRequest: 1000
    }
  ],
  
  memoryTestScenarios: [
    {
      description: 'Small dataset',
      rows: 1000,
      expectedMaxMemoryMB: 50
    },
    {
      description: 'Medium dataset',
      rows: 10000,
      expectedMaxMemoryMB: 200
    },
    {
      description: 'Large dataset',
      rows: 50000,
      expectedMaxMemoryMB: 500
    }
  ],
  
  timeoutScenarios: [
    {
      description: 'Fast DNS responses',
      avgResponseTimeMs: 50,
      domains: 100
    },
    {
      description: 'Slow DNS responses',
      avgResponseTimeMs: 2000,
      domains: 50
    },
    {
      description: 'Mixed response times',
      responses: [
        { count: 70, timeMs: 50 },   // 70% fast
        { count: 20, timeMs: 1000 }, // 20% medium
        { count: 10, timeMs: 5000 }  // 10% slow
      ]
    }
  ]
};

export const apiResponseMocks = {
  successfulServerImport: {
    status: 207,
    body: {
      totalRows: 3,
      successCount: 3,
      errorCount: 0,
      processingTimeMs: 150,
      results: [
        {
          row: 2,
          success: true,
          data: {
            id: '123e4567-e89b-12d3-a456-426614174000',
            name: 'Web Server 1',
            ip: '192.168.1.10'
          },
          error: null
        },
        {
          row: 3,
          success: true,
          data: {
            id: '123e4567-e89b-12d3-a456-426614174001',
            name: 'Web Server 2',
            ip: '192.168.1.11'
          },
          error: null
        },
        {
          row: 4,
          success: true,
          data: {
            id: '123e4567-e89b-12d3-a456-426614174002',
            name: 'Database Server',
            ip: '192.168.1.20'
          },
          error: null
        }
      ]
    }
  },
  
  mixedServerImport: {
    status: 207,
    body: {
      totalRows: 4,
      successCount: 2,
      errorCount: 2,
      processingTimeMs: 200,
      results: [
        {
          row: 2,
          success: true,
          data: {
            id: '123e4567-e89b-12d3-a456-426614174000',
            name: 'Valid Server',
            ip: '192.168.1.10'
          },
          error: null
        },
        {
          row: 3,
          success: false,
          data: null,
          error: 'Server name is required'
        },
        {
          row: 4,
          success: false,
          data: null,
          error: 'Invalid IP address format "999.999.999.999"'
        },
        {
          row: 5,
          success: true,
          data: {
            id: '123e4567-e89b-12d3-a456-426614174001',
            name: 'Another Valid Server',
            ip: '192.168.1.11'
          },
          error: null
        }
      ]
    }
  },
  
  successfulDomainCheck: {
    status: 207,
    body: {
      totalRows: 3,
      successCount: 3,
      errorCount: 0,
      processingTimeMs: 1500,
      matchCount: 2,
      mismatchCount: 1,
      dnsErrorCount: 0,
      results: [
        {
          row: 2,
          success: true,
          data: {
            domain: 'example.com',
            server: {
              name: 'Web Server 1',
              ip: '192.168.1.10'
            },
            actualIPs: ['192.168.1.10'],
            matches: true,
            error: null
          },
          error: null
        },
        {
          row: 3,
          success: true,
          data: {
            domain: 'google.com',
            server: {
              name: 'CDN Server',
              ip: '8.8.8.8'
            },
            actualIPs: ['8.8.8.8', '8.8.4.4'],
            matches: true,
            error: null
          },
          error: null
        },
        {
          row: 4,
          success: true,
          data: {
            domain: 'github.com',
            server: {
              name: 'Web Server 1',
              ip: '192.168.1.10'
            },
            actualIPs: ['140.82.114.4'],
            matches: false,
            error: null
          },
          error: null
        }
      ]
    }
  },
  
  errorResponses: {
    badRequest: {
      status: 400,
      body: {
        error: 'Invalid CSV format',
        details: 'Missing required headers: name, ip'
      }
    },
    
    payloadTooLarge: {
      status: 413,
      body: {
        error: 'File too large',
        details: 'Maximum file size is 5MB'
      }
    },
    
    rateLimited: {
      status: 429,
      body: {
        error: 'Too many requests',
        details: 'Rate limit exceeded. Please try again later.',
        retryAfter: 60
      }
    },
    
    internalServerError: {
      status: 500,
      body: {
        error: 'Internal server error',
        details: 'An unexpected error occurred while processing your request'
      }
    }
  }
};