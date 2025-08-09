import { Router } from 'express';
import serverRoutes from './servers.js';
import dnsRoutes from './dns.js';

const router = Router();

// Mount routes
router.use('/servers', serverRoutes);
router.use('/dns', dnsRoutes);

// API info endpoint
router.get('/', (req, res) => {
  res.json({
    name: 'DNS Checker API',
    version: '1.0.0',
    endpoints: {
      servers: {
        list: 'GET /api/servers',
        create: 'POST /api/servers',
        update: 'PUT /api/servers/:id',
        delete: 'DELETE /api/servers/:id'
      },
      dns: {
        check: 'POST /api/dns/check',
        clearCache: 'DELETE /api/dns/cache'
      },
      health: 'GET /health'
    }
  });
});

export default router;