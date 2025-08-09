import { Router } from 'express';
import serverController from '../controllers/serverController.js';

const router = Router();

// Get all servers
router.get('/', serverController.getAllServers);

// Create a new server
router.post('/', serverController.createServer);

// Update a server
router.put('/:id', serverController.updateServer);

// Delete a server
router.delete('/:id', serverController.deleteServer);

export default router;