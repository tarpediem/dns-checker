import memoryStore from '../storage/memoryStore.js';
import { ValidationService } from '../services/validationService.js';
import logger from '../utils/logger.js';

class ServerController {
  async getAllServers(req, res) {
    try {
      const servers = memoryStore.getAllServers();
      res.json({
        success: true,
        data: servers,
        count: servers.length
      });
    } catch (error) {
      logger.error('Error fetching servers:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  async createServer(req, res) {
    try {
      const validation = ValidationService.validateServerData(req.body);
      
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          error: 'Validation failed',
          details: validation.errors
        });
      }

      // Check for duplicates
      if (memoryStore.serverExists(req.body.name, req.body.ip)) {
        return res.status(409).json({
          success: false,
          error: 'Server with this name or IP already exists'
        });
      }

      const server = memoryStore.addServer({
        name: req.body.name.trim(),
        ip: req.body.ip.trim()
      });

      logger.info(`Server created: ${server.name} (${server.ip})`);
      
      res.status(201).json({
        success: true,
        data: server
      });
    } catch (error) {
      logger.error('Error creating server:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  async deleteServer(req, res) {
    try {
      const { id } = req.params;
      const server = memoryStore.getServer(id);
      
      if (!server) {
        return res.status(404).json({
          success: false,
          error: 'Server not found'
        });
      }

      memoryStore.deleteServer(id);
      logger.info(`Server deleted: ${server.name} (${server.ip})`);
      
      res.json({
        success: true,
        message: 'Server deleted successfully'
      });
    } catch (error) {
      logger.error('Error deleting server:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }

  async updateServer(req, res) {
    try {
      const { id } = req.params;
      const server = memoryStore.getServer(id);
      
      if (!server) {
        return res.status(404).json({
          success: false,
          error: 'Server not found'
        });
      }

      const validation = ValidationService.validateServerData(req.body);
      
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          error: 'Validation failed',
          details: validation.errors
        });
      }

      const updated = memoryStore.updateServer(id, {
        name: req.body.name.trim(),
        ip: req.body.ip.trim()
      });

      logger.info(`Server updated: ${updated.name} (${updated.ip})`);
      
      res.json({
        success: true,
        data: updated
      });
    } catch (error) {
      logger.error('Error updating server:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
}

export default new ServerController();