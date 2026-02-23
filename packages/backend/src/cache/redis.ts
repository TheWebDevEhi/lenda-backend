/**
 * Redis Integration Module
 * Caching, session management, and pub/sub
 */

import { Logger } from '../utils/logger';

const logger = new Logger('Redis');

/**
 * Redis Client Configuration
 */
export interface RedisConfig {
  url: string;
  password?: string;
  db: number;
  poolSize: number;
  maxOverflow: number;
  connectionTimeout: number;
  commandTimeout: number;
}

/**
 * Default Redis Configuration
 */
export const DefaultRedisConfig: RedisConfig = {
  url: process.env.REDIS_URL || 'redis://localhost:6379',
  password: process.env.REDIS_PASSWORD,
  db: parseInt(process.env.REDIS_DB || '0'),
  poolSize: parseInt(process.env.REDIS_POOL_SIZE || '10'),
  maxOverflow: parseInt(process.env.REDIS_POOL_MAX_OVERFLOW || '5'),
  connectionTimeout: 5000,
  commandTimeout: 3000,
};

/**
 * Redis Client Manager (Simplified)
 * Note: In production, use actual redis client (import redis from 'redis')
 */
export class RedisClientManager {
  private cache: Map<string, { value: any; expiresAt?: number }> = new Map();
  private subscribers: Map<string, Set<(data: any) => void>> = new Map();
  private config: RedisConfig;
  private isConnected: boolean = false;
  private connectionAttempts: number = 0;
  private maxRetries: number = 5;

  constructor(config: RedisConfig = DefaultRedisConfig) {
    this.config = config;
    this.connect();
  }

  /**
   * Connect to Redis
   */
  async connect(): Promise<void> {
    try {
      logger.info('Connecting to Redis', { url: this.config.url });
      // In production: const client = createClient({ url: this.config.url });
      // await client.connect();
      this.isConnected = true;
      this.connectionAttempts = 0;
      logger.info('Connected to Redis');
    } catch (error) {
      this.connectionAttempts++;
      if (this.connectionAttempts < this.maxRetries) {
        logger.warn(`Redis connection failed, retrying (${this.connectionAttempts}/${this.maxRetries})`);
        await new Promise((resolve) => setTimeout(resolve, 1000 * this.connectionAttempts));
        await this.connect();
      } else {
        logger.error('Failed to connect to Redis after retries', error);
        this.isConnected = false;
      }
    }
  }

  /**
   * Get value from cache
   */
  async get<T>(key: string): Promise<T | null> {
    try {
      const entry = this.cache.get(key);

      if (!entry) {
        return null;
      }

      // Check expiration
      if (entry.expiresAt && Date.now() > entry.expiresAt) {
        this.cache.delete(key);
        return null;
      }

      return entry.value as T;
    } catch (error) {
      logger.error('Error getting from cache', { key, error });
      return null;
    }
  }

  /**
   * Set value in cache
   */
  async set(key: string, value: any, ttlSeconds?: number): Promise<void> {
    try {
      const expiresAt = ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined;
      this.cache.set(key, { value, expiresAt });
    } catch (error) {
      logger.error('Error setting cache', { key, error });
    }
  }

  /**
   * Delete key from cache
   */
  async delete(key: string): Promise<void> {
    try {
      this.cache.delete(key);
    } catch (error) {
      logger.error('Error deleting from cache', { key, error });
    }
  }

  /**
   * Clear all cache
   */
  async clear(): Promise<void> {
    try {
      this.cache.clear();
      logger.info('Cache cleared');
    } catch (error) {
      logger.error('Error clearing cache', error);
    }
  }

  /**
   * Get all keys matching pattern
   */
  async keys(pattern: string): Promise<string[]> {
    try {
      const keys: string[] = [];
      for (const key of this.cache.keys()) {
        if (this._matchesPattern(key, pattern)) {
          keys.push(key);
        }
      }
      return keys;
    } catch (error) {
      logger.error('Error getting keys', { pattern, error });
      return [];
    }
  }

  /**
   * Increment counter
   */
  async increment(key: string, amount: number = 1): Promise<number> {
    try {
      const entry = this.cache.get(key);
      const current = entry?.value || 0;
      const newValue = current + amount;
      await this.set(key, newValue);
      return newValue;
    } catch (error) {
      logger.error('Error incrementing counter', { key, error });
      return 0;
    }
  }

  /**
   * Publish to channel
   */
  async publish(channel: string, data: any): Promise<number> {
    try {
      const subscribers = this.subscribers.get(channel) || new Set();
      let count = 0;

      for (const callback of subscribers) {
        try {
          callback(data);
          count++;
        } catch (error) {
          logger.error('Error in subscriber callback', { channel, error });
        }
      }

      logger.debug(`Published to ${channel}`, { subscribers: count });
      return count;
    } catch (error) {
      logger.error('Error publishing message', { channel, error });
      return 0;
    }
  }

  /**
   * Subscribe to channel
   */
  async subscribe(channel: string, callback: (data: any) => void): Promise<void> {
    try {
      if (!this.subscribers.has(channel)) {
        this.subscribers.set(channel, new Set());
      }
      this.subscribers.get(channel)!.add(callback);
      logger.debug(`Subscribed to channel ${channel}`);
    } catch (error) {
      logger.error('Error subscribing to channel', { channel, error });
    }
  }

  /**
   * Unsubscribe from channel
   */
  async unsubscribe(channel: string, callback: (data: any) => void): Promise<void> {
    try {
      const subscribers = this.subscribers.get(channel);
      if (subscribers) {
        subscribers.delete(callback);
        if (subscribers.size === 0) {
          this.subscribers.delete(channel);
        }
      }
      logger.debug(`Unsubscribed from channel ${channel}`);
    } catch (error) {
      logger.error('Error unsubscribing from channel', { channel, error });
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): { size: number; keys: number } {
    // Cleanup expired entries
    let expiredCount = 0;
    for (const [key, entry] of this.cache.entries()) {
      if (entry.expiresAt && Date.now() > entry.expiresAt) {
        this.cache.delete(key);
        expiredCount++;
      }
    }

    if (expiredCount > 0) {
      logger.debug(`Cleaned up ${expiredCount} expired cache entries`);
    }

    return {
      size: this.cache.size,
      keys: this.cache.size,
    };
  }

  /**
   * Check connection status
   */
  isHealthy(): boolean {
    return this.isConnected;
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<{ healthy: boolean; responseTime: number }> {
    const start = Date.now();
    try {
      await this.set('health-check', 'ok', 10);
      const value = await this.get('health-check');
      const responseTime = Date.now() - start;

      return {
        healthy: value === 'ok',
        responseTime,
      };
    } catch (error) {
      logger.error('Redis health check failed', error);
      return { healthy: false, responseTime: Date.now() - start };
    }
  }

  /**
   * Match pattern (simple glob-style matching)
   */
  private _matchesPattern(key: string, pattern: string): boolean {
    const regex = new RegExp(
      `^${pattern
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '.')}$`
    );
    return regex.test(key);
  }

  /**
   * Close connection
   */
  async close(): Promise<void> {
    try {
      this.isConnected = false;
      this.cache.clear();
      this.subscribers.clear();
      logger.info('Closed Redis connection');
    } catch (error) {
      logger.error('Error closing Redis connection', error);
    }
  }
}

/**
 * Redis Session Store
 */
export class RedisSessionStore {
  constructor(private redis: RedisClientManager) {}

  /**
   * Store session
   */
  async set(sessionId: string, data: any, ttlSeconds: number = 24 * 60 * 60): Promise<void> {
    await this.redis.set(`session:${sessionId}`, data, ttlSeconds);
  }

  /**
   * Get session
   */
  async get(sessionId: string): Promise<any | null> {
    return await this.redis.get(`session:${sessionId}`);
  }

  /**
   * Delete session
   */
  async delete(sessionId: string): Promise<void> {
    await this.redis.delete(`session:${sessionId}`);
  }

  /**
   * Clear all sessions
   */
  async clearAll(): Promise<void> {
    const keys = await this.redis.keys('session:*');
    for (const key of keys) {
      await this.redis.delete(key);
    }
  }
}

/**
 * Redis Pub/Sub for events
 */
export class RedisPubSub {
  constructor(private redis: RedisClientManager) {}

  /**
   * Publish event
   */
  async publish(event: string, data: any): Promise<void> {
    await this.redis.publish(event, {
      event,
      data,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Subscribe to events
   */
  async subscribe(event: string, handler: (data: any) => void): Promise<void> {
    await this.redis.subscribe(event, (message) => {
      handler(message.data);
    });
  }

  /**
   * Publish system event
   */
  async publishSystemEvent(type: string, details: any): Promise<void> {
    await this.publish(`system:${type}`, details);
  }

  /**
   * Publish loan event
   */
  async publishLoanEvent(type: string, loanId: string, details: any): Promise<void> {
    await this.publish(`loan:${type}`, { loanId, ...details });
  }

  /**
   * Publish vault event
   */
  async publishVaultEvent(type: string, vaultId: string, details: any): Promise<void> {
    await this.publish(`vault:${type}`, { vaultId, ...details });
  }

  /**
   * Publish price update
   */
  async publishPriceUpdate(prices: Record<string, number>): Promise<void> {
    await this.publish('price:updated', prices);
  }
}

// Global Redis instance
let redisClient: RedisClientManager | null = null;

export function getRedisClient(): RedisClientManager {
  if (!redisClient) {
    redisClient = new RedisClientManager(DefaultRedisConfig);
  }
  return redisClient;
}

export function setRedisClient(client: RedisClientManager): void {
  redisClient = client;
}
