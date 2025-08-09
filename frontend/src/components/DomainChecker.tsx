import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { GlobeAltIcon, MagnifyingGlassIcon, DocumentArrowUpIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { Server, DnsCheckResponse, BulkDomainResponse } from '../types';
import { api } from '../services/api';
import { CSVUploadModal } from './CSVUploadModal';
import { BulkResultsModal } from './BulkResultsModal';

interface DomainCheckerProps {
  servers: Server[];
  onResultsChange: (results: DnsCheckResponse | null) => void;
}

export const DomainChecker: React.FC<DomainCheckerProps> = ({ servers, onResultsChange }) => {
  const [domain, setDomain] = useState('');
  const [selectedServerIds, setSelectedServerIds] = useState<string[]>([]);
  const [isChecking, setIsChecking] = useState(false);
  const [debouncedDomain, setDebouncedDomain] = useState('');
  
  // CSV Upload State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isResultsModalOpen, setIsResultsModalOpen] = useState(false);
  const [bulkResults, setBulkResults] = useState<BulkDomainResponse | null>(null);

  // Debounce domain input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedDomain(domain);
    }, 500);

    return () => clearTimeout(timer);
  }, [domain]);

  const validateDomain = useCallback((domain: string): boolean => {
    const domainRegex = /^[a-zA-Z0-9][a-zA-Z0-9-]{1,61}[a-zA-Z0-9]\.[a-zA-Z]{2,}$/;
    return domainRegex.test(domain);
  }, []);

  const handleServerToggle = useCallback((serverId: string) => {
    setSelectedServerIds(prev => 
      prev.includes(serverId)
        ? prev.filter(id => id !== serverId)
        : [...prev, serverId]
    );
  }, []);

  const handleSelectAll = useCallback(() => {
    const allIds = servers.map(s => s.id);
    setSelectedServerIds(prev => 
      prev.length === allIds.length ? [] : allIds
    );
  }, [servers]);

  const handleDnsCheck = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();

    if (!debouncedDomain.trim()) {
      toast.error('Please enter a domain');
      return;
    }

    if (!validateDomain(debouncedDomain)) {
      toast.error('Please enter a valid domain name');
      return;
    }

    if (selectedServerIds.length === 0) {
      toast.error('Please select at least one server');
      return;
    }

    setIsChecking(true);
    try {
      const response = await api.dns.check({
        domain: debouncedDomain,
        serverIds: selectedServerIds,
      });
      
      onResultsChange(response);
      toast.success(`DNS check completed for ${response.results.length} server(s)`);
    } catch (error) {
      console.error('DNS check failed:', error);
      toast.error('DNS check failed. Please try again.');
    } finally {
      setIsChecking(false);
    }
  }, [debouncedDomain, selectedServerIds, validateDomain, onResultsChange]);

  const handleBulkCheck = useCallback(async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    
    try {
      const response = await api.dns.bulkCheck(formData);
      setBulkResults(response);
      setIsResultsModalOpen(true);
    } catch (error) {
      console.error('Bulk DNS check failed:', error);
      throw error;
    }
  }, []);

  const sampleDomainData = [
    ['domain', 'expected_server'],
    ['example.com', 'Production Server'],
    ['test.example.com', 'Staging Server'],
    ['api.example.com', 'Production Server']
  ];

  const selectedServers = useMemo(() => 
    servers.filter(server => selectedServerIds.includes(server.id)),
    [servers, selectedServerIds]
  );

  const isSelectAllChecked = servers.length > 0 && selectedServerIds.length === servers.length;
  const isSelectAllIndeterminate = selectedServerIds.length > 0 && selectedServerIds.length < servers.length;

  return (
    <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-lg p-6 shadow-xl">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center">
          <GlobeAltIcon className="h-6 w-6 text-green-400 mr-2" />
          <h2 className="text-xl font-semibold text-white">Domain DNS Checker</h2>
        </div>
        <button
          onClick={() => setIsUploadModalOpen(true)}
          disabled={servers.length === 0}
          className="flex items-center px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-md font-medium transition-colors"
          title={servers.length === 0 ? 'Add servers first to enable bulk DNS checking' : 'Bulk check domains from CSV'}
        >
          <DocumentArrowUpIcon className="h-4 w-4 mr-2" />
          Bulk Check CSV
        </button>
      </div>

      <form onSubmit={handleDnsCheck} className="space-y-6">
        {/* Domain Input */}
        <div>
          <label htmlFor="domain" className="block text-sm font-medium text-slate-300 mb-2">
            Domain Name
          </label>
          <div className="relative">
            <input
              id="domain"
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="w-full px-3 py-2 pl-10 bg-slate-800 border border-slate-600 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500 text-white placeholder-slate-400"
              placeholder="e.g., example.com"
              disabled={isChecking}
            />
            <GlobeAltIcon className="absolute left-3 top-2.5 h-5 w-5 text-slate-400" />
          </div>
          {debouncedDomain && !validateDomain(debouncedDomain) && (
            <p className="mt-1 text-sm text-red-400">Please enter a valid domain name</p>
          )}
        </div>

        {/* Server Selection */}
        {servers.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="block text-sm font-medium text-slate-300">
                Select Servers to Check Against
              </label>
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-sm text-blue-400 hover:text-blue-300 transition-colors"
              >
                {isSelectAllChecked ? 'Deselect All' : 'Select All'}
              </button>
            </div>
            
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {servers.map((server) => (
                <label
                  key={server.id}
                  className="flex items-center p-3 bg-slate-900/50 border border-slate-600 rounded-md hover:border-slate-500 cursor-pointer transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={selectedServerIds.includes(server.id)}
                    onChange={() => handleServerToggle(server.id)}
                    className="h-4 w-4 text-green-600 bg-slate-800 border-slate-600 rounded focus:ring-green-500 focus:ring-2"
                    disabled={isChecking}
                  />
                  <div className="ml-3 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-white font-medium">{server.name}</span>
                      <span className="text-slate-300 font-mono text-sm">{server.ip}</span>
                    </div>
                  </div>
                </label>
              ))}
            </div>

            {selectedServers.length > 0 && (
              <div className="mt-3 p-3 bg-green-500/10 border border-green-500/30 rounded-md">
                <p className="text-sm text-green-400">
                  {selectedServers.length} server{selectedServers.length !== 1 ? 's' : ''} selected: {' '}
                  {selectedServers.map(s => s.name).join(', ')}
                </p>
              </div>
            )}
          </div>
        )}

        {/* No Servers Message */}
        {servers.length === 0 && (
          <div className="text-center py-8 text-slate-400">
            <p className="text-sm">No servers available. Please add servers first.</p>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          disabled={
            isChecking || 
            !debouncedDomain || 
            !validateDomain(debouncedDomain) || 
            selectedServerIds.length === 0 ||
            servers.length === 0
          }
          className="flex items-center justify-center w-full px-4 py-3 bg-green-600 hover:bg-green-700 disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-md font-medium transition-colors"
        >
          <MagnifyingGlassIcon className="h-5 w-5 mr-2" />
          {isChecking ? 'Checking DNS...' : 'Check DNS Resolution'}
        </button>
      </form>

      {/* CSV Upload Modal */}
      <CSVUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onUpload={handleBulkCheck}
        title="Bulk DNS Check from CSV"
        description="Upload a CSV file to check multiple domains against expected servers"
        sampleData={sampleDomainData}
        sampleFilename="domains_sample.csv"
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
        type="domain"
        title="Bulk DNS Check Results"
      />
    </div>
  );
};