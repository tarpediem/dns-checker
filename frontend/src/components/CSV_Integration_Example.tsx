/**
 * Example integration showing how to use the CSV upload components
 * This file demonstrates the complete integration pattern
 */
import React, { useState, useCallback } from 'react';
import { CSVUploadModal } from './CSVUploadModal';
import { BulkResultsModal } from './BulkResultsModal';
import { api } from '../services/api';
import { BulkServerResponse, BulkDomainResponse } from '../types';
import { DocumentArrowUpIcon, ServerIcon, GlobeAltIcon } from '@heroicons/react/24/outline';

export const CSVIntegrationExample: React.FC = () => {
  // Server upload state
  const [isServerUploadOpen, setIsServerUploadOpen] = useState(false);
  const [serverResults, setServerResults] = useState<BulkServerResponse | null>(null);
  const [showServerResults, setShowServerResults] = useState(false);

  // Domain check state  
  const [isDomainUploadOpen, setIsDomainUploadOpen] = useState(false);
  const [domainResults, setDomainResults] = useState<BulkDomainResponse | null>(null);
  const [showDomainResults, setShowDomainResults] = useState(false);

  // Server bulk upload handler
  const handleServerUpload = useCallback(async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    
    try {
      const response = await api.servers.bulkImport(formData);
      setServerResults(response);
      setShowServerResults(true);
      // Refresh your server list here
    } catch (error) {
      console.error('Server bulk upload failed:', error);
      throw error;
    }
  }, []);

  // Domain bulk check handler
  const handleDomainUpload = useCallback(async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    
    try {
      const response = await api.dns.bulkCheck(formData);
      setDomainResults(response);
      setShowDomainResults(true);
    } catch (error) {
      console.error('Domain bulk check failed:', error);
      throw error;
    }
  }, []);

  // Sample data for CSV templates
  const sampleServerData = [
    ['name', 'ip'],
    ['Production Server', '192.168.1.10'],
    ['Staging Server', '192.168.1.11'],
    ['Development Server', '192.168.1.12']
  ];

  const sampleDomainData = [
    ['domain', 'expected_server'],
    ['example.com', 'Production Server'],
    ['test.example.com', 'Staging Server'],
    ['api.example.com', 'Production Server']
  ];

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <h1 className="text-2xl font-bold text-white mb-8">CSV Upload Integration Example</h1>
      
      {/* Server Import Section */}
      <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center">
            <ServerIcon className="h-6 w-6 text-blue-400 mr-2" />
            <h2 className="text-xl font-semibold text-white">Server Import</h2>
          </div>
          <button
            onClick={() => setIsServerUploadOpen(true)}
            className="flex items-center px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md font-medium transition-colors"
          >
            <DocumentArrowUpIcon className="h-4 w-4 mr-2" />
            Import Servers
          </button>
        </div>
        <p className="text-slate-400">
          Upload a CSV file with server configurations. Required columns: name, ip
        </p>
      </div>

      {/* Domain Bulk Check Section */}
      <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center">
            <GlobeAltIcon className="h-6 w-6 text-green-400 mr-2" />
            <h2 className="text-xl font-semibold text-white">Domain Bulk Check</h2>
          </div>
          <button
            onClick={() => setIsDomainUploadOpen(true)}
            className="flex items-center px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-md font-medium transition-colors"
          >
            <DocumentArrowUpIcon className="h-4 w-4 mr-2" />
            Bulk Check Domains
          </button>
        </div>
        <p className="text-slate-400">
          Upload a CSV file with domains to check. Required columns: domain, expected_server
        </p>
      </div>

      {/* Server Upload Modal */}
      <CSVUploadModal
        isOpen={isServerUploadOpen}
        onClose={() => setIsServerUploadOpen(false)}
        onUpload={handleServerUpload}
        title="Import Servers from CSV"
        description="Upload a CSV file to bulk import server configurations"
        sampleData={sampleServerData}
        sampleFilename="servers_sample.csv"
        acceptedFormats=".csv"
        maxFileSize={5}
      />

      {/* Domain Upload Modal */}
      <CSVUploadModal
        isOpen={isDomainUploadOpen}
        onClose={() => setIsDomainUploadOpen(false)}
        onUpload={handleDomainUpload}
        title="Bulk DNS Check from CSV"
        description="Upload a CSV file to check multiple domains against expected servers"
        sampleData={sampleDomainData}
        sampleFilename="domains_sample.csv"
        acceptedFormats=".csv"
        maxFileSize={5}
      />

      {/* Server Results Modal */}
      <BulkResultsModal
        isOpen={showServerResults}
        onClose={() => {
          setShowServerResults(false);
          setServerResults(null);
        }}
        results={serverResults}
        type="server"
        title="Server Import Results"
      />

      {/* Domain Results Modal */}
      <BulkResultsModal
        isOpen={showDomainResults}
        onClose={() => {
          setShowDomainResults(false);
          setDomainResults(null);
        }}
        results={domainResults}
        type="domain"
        title="Bulk DNS Check Results"
      />
    </div>
  );
};

// Usage pattern for integration into existing components:

/*
// 1. Add state management:
const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
const [isResultsModalOpen, setIsResultsModalOpen] = useState(false);
const [bulkResults, setBulkResults] = useState<BulkServerResponse | null>(null);

// 2. Add upload handler:
const handleBulkUpload = useCallback(async (file: File) => {
  const formData = new FormData();
  formData.append('file', file);
  
  try {
    const response = await api.servers.bulkImport(formData); // or api.dns.bulkCheck
    setBulkResults(response);
    setIsResultsModalOpen(true);
    onServersChange(); // Refresh your data
  } catch (error) {
    console.error('Bulk upload failed:', error);
    throw error;
  }
}, [onServersChange]);

// 3. Add button to your UI:
<button
  onClick={() => setIsUploadModalOpen(true)}
  className="flex items-center px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md font-medium transition-colors"
>
  <DocumentArrowUpIcon className="h-4 w-4 mr-2" />
  Import CSV
</button>

// 4. Add modals to your component JSX:
<CSVUploadModal
  isOpen={isUploadModalOpen}
  onClose={() => setIsUploadModalOpen(false)}
  onUpload={handleBulkUpload}
  title="Import from CSV"
  description="Upload CSV file for bulk import"
  sampleData={yourSampleData}
  sampleFilename="sample.csv"
/>

<BulkResultsModal
  isOpen={isResultsModalOpen}
  onClose={() => {
    setIsResultsModalOpen(false);
    setBulkResults(null);
  }}
  results={bulkResults}
  type="server" // or "domain"
  title="Import Results"
/>
*/