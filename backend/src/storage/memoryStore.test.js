import { jest } from '@jest/globals';
import { 
  validServers,
  validServerRequests,
  createMockServer 
} from '../../tests/fixtures/testData.js';
import { validateServerStructure } from '../../tests/utils/testHelpers.js';

// Import the memory store
const { default: memoryStore } = await import('./memoryStore.js');

describe('MemoryStore', () => {
  beforeEach(() => {
    // Clear the store before each test
    memoryStore.clear();
  });

  afterEach(() => {
    // Clean up after each test
    memoryStore.clear();
  });

  describe('addServer', () => {
    test('should add a new server successfully', () => {
      const serverData = validServerRequests[0];
      const server = memoryStore.addServer(serverData);
      
      validateServerStructure(server);
      expect(server.name).toBe(serverData.name);
      expect(server.ip).toBe(serverData.ip);
      expect(typeof server.id).toBe('string');
      expect(server.id).toHaveLength(36); // UUID v4 length
    });

    test('should generate unique IDs for each server', () => {
      const serverData1 = validServerRequests[0];
      const serverData2 = validServerRequests[1];
      
      const server1 = memoryStore.addServer(serverData1);
      const server2 = memoryStore.addServer(serverData2);
      
      expect(server1.id).not.toBe(server2.id);
      expect(server1.id).toMatch(/^[0-9a-f-]{36}$/); // UUID format
      expect(server2.id).toMatch(/^[0-9a-f-]{36}$/);
    });

    test('should allow duplicate names and IPs', () => {
      const serverData = validServerRequests[0];
      
      const server1 = memoryStore.addServer(serverData);
      const server2 = memoryStore.addServer(serverData);
      
      expect(server1.name).toBe(server2.name);
      expect(server1.ip).toBe(server2.ip);
      expect(server1.id).not.toBe(server2.id);
      
      const allServers = memoryStore.getAllServers();
      expect(allServers).toHaveLength(2);
    });

    test('should handle adding many servers', () => {
      const servers = [];
      const count = 1000;
      
      for (let i = 0; i < count; i++) {
        const serverData = {
          name: `Server ${i}`,
          ip: `192.168.1.${i % 256}`
        };
        servers.push(memoryStore.addServer(serverData));
      }
      
      expect(servers).toHaveLength(count);
      expect(memoryStore.getAllServers()).toHaveLength(count);
      
      // Check that all IDs are unique
      const ids = servers.map(s => s.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(count);
    });

    test('should handle edge case server data', () => {
      const edgeCases = [
        { name: 'A', ip: '0.0.0.0' },
        { name: 'Server'.repeat(20), ip: '255.255.255.255' },
        { name: 'Server-With-Dashes_And_Underscores', ip: '127.0.0.1' },
        { name: 'Server (Production)', ip: '10.0.0.1' }
      ];
      
      edgeCases.forEach(serverData => {
        const server = memoryStore.addServer(serverData);
        validateServerStructure(server);
        expect(server.name).toBe(serverData.name);
        expect(server.ip).toBe(serverData.ip);
      });
    });
  });

  describe('getServerById', () => {
    test('should retrieve server by ID', () => {
      const serverData = validServerRequests[0];
      const addedServer = memoryStore.addServer(serverData);
      
      const retrievedServer = memoryStore.getServerById(addedServer.id);
      
      expect(retrievedServer).toEqual(addedServer);
    });

    test('should return undefined for non-existent ID', () => {
      const nonExistentId = '00000000-0000-0000-0000-000000000000';
      const retrievedServer = memoryStore.getServerById(nonExistentId);
      
      expect(retrievedServer).toBeUndefined();
    });

    test('should handle invalid ID formats', () => {
      const invalidIds = [
        '',
        null,
        undefined,
        123,
        'not-a-uuid',
        'too-short',
        'way-too-long-to-be-a-valid-uuid-string'
      ];
      
      invalidIds.forEach(id => {
        const result = memoryStore.getServerById(id);
        expect(result).toBeUndefined();
      });
    });

    test('should be case sensitive for IDs', () => {
      const serverData = validServerRequests[0];
      const addedServer = memoryStore.addServer(serverData);
      
      // Try with uppercase ID
      const uppercaseId = addedServer.id.toUpperCase();
      const result = memoryStore.getServerById(uppercaseId);
      
      expect(result).toBeUndefined(); // Should not find it
    });
  });

  describe('getServersByIds', () => {
    test('should retrieve multiple servers by IDs', () => {
      const serverData1 = validServerRequests[0];
      const serverData2 = validServerRequests[1];
      
      const server1 = memoryStore.addServer(serverData1);
      const server2 = memoryStore.addServer(serverData2);
      
      const servers = memoryStore.getServersByIds([server1.id, server2.id]);
      
      expect(servers).toHaveLength(2);
      expect(servers).toContainEqual(server1);
      expect(servers).toContainEqual(server2);
    });

    test('should handle mix of valid and invalid IDs', () => {
      const serverData = validServerRequests[0];
      const validServer = memoryStore.addServer(serverData);
      const invalidId = 'non-existent-id';
      
      const servers = memoryStore.getServersByIds([validServer.id, invalidId]);
      
      expect(servers).toHaveLength(1);
      expect(servers[0]).toEqual(validServer);
    });

    test('should return empty array for empty ID list', () => {
      const servers = memoryStore.getServersByIds([]);
      expect(servers).toEqual([]);
    });

    test('should return empty array for all invalid IDs', () => {
      const invalidIds = ['id1', 'id2', 'id3'];
      const servers = memoryStore.getServersByIds(invalidIds);
      expect(servers).toEqual([]);
    });

    test('should handle duplicate IDs in request', () => {
      const serverData = validServerRequests[0];
      const server = memoryStore.addServer(serverData);
      
      const servers = memoryStore.getServersByIds([server.id, server.id, server.id]);
      
      expect(servers).toHaveLength(3); // Should return duplicates
      servers.forEach(s => expect(s).toEqual(server));
    });
  });

  describe('deleteServer', () => {
    test('should delete server successfully', () => {
      const serverData = validServerRequests[0];
      const server = memoryStore.addServer(serverData);
      
      const deleted = memoryStore.deleteServer(server.id);
      
      expect(deleted).toBe(true);
      expect(memoryStore.getServerById(server.id)).toBeUndefined();
      expect(memoryStore.getAllServers()).toHaveLength(0);
    });

    test('should return false for non-existent server', () => {
      const nonExistentId = '00000000-0000-0000-0000-000000000000';
      
      const deleted = memoryStore.deleteServer(nonExistentId);
      
      expect(deleted).toBe(false);
    });

    test('should handle multiple deletions', () => {
      const servers = validServerRequests.slice(0, 3).map(data => 
        memoryStore.addServer(data)
      );
      
      expect(memoryStore.getAllServers()).toHaveLength(3);
      
      // Delete first server
      expect(memoryStore.deleteServer(servers[0].id)).toBe(true);
      expect(memoryStore.getAllServers()).toHaveLength(2);
      
      // Delete second server
      expect(memoryStore.deleteServer(servers[1].id)).toBe(true);
      expect(memoryStore.getAllServers()).toHaveLength(1);
      
      // Try to delete first server again
      expect(memoryStore.deleteServer(servers[0].id)).toBe(false);
      expect(memoryStore.getAllServers()).toHaveLength(1);
      
      // Delete last server
      expect(memoryStore.deleteServer(servers[2].id)).toBe(true);
      expect(memoryStore.getAllServers()).toHaveLength(0);
    });

    test('should handle invalid deletion attempts', () => {
      const invalidIds = [null, undefined, '', 123, 'invalid-id'];
      
      invalidIds.forEach(id => {
        const result = memoryStore.deleteServer(id);
        expect(result).toBe(false);
      });
    });
  });

  describe('getAllServers', () => {
    test('should return empty array when no servers exist', () => {
      const servers = memoryStore.getAllServers();
      expect(servers).toEqual([]);
      expect(Array.isArray(servers)).toBe(true);
    });

    test('should return all servers', () => {
      const serverDataList = validServerRequests.slice(0, 3);
      const addedServers = serverDataList.map(data => memoryStore.addServer(data));
      
      const allServers = memoryStore.getAllServers();
      
      expect(allServers).toHaveLength(3);
      addedServers.forEach(server => {
        expect(allServers).toContainEqual(server);
      });
    });

    test('should return copy of servers (not reference)', () => {
      const serverData = validServerRequests[0];
      const server = memoryStore.addServer(serverData);
      
      const allServers1 = memoryStore.getAllServers();
      const allServers2 = memoryStore.getAllServers();
      
      // Should be different array instances
      expect(allServers1).not.toBe(allServers2);
      
      // But contain same data
      expect(allServers1).toEqual(allServers2);
      
      // Modifying returned array shouldn't affect store
      allServers1.push({ id: 'fake', name: 'fake', ip: 'fake' });
      expect(memoryStore.getAllServers()).toHaveLength(1); // Still original length
    });

    test('should maintain insertion order', () => {
      const serverDataList = validServerRequests.slice(0, 5);
      const addedServers = serverDataList.map(data => memoryStore.addServer(data));
      
      const allServers = memoryStore.getAllServers();
      
      addedServers.forEach((server, index) => {
        expect(allServers[index]).toEqual(server);
      });
    });
  });

  describe('clear', () => {
    test('should clear all servers', () => {
      // Add multiple servers
      validServerRequests.forEach(data => memoryStore.addServer(data));
      
      expect(memoryStore.getAllServers().length).toBeGreaterThan(0);
      
      memoryStore.clear();
      
      expect(memoryStore.getAllServers()).toEqual([]);
    });

    test('should handle clearing empty store', () => {
      expect(memoryStore.getAllServers()).toEqual([]);
      
      memoryStore.clear(); // Should not throw
      
      expect(memoryStore.getAllServers()).toEqual([]);
    });

    test('should reset state completely', () => {
      const server = memoryStore.addServer(validServerRequests[0]);
      
      memoryStore.clear();
      
      // Previous server should not be accessible
      expect(memoryStore.getServerById(server.id)).toBeUndefined();
      expect(memoryStore.deleteServer(server.id)).toBe(false);
    });
  });

  describe('concurrent operations', () => {
    test('should handle rapid additions', () => {
      const promises = [];
      const count = 100;
      
      for (let i = 0; i < count; i++) {
        const serverData = {
          name: `Concurrent Server ${i}`,
          ip: `192.168.${Math.floor(i / 256)}.${i % 256}`
        };
        
        promises.push(Promise.resolve(memoryStore.addServer(serverData)));
      }
      
      return Promise.all(promises).then(servers => {
        expect(servers).toHaveLength(count);
        expect(memoryStore.getAllServers()).toHaveLength(count);
        
        // All servers should have unique IDs
        const ids = servers.map(s => s.id);
        const uniqueIds = new Set(ids);
        expect(uniqueIds.size).toBe(count);
      });
    });

    test('should handle mixed operations', () => {
      // Add some servers
      const servers = validServerRequests.slice(0, 5).map(data => 
        memoryStore.addServer(data)
      );
      
      // Mix of operations
      const server6 = memoryStore.addServer({ name: 'Server 6', ip: '192.168.1.6' });
      const deleted = memoryStore.deleteServer(servers[0].id);
      const server7 = memoryStore.addServer({ name: 'Server 7', ip: '192.168.1.7' });
      const retrieved = memoryStore.getServerById(servers[1].id);
      
      expect(deleted).toBe(true);
      expect(retrieved).toEqual(servers[1]);
      expect(memoryStore.getAllServers()).toHaveLength(6); // 5 - 1 + 2
      
      validateServerStructure(server6);
      validateServerStructure(server7);
    });
  });

  describe('memory and performance', () => {
    test('should handle large numbers of servers', () => {
      const count = 10000;
      const servers = [];
      
      // Add many servers
      for (let i = 0; i < count; i++) {
        const server = memoryStore.addServer({
          name: `Performance Test Server ${i}`,
          ip: `10.${Math.floor(i / 65536)}.${Math.floor((i % 65536) / 256)}.${i % 256}`
        });
        servers.push(server);
      }
      
      expect(memoryStore.getAllServers()).toHaveLength(count);
      
      // Test retrieval performance
      const randomServer = servers[Math.floor(Math.random() * count)];
      const retrieved = memoryStore.getServerById(randomServer.id);
      expect(retrieved).toEqual(randomServer);
      
      // Test batch retrieval
      const randomIds = Array.from({ length: 100 }, () => 
        servers[Math.floor(Math.random() * count)].id
      );
      
      const batchRetrieved = memoryStore.getServersByIds(randomIds);
      expect(batchRetrieved).toHaveLength(100);
    });
  });
});