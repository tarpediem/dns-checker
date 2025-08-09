import memoryStore from '../storage/memoryStore.js';
import dnsService from '../services/dnsService.js';
import { ValidationService } from '../services/validationService.js';
import logger from '../utils/logger.js';

class DNSController {
  async checkDomain(req, res) {
    try {
      const validation = ValidationService.validateDNSCheckData(req.body);
      
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          error: 'Validation failed',
          details: validation.errors
        });
      }

      const { domain, serverIds } = req.body;
      
      // Get servers by IDs
      const servers = memoryStore.getServersByIds(serverIds);
      
      if (servers.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'No valid servers found',
          message: 'None of the provided server IDs exist'
        });
      }

      logger.info(`Checking DNS for domain: ${domain} against ${servers.length} servers`);
      
      // Perform DNS check
      const result = await dnsService.checkDomainAgainstServers(domain, servers);
      
      // Log mismatches
      const mismatches = result.results.filter(r => !r.matches);
      if (mismatches.length > 0) {
        logger.warn(`DNS mismatches found for ${domain}:`, 
          mismatches.map(m => `${m.serverName} (expected: ${m.expectedIP})`).join(', ')
        );
      }
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      logger.error('Error checking DNS:', error);
      
      // Check if it's a DNS-specific error
      if (error.code) {
        return res.status(400).json({
          success: false,
          error: 'DNS resolution failed',
          message: error.message,
          code: error.code
        });
      }
      
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  async clearCache(req, res) {
    try {
      dnsService.clearCache();
      logger.info('DNS cache cleared by request');
      
      res.json({
        success: true,
        message: 'DNS cache cleared successfully'
      });
    } catch (error) {
      logger.error('Error clearing DNS cache:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
}

export default new DNSController();