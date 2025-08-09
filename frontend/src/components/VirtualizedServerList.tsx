import React, { useState, useCallback, useMemo } from 'react';
import { FixedSizeList as List, areEqual } from 'react-window';
import { PlusIcon, TrashIcon, ServerIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { Server } from '../types';
import { api } from '../services/api';

interface VirtualizedServerListProps {
  servers: Server[];
  onServersChange: () => void;
}

interface ServerItemProps {
  index: number;
  style: React.CSSProperties;
  data: {
    servers: Server[];
    onDelete: (serverId: string, serverName: string) => void;
    deletingId: string | null;
  };
}

// Memoized server item component for better performance
const ServerItem = React.memo<ServerItemProps>(({ index, style, data }) => {
  const { servers, onDelete, deletingId } = data;
  const server = servers[index];

  if (!server) return null;

  return (
    <div style={style} className="px-2 py-1">
      <div className="bg-slate-900/50 border border-slate-600 rounded-lg p-4 hover:border-slate-500 transition-colors">
        <div className="flex items-start justify-between mb-2">
          <div className="flex-1 min-w-0">
            <h4 className="text-lg font-medium text-white truncate">{server.name}</h4>
            <p className="text-slate-300 font-mono text-sm">{server.ip}</p>
          </div>
          <button
            onClick={() => onDelete(server.id, server.name)}
            disabled={deletingId === server.id}
            className="ml-2 p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            title="Delete server"
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}, areEqual);

ServerItem.displayName = 'ServerItem';

export const VirtualizedServerList: React.FC<VirtualizedServerListProps> = ({ 
  servers, 
  onServersChange 
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newServer, setNewServer] = useState({ name: '', ip: '' });
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [filter, setFilter] = useState('');

  const validateIP = useCallback((ip: string): boolean => {
    const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
    if (!ipRegex.test(ip)) return false;
    
    const parts = ip.split('.');
    return parts.every(part => {
      const num = parseInt(part, 10);
      return num >= 0 && num <= 255;
    });
  }, []);

  const handleAddServer = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!newServer.name.trim() || !newServer.ip.trim()) {
      toast.error('Please fill in all fields');
      return;
    }

    if (!validateIP(newServer.ip)) {
      toast.error('Please enter a valid IP address');
      return;
    }

    // Check for duplicate name or IP
    const isDuplicate = servers.some(
      server => server.name === newServer.name || server.ip === newServer.ip
    );
    if (isDuplicate) {
      toast.error('Server name or IP already exists');
      return;
    }

    setIsAdding(true);
    try {
      await api.servers.add(newServer);
      setNewServer({ name: '', ip: '' });
      onServersChange();
      toast.success('Server added successfully');
    } catch (error) {
      console.error('Failed to add server:', error);
      toast.error('Failed to add server');
    } finally {
      setIsAdding(false);
    }
  }, [newServer, servers, onServersChange, validateIP]);

  const handleDeleteServer = useCallback(async (serverId: string, serverName: string) => {
    setDeletingId(serverId);
    try {
      await api.servers.delete(serverId);
      onServersChange();
      toast.success(`Server "${serverName}" deleted`);
    } catch (error) {
      console.error('Failed to delete server:', error);
      toast.error('Failed to delete server');
    } finally {
      setDeletingId(null);
    }
  }, [onServersChange]);

  // Filter servers based on search
  const filteredServers = useMemo(() => {
    if (!filter.trim()) return servers;
    
    const searchTerm = filter.toLowerCase();
    return servers.filter(server => 
      server.name.toLowerCase().includes(searchTerm) ||
      server.ip.includes(searchTerm)
    );
  }, [servers, filter]);

  const itemData = useMemo(() => ({
    servers: filteredServers,
    onDelete: handleDeleteServer,
    deletingId
  }), [filteredServers, handleDeleteServer, deletingId]);

  const itemHeight = 100; // Height of each server item
  const listHeight = Math.min(600, filteredServers.length * itemHeight); // Max 600px height

  return (
    <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-lg p-6 shadow-xl">
      <div className="flex items-center mb-6">
        <ServerIcon className="h-6 w-6 text-blue-400 mr-2" />
        <h2 className="text-xl font-semibold text-white">Server Configurations</h2>
        <span className="ml-2 text-sm text-slate-400">({servers.length} total)</span>
      </div>

      {/* Add Server Form */}
      <form onSubmit={handleAddServer} className="mb-6 p-4 bg-slate-900/50 rounded-lg border border-slate-600">
        <h3 className="text-lg font-medium text-white mb-4">Add New Server</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <label htmlFor="serverName" className="block text-sm font-medium text-slate-300 mb-2">
              Server Name
            </label>
            <input
              id="serverName"
              type="text"
              value={newServer.name}
              onChange={(e) => setNewServer({ ...newServer, name: e.target.value })}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white placeholder-slate-400"
              placeholder="e.g., Production Server"
              disabled={isAdding}
            />
          </div>
          <div>
            <label htmlFor="serverIP" className="block text-sm font-medium text-slate-300 mb-2">
              IP Address
            </label>
            <input
              id="serverIP"
              type="text"
              value={newServer.ip}
              onChange={(e) => setNewServer({ ...newServer, ip: e.target.value })}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white placeholder-slate-400"
              placeholder="e.g., 192.168.1.10"
              disabled={isAdding}
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={isAdding}
          className="flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white rounded-md transition-colors"
        >
          <PlusIcon className="h-4 w-4 mr-2" />
          {isAdding ? 'Adding...' : 'Add Server'}
        </button>
      </form>

      {/* Search/Filter Input */}
      {servers.length > 10 && (
        <div className="mb-4">
          <input
            type="text"
            placeholder="Search servers by name or IP..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white placeholder-slate-400"
          />
        </div>
      )}

      {/* Server List */}
      {filteredServers.length === 0 ? (
        <div className="text-center py-12 text-slate-400">
          <ServerIcon className="h-16 w-16 mx-auto mb-4 opacity-50" />
          {servers.length === 0 ? (
            <>
              <p className="text-lg font-medium">No servers configured</p>
              <p className="text-sm">Add your first server using the form above</p>
            </>
          ) : (
            <>
              <p className="text-lg font-medium">No servers match your search</p>
              <p className="text-sm">Try adjusting your search terms</p>
            </>
          )}
        </div>
      ) : (
        <>
          {filteredServers.length > 20 ? (
            // Use virtual scrolling for large lists
            <div className="border border-slate-600 rounded-lg overflow-hidden">
              <List
                height={listHeight}
                itemCount={filteredServers.length}
                itemSize={itemHeight}
                itemData={itemData}
              >
                {ServerItem}
              </List>
            </div>
          ) : (
            // Use regular grid for smaller lists
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredServers.map((server) => (
                <div
                  key={server.id}
                  className="bg-slate-900/50 border border-slate-600 rounded-lg p-4 hover:border-slate-500 transition-colors"
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1 min-w-0">
                      <h4 className="text-lg font-medium text-white truncate">{server.name}</h4>
                      <p className="text-slate-300 font-mono text-sm">{server.ip}</p>
                    </div>
                    <button
                      onClick={() => handleDeleteServer(server.id, server.name)}
                      disabled={deletingId === server.id}
                      className="ml-2 p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                      title="Delete server"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          
          {filter && (
            <p className="mt-4 text-sm text-slate-400 text-center">
              Showing {filteredServers.length} of {servers.length} servers
            </p>
          )}
        </>
      )}
    </div>
  );
};