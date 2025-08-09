import React, { useState, useEffect, useCallback } from 'react';
import { ChartBarIcon, ClockIcon, CpuChipIcon } from '@heroicons/react/24/outline';
import { apiUtils, api } from '../services/api';

interface PerformanceData {
  frontend: {
    apiMetrics: Record<string, { avgTime: number, requests: number }>;
    cacheStats: { size: number, keys: string[] };
  };
  backend?: {
    server: any;
    dns: any;
    cache: any;
  };
}

export const PerformanceMonitor: React.FC = () => {
  const [performanceData, setPerformanceData] = useState<PerformanceData>({
    frontend: {
      apiMetrics: {},
      cacheStats: { size: 0, keys: [] }
    }
  });
  const [isVisible, setIsVisible] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);

  const collectPerformanceData = useCallback(async () => {
    try {
      // Collect frontend metrics
      const frontendData = {
        apiMetrics: apiUtils.getPerformanceMetrics(),
        cacheStats: apiUtils.getCacheStats()
      };

      // Try to collect backend metrics
      let backendData;
      try {
        backendData = await api.performance.getMetrics();
      } catch (error) {
        console.debug('Backend metrics not available:', error);
      }

      setPerformanceData({
        frontend: frontendData,
        backend: backendData
      });
    } catch (error) {
      console.error('Failed to collect performance data:', error);
    }
  }, []);

  useEffect(() => {
    if (isVisible) {
      collectPerformanceData();
    }
  }, [isVisible, collectPerformanceData]);

  useEffect(() => {
    if (!autoRefresh || !isVisible) return;

    const interval = setInterval(collectPerformanceData, 5000); // Refresh every 5 seconds
    return () => clearInterval(interval);
  }, [autoRefresh, isVisible, collectPerformanceData]);

  const formatTime = (ms: number) => {
    if (ms < 1000) return `${ms.toFixed(0)}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  };

  if (!isVisible) {
    return (
      <button
        onClick={() => setIsVisible(true)}
        className="fixed bottom-4 right-4 p-3 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg transition-colors z-50"
        title="Show Performance Monitor"
      >
        <ChartBarIcon className="h-5 w-5" />
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 w-96 max-h-96 overflow-auto bg-slate-800/95 backdrop-blur border border-slate-600 rounded-lg shadow-xl z-50">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-600">
        <div className="flex items-center">
          <ChartBarIcon className="h-5 w-5 text-blue-400 mr-2" />
          <h3 className="text-sm font-medium text-white">Performance Monitor</h3>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-2 py-1 text-xs rounded ${
              autoRefresh 
                ? 'bg-green-600 text-white' 
                : 'bg-slate-600 text-slate-300 hover:bg-slate-500'
            } transition-colors`}
          >
            {autoRefresh ? 'Auto' : 'Manual'}
          </button>
          <button
            onClick={collectPerformanceData}
            className="px-2 py-1 text-xs bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors"
          >
            Refresh
          </button>
          <button
            onClick={() => setIsVisible(false)}
            className="px-2 py-1 text-xs bg-red-600 hover:bg-red-700 text-white rounded transition-colors"
          >
            Hide
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 space-y-4">
        {/* Frontend Metrics */}
        <div>
          <h4 className="text-sm font-medium text-white mb-2 flex items-center">
            <CpuChipIcon className="h-4 w-4 mr-1" />
            Frontend Performance
          </h4>
          
          <div className="space-y-2">
            {/* API Metrics */}
            <div className="text-xs">
              <div className="text-slate-300 mb-1">API Response Times:</div>
              {Object.entries(performanceData.frontend.apiMetrics).map(([endpoint, metrics]) => (
                <div key={endpoint} className="flex justify-between text-slate-400 ml-2">
                  <span className="truncate mr-2">{endpoint}</span>
                  <span>{formatTime(metrics.avgTime)} ({metrics.requests})</span>
                </div>
              ))}
              {Object.keys(performanceData.frontend.apiMetrics).length === 0 && (
                <div className="text-slate-400 ml-2">No API calls yet</div>
              )}
            </div>

            {/* Cache Stats */}
            <div className="text-xs">
              <div className="text-slate-300 mb-1">Cache Status:</div>
              <div className="text-slate-400 ml-2">
                <div>Size: {performanceData.frontend.cacheStats.size} entries</div>
                <div>Keys: {performanceData.frontend.cacheStats.keys.length}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Backend Metrics */}
        {performanceData.backend && (
          <div className="border-t border-slate-600 pt-4">
            <h4 className="text-sm font-medium text-white mb-2 flex items-center">
              <ClockIcon className="h-4 w-4 mr-1" />
              Backend Performance
            </h4>
            
            <div className="space-y-2 text-xs">
              {/* Server Metrics */}
              {performanceData.backend.server && (
                <div>
                  <div className="text-slate-300 mb-1">Server:</div>
                  <div className="text-slate-400 ml-2">
                    <div>Requests: {performanceData.backend.server.requests || 0}</div>
                    <div>Avg Response: {formatTime(performanceData.backend.server.averageResponseTime || 0)}</div>
                    <div>Uptime: {formatTime((performanceData.backend.server.uptime || 0) * 1000)}</div>
                    {performanceData.backend.server.memoryUsage && (
                      <div>Memory: {formatBytes(performanceData.backend.server.memoryUsage.heapUsed || 0)}</div>
                    )}
                  </div>
                </div>
              )}

              {/* DNS Metrics */}
              {performanceData.backend.dns && (
                <div>
                  <div className="text-slate-300 mb-1">DNS Service:</div>
                  <div className="text-slate-400 ml-2">
                    <div>Cache Hit Rate: {performanceData.backend.dns.cacheHitRate?.toFixed(1) || 0}%</div>
                    <div>Resolutions: {performanceData.backend.dns.dnsResolutions || 0}</div>
                    <div>Avg Time: {formatTime(performanceData.backend.dns.averageResolutionTime || 0)}</div>
                    <div>Errors: {performanceData.backend.dns.errors || 0}</div>
                  </div>
                </div>
              )}

              {/* Backend Cache */}
              {performanceData.backend.cache && (
                <div>
                  <div className="text-slate-300 mb-1">Backend Cache:</div>
                  <div className="text-slate-400 ml-2">
                    <div>Hit Rate: {performanceData.backend.cache.hitRate?.toFixed(1) || 0}%</div>
                    <div>Size: {performanceData.backend.cache.size || 0} entries</div>
                    <div>Redis: {performanceData.backend.cache.redisAvailable ? 'Available' : 'Unavailable'}</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="border-t border-slate-600 pt-4">
          <div className="flex space-x-2">
            <button
              onClick={() => {
                apiUtils.clearCache();
                collectPerformanceData();
              }}
              className="flex-1 px-3 py-2 text-xs bg-yellow-600 hover:bg-yellow-700 text-white rounded transition-colors"
            >
              Clear Cache
            </button>
            <button
              onClick={() => {
                console.log('Performance Data:', performanceData);
              }}
              className="flex-1 px-3 py-2 text-xs bg-slate-600 hover:bg-slate-500 text-white rounded transition-colors"
            >
              Log Data
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};