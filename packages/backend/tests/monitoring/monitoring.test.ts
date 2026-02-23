/**
 * Tests for Prometheus Metrics & Monitoring
 */

import { MetricsCollector, getMetricsCollector } from '../../../src/monitoring/prometheus';

describe('MetricsCollector', () => {
  let collector: MetricsCollector;

  beforeEach(() => {
    collector = new MetricsCollector();
  });

  describe('counter metrics', () => {
    test('should increment counter', () => {
      collector.incrementCounter('test_counter', 5);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['test_counter']).toBeDefined();
    });

    test('should track HTTP requests', () => {
      collector.recordHttpRequest('GET', '/api/loans', 200, 100);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['http_requests_total']).toBeDefined();
    });

    test('should track HTTP errors', () => {
      collector.recordHttpRequest('GET', '/api/loans', 500, 100);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['http_request_errors_total']).toBeDefined();
    });
  });

  describe('gauge metrics', () => {
    test('should set gauge value', () => {
      collector.setGauge('test_gauge', 42);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['test_gauge'].value).toBe(42);
    });

    test('should increment gauge', () => {
      collector.setGauge('test_gauge', 10);
      collector.incrementGauge('test_gauge', 5);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['test_gauge'].value).toBe(15);
    });

    test('should decrement gauge', () => {
      collector.setGauge('test_gauge', 10);
      collector.decrementGauge('test_gauge', 3);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['test_gauge'].value).toBe(7);
    });

    test('should track active connections', () => {
      collector.setGauge('websocket_connections_active', 5);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['websocket_connections_active'].value).toBe(5);
    });
  });

  describe('histogram metrics', () => {
    test('should observe histogram values', () => {
      collector.observeHistogram('test_histogram', 100);
      collector.observeHistogram('test_histogram', 200);
      
      const text = collector.getMetricsText();
      expect(text).toContain('test_histogram');
    });

    test('should track request duration', () => {
      collector.recordHttpRequest('GET', '/api/loans', 200, 150);
      
      const text = collector.getMetricsText();
      expect(text).toContain('http_request_duration_histogram');
    });

    test('should track database query duration', () => {
      collector.recordDbQuery('SELECT * FROM loans', 50, true);
      
      const text = collector.getMetricsText();
      expect(text).toContain('db_query_duration_histogram');
    });
  });

  describe('summary metrics', () => {
    test('should observe summary values', () => {
      collector.observeSummary('test_summary', 10);
      collector.observeSummary('test_summary', 20);
      
      const text = collector.getMetricsText();
      expect(text).toContain('test_summary');
    });
  });

  describe('database metrics', () => {
    test('should track successful queries', () => {
      collector.recordDbQuery('SELECT * FROM users', 50, true);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['db_queries_total']).toBeDefined();
    });

    test('should track failed queries', () => {
      collector.recordDbQuery('SELECT * FROM users', 100, false);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['db_query_errors_total']).toBeDefined();
    });
  });

  describe('cache metrics', () => {
    test('should track cache hits', () => {
      collector.recordCacheOperation(true);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['cache_hits_total']).toBeDefined();
    });

    test('should track cache misses', () => {
      collector.recordCacheOperation(false);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['cache_misses_total']).toBeDefined();
    });

    test('should calculate cache hit ratio', () => {
      collector.recordCacheOperation(true);
      collector.recordCacheOperation(true);
      collector.recordCacheOperation(false);
      const metrics = collector.getMetricsJSON();
      
      // 2 hits out of 3 = 66.67%
      expect(metrics.metrics['cache_hit_ratio']).toBeDefined();
    });
  });

  describe('business metrics', () => {
    test('should track loans created', () => {
      collector.incrementCounter('loans_created_total', 3);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['loans_created_total'].value).toBe(3);
    });

    test('should track active loans', () => {
      collector.setGauge('active_loans', 150);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['active_loans'].value).toBe(150);
    });

    test('should track TVL', () => {
      collector.setGauge('total_tvl_usd', 5000000);
      const metrics = collector.getMetricsJSON();
      
      expect(metrics.metrics['total_tvl_usd'].value).toBe(5000000);
    });
  });

  describe('Prometheus format export', () => {
    test('should export metrics in Prometheus format', () => {
      collector.incrementCounter('test_counter', 5);
      collector.setGauge('test_gauge', 42);
      
      const text = collector.getMetricsText();
      
      expect(text).toContain('# HELP');
      expect(text).toContain('# TYPE');
      expect(text).toContain('test_counter');
      expect(text).toContain('test_gauge 42');
    });

    test('should format counter metrics', () => {
      collector.incrementCounter('http_requests_total', 150);
      const text = collector.getMetricsText();
      
      expect(text).toContain('http_requests_total 150');
    });
  });

  describe('statistics', () => {
    test('should return summary statistics', () => {
      collector.recordHttpRequest('GET', '/api/loans', 200, 100);
      collector.incrementCounter('loans_created_total', 5);
      
      const stats = collector.getSummaryStatistics();
      
      expect(stats).toHaveProperty('timestamp');
      expect(stats).toHaveProperty('uptime_seconds');
      expect(stats).toHaveProperty('http_requests');
      expect(stats).toHaveProperty('active_loans');
    });
  });

  describe('global instance', () => {
    test('should return same instance', () => {
      const instance1 = getMetricsCollector();
      const instance2 = getMetricsCollector();
      
      expect(instance1).toBe(instance2);
    });
  });
});
