// CSV Upload Security Configuration for Production

export const csvSecurityConfig = {
  // File Upload Security
  fileUpload: {
    // Allowed MIME types for CSV uploads
    allowedMimeTypes: [
      'text/csv',
      'application/csv', 
      'text/plain'
    ],
    
    // File size limits (bytes)
    maxFileSizeServers: process.env.MAX_FILE_SIZE_SERVERS || 5242880, // 5MB
    maxFileSizeDomains: process.env.MAX_FILE_SIZE_DOMAINS || 2097152, // 2MB
    
    // File name security
    maxFilenameLength: 255,
    sanitizeFilenames: true,
    allowedFileExtensions: ['.csv', '.txt'],
    
    // Content validation
    enableContentValidation: true,
    maxRowsServers: process.env.MAX_CSV_ROWS_SERVERS || 1000,
    maxRowsDomains: process.env.MAX_CSV_ROWS_DOMAINS || 500,
    
    // Processing security
    processingTimeout: process.env.UPLOAD_TIMEOUT || 30000,
    maxConcurrentUploads: process.env.CSV_CONCURRENT_PROCESSING || 3,
    
    // Temporary file handling
    tempDir: process.env.TEMP_UPLOAD_DIR || '/tmp/uploads',
    cleanupInterval: process.env.UPLOAD_CLEANUP_INTERVAL || 300000, // 5 minutes
    retentionTime: process.env.UPLOAD_RETENTION_TIME || 3600000, // 1 hour
  },

  // Rate Limiting
  rateLimiting: {
    csvUploadWindow: process.env.CSV_RATE_LIMIT_WINDOW_MS || 60000, // 1 minute
    csvUploadMax: process.env.CSV_RATE_LIMIT_MAX_REQUESTS || 5,
    
    // IP-based rate limiting
    enableIpRateLimiting: true,
    trustedProxies: ['nginx'], // Trust nginx for real IP detection
    
    // User-based rate limiting (if authentication is implemented)
    enableUserRateLimiting: false,
  },

  // Input Validation
  validation: {
    // Server CSV validation rules
    serverCsv: {
      requiredColumns: ['name', 'ip'],
      optionalColumns: ['description', 'location'],
      maxColumnCount: 10,
      
      // Field validation
      fieldValidation: {
        name: {
          type: 'string',
          maxLength: 100,
          pattern: /^[a-zA-Z0-9\-_\.]+$/,
          required: true
        },
        ip: {
          type: 'string',
          pattern: /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/,
          required: true
        },
        description: {
          type: 'string',
          maxLength: 255,
          required: false
        }
      }
    },
    
    // Domain CSV validation rules
    domainCsv: {
      requiredColumns: ['domain'],
      optionalColumns: ['description'],
      maxColumnCount: 5,
      
      fieldValidation: {
        domain: {
          type: 'string',
          maxLength: 253, // RFC 1035
          pattern: /^[a-zA-Z0-9]([a-zA-Z0-9\-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9\-]{0,61}[a-zA-Z0-9])?)*$/,
          required: true
        }
      }
    },
    
    // General CSV validation
    encoding: 'utf8',
    delimiter: ',',
    quote: '"',
    escape: '"',
    skipEmptyLines: true,
    skipLinesWithError: false,
    maxParseErrors: 10
  },

  // Content Security
  contentSecurity: {
    // Virus scanning (if available)
    enableVirusScanning: process.env.ENABLE_VIRUS_SCANNING === 'true',
    virusScanTimeout: 10000,
    
    // Content filtering
    blockSuspiciousContent: true,
    suspiciousPatterns: [
      /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
      /javascript:/gi,
      /data:text\/html/gi,
      /vbscript:/gi
    ],
    
    // File content analysis
    analyzeContent: true,
    maxContentAnalysisTime: 5000,
    
    // Quarantine suspicious files
    enableQuarantine: true,
    quarantineDir: '/tmp/quarantine'
  },

  // Logging and Monitoring
  logging: {
    logUploads: true,
    logProcessing: true,
    logErrors: true,
    logSecurityEvents: true,
    
    // Sensitive data handling
    maskSensitiveData: true,
    sensitiveFields: ['ip', 'email'],
    
    // Log retention
    logRetentionDays: 30,
    securityLogRetentionDays: 90
  },

  // Error Handling
  errorHandling: {
    // Generic error messages to prevent information disclosure
    genericErrorMessages: true,
    
    // Detailed error logging (server-side only)
    detailedServerLogging: true,
    
    // Error codes for different scenarios
    errorCodes: {
      FILE_TOO_LARGE: 'FILE_SIZE_EXCEEDED',
      INVALID_FORMAT: 'INVALID_FILE_FORMAT',
      VALIDATION_FAILED: 'CONTENT_VALIDATION_FAILED',
      RATE_LIMITED: 'RATE_LIMIT_EXCEEDED',
      PROCESSING_TIMEOUT: 'PROCESSING_TIMEOUT',
      SECURITY_VIOLATION: 'SECURITY_POLICY_VIOLATION'
    }
  },

  // CORS for File Uploads
  cors: {
    origin: process.env.CORS_ORIGIN || 'https://dns-checker.example.com',
    credentials: true,
    optionsSuccessStatus: 200,
    methods: ['POST'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'X-File-Name',
      'X-File-Size'
    ]
  }
};

// Security middleware configuration
export const securityMiddleware = {
  // Helmet.js security headers for file upload endpoints
  helmet: {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        mediaSrc: ["'self'"],
        frameSrc: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false, // For file uploads
    crossOriginResourcePolicy: { policy: "same-site" }
  },
  
  // Additional security headers
  customHeaders: {
    'X-Upload-Policy': 'strict',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'X-XSS-Protection': '1; mode=block'
  }
};

export default { csvSecurityConfig, securityMiddleware };