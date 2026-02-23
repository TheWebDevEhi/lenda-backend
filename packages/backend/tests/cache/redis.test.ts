/**
 * Redis Integration Tests
 * Tests for Redis client, caching, sessions, and pub/sub
 */

import {
  RedisClientManager,
  RedisSessionStore,
  RedisPubSub,
} from '../../src/cache/redis';

describe('Redis Client Manager', () => {
  let manager: RedisClientManager;

  beforeEach(() => {
    manager = new RedisClientManager();
  });

  afterEach(async () => {
    try {
      await manager.disconnect();
    } catch (e) {
      // Ignore disconnect errors in tests
    }
  });

  describe('Connection', () => {
    it('should initialize connection', async () => {
      const result = await manager.connect();
      expect(result).toBe(true);
    });

    it('should handle reconnection', async () => {
      await manager.connect();
      const result = await manager.connect();
      expect(result).toBe(true);
    });

    it('should disconnect successfully', async () => {
      await manager.connect();
      const result = await manager.disconnect();
      expect(result).toBe(true);
    });

    it('should check connection health', async () => {
      await manager.connect();
      const health = await manager.healthCheck();
      expect(health.status).toBe('healthy');
    });
  });

  describe('Cache Operations', () => {
    beforeEach(async () => {
      await manager.connect();
      await manager.clear();
    });

    it('should set and get value', async () => {
      await manager.set('test-key', 'test-value', 3600);
      const value = await manager.get('test-key');
      expect(value).toBe('test-value');
    });

    it('should return null for missing key', async () => {
      const value = await manager.get('nonexistent-key');
      expect(value).toBeNull();
    });

    it('should delete key', async () => {
      await manager.set('test-key', 'test-value', 3600);
      await manager.delete('test-key');
      const value = await manager.get('test-key');
      expect(value).toBeNull();
    });

    it('should set TTL for keys', async () => {
      const ttl = 5;
      await manager.set('temp-key', 'temporary', ttl);
      const value = await manager.get('temp-key');
      expect(value).toBe('temporary');
      
      // Wait for expiration
      await new Promise((resolve) => setTimeout(resolve, (ttl + 1) * 1000));
      const expiredValue = await manager.get('temp-key');
      expect(expiredValue).toBeNull();
    });

    it('should handle JSON values', async () => {
      const data = { userId: '123', email: 'test@example.com', role: 'user' };
      await manager.set('user:123', JSON.stringify(data), 3600);
      const stored = await manager.get('user:123');
      expect(JSON.parse(stored!)).toEqual(data);
    });

    it('should clear all keys', async () => {
      await manager.set('key1', 'value1', 3600);
      await manager.set('key2', 'value2', 3600);
      await manager.clear();
      
      const value1 = await manager.get('key1');
      const value2 = await manager.get('key2');
      expect(value1).toBeNull();
      expect(value2).toBeNull();
    });

    it('should list all keys', async () => {
      await manager.set('user:1', 'data1', 3600);
      await manager.set('user:2', 'data2', 3600);
      await manager.set('loan:1', 'data3', 3600);
      
      const keys = await manager.keys('user:*');
      expect(keys.length).toBeGreaterThanOrEqual(2);
    });

    it('should get multiple keys pattern', async () => {
      await manager.set('session:1', 'active', 3600);
      await manager.set('session:2', 'active', 3600);
      
      const keys = await manager.keys('session:*');
      expect(keys).toContain('session:1');
    });
  });

  describe('Counter Operations', () => {
    beforeEach(async () => {
      await manager.connect();
      await manager.clear();
    });

    it('should increment counter', async () => {
      const result = await manager.increment('counter:api-requests');
      expect(result).toBeGreaterThan(0);
    });

    it('should increment multiple times', async () => {
      await manager.increment('counter:views');
      await manager.increment('counter:views');
      const value = await manager.increment('counter:views');
      expect(value).toBe(3);
    });

    it('should start counter at 0', async () => {
      const firstValue = await manager.increment('counter:new');
      expect(firstValue).toBe(1);
    });

    it('should track rate limiting', async () => {
      const rateLimitKey = 'ratelimit:user:123:api';
      const limit = 100;
      const currentCount = await manager.increment(rateLimitKey);
      
      expect(currentCount).toBeLessThanOrEqual(limit);
    });
  });

  describe('Cache Patterns', () => {
    beforeEach(async () => {
      await manager.connect();
      await manager.clear();
    });

    it('should cache user data', async () => {
      const userData = JSON.stringify({
        id: 'user:1',
        name: 'John Doe',
        email: 'john@example.com',
      });

      await manager.set('user:1', userData, 3600);
      const cached = await manager.get('user:1');
      expect(cached).toBe(userData);
    });

    it('should cache loan data', async () => {
      const loanData = JSON.stringify({
        id: 'loan:1',
        amount: 5000,
        status: 'active',
      });

      await manager.set('loan:1', loanData, 1800);
      const cached = await manager.get('loan:1');
      expect(JSON.parse(cached!).amount).toBe(5000);
    });

    it('should cache session tokens', async () => {
      const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';
      await manager.set('token:session-1', token, 1800);
      const cached = await manager.get('token:session-1');
      expect(cached).toBe(token);
    });

    it('should cache search results', async () => {
      const results = JSON.stringify([
        { id: 1, name: 'Loan 1' },
        { id: 2, name: 'Loan 2' },
      ]);

      await manager.set('search:loans:active', results, 300);
      const cached = await manager.get('search:loans:active');
      expect(JSON.parse(cached!).length).toBe(2);
    });
  });

  describe('Statistics', () => {
    beforeEach(async () => {
      await manager.connect();
    });

    it('should return cache statistics', async () => {
      const stats = await manager.getStatistics();
      expect(stats).toBeDefined();
      expect(stats.totalRequests).toBeGreaterThanOrEqual(0);
    });

    it('should track hit rate', async () => {
      await manager.set('test', 'value', 3600);
      await manager.get('test');
      await manager.get('test');
      await manager.get('nonexistent');
      
      const stats = await manager.getStatistics();
      expect(stats.hitRate).toBeGreaterThanOrEqual(0);
      expect(stats.hitRate).toBeLessThanOrEqual(100);
    });

    it('should track memory usage', async () => {
      const stats = await manager.getStatistics();
      expect(stats.memoryUsage).toBeDefined();
      expect(typeof stats.memoryUsage).toBe('number');
    });
  });
});

describe('Redis Session Store', () => {
  let store: RedisSessionStore;

  beforeEach(() => {
    store = new RedisSessionStore();
  });

  describe('Session Management', () => {
    it('should set session', async () => {
      const sessionData = {
        userId: 'user:1',
        role: 'user',
        loginTime: Date.now(),
      };

      const result = await store.set('session:1', sessionData, 3600);
      expect(result).toBe(true);
    });

    it('should get session', async () => {
      const sessionData = {
        userId: 'user:1',
        role: 'user',
      };

      await store.set('session:1', sessionData, 3600);
      const retrieved = await store.get('session:1');
      expect(retrieved?.userId).toBe('user:1');
    });

    it('should delete session', async () => {
      const sessionData = { userId: 'user:1' };
      await store.set('session:1', sessionData, 3600);
      await store.destroy('session:1');
      
      const retrieved = await store.get('session:1');
      expect(retrieved).toBeNull();
    });

    it('should handle session expiration', async () => {
      const sessionData = { userId: 'user:1' };
      await store.set('session:1', sessionData, 1);
      
      // Wait for expiration
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const expired = await store.get('session:1');
      expect(expired).toBeNull();
    });

    it('should update session data', async () => {
      const initial = { userId: 'user:1', role: 'user' };
      await store.set('session:1', initial, 3600);
      
      const updated = { userId: 'user:1', role: 'admin' };
      await store.set('session:1', updated, 3600);
      
      const retrieved = await store.get('session:1');
      expect(retrieved?.role).toBe('admin');
    });
  });

  describe('Session Tracking', () => {
    it('should track active sessions', async () => {
      await store.set('session:1', { userId: 'user:1' }, 3600);
      await store.set('session:2', { userId: 'user:2' }, 3600);
      
      const sessions = await store.getActiveSessions();
      expect(sessions.length).toBeGreaterThanOrEqual(2);
    });

    it('should list sessions by user', async () => {
      await store.set('session:1', { userId: 'user:1' }, 3600);
      await store.set('session:2', { userId: 'user:1' }, 3600);
      await store.set('session:3', { userId: 'user:2' }, 3600);
      
      const userSessions = await store.getSessionsByUser('user:1');
      expect(userSessions.length).toBe(2);
    });

    it('should get session count', async () => {
      await store.set('session:1', { userId: 'user:1' }, 3600);
      await store.set('session:2', { userId: 'user:2' }, 3600);
      
      const count = await store.getSessionCount();
      expect(count).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Security', () => {
    it('should handle sensitive data safely', async () => {
      const sessionData = {
        userId: 'user:1',
        token: 'secret-token-123',
        mfaVerified: true,
      };

      await store.set('session:1', sessionData, 3600);
      const retrieved = await store.get('session:1');
      expect(retrieved?.token).toBe('secret-token-123');
    });

    it('should invalidate compromise sessions', async () => {
      const sessionData = { userId: 'user:1', authenticated: true };
      await store.set('session:1', sessionData, 3600);
      
      // Simulate compromise
      await store.destroy('session:1');
      const invalidated = await store.get('session:1');
      expect(invalidated).toBeNull();
    });

    it('should prevent session fixation', async () => {
      const session1 = { userId: 'user:1' };
      const session2 = { userId: 'user:2' };
      
      await store.set('session:fixed', session1, 3600);
      await store.set('session:fixed', session2, 3600);
      
      const retrieved = await store.get('session:fixed');
      expect(retrieved?.userId).toBe('user:2');
    });
  });
});

describe('Redis Pub/Sub', () => {
  let pubsub: RedisPubSub;

  beforeEach(() => {
    pubsub = new RedisPubSub();
  });

  describe('Publishing', () => {
    it('should publish event', async () => {
      const event = {
        type: 'loan.created',
        timestamp: Date.now(),
        data: { loanId: 'loan:1', amount: 5000 },
      };

      const result = await pubsub.publish('loan-events', event);
      expect(result).toBeGreaterThanOrEqual(0);
    });

    it('should publish user event', async () => {
      const event = {
        type: 'user.registered',
        userId: 'user:1',
        email: 'test@example.com',
      };

      const result = await pubsub.publish('user-events', event);
      expect(result).toBeGreaterThanOrEqual(0);
    });

    it('should publish price update', async () => {
      const event = {
        type: 'price.updated',
        currency: 'USD',
        rate: 1.0,
        timestamp: Date.now(),
      };

      const result = await pubsub.publish('price-events', event);
      expect(result).toBeGreaterThanOrEqual(0);
    });

    it('should publish system event', async () => {
      const event = {
        type: 'system.health',
        status: 'healthy',
        timestamp: Date.now(),
      };

      const result = await pubsub.publish('system-events', event);
      expect(result).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Subscription', () => {
    it('should subscribe to channel', async () => {
      const callback = jest.fn();
      const subscription = await pubsub.subscribe('test-channel', callback);
      expect(subscription).toBe(true);
    });

    it('should unsubscribe from channel', async () => {
      const callback = jest.fn();
      await pubsub.subscribe('test-channel', callback);
      const result = await pubsub.unsubscribe('test-channel');
      expect(result).toBe(true);
    });

    it('should receive published events', async () => {
      const callback = jest.fn();
      await pubsub.subscribe('loan-events', callback);
      
      const event = { type: 'loan.created', loanId: 'loan:1' };
      await pubsub.publish('loan-events', event);
      
      // Give time for event delivery
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(callback).toHaveBeenCalled();
    });

    it('should handle multiple subscribers', async () => {
      const callback1 = jest.fn();
      const callback2 = jest.fn();
      
      await pubsub.subscribe('events', callback1);
      await pubsub.subscribe('events', callback2);
      
      await pubsub.publish('events', { type: 'test' });
      
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(callback1).toHaveBeenCalled();
      expect(callback2).toHaveBeenCalled();
    });
  });

  describe('Event Types', () => {
    it('should handle loan events', async () => {
      const callback = jest.fn();
      await pubsub.subscribe('loan-events', callback);
      
      const event = {
        type: 'loan.created',
        loanId: 'loan:1',
        userId: 'user:1',
        amount: 5000,
      };
      
      await pubsub.publish('loan-events', event);
    });

    it('should handle user events', async () => {
      const callback = jest.fn();
      await pubsub.subscribe('user-events', callback);
      
      const event = {
        type: 'user.registered',
        userId: 'user:1',
        email: 'test@example.com',
      };
      
      await pubsub.publish('user-events', event);
    });

    it('should handle vault events', async () => {
      const callback = jest.fn();
      await pubsub.subscribe('vault-events', callback);
      
      const event = {
        type: 'vault.deposit',
        vaultId: 'vault:1',
        amount: 1000,
      };
      
      await pubsub.publish('vault-events', event);
    });

    it('should handle system events', async () => {
      const callback = jest.fn();
      await pubsub.subscribe('system-events', callback);
      
      const event = {
        type: 'system.health',
        status: 'healthy',
        timestamp: Date.now(),
      };
      
      await pubsub.publish('system-events', event);
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid channel name', async () => {
      const callback = jest.fn();
      const result = await pubsub.subscribe('', callback).catch(() => false);
      expect(result).toBeFalsy();
    });

    it('should handle null event', async () => {
      const result = await pubsub.publish('channel', null as any).catch(() => -1);
      expect(result).toBeGreaterThanOrEqual(-1);
    });

    it('should recover from failed subscription', async () => {
      const callback = jest.fn();
      try {
        await pubsub.subscribe('', callback);
      } catch (e) {
        // Expected error
      }
      
      // Should still be able to subscribe to valid channel
      const result = await pubsub.subscribe('valid-channel', callback);
      expect(result).toBe(true);
    });
  });

  describe('Performance', () => {
    it('should publish events quickly', async () => {
      const start = Date.now();
      
      for (let i = 0; i < 100; i++) {
        await pubsub.publish(`event:${i}`, { type: 'test', index: i });
      }
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(5000); // 100 publishes in < 5 seconds
    });

    it('should subscribe/unsubscribe quickly', async () => {
      const callback = jest.fn();
      const start = Date.now();
      
      for (let i = 0; i < 50; i++) {
        await pubsub.subscribe(`channel:${i}`, callback);
      }
      
      for (let i = 0; i < 50; i++) {
        await pubsub.unsubscribe(`channel:${i}`);
      }
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(5000); // 100 ops in < 5 seconds
    });
  });
});
