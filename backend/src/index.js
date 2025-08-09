import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import compression from 'compression';
import routes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { sanitizeInput } from './middleware/validator.js';
import { requestTimer, memoryMonitor, metricsCollector } from './middleware/performance.js';
import cacheService from './services/cacheService.js';
import logger from './utils/logger.js';

const app = express();
const PORT = process.env.PORT || 3001;

// Trust proxy for proper IP handling behind reverse proxy
app.set('trust proxy', 1);

// CORS configuration
const corsOptions = {
  origin: process.env.NODE_ENV === 'production' 
    ? process.env.FRONTEND_URL 
    : ['http://localhost:5173', 'http://frontend:5173'],
  methods: ['GET', 'POST', 'DELETE'],
  allowedHeaders: ['Content-Type'],
  credentials: false,
  maxAge: 86400
};

// Performance middleware (order matters!)
app.use(compression()); // Enable gzip compression
app.use(requestTimer);
app.use(memoryMonitor);
app.use(metricsCollector);

// CORS and parsing middleware
app.use(cors(corsOptions));
app.use(bodyParser.json({ 
  limit: '1mb',
  strict: true,
  type: 'application/json'
}));
app.use(bodyParser.urlencoded({ 
  extended: true, 
  limit: '1mb',
  parameterLimit: 100
}));

// Input validation and caching
app.use(sanitizeInput);

// Health check endpoint with performance metrics
app.get('/health', (req, res) => {
  const memUsage = process.memoryUsage();
  res.json({ 
    status: 'healthy', 
    timestamp: new Date(),
    uptime: process.uptime(),
    memory: {
      used: Math.round(memUsage.heapUsed / 1024 / 1024),
      total: Math.round(memUsage.heapTotal / 1024 / 1024),
      external: Math.round(memUsage.external / 1024 / 1024)
    },
    cache: cacheService.getStats()
  });
});

// Performance metrics endpoint
app.get('/metrics', (req, res) => {
  const { performanceMetrics } = require('./middleware/performance.js');
  const dnsService = require('./services/dnsService.js').default;
  
  res.json({
    server: performanceMetrics.getMetrics(),
    dns: dnsService.getMetrics(),
    cache: cacheService.getStats()
  });
});

// Routes
app.use('/api', routes);

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, '0.0.0.0', () => {
  logger.info(`DNS Checker Backend running on port ${PORT}`);
});

export default app;