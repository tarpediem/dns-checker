import { v4 as uuidv4 } from 'uuid';

class MemoryStore {
  constructor() {
    this.servers = new Map();
  }

  // Server operations
  addServer(serverData) {
    const server = {
      id: uuidv4(),
      ...serverData,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    this.servers.set(server.id, server);
    return server;
  }

  getServer(id) {
    return this.servers.get(id);
  }

  getAllServers() {
    return Array.from(this.servers.values());
  }

  deleteServer(id) {
    return this.servers.delete(id);
  }

  updateServer(id, updates) {
    const server = this.servers.get(id);
    if (!server) return null;
    
    const updated = {
      ...server,
      ...updates,
      updatedAt: new Date()
    };
    this.servers.set(id, updated);
    return updated;
  }

  // Utility methods
  serverExists(name, ip) {
    return Array.from(this.servers.values())
      .some(server => server.name === name || server.ip === ip);
  }

  getServersByIds(ids) {
    return ids.map(id => this.servers.get(id)).filter(Boolean);
  }

  clear() {
    this.servers.clear();
  }
}

export default new MemoryStore();