import React, { useCallback } from 'react';
import { 
  CheckCircleIcon, 
  XCircleIcon, 
  ClipboardDocumentIcon,
  ArrowDownTrayIcon,
  ExclamationTriangleIcon 
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { DnsCheckResponse } from '../types';

interface ResultsPanelProps {
  results: DnsCheckResponse | null;
}

export const ResultsPanel: React.FC<ResultsPanelProps> = ({ results }) => {
  const copyToClipboard = useCallback(async (text: string, description: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${description} copied to clipboard`);
    } catch (error) {
      console.error('Failed to copy to clipboard:', error);
      toast.error('Failed to copy to clipboard');
    }
  }, []);

  const exportResults = useCallback(() => {
    if (!results) return;

    const exportData = {
      domain: results.domain,
      timestamp: results.timestamp,
      results: results.results.map(result => ({
        serverName: result.serverName,
        expectedIP: result.expectedIP,
        actualIPs: result.actualIPs,
        matches: result.matches,
        error: result.error,
      })),
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: 'application/json',
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dns-check-${results.domain}-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast.success('Results exported successfully');
  }, [results]);

  if (!results) {
    return (
      <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-lg p-6 shadow-xl">
        <h2 className="text-xl font-semibold text-white mb-4">DNS Check Results</h2>
        <div className="text-center py-12 text-slate-400">
          <div className="h-16 w-16 mx-auto mb-4 bg-slate-700 rounded-full flex items-center justify-center">
            <CheckCircleIcon className="h-8 w-8 opacity-50" />
          </div>
          <p className="text-lg font-medium">No results yet</p>
          <p className="text-sm">Run a DNS check to see results here</p>
        </div>
      </div>
    );
  }

  const matchCount = results.results.filter(r => r.matches).length;
  const totalCount = results.results.length;
  const hasErrors = results.results.some(r => r.error);

  return (
    <div className="bg-slate-800/50 backdrop-blur border border-slate-700 rounded-lg p-6 shadow-xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-white">DNS Check Results</h2>
          <p className="text-slate-400 text-sm">
            Domain: <span className="font-mono text-slate-300">{results.domain}</span>
          </p>
        </div>
        <button
          onClick={exportResults}
          className="flex items-center px-3 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-md text-sm transition-colors"
        >
          <ArrowDownTrayIcon className="h-4 w-4 mr-2" />
          Export JSON
        </button>
      </div>

      {/* Summary */}
      <div className="mb-6 p-4 bg-slate-900/50 rounded-lg border border-slate-600">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="flex items-center">
              <CheckCircleIcon className="h-5 w-5 text-green-400 mr-2" />
              <span className="text-green-400 font-medium">{matchCount} Matches</span>
            </div>
            <div className="flex items-center">
              <XCircleIcon className="h-5 w-5 text-red-400 mr-2" />
              <span className="text-red-400 font-medium">{totalCount - matchCount} Mismatches</span>
            </div>
            {hasErrors && (
              <div className="flex items-center">
                <ExclamationTriangleIcon className="h-5 w-5 text-yellow-400 mr-2" />
                <span className="text-yellow-400 font-medium">Errors Present</span>
              </div>
            )}
          </div>
          <div className="text-slate-400 text-sm">
            Checked at {new Date(results.timestamp).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Results Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-slate-600">
              <th className="text-left py-3 px-4 text-slate-300 font-medium">Server</th>
              <th className="text-left py-3 px-4 text-slate-300 font-medium">Expected IP</th>
              <th className="text-left py-3 px-4 text-slate-300 font-medium">Actual IPs</th>
              <th className="text-left py-3 px-4 text-slate-300 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {results.results.map((result, index) => (
              <tr key={index} className="border-b border-slate-700 hover:bg-slate-700/30 transition-colors">
                <td className="py-4 px-4">
                  <div className="font-medium text-white">{result.serverName}</div>
                </td>
                <td className="py-4 px-4">
                  <div className="flex items-center">
                    <code className="text-slate-300 bg-slate-800 px-2 py-1 rounded text-sm">
                      {result.expectedIP}
                    </code>
                    <button
                      onClick={() => copyToClipboard(result.expectedIP, 'Expected IP')}
                      className="ml-2 p-1 text-slate-400 hover:text-slate-300 transition-colors"
                      title="Copy IP"
                    >
                      <ClipboardDocumentIcon className="h-4 w-4" />
                    </button>
                  </div>
                </td>
                <td className="py-4 px-4">
                  {result.error ? (
                    <div className="text-red-400 text-sm">
                      <ExclamationTriangleIcon className="h-4 w-4 inline mr-1" />
                      {result.error}
                    </div>
                  ) : result.actualIPs.length > 0 ? (
                    <div className="space-y-1">
                      {result.actualIPs.map((ip, ipIndex) => (
                        <div key={ipIndex} className="flex items-center">
                          <code className="text-slate-300 bg-slate-800 px-2 py-1 rounded text-sm">
                            {ip}
                          </code>
                          <button
                            onClick={() => copyToClipboard(ip, 'Actual IP')}
                            className="ml-2 p-1 text-slate-400 hover:text-slate-300 transition-colors"
                            title="Copy IP"
                          >
                            <ClipboardDocumentIcon className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-slate-400 text-sm">No IPs resolved</span>
                  )}
                </td>
                <td className="py-4 px-4">
                  {result.error ? (
                    <div className="flex items-center">
                      <div className="bg-yellow-500/20 text-yellow-400 border border-yellow-500/50 px-3 py-1 rounded-full text-sm font-medium">
                        Error
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center">
                      {result.matches ? (
                        <div className="bg-success/20 text-success border border-success/50 px-3 py-1 rounded-full text-sm font-medium flex items-center">
                          <CheckCircleIcon className="h-4 w-4 mr-1" />
                          Match
                        </div>
                      ) : (
                        <div className="bg-error/20 text-error border border-error/50 px-3 py-1 rounded-full text-sm font-medium flex items-center">
                          <XCircleIcon className="h-4 w-4 mr-1" />
                          Mismatch
                        </div>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Detailed Breakdown */}
      {results.results.length > 1 && (
        <div className="mt-6 p-4 bg-slate-900/50 rounded-lg border border-slate-600">
          <h3 className="text-lg font-medium text-white mb-3">Summary</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="flex items-center justify-between p-3 bg-green-500/10 border border-green-500/30 rounded">
              <span className="text-green-400">Successful Matches</span>
              <span className="font-bold text-green-400">{matchCount}</span>
            </div>
            <div className="flex items-center justify-between p-3 bg-red-500/10 border border-red-500/30 rounded">
              <span className="text-red-400">Mismatches</span>
              <span className="font-bold text-red-400">{totalCount - matchCount}</span>
            </div>
            <div className="flex items-center justify-between p-3 bg-slate-700 border border-slate-600 rounded">
              <span className="text-slate-300">Total Checked</span>
              <span className="font-bold text-white">{totalCount}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};