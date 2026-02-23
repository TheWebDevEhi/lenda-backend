/**
 * Webhook System Manager
 * Manages webhook registration, event publishing, and delivery tracking
 */

import crypto from 'crypto';
import { Logger } from '../utils/logger';
import { DatabaseManager } from '../database/connection';

export type WebhookEventType =
  | 'vault.created'
  | 'vault.deleted'
  | 'loan.created'
  | 'loan.repaid'
  | 'loan.liquidated'
  | 'price.updated'
  | 'system.error'
  | 'liquidation.initiated'
  | 'liquidation.failed';

export interface Webhook {
  id: string;
  userId: string;
  url: string;
  events: WebhookEventType[];
  secret: string;
  isActive: boolean;
  retryPolicy: {
    maxRetries: number;
    backoffMultiplier: number;
    initialDelayMs: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface WebhookEvent {
  id: string;
  type: WebhookEventType;
  data: any;
  timestamp: Date;
  retryCount: number;
}

export interface WebhookDelivery {
  id: string;
  webhookId: string;
  eventId: string;
  url: string;
  status: 'pending' | 'success' | 'failed' | 'permanent_fail';
  statusCode?: number;
  response?: string;
  nextRetryAt?: Date;
  failureReason?: string;
  createdAt: Date;
  sentAt?: Date;
}

export class WebhookManager {
  private logger: Logger;
  private db: DatabaseManager;
  private eventQueue: WebhookEvent[] = [];
  private deliveryQueue: Map<string, WebhookDelivery> = new Map();
  private isProcessing = false;

  constructor() {
    this.logger = new Logger('WebhookManager');
    this.startDeliveryProcessor();
  }

  /**
   * Register a new webhook
   */
  public async registerWebhook(
    userId: string,
    url: string,
    events: WebhookEventType[],
    retryPolicy?: {
      maxRetries?: number;
      backoffMultiplier?: number;
      initialDelayMs?: number;
    }
  ): Promise<Webhook> {
    try {
      const webhookId = crypto.randomUUID();
      const secret = crypto.randomBytes(32).toString('hex');

      const defaultRetryPolicy = {
        maxRetries: retryPolicy?.maxRetries || 5,
        backoffMultiplier: retryPolicy?.backoffMultiplier || 2,
        initialDelayMs: retryPolicy?.initialDelayMs || 1000,
      };

      await this.db.query(
        `INSERT INTO webhooks (id, user_id, url, events, secret, retry_policy, is_active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, true, NOW())`,
        [webhookId, userId, url, JSON.stringify(events), secret, JSON.stringify(defaultRetryPolicy)]
      );

      this.logger.info(`Registered webhook`, { webhookId, userId, url });

      return {
        id: webhookId,
        userId,
        url,
        events,
        secret,
        isActive: true,
        retryPolicy: defaultRetryPolicy,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    } catch (error) {
      this.logger.error(`Failed to register webhook for user ${userId}`, error);
      throw error;
    }
  }

  /**
   * Delete a webhook
   */
  public async deleteWebhook(webhookId: string, userId: string): Promise<boolean> {
    try {
      const result = await this.db.query(
        `DELETE FROM webhooks WHERE id = $1 AND user_id = $2 RETURNING id`,
        [webhookId, userId]
      );

      if (result.rows.length === 0) {
        return false;
      }

      this.logger.info(`Deleted webhook`, { webhookId, userId });
      return true;
    } catch (error) {
      this.logger.error(`Failed to delete webhook ${webhookId}`, error);
      throw error;
    }
  }

  /**
   * Update webhook settings
   */
  public async updateWebhook(
    webhookId: string,
    userId: string,
    updates: {
      url?: string;
      events?: WebhookEventType[];
      isActive?: boolean;
      retryPolicy?: any;
    }
  ): Promise<Webhook> {
    try {
      const updateFields: string[] = [];
      const params: any[] = [];
      let paramIndex = 1;

      if (updates.url) {
        updateFields.push(`url = $${paramIndex++}`);
        params.push(updates.url);
      }
      if (updates.events) {
        updateFields.push(`events = $${paramIndex++}`);
        params.push(JSON.stringify(updates.events));
      }
      if (updates.isActive !== undefined) {
        updateFields.push(`is_active = $${paramIndex++}`);
        params.push(updates.isActive);
      }
      if (updates.retryPolicy) {
        updateFields.push(`retry_policy = $${paramIndex++}`);
        params.push(JSON.stringify(updates.retryPolicy));
      }

      updateFields.push(`updated_at = NOW()`);

      params.push(webhookId);
      params.push(userId);

      const result = await this.db.query(
        `UPDATE webhooks SET ${updateFields.join(', ')}
         WHERE id = $${paramIndex} AND user_id = $${paramIndex + 1}
         RETURNING *`,
        params
      );

      if (result.rows.length === 0) {
        throw new Error(`Webhook not found: ${webhookId}`);
      }

      const row = result.rows[0];
      this.logger.info(`Updated webhook`, { webhookId });

      return {
        id: row.id,
        userId: row.user_id,
        url: row.url,
        events: row.events,
        secret: row.secret,
        isActive: row.is_active,
        retryPolicy: row.retry_policy,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    } catch (error) {
      this.logger.error(`Failed to update webhook ${webhookId}`, error);
      throw error;
    }
  }

  /**
   * Get user's webhooks
   */
  public async getUserWebhooks(userId: string): Promise<Webhook[]> {
    try {
      const result = await this.db.query(
        `SELECT * FROM webhooks WHERE user_id = $1 ORDER BY created_at DESC`,
        [userId]
      );

      return result.rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        url: row.url,
        events: row.events,
        secret: row.secret,
        isActive: row.is_active,
        retryPolicy: row.retry_policy,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    } catch (error) {
      this.logger.error(`Failed to get webhooks for user ${userId}`, error);
      throw error;
    }
  }

  /**
   * Get webhooks that should receive an event
   */
  private async getWebhooksForEvent(eventType: WebhookEventType): Promise<Webhook[]> {
    try {
      const result = await this.db.query(
        `SELECT * FROM webhooks 
         WHERE is_active = true AND events @> $1`,
        [JSON.stringify([eventType])]
      );

      return result.rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        url: row.url,
        events: row.events,
        secret: row.secret,
        isActive: row.is_active,
        retryPolicy: row.retry_policy,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    } catch (error) {
      this.logger.error(`Failed to get webhooks for event ${eventType}`, error);
      return [];
    }
  }

  /**
   * Publish an event
   */
  public async publishEvent(eventType: WebhookEventType, data: any): Promise<number> {
    try {
      this.logger.info(`Publishing event`, { eventType });

      const eventId = crypto.randomUUID();
      const webhook s = await this.getWebhooksForEvent(eventType);
      let deliveryCount = 0;

      for (const webhook of webhooks) {
        try {
          const deliveryId = crypto.randomUUID();

          await this.db.query(
            `INSERT INTO webhook_deliveries (id, webhook_id, event_id, event_type, payload, status, created_at)
             VALUES ($1, $2, $3, $4, $5, 'pending', NOW())`,
            [deliveryId, webhook.id, eventId, eventType, JSON.stringify(data)]
          );

          deliveryCount++;
        } catch (error) {
          this.logger.warn(`Failed to queue delivery for webhook ${webhook.id}`, error);
        }
      }

      this.logger.info(`Published event to ${deliveryCount} webhooks`, { eventType });
      return deliveryCount;
    } catch (error) {
      this.logger.error(`Failed to publish event ${eventType}`, error);
      throw error;
    }
  }

  /**
   * Generate webhook signature
   */
  public generateSignature(payload: string, secret: string): string {
    return crypto.createHmac('sha256', secret).update(payload).digest('hex');
  }

  /**
   * Verify webhook signature
   */
  public verifySignature(payload: string, signature: string, secret: string): boolean {
    const expected = this.generateSignature(payload, secret);
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  }

  /**
   * Get delivery logs for a webhook
   */
  public async getDeliveryLogs(
    webhookId: string,
    limit: number = 100
  ): Promise<WebhookDelivery[]> {
    try {
      const result = await this.db.query(
        `SELECT * FROM webhook_deliveries 
         WHERE webhook_id = $1 
         ORDER BY created_at DESC 
         LIMIT $2`,
        [webhookId, limit]
      );

      return result.rows.map((row) => ({
        id: row.id,
        webhookId: row.webhook_id,
        eventId: row.event_id,
        url: row.url,
        status: row.status,
        statusCode: row.status_code,
        response: row.response,
        nextRetryAt: row.next_retry_at,
        failureReason: row.failure_reason,
        createdAt: row.created_at,
        sentAt: row.sent_at,
      }));
    } catch (error) {
      this.logger.error(`Failed to get delivery logs for webhook ${webhookId}`, error);
      throw error;
    }
  }

  /**
   * Retry failed delivery
   */
  public async retryDelivery(deliveryId: string): Promise<boolean> {
    try {
      const result = await this.db.query(
        `UPDATE webhook_deliveries 
         SET status = 'pending', retry_count = 0, next_retry_at = NOW()
         WHERE id = $1
         RETURNING id`,
        [deliveryId]
      );

      return result.rows.length > 0;
    } catch (error) {
      this.logger.error(`Failed to retry delivery ${deliveryId}`, error);
      throw error;
    }
  }

  /**
   * Start background processor for webhook deliveries
   */
  private startDeliveryProcessor(): void {
    setInterval(async () => {
      if (this.isProcessing) {
        return;
      }

      this.isProcessing = true;

      try {
        // Get pending deliveries
        const result = await this.db.query(
          `SELECT * FROM webhook_deliveries 
           WHERE status = 'pending' AND (next_retry_at IS NULL OR next_retry_at <= NOW())
           LIMIT 100`,
          []
        );

        for (const delivery of result.rows) {
          try {
            await this.attemptDelivery(delivery);
          } catch (error) {
            this.logger.warn(`Failed to process delivery ${delivery.id}`, error);
          }
        }
      } catch (error) {
        this.logger.error('Webhook delivery processor error', error);
      } finally {
        this.isProcessing = false;
      }
    }, 5000); // Process every 5 seconds
  }

  /**
   * Attempt to deliver a webhook
   */
  private async attemptDelivery(delivery: any): Promise<void> {
    try {
      const payload = delivery.payload;
      const signature = this.generateSignature(payload, delivery.secret);

      const response = await fetch(delivery.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Signature': signature,
          'X-Webhook-ID': delivery.webhook_id,
          'X-Event-ID': delivery.event_id,
          'X-Event-Type': delivery.event_type,
          'X-Timestamp': new Date().toISOString(),
        },
        body: payload,
        timeout: 30000,
      });

      const responseBody = await response.text();

      if (response.ok) {
        // Success
        await this.db.query(
          `UPDATE webhook_deliveries 
           SET status = 'success', status_code = $1, response = $2, sent_at = NOW()
           WHERE id = $3`,
          [response.status, responseBody.substring(0, 5000), delivery.id]
        );

        this.logger.debug(`Webhook delivery successful`, {
          webhookId: delivery.webhook_id,
          status: response.status,
        });
      } else {
        // Failure - may retry
        const retryPolicy = delivery.retry_policy;
        const nextRetry = this.calculateNextRetry(
          delivery.retry_count,
          retryPolicy.initialDelayMs,
          retryPolicy.backoffMultiplier,
          retryPolicy.maxRetries
        );

        if (nextRetry) {
          await this.db.query(
            `UPDATE webhook_deliveries 
             SET status = 'pending', retry_count = retry_count + 1, 
                 status_code = $1, response = $2, next_retry_at = $3, failure_reason = $4
             WHERE id = $5`,
            [
              response.status,
              responseBody.substring(0, 5000),
              nextRetry,
              `HTTP ${response.status}`,
              delivery.id,
            ]
          );

          this.logger.warn(`Webhook delivery failed, will retry`, {
            webhookId: delivery.webhook_id,
            status: response.status,
            nextRetry,
          });
        } else {
          // Max retries exceeded
          await this.db.query(
            `UPDATE webhook_deliveries 
             SET status = 'permanent_fail', status_code = $1, failure_reason = $2
             WHERE id = $3`,
            [`HTTP ${response.status}`, 'Max retries exceeded', delivery.id]
          );

          this.logger.error(`Webhook delivery permanently failed`, {
            webhookId: delivery.webhook_id,
          });
        }
      }
    } catch (error) {
      this.logger.error(`Webhook delivery error`, error);
      // TODO: Handle network errors and scheduling retries
    }
  }

  /**
   * Calculate next retry time with exponential backoff
   */
  private calculateNextRetry(
    retryCount: number,
    initialDelayMs: number,
    backoffMultiplier: number,
    maxRetries: number
  ): Date | null {
    if (retryCount >= maxRetries) {
      return null;
    }

    const delayMs = initialDelayMs * Math.pow(backoffMultiplier, retryCount);
    return new Date(Date.now() + delayMs);
  }
}

export default WebhookManager;
