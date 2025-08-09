import { getCLS, getFID, getFCP, getLCP, getTTFB, onCLS, onFID, onFCP, onLCP, onTTFB } from 'web-vitals';

// Performance thresholds based on Core Web Vitals
const THRESHOLDS = {
  LCP: { good: 2500, needsImprovement: 4000 }, // Largest Contentful Paint
  FID: { good: 100, needsImprovement: 300 },   // First Input Delay  
  CLS: { good: 0.1, needsImprovement: 0.25 },  // Cumulative Layout Shift
  FCP: { good: 1800, needsImprovement: 3000 }, // First Contentful Paint
  TTFB: { good: 800, needsImprovement: 1800 }  // Time to First Byte
};

type MetricName = keyof typeof THRESHOLDS;
type MetricRating = 'good' | 'needs-improvement' | 'poor';

interface WebVitalMetric {
  name: MetricName;
  value: number;
  rating: MetricRating;
  delta: number;
  id: string;
  entries: any[];
}

interface WebVitalsData {
  metrics: Record<string, WebVitalMetric>;
  performanceScore: number;
  recommendations: string[];
}

class WebVitalsMonitor {
  private metrics: Record<string, WebVitalMetric> = {};
  private observers: PerformanceObserver[] = [];
  
  constructor() {
    this.initializeWebVitals();
    this.initializeCustomMetrics();
  }
  
  private initializeWebVitals() {
    // Core Web Vitals
    onLCP(this.handleMetric.bind(this));
    onFID(this.handleMetric.bind(this));
    onCLS(this.handleMetric.bind(this));
    onFCP(this.handleMetric.bind(this));
    onTTFB(this.handleMetric.bind(this));
  }
  
  private initializeCustomMetrics() {
    // Add custom performance observers
    this.observeResourceTiming();
    this.observeNavigationTiming();
  }
  
  private handleMetric(metric: any) {
    const rating = this.calculateRating(metric.name as MetricName, metric.value);
    
    this.metrics[metric.name] = {
      name: metric.name as MetricName,
      value: metric.value,
      rating,
      delta: metric.delta,
      id: metric.id,
      entries: metric.entries || []
    };
    
    // Log poor performing metrics
    if (rating === 'poor') {
      console.warn(`Poor ${metric.name} score:`, metric.value);
    }
    
    this.updatePerformanceScore();
  }
  
  private calculateRating(name: MetricName, value: number): MetricRating {
    const threshold = THRESHOLDS[name];
    if (!threshold) return 'good';
    
    if (value <= threshold.good) return 'good';
    if (value <= threshold.needsImprovement) return 'needs-improvement';
    return 'poor';
  }
  
  private observeResourceTiming() {
    if ('PerformanceObserver' in window) {
      const observer = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        this.analyzeResourceTiming(entries as PerformanceResourceTiming[]);
      });
      
      observer.observe({ entryTypes: ['resource'] });
      this.observers.push(observer);
    }
  }
  
  private observeNavigationTiming() {
    if ('PerformanceObserver' in window) {
      const observer = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        this.analyzeNavigationTiming(entries as PerformanceNavigationTiming[]);
      });
      
      observer.observe({ entryTypes: ['navigation'] });
      this.observers.push(observer);
    }
  }
  
  private analyzeResourceTiming(entries: PerformanceResourceTiming[]) {
    // Analyze slow resources
    const slowResources = entries.filter(entry => entry.duration > 1000);
    
    if (slowResources.length > 0) {
      console.warn('Slow loading resources detected:', 
        slowResources.map(r => ({ name: r.name, duration: r.duration }))
      );
    }
    
    // Analyze large resources
    const largeResources = entries.filter(entry => 
      entry.transferSize && entry.transferSize > 1024 * 1024 // > 1MB
    );
    
    if (largeResources.length > 0) {
      console.warn('Large resources detected:', 
        largeResources.map(r => ({ 
          name: r.name, 
          size: Math.round(r.transferSize! / 1024) + 'KB' 
        }))
      );
    }
  }
  
  private analyzeNavigationTiming(entries: PerformanceNavigationTiming[]) {
    entries.forEach(entry => {
      const metrics = {
        dnsLookup: entry.domainLookupEnd - entry.domainLookupStart,
        tcpConnection: entry.connectEnd - entry.connectStart,
        serverResponse: entry.responseEnd - entry.requestStart,
        domProcessing: entry.domContentLoadedEventEnd - entry.responseEnd,
        resourceLoading: entry.loadEventEnd - entry.domContentLoadedEventEnd
      };
      
      // Log slow navigation phases
      Object.entries(metrics).forEach(([phase, duration]) => {
        if (duration > 1000) {
          console.warn(`Slow ${phase}:`, duration + 'ms');
        }
      });
    });
  }
  
  private updatePerformanceScore() {
    const scores = Object.values(this.metrics).map(metric => {
      switch (metric.rating) {
        case 'good': return 100;
        case 'needs-improvement': return 50;
        case 'poor': return 0;
        default: return 50;
      }
    });
    
    this.performanceScore = scores.length > 0 
      ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
      : 100;
  }
  
  private performanceScore = 100;
  
  getWebVitalsData(): WebVitalsData {
    return {
      metrics: this.metrics,
      performanceScore: this.performanceScore,
      recommendations: this.generateRecommendations()
    };
  }
  
  private generateRecommendations(): string[] {
    const recommendations: string[] = [];
    
    Object.values(this.metrics).forEach(metric => {
      if (metric.rating === 'poor') {
        switch (metric.name) {
          case 'LCP':
            recommendations.push('Optimize images and remove render-blocking resources to improve LCP');
            break;
          case 'FID':
            recommendations.push('Minimize JavaScript execution time to improve FID');
            break;
          case 'CLS':
            recommendations.push('Ensure images and ads have size attributes to improve CLS');
            break;
          case 'FCP':
            recommendations.push('Eliminate render-blocking resources to improve FCP');
            break;
          case 'TTFB':
            recommendations.push('Optimize server response time to improve TTFB');
            break;
        }
      }
    });
    
    if (recommendations.length === 0) {
      recommendations.push('Great job! All Core Web Vitals are in the good range.');
    }
    
    return recommendations;
  }
  
  // Manual measurement methods
  measureUserTiming(name: string, fn: () => void | Promise<void>) {
    return new Promise<void>((resolve, reject) => {
      const startMark = `${name}-start`;
      const endMark = `${name}-end`;
      const measureName = name;
      
      performance.mark(startMark);
      
      const handleResult = () => {
        performance.mark(endMark);
        performance.measure(measureName, startMark, endMark);
        
        const measure = performance.getEntriesByName(measureName)[0];
        console.log(`${name} took ${measure.duration.toFixed(2)}ms`);
        
        // Clean up
        performance.clearMarks(startMark);
        performance.clearMarks(endMark);
        performance.clearMeasures(measureName);
        
        resolve();
      };
      
      try {
        const result = fn();
        if (result instanceof Promise) {
          result.then(handleResult).catch(reject);
        } else {
          handleResult();
        }
      } catch (error) {
        reject(error);
      }
    });
  }
  
  logPerformanceReport() {
    const data = this.getWebVitalsData();
    
    console.group('🚀 Performance Report');
    console.log('📊 Performance Score:', data.performanceScore + '/100');
    
    console.group('📈 Core Web Vitals');
    Object.values(data.metrics).forEach(metric => {
      const emoji = metric.rating === 'good' ? '✅' : metric.rating === 'needs-improvement' ? '⚠️' : '❌';
      console.log(`${emoji} ${metric.name}: ${metric.value.toFixed(2)}ms (${metric.rating})`);
    });
    console.groupEnd();
    
    console.group('💡 Recommendations');
    data.recommendations.forEach(rec => console.log('•', rec));
    console.groupEnd();
    
    console.groupEnd();
  }
  
  destroy() {
    this.observers.forEach(observer => observer.disconnect());
    this.observers = [];
  }
}

// Create global instance
const webVitalsMonitor = new WebVitalsMonitor();

// Auto-log performance report after page load
if (typeof window !== 'undefined') {
  window.addEventListener('load', () => {
    setTimeout(() => {
      webVitalsMonitor.logPerformanceReport();
    }, 3000); // Wait 3 seconds after load
  });
}

export { webVitalsMonitor, type WebVitalsData, type WebVitalMetric };

// Utility function for measuring custom operations
export function measurePerformance<T>(
  name: string, 
  fn: () => T | Promise<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const startTime = performance.now();
    
    try {
      const result = fn();
      
      if (result instanceof Promise) {
        result
          .then(value => {
            const duration = performance.now() - startTime;
            console.debug(`⏱️ ${name}: ${duration.toFixed(2)}ms`);
            resolve(value);
          })
          .catch(reject);
      } else {
        const duration = performance.now() - startTime;
        console.debug(`⏱️ ${name}: ${duration.toFixed(2)}ms`);
        resolve(result);
      }
    } catch (error) {
      reject(error);
    }
  });
}