/**
 * Database Connection Manager
 * Handles PostgreSQL connection pooling and initialization
 */

import { Pool, PoolClient } from 'pg';
import { Logger } from '../utils/logger';
import { SCHEMA_INIT, MIGRATION_TABLE } from './schema';

export class DatabaseManager {
  private static instance: DatabaseManager;
  private pool: Pool;
  private logger: Logger;

  private constructor(connectionString: string) {
    this.logger = new Logger('DatabaseManager');
    
    // Initialize connection pool with PgBouncer if available
    this.pool = new Pool({
      connectionString,
      max: 20, // Maximum connections in pool
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });

    // Pool error handler
    this.pool.on('error', (err) => {
      this.logger.error('Unexpected error on idle client', err);
    });
  }

  /**
   * Get or create singleton instance
   */
  public static getInstance(connectionString?: string): DatabaseManager {
    if (!DatabaseManager.instance) {
      if (!connectionString) {
        throw new Error('Database connection string required for initialization');
      }
      DatabaseManager.instance = new DatabaseManager(connectionString);
    }
    return DatabaseManager.instance;
  }

  /**
   * Initialize database schema
   */
  public async initialize(): Promise<void> {
    const client = await this.pool.connect();
    try {
      this.logger.info('Initializing database schema...');

      // Create migration table
      await client.query(MIGRATION_TABLE);

      // Check if schema is already initialized
      const result = await client.query(
        "SELECT name FROM migrations WHERE name = 'init_schema'"
      );

      if (result.rows.length === 0) {
        // Run schema initialization
        await client.query(SCHEMA_INIT);
        
        // Record migration
        await client.query(
          "INSERT INTO migrations (name) VALUES ('init_schema')"
        );

        this.logger.info('Database schema initialized successfully');
      } else {
        this.logger.info('Database schema already initialized');
      }
    } catch (error) {
      this.logger.error('Failed to initialize database schema', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Get a client from the pool
   */
  public async getClient(): Promise<PoolClient> {
    return this.pool.connect();
  }

  /**
   * Execute a query
   */
  public async query<T = any>(sql: string, values?: any[]): Promise<{ rows: T[]; rowCount: number }> {
    const result = await this.pool.query(sql, values);
    return {
      rows: result.rows,
      rowCount: result.rowCount || 0,
    };
  }

  /**
   * Execute a transaction
   */
  public async transaction<T>(
    callback: (client: PoolClient) => Promise<T>
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Close the connection pool
   */
  public async close(): Promise<void> {
    await this.pool.end();
    this.logger.info('Database connection pool closed');
  }

  /**
   * Health check
   */
  public async healthCheck(): Promise<boolean> {
    try {
      const result = await this.query('SELECT 1');
      return result.rows.length > 0;
    } catch (error) {
      this.logger.error('Database health check failed', error);
      return false;
    }
  }
}
