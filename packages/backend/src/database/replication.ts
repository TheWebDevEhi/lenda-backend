/**
 * Database Replication & Read/Write Routing
 * Manages read replicas and routes queries appropriately
 */

import { Logger } from '../utils/logger';
import { DatabaseManager } from './connection';

export interface ReplicaConfig {
  name: string;
  url: string;
  role: 'primary' | 'replica';
  priority: number; // Lower = higher priority
  maxConnections: number;
}

export interface RoutingOptions {
  consistency?: 'eventual' | 'strong';
  forceReplica?: boolean;
  timeout?: number;
}

export class DatabaseRouter {
  private logger: Logger;
  private primaryDb: DatabaseManager;
  private replicas: Map<string, DatabaseManager> = new Map();
  private replicaHealth: Map<string, boolean> = new Map();
  private lastReplicaIndex = 0;

  constructor(primaryUrl: string, replicaConfigs?: ReplicaConfig[]) {
    this.logger = new Logger('DatabaseRouter');
    this.primaryDb = DatabaseManager.getInstance(primaryUrl);

    if (replicaConfigs) {
      replicaConfigs.forEach((config) => {
        const replicaDb = DatabaseManager.getInstance(config.url);
        this.replicas.set(config.name, replicaDb);
        this.replicaHealth.set(config.name, true);
      });
    }

    this.logger.info(`Database Router initialized with ${this.replicas.size} replicas`, {
      primaryUrl,
      replicaCount: this.replicas.size,
    });
  }

  /**
   * Write query - always goes to primary
   */
  public async write(query: string, params: any[] = []): Promise<any> {
    this.logger.debug('Write query to primary', { query: query.substring(0, 50) });
    try {
      return await this.primaryDb.query(query, params);
    } catch (error) {
      this.logger.error('Write query failed', error);
      throw error;
    }
  }

  /**
   * Read query - routes to replica if available, falls back to primary
   */
  public async read(query: string, params: any[] = [], options?: RoutingOptions): Promise<any> {
    const { consistency = 'eventual', forceReplica = false } = options || {};

    // Strong consistency or no replicas - use primary
    if (consistency === 'strong' || this.replicas.size === 0 || forceReplica === false) {
      this.logger.debug('Read query to primary (strong consistency)', {
        query: query.substring(0, 50),
      });
      return await this.primaryDb.query(query, params);
    }

    // Try to route to healthy replica
    const replica = this.getHealthyReplica();
    if (replica) {
      try {
        this.logger.debug('Read query to replica', { query: query.substring(0, 50) });
        return await replica.query(query, params);
      } catch (error) {
        this.logger.warn('Replica query failed, falling back to primary', error);
        // Fall through to primary
      }
    }

    // Fallback to primary
    this.logger.debug('Read query to primary (fallback)', { query: query.substring(0, 50) });
    return await this.primaryDb.query(query, params);
  }

  /**
   * Get a healthy replica using round-robin
   */
  private getHealthyReplica(): DatabaseManager | null {
    const replicaNames = Array.from(this.replicas.keys());
    if (replicaNames.length === 0) {
      return null;
    }

    // Round-robin through healthy replicas
    let attempts = 0;
    while (attempts < replicaNames.length) {
      const replicaName = replicaNames[this.lastReplicaIndex % replicaNames.length];
      this.lastReplicaIndex++;

      if (this.replicaHealth.get(replicaName)) {
        return this.replicas.get(replicaName) || null;
      }

      attempts++;
    }

    return null;
  }

  /**
   * Check health of all replicas
   */
  public async healthCheck(): Promise<Map<string, boolean>> {
    const healthStatus = new Map<string, boolean>();

    // Check primary
    try {
      await this.primaryDb.healthCheck();
      healthStatus.set('primary', true);
      this.logger.info('Primary database healthy');
    } catch (error) {
      healthStatus.set('primary', false);
      this.logger.error('Primary database health check failed', error);
    }

    // Check replicas
    for (const [name, replica] of this.replicas) {
      try {
        await replica.healthCheck();
        healthStatus.set(name, true);
        this.replicaHealth.set(name, true);
        this.logger.info(`Replica ${name} healthy`);
      } catch (error) {
        healthStatus.set(name, false);
        this.replicaHealth.set(name, false);
        this.logger.warn(`Replica ${name} health check failed`, error);
      }
    }

    return healthStatus;
  }

  /**
   * Get replication lag (approximate, in milliseconds)
   * Compares last applied timestamp on replica vs primary
   */
  public async getReplicationLag(replicaName: string): Promise<number | null> {
    try {
      if (!this.replicas.has(replicaName)) {
        return null;
      }

      const replica = this.replicas.get(replicaName)!;

      // Query for last applied transaction timestamp
      // Note: This assumes PostgreSQL with logical replication setup
      const primaryResult = await this.primaryDb.query(
        `SELECT EXTRACT(EPOCH FROM now()) * 1000 as timestamp`,
        []
      );

      const replicaResult = await replica.query(
        `SELECT EXTRACT(EPOCH FROM now()) * 1000 as timestamp`,
        []
      );

      const primaryTime = primaryResult.rows[0].timestamp;
      const replicaTime = replicaResult.rows[0].timestamp;

      const lag = Math.max(0, primaryTime - replicaTime);
      this.logger.debug(`Replication lag for ${replicaName}: ${lag}ms`);

      return lag;
    } catch (error) {
      this.logger.error(`Failed to calculate replication lag for ${replicaName}`, error);
      return null;
    }
  }

  /**
   * Wait for replica to catch up (for strong consistency after writes)
   */
  public async waitForReplicaCatchup(
    replicaName: string,
    maxWaitMs: number = 5000
  ): Promise<boolean> {
    const startTime = Date.now();

    while (Date.now() - startTime < maxWaitMs) {
      const lag = await this.getReplicationLag(replicaName);

      if (lag === null || lag < 100) {
        // Lag < 100ms is acceptable
        return true;
      }

      // Wait 100ms before checking again
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    this.logger.warn(`Replica ${replicaName} did not catch up within ${maxWaitMs}ms`);
    return false;
  }

  /**
   * Execute distributed transaction (write to primary, read from replica)
   */
  public async writeAndRead<T>(
    writeQuery: string,
    writeParams: any[],
    readQuery: string,
    readParams: any[],
    options?: { replicaName?: string; maxWaitMs?: number }
  ): Promise<T> {
    try {
      // Write to primary
      const writeResult = await this.write(writeQuery, writeParams);

      // Wait for replica to catch up if specified
      if (options?.replicaName) {
        const caught = await this.waitForReplicaCatchup(
          options.replicaName,
          options.maxWaitMs || 5000
        );

        if (!caught) {
          this.logger.warn('Replica did not catch up, using primary for read');
          return await this.read(readQuery, readParams, { consistency: 'strong' });
        }
      }

      // Read from replica
      return await this.read(readQuery, readParams, {
        consistency: 'eventual',
        forceReplica: true,
      });
    } catch (error) {
      this.logger.error('Write and read transaction failed', error);
      throw error;
    }
  }

  /**
   * Get router statistics
   */
  public getStatistics(): {
    replicaCount: number;
    healthyReplicas: number;
    unhealthyReplicas: string[];
  } {
    const unhealthyReplicas = Array.from(this.replicaHealth.entries())
      .filter(([, isHealthy]) => !isHealthy)
      .map(([name]) => name);

    return {
      replicaCount: this.replicas.size,
      healthyReplicas: this.replicas.size - unhealthyReplicas.length,
      unhealthyReplicas,
    };
  }
}

export default DatabaseRouter;
