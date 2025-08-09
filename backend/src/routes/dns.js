import { Router } from 'express';
import dnsController from '../controllers/dnsController.js';
import rateLimiter from '../middleware/rateLimiter.js';

const router = Router();

// Apply rate limiting to DNS check endpoint
router.post('/check', rateLimiter.middleware(), dnsController.checkDomain);

// Clear DNS cache (admin endpoint)
router.delete('/cache', dnsController.clearCache);

export default router;