/**
 * Prometheus Metrics & Monitoring
 * Collects and exports performance metrics
 */

import { Logger } from '../utils/logger';

export interface Metric {
  name: string;
  help: string;
  type: 'counter' | 'gauge' | 'histogram' | 'summary';
  value?: number;
  labels?: Record<string, string>;
  buckets?: number[];
  quantiles?: number[];
}

export class MetricsCollector {
  private logger: Logger;
  private metrics: Map<string, any> = new Map();
  private startTime: number = Date.now();

  // Prometheus metrics
  private counters: Map<string, number> = new Map();
  private gauges: Map<string, number> = new Map();
  private histograms: Map<string, number[]> = new Map();
  private summaries: Map<string, number[]> = new Map();

  constructor() {
    this.logger = new Logger('MetricsCollector');
    this.initializeDefaultMetrics();
  }

  /**
   * Initialize default metrics
   */
  private initializeDefaultMetrics(): void {
    // HTTP Request metrics
    this.registerCounter('http_requests_total', 'Total HTTP requests');
    this.registerCounter('http_request_errors_total', 'Total HTTP request errors');
    this.registerGauge('http_request_duration_seconds', 'HTTP request duration');
    this.registerHistogram('http_request_duration_histogram', 'HTTP request duration histogram', [
      0.01, 0.05, 0.1, 0.5, 1, 2, 5,
    ]);

    // Database metrics
    this.registerCounter('db_queries_total', 'Total database queries');
    this.registerCounter('db_query_errors_total', 'Total database query errors');
    this.registerGauge('db_query_duration_ms', 'Database query duration');
    this.registerHistogram('db_query_duration_histogram', 'Database query duration histogram', [
      10, 50, 100, 500, 1000, 5000,
    ]);
    this.registerGauge('db_connections_active', 'Active database connections');
    this.registerGauge('db_connections_idle', 'Idle database connections');

    // Cache metrics
    this.registerCounter('cache_hits_total', 'Cache hits');
    this.registerCounter('cache_misses_total', 'Cache misses');
    this.registerGauge('cache_hit_ratio', 'Cache hit ratio');

    // Business metrics
    this.registerCounter('loans_created_total', 'Total loans created');
    this.registerCounter('loans_repaid_total', 'Total loans repaid');
    this.registerCounter('loans_liquidated_total', 'Total loans liquidated');
    this.registerGauge('active_loans', 'Active loan count');
    this.registerGauge('total_tvl_usd', 'Total Value Locked in USD');

    // WebSocket metrics
    this.registerGauge('websocket_connections_active', 'Active WebSocket connections');
    this.registerCounter('websocket_messages_sent_total', 'Total WebSocket messages sent');
    this.registerCounter('websocket_messages_received_total', 'Total WebSocket messages received');

    // Webhook metrics
    this.registerCounter('webhook_deliveries_total', 'Total webhook deliveries');
    this.registerCounter('webhook_delivery_failures_total', 'Total webhook delivery failures');
    this.registerGauge('webhook_delivery_success_rate', 'Webhook delivery success rate');

    // System metrics
    this.registerGauge('process_uptime_seconds', 'Process uptime in seconds');
    this.registerGauge('memory_usage_bytes', 'Memory usage in bytes');
    this.registerGauge('memory_limit_bytes', 'Memory limit in bytes');
  }

  /**
   * Register a counter metric
   */
  public registerCounter(name: string, help: string): void {
    this.counters.set(name, 0);
    this.metrics.set(name, {
      name,
      help,
      type: 'counter',
      value: 0,
    });
  }

  /**
   * Register a gauge metric
   */
  public registerGauge(name: string, help: string): void {
    this.gauges.set(name, 0);
    this.metrics.set(name, {
      name,
      help,
      type: 'gauge',
      value: 0,
    });
  }

  /**
   * Register a histogram metric
   */
  public registerHistogram(name: string, help: string, buckets: number[] = []): void {
    this.histograms.set(name, []);
    this.metrics.set(name, {
      name,
      help,
      type: 'histogram',
      buckets: buckets || [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    });
  }

  /**
   * Register a summary metric
   */
  public registerSummary(name: string, help: string, quantiles: number[] = []): void {
    this.summaries.set(name, []);
    this.metrics.set(name, {
      name,
      help,
      type: 'summary',
      quantiles: quantiles || [0.5, 0.9, 0.99],
    });
  }

  /**
   * Increment a counter
   */
  public incrementCounter(name: string, value: number = 1): void {
    const current = this.counters.get(name) || 0;
    this.counters.set(name, current + value);
    const metric = this.metrics.get(name);
    if (metric) {
      metric.value = current + value;
    }
  }

  /**
   * Set a gauge value
   */
  public setGauge(name: string, value: number): void {
    this.gauges.set(name, value);
    const metric = this.metrics.get(name);
    if (metric) {
      metric.value = value;
    }
  }

  /**
   * Increment a gauge
   */
  public incrementGauge(name: string, value: number = 1): void {
    const current = this.gauges.get(name) || 0;
    this.setGauge(name, current + value);
  }

  /**
   * Decrement a gauge
   */
  public decrementGauge(name: string, value: number = 1): void {
    this.incrementGauge(name, -value);
  }

  /**
   * Observe a histogram value
   */
  public observeHistogram(name: string, value: number): void {
    const values = this.histograms.get(name) || [];
    values.push(value);
    this.histograms.set(name, values);
  }

  /**
   * Observe a summary value
   */
  public observeSummary(name: string, value: number): void {
    const values = this.summaries.get(name) || [];
    values.push(value);
    this.summaries.set(name, values);
  }

  /**
   * Record HTTP request metrics
   */
  public recordHttpRequest(
    method: string,
    path: string,
    statusCode: number,
    durationMs: number
  ): void {
    this.incrementCounter('http_requests_total');
    this.observeHistogram('http_request_duration_histogram', durationMs / 1000);

    if (statusCode >= 400) {
      this.incrementCounter('http_request_errors_total');
    }
  }

  /**
   * Record database query metrics
   */
  public recordDbQuery(query: string, durationMs: number, success: boolean): void {
    this.incrementCounter('db_queries_total');
    this.observeHistogram('db_query_duration_histogram', durationMs);

    if (!success) {
      this.incrementCounter('db_query_errors_total');
    }
  }

  /**
   * Record cache operation
   */
  public recordCacheOperation(hit: boolean): void {
    if (hit) {
      this.incrementCounter('cache_hits_total');
    } else {
      this.incrementCounter('cache_misses_total');
    }

    // Update hit ratio
    const hits = this.counters.get('cache_hits_total') || 0;
    const misses = this.counters.get('cache_misses_total') || 0;
    const total = hits + misses;
    const ratio = total > 0 ? (hits / total) * 100 : 0;
    this.setGauge('cache_hit_ratio', ratio);
  }

  /**
   * Get all metrics in Prometheus format
   */
  public getMetricsText(): string {
    let output = '';

    for (const [name, metric] of this.metrics) {
      // Add help and type comments
      output += `# HELP ${name} ${metric.help}\n`;
      output += `# TYPE ${name} ${metric.type}\n`;

      if (metric.type === 'counter' || metric.type === 'gauge') {
        output += `${name} ${metric.value}\n`;
      } else if (metric.type === 'histogram') {
        const values = this.histograms.get(name) || [];
        const buckets = metric.buckets || [];

        for (const bucket of buckets) {
          const count = values.filter((v) => v <= bucket).length;
          output += `${name}_bucket{le="${bucket}"} ${count}\n`;
        }
        output += `${name}_bucket{le="+Inf"} ${values.length}\n`;
        output += `${name}_sum ${values.reduce((a, b) => a + b, 0)}\n`;
        output += `${name}_count ${values.length}\n`;
      } else if (metric.type === 'summary') {
        const values = this.summaries.get(name) || [];
        const quantiles = metric.quantiles || [];

        for (const q of quantiles) {
          const sorted = values.sort((a, b) => a - b);
          const index = Math.ceil((q * sorted.length) / 100) - 1;
          const value = sorted[Math.max(0, index)] || 0;
          output += `${name}{quantile="${q}"} ${value}\n`;
        }
        output += `${name}_sum ${values.reduce((a, b) => a + b, 0)}\n`;
        output += `${name}_count ${values.length}\n`;
      }
    }

    // Add timestamp
    output += `# Collected at ${new Date().toISOString()}\n`;

    return output;
  }

  /**
   * Get metrics as JSON
   */
  public getMetricsJSON() {
    const metricsData: any = {
      timestamp: new Date().toISOString(),
      uptime: (Date.now() - this.startTime) / 1000,
      metrics: {},
    };

    for (const [name, metric] of this.metrics) {
      metricsData.metrics[name] = {
        type: metric.type,
        value: metric.value,
        help: metric.help,
      };
    }

    return metricsData;
  }

  /**
   * Reset all metrics
   */
  public resetMetrics(): void {
    this.counters.clear();
    this.gauges.clear();
    this.histograms.clear();
    this.summaries.clear();
    this.initializeDefaultMetrics();
    this.logger.info('All metrics reset');
  }

  /**
   * Get summary statistics
   */
  public getSummaryStatistics() {
    const stats: any = {
      timestamp: new Date().toISOString(),
      uptime_seconds: (Date.now() - this.startTime) / 1000,
      http_requests: this.counters.get('http_requests_total') || 0,
      http_errors: this.counters.get('http_request_errors_total') || 0,
      db_queries: this.counters.get('db_queries_total') || 0,
      db_errors: this.counters.get('db_query_errors_total') || 0,
      active_loans: this.gauges.get('active_loans') || 0,
      total_tvl: this.gauges.get('total_tvl_usd') || 0,
      websocket_connections: this.gauges.get('websocket_connections_active') || 0,
      webhook_deliveries: this.counters.get('webhook_deliveries_total') || 0,
      cache_hit_ratio: this.gauges.get('cache_hit_ratio') || 0,
    };

    // Calculate averages
    const httpCount = stats.http_requests;
    const httpDurations = this.histograms.get('http_request_duration_histogram') || [];
    if (httpDurations.length > 0) {
      stats.http_avg_duration_ms =
        (httpDurations.reduce((a: number, b: number) => a + b, 0) / httpDurations.length) * 1000;
    }

    const dbDurations = this.histograms.get('db_query_duration_histogram') || [];
    if (dbDurations.length > 0) {
      stats.db_avg_duration_ms =
        dbDurations.reduce((a: number, b: number) => a + b, 0) / dbDurations.length;
    }

    return stats;
  }
}

// Global metrics instance
let metricsCollector: MetricsCollector | null = null;

export function getMetricsCollector(): MetricsCollector {
  if (!metricsCollector) {
    metricsCollector = new MetricsCollector();
  }
  return metricsCollector;
}

export default MetricsCollector;
