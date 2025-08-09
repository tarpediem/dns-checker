import React, { useState, useEffect, useCallback } from 'react';
import { Toaster } from 'react-hot-toast';
import { ServerIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { ServerList } from './components/ServerList';
import { DomainChecker } from './components/DomainChecker';
import { ResultsPanel } from './components/ResultsPanel';
import { Server, DnsCheckResponse } from './types';
import { api } from './services/api';
import toast from 'react-hot-toast';

function App() {
  const [servers, setServers] = useState<Server[]>([]);
  const [results, setResults] = useState<DnsCheckResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadServers = useCallback(async () => {
    try {
      setError(null);
      const data = await api.servers.list();
      setServers(data);
    } catch (error) {
      console.error('Failed to load servers:', error);
      setError('Failed to connect to the server. Please ensure the backend is running.');
      toast.error('Failed to load servers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServers();
  }, [loadServers]);

  const handleResultsChange = useCallback((newResults: DnsCheckResponse | null) => {
    setResults(newResults);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-400 mx-auto mb-4"></div>
          <p className="text-slate-400">Loading DNS Checker...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="max-w-md mx-auto text-center p-6">
          <ExclamationTriangleIcon className="h-16 w-16 text-red-400 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-white mb-2">Connection Error</h1>
          <p className="text-slate-400 mb-6">{error}</p>
          <button
            onClick={loadServers}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <header className="border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center">
            <ServerIcon className="h-8 w-8 text-blue-400 mr-3" />
            <div>
              <h1 className="text-3xl font-bold text-white">DNS Checker</h1>
              <p className="text-slate-400 mt-1">
                Verify domain DNS resolution against your server configurations
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* Server Management */}
          <div className="space-y-6">
            <ServerList 
              servers={servers} 
              onServersChange={loadServers}
            />
          </div>

          {/* Domain Checking */}
          <div className="space-y-6">
            <DomainChecker 
              servers={servers}
              onResultsChange={handleResultsChange}
            />
          </div>
        </div>

        {/* Results */}
        <div className="mt-8">
          <ResultsPanel results={results} />
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between text-sm text-slate-400">
            <p>DNS Checker - Monitor your domain DNS resolution</p>
            <p>Built with React & Tailwind CSS</p>
          </div>
        </div>
      </footer>

      {/* Toast Notifications */}
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#1e293b',
            color: '#f8fafc',
            border: '1px solid #475569',
          },
          success: {
            iconTheme: {
              primary: '#10b981',
              secondary: '#f8fafc',
            },
          },
          error: {
            iconTheme: {
              primary: '#ef4444',
              secondary: '#f8fafc',
            },
          },
        }}
      />
    </div>
  );
}

export default App;