import React, { useState, useCallback } from 'react';
import { PlusIcon, TrashIcon, ServerIcon, DocumentArrowUpIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { Server, BulkServerResponse } from '../types';
import { api } from '../services/api';
import { CSVUploadModal } from './CSVUploadModal';
import { BulkResultsModal } from './BulkResultsModal';

interface ServerListProps {
  servers: Server[];
  onServersChange: () => void;
}

export const ServerList: React.FC<ServerListProps> = ({ servers, onServersChange }) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newServer, setNewServer] = useState({ name: '', ip: '' });
  const [deletingId, setDeletingId] = useState<string | null>(null);
  
  // CSV Upload State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isResultsModalOpen, setIsResultsModalOpen] = useState(false);
  const [bulkResults, setBulkResults] = useState<BulkServerResponse | null>(null);

  const validateIP = (ip: string): boolean => {
    const ipRegex = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
    if (!ipRegex.test(ip)) return false;
    
    const parts = ip.split('.');
    return parts.every(part => {
      const num = parseInt(part, 10);
      return num >= 0 && num <= 255;
    });
  };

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
  }, [newServer, servers, onServersChange]);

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

  const handleBulkUpload = useCallback(async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    
    try {
      const response = await api.servers.bulkImport(formData);
      setBulkResults(response);
      setIsResultsModalOpen(true);
      onServersChange(); // Refresh server list
    } catch (error) {
      console.error('Bulk upload failed:', error);
      throw error;
    }
  }, [onServersChange]);

  const sampleServerData = [
    ['name', 'ip'],
    ['Production Server', '192.168.1.10'],
    ['Staging Server', '192.168.1.11'],
    ['Development Server', '192.168.1.12']
  ];

  return (
    <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-lg p-6 shadow-xl">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center">
          <ServerIcon className="h-6 w-6 text-blue-400 mr-2" />
          <h2 className="text-xl font-semibold text-white">Server Configurations</h2>
        </div>
        <button
          onClick={() => setIsUploadModalOpen(true)}
          className="flex items-center px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md font-medium transition-colors"
        >
          <DocumentArrowUpIcon className="h-4 w-4 mr-2" />
          Import CSV
        </button>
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

      {/* Server Grid */}
      {servers.length === 0 ? (
        <div className="text-center py-12 text-slate-400">
          <ServerIcon className="h-16 w-16 mx-auto mb-4 opacity-50" />
          <p className="text-lg font-medium">No servers configured</p>
          <p className="text-sm">Add your first server using the form above</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {servers.map((server) => (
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

      {/* CSV Upload Modal */}
      <CSVUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onUpload={handleBulkUpload}
        title="Import Servers from CSV"
        description="Upload a CSV file to bulk import server configurations"
        sampleData={sampleServerData}
        sampleFilename="servers_sample.csv"
        acceptedFormats=".csv"
        maxFileSize={5}
      />

      {/* Bulk Results Modal */}
      <BulkResultsModal
        isOpen={isResultsModalOpen}
        onClose={() => {
          setIsResultsModalOpen(false);
          setBulkResults(null);
        }}
        results={bulkResults}
        type="server"
        title="Server Import Results"
      />
    </div>
  );
};