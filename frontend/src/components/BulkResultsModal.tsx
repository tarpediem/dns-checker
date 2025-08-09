import React, { useState, useCallback } from 'react';
import { 
  XMarkIcon, 
  CheckCircleIcon, 
  ExclamationCircleIcon, 
  InformationCircleIcon,
  DocumentArrowDownIcon,
  ClipboardIcon
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { BulkServerResponse, BulkDomainResponse } from '../types';

interface BulkResultsModalProps {
  isOpen: boolean;
  onClose: () => void;
  results: BulkServerResponse | BulkDomainResponse | null;
  type: 'server' | 'domain';
  title: string;
}

export const BulkResultsModal: React.FC<BulkResultsModalProps> = ({
  isOpen,
  onClose,
  results,
  type,
  title
}) => {
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

  const toggleRowExpansion = useCallback((rowIndex: number) => {
    setExpandedRows(prev => {
      const newSet = new Set(prev);
      if (newSet.has(rowIndex)) {
        newSet.delete(rowIndex);
      } else {
        newSet.add(rowIndex);
      }
      return newSet;
    });
  }, []);

  const copyToClipboard = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied to clipboard');
    } catch (error) {
      console.error('Failed to copy:', error);
      toast.error('Failed to copy to clipboard');
    }
  }, []);

  const exportResults = useCallback(() => {
    if (!results) return;
    
    const csvData = [
      type === 'server' 
        ? ['Row', 'Name', 'IP', 'Status', 'Error']
        : ['Row', 'Domain', 'Expected Server', 'Status', 'Error', 'Actual IPs']
    ];

    results.results.forEach(result => {
      if (type === 'server') {
        const serverResult = result as any;
        csvData.push([
          result.row.toString(),
          serverResult.name,
          serverResult.ip,
          result.success ? 'Success' : 'Failed',
          result.error || ''
        ]);
      } else {
        const domainResult = result as any;
        const actualIPs = domainResult.dnsResults 
          ? domainResult.dnsResults.flatMap((r: any) => r.actualIPs).join('; ')
          : '';
        csvData.push([
          result.row.toString(),
          domainResult.domain,
          domainResult.expectedServer,
          result.success ? 'Success' : 'Failed',
          result.error || '',
          actualIPs
        ]);
      }
    });

    const csvContent = csvData.map(row => row.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${type}_bulk_results_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Results exported');
  }, [results, type]);

  if (!isOpen || !results) return null;

  const { summary } = results;
  const successRate = summary.total > 0 ? Math.round((summary.successful / summary.total) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen px-4">
        {/* Backdrop */}
        <div 
          className="fixed inset-0 bg-black/50 backdrop-blur-sm"
          onClick={onClose}
        />
        
        {/* Modal */}
        <div className="relative bg-slate-800/95 backdrop-blur border border-slate-700 rounded-lg shadow-xl max-w-4xl w-full mx-auto max-h-[80vh] flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-slate-700">
            <div>
              <h3 className="text-lg font-semibold text-white">{title}</h3>
              <p className="text-sm text-slate-400 mt-1">
                {summary.successful} successful, {summary.failed} failed out of {summary.total} total
              </p>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={exportResults}
                className="p-2 text-slate-400 hover:text-white transition-colors"
                title="Export results"
              >
                <DocumentArrowDownIcon className="h-5 w-5" />
              </button>
              <button
                onClick={onClose}
                className="p-2 text-slate-400 hover:text-white transition-colors"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Summary Stats */}
          <div className="p-6 border-b border-slate-700">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-slate-900/50 border border-slate-600 rounded-lg p-4">
                <div className="flex items-center">
                  <InformationCircleIcon className="h-5 w-5 text-blue-400 mr-2" />
                  <div>
                    <p className="text-xs text-slate-400">Total</p>
                    <p className="text-lg font-semibold text-white">{summary.total}</p>
                  </div>
                </div>
              </div>
              
              <div className="bg-slate-900/50 border border-slate-600 rounded-lg p-4">
                <div className="flex items-center">
                  <CheckCircleIcon className="h-5 w-5 text-green-400 mr-2" />
                  <div>
                    <p className="text-xs text-slate-400">Successful</p>
                    <p className="text-lg font-semibold text-green-400">{summary.successful}</p>
                  </div>
                </div>
              </div>
              
              <div className="bg-slate-900/50 border border-slate-600 rounded-lg p-4">
                <div className="flex items-center">
                  <ExclamationCircleIcon className="h-5 w-5 text-red-400 mr-2" />
                  <div>
                    <p className="text-xs text-slate-400">Failed</p>
                    <p className="text-lg font-semibold text-red-400">{summary.failed}</p>
                  </div>
                </div>
              </div>
              
              <div className="bg-slate-900/50 border border-slate-600 rounded-lg p-4">
                <div className="flex items-center">
                  <div className="w-5 h-5 mr-2 rounded-full bg-gradient-to-r from-red-400 to-green-400" 
                       style={{background: `linear-gradient(90deg, #ef4444 ${100-successRate}%, #10b981 ${100-successRate}%)`}} />
                  <div>
                    <p className="text-xs text-slate-400">Success Rate</p>
                    <p className="text-lg font-semibold text-white">{successRate}%</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Results Table */}
          <div className="flex-1 overflow-y-auto">
            <div className="p-6">
              <div className="space-y-2">
                {results.results.map((result, index) => (
                  <div
                    key={index}
                    className={`
                      bg-slate-900/50 border rounded-lg transition-all
                      ${result.success 
                        ? 'border-green-500/30 bg-green-500/5' 
                        : 'border-red-500/30 bg-red-500/5'
                      }
                    `}
                  >
                    <div
                      className="p-4 cursor-pointer hover:bg-slate-800/50 transition-colors"
                      onClick={() => toggleRowExpansion(index)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          {result.success ? (
                            <CheckCircleIcon className="h-5 w-5 text-green-400" />
                          ) : (
                            <ExclamationCircleIcon className="h-5 w-5 text-red-400" />
                          )}
                          
                          <div className="flex-1">
                            <div className="flex items-center space-x-4">
                              <span className="text-xs text-slate-400 bg-slate-800 px-2 py-1 rounded">
                                Row {result.row}
                              </span>
                              
                              {type === 'server' ? (
                                <div className="flex items-center space-x-4">
                                  <span className="text-white font-medium">
                                    {(result as any).name}
                                  </span>
                                  <span className="text-slate-300 font-mono text-sm">
                                    {(result as any).ip}
                                  </span>
                                </div>
                              ) : (
                                <div className="flex items-center space-x-4">
                                  <span className="text-white font-medium">
                                    {(result as any).domain}
                                  </span>
                                  <span className="text-slate-300 text-sm">
                                    → {(result as any).expectedServer}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        
                        <div className="flex items-center space-x-2">
                          <span className={`
                            px-2 py-1 rounded-full text-xs font-medium
                            ${result.success 
                              ? 'bg-green-500/20 text-green-400' 
                              : 'bg-red-500/20 text-red-400'
                            }
                          `}>
                            {result.success ? 'Success' : 'Failed'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Expanded Details */}
                    {expandedRows.has(index) && (
                      <div className="border-t border-slate-600 p-4 bg-slate-800/50">
                        {result.error && (
                          <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg">
                            <div className="flex items-start">
                              <ExclamationCircleIcon className="h-5 w-5 text-red-400 mt-0.5 mr-2 flex-shrink-0" />
                              <div className="flex-1">
                                <p className="text-sm text-red-400 font-medium">Error</p>
                                <p className="text-sm text-red-300 mt-1">{result.error}</p>
                                <button
                                  onClick={() => copyToClipboard(result.error!)}
                                  className="mt-2 flex items-center text-xs text-red-400 hover:text-red-300 transition-colors"
                                >
                                  <ClipboardIcon className="h-3 w-3 mr-1" />
                                  Copy Error
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Domain-specific DNS results */}
                        {type === 'domain' && (result as any).dnsResults && (
                          <div className="space-y-2">
                            <h4 className="text-sm font-medium text-white">DNS Resolution Results</h4>
                            {(result as any).dnsResults.map((dnsResult: any, dnsIndex: number) => (
                              <div key={dnsIndex} className="p-3 bg-slate-900/50 border border-slate-600 rounded">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-sm font-medium text-white">{dnsResult.serverName}</span>
                                  <span className={`
                                    px-2 py-1 rounded-full text-xs
                                    ${dnsResult.matches 
                                      ? 'bg-green-500/20 text-green-400' 
                                      : 'bg-red-500/20 text-red-400'
                                    }
                                  `}>
                                    {dnsResult.matches ? 'Match' : 'Mismatch'}
                                  </span>
                                </div>
                                <div className="text-sm text-slate-300 space-y-1">
                                  <div>Expected: <span className="font-mono">{dnsResult.expectedIP}</span></div>
                                  <div>
                                    Actual: <span className="font-mono">
                                      {dnsResult.actualIPs.length > 0 
                                        ? dnsResult.actualIPs.join(', ') 
                                        : 'No IPs resolved'
                                      }
                                    </span>
                                    {dnsResult.actualIPs.length > 0 && (
                                      <button
                                        onClick={() => copyToClipboard(dnsResult.actualIPs.join(', '))}
                                        className="ml-2 text-blue-400 hover:text-blue-300 transition-colors"
                                      >
                                        <ClipboardIcon className="h-3 w-3" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Server-specific details */}
                        {type === 'server' && result.success && (result as any).server && (
                          <div className="p-3 bg-green-500/10 border border-green-500/30 rounded-lg">
                            <p className="text-sm text-green-400 font-medium">Server Created Successfully</p>
                            <p className="text-sm text-green-300 mt-1">
                              ID: {(result as any).server.id}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="border-t border-slate-700 p-6">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">
                Click on any row to view detailed information
              </p>
              <button
                onClick={onClose}
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-md transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};