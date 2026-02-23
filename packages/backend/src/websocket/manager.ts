/**
 * WebSocket Connection Manager
 * Handles real-time updates for loans, prices, and liquidation alerts
 */

import { Logger } from '../utils/logger';
import { DatabaseManager } from '../database/connection';

export type MessageType =
  | 'subscribe'
  | 'unsubscribe'
  | 'loan-update'
  | 'price-update'
  | 'liquidation-alert'
  | 'ltv-alert'
  | 'user-presence';

export interface WebSocketMessage {
  type: MessageType;
  channel?: string;
  data?: any;
  timestamp: Date;
  token?: string;
}

export interface UserPresence {
  userId: string;
  sessionId: string;
  connectedAt: Date;
  lastActivityAt: Date;
  status: 'online' | 'idle' | 'offline';
}

export interface ChannelSubscription {
  userId: string;
  channel: string;
  subscribedAt: Date;
  filters?: Record<string, any>;
}

export class WebSocketManager {
  private logger: Logger;
  private db: DatabaseManager;
  private connections: Map<string, any> = new Map(); // sessionId -> WebSocket
  private subscriptions: Map<string, Set<string>> = new Map(); // channel -> Set<sessionId>
  private userSessions: Map<string, Set<string>> = new Map(); // userId -> Set<sessionId>
  private presence: Map<string, UserPresence> = new Map(); // sessionId -> presence
  private messageQueue: WebSocketMessage[] = [];
  private maxQueueSize = 10000;
  private presenceTimeout = 5 * 60 * 1000; // 5 minutes

  constructor() {
    this.logger = new Logger('WebSocketManager');
    this.startPresenceChecker();
    this.startMessageProcessor();
  }

  /**
   * Register a new WebSocket connection
   */
  public registerConnection(
    sessionId: string,
    userId: string,
    websocket: any,
    reconnectToken?: string
  ): void {
    try {
      this.logger.info(`Registering WebSocket connection`, { sessionId, userId });

      // Store connection
      this.connections.set(sessionId, websocket);

      // Update user sessions
      if (!this.userSessions.has(userId)) {
        this.userSessions.set(userId, new Set());
      }
      this.userSessions.get(userId)!.add(sessionId);

      // Track presence
      this.presence.set(sessionId, {
        userId,
        sessionId,
        connectedAt: new Date(),
        lastActivityAt: new Date(),
        status: 'online',
      });

      // Broadcast user presence update
      this.broadcastToUser(userId, {
        type: 'user-presence',
        data: {
          userId,
          status: 'online',
          sessionId,
        },
        timestamp: new Date(),
      });
    } catch (error) {
      this.logger.error(`Failed to register connection ${sessionId}`, error);
      throw error;
    }
  }

  /**
   * Unregister a WebSocket connection
   */
  public unregisterConnection(sessionId: string): void {
    try {
      const presence = this.presence.get(sessionId);
      const userId = presence?.userId;

      this.logger.info(`Unregistering WebSocket connection`, { sessionId, userId });

      // Remove connection
      this.connections.delete(sessionId);

      // Remove from user sessions
      if (userId) {
        const userSessions = this.userSessions.get(userId);
        if (userSessions) {
          userSessions.delete(sessionId);
          if (userSessions.size === 0) {
            this.userSessions.delete(userId);
          }
        }

        // Broadcast presence update
        if (userSessions && userSessions.size === 0) {
          this.broadcastToUser(userId, {
            type: 'user-presence',
            data: {
              userId,
              status: 'offline',
              sessionId,
            },
            timestamp: new Date(),
          });
        }
      }

      // Remove presence
      this.presence.delete(sessionId);

      // Unsubscribe from all channels
      for (const [channel, subscribers] of this.subscriptions) {
        if (subscribers.has(sessionId)) {
          this.unsubscribe(sessionId, channel);
        }
      }
    } catch (error) {
      this.logger.error(`Failed to unregister connection ${sessionId}`, error);
    }
  }

  /**
   * Subscribe to a channel
   */
  public subscribe(
    sessionId: string,
    channel: string,
    filters?: Record<string, any>
  ): { success: boolean; message: string } {
    try {
      if (!this.connections.has(sessionId)) {
        return { success: false, message: 'Session not found' };
      }

      if (!this.subscriptions.has(channel)) {
        this.subscriptions.set(channel, new Set());
      }

      this.subscriptions.get(channel)!.add(sessionId);

      // Store subscription metadata
      this.db.query(
        `INSERT INTO ws_subscriptions (session_id, channel, filters, created_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (session_id, channel) DO UPDATE SET filters = $3`,
        [sessionId, channel, JSON.stringify(filters || {})]
      ).catch((err) => {
        this.logger.warn(`Failed to store subscription ${channel} for ${sessionId}`, err);
      });

      this.logger.info(`Subscribed to channel`, { sessionId, channel });
      return { success: true, message: `Subscribed to ${channel}` };
    } catch (error) {
      this.logger.error(`Failed to subscribe to ${channel}`, error);
      return { success: false, message: 'Subscription failed' };
    }
  }

  /**
   * Unsubscribe from a channel
   */
  public unsubscribe(sessionId: string, channel: string): { success: boolean; message: string } {
    try {
      const subscribers = this.subscriptions.get(channel);
      if (subscribers) {
        subscribers.delete(sessionId);
        if (subscribers.size === 0) {
          this.subscriptions.delete(channel);
        }
      }

      // Remove subscription metadata
      this.db.query(
        `DELETE FROM ws_subscriptions WHERE session_id = $1 AND channel = $2`,
        [sessionId, channel]
      ).catch((err) => {
        this.logger.warn(`Failed to remove subscription ${channel} for ${sessionId}`, err);
      });

      this.logger.info(`Unsubscribed from channel`, { sessionId, channel });
      return { success: true, message: `Unsubscribed from ${channel}` };
    } catch (error) {
      this.logger.error(`Failed to unsubscribe from ${channel}`, error);
      return { success: false, message: 'Unsubscribe failed' };
    }
  }

  /**
   * Broadcast message to specific channel
   */
  public broadcastToChannel(channel: string, message: WebSocketMessage): number {
    let sentCount = 0;
    const subscribers = this.subscriptions.get(channel);

    if (!subscribers) {
      return 0;
    }

    for (const sessionId of subscribers) {
      try {
        const ws = this.connections.get(sessionId);
        if (ws && ws.readyState === 1) {
          // WebSocket.OPEN = 1
          ws.send(JSON.stringify(message));
          sentCount++;
        }
      } catch (error) {
        this.logger.warn(`Failed to send message to ${sessionId}`, error);
      }
    }

    return sentCount;
  }

  /**
   * Broadcast message to all sessions of a user
   */
  public broadcastToUser(userId: string, message: WebSocketMessage): number {
    let sentCount = 0;
    const userSessions = this.userSessions.get(userId);

    if (!userSessions) {
      return 0;
    }

    for (const sessionId of userSessions) {
      try {
        const ws = this.connections.get(sessionId);
        if (ws && ws.readyState === 1) {
          ws.send(JSON.stringify(message));
          sentCount++;
        }
      } catch (error) {
        this.logger.warn(`Failed to send message to ${sessionId}`, error);
      }
    }

    return sentCount;
  }

  /**
   * Broadcast to all connections
   */
  public broadcastToAll(message: WebSocketMessage): number {
    let sentCount = 0;

    for (const [, ws] of this.connections) {
      try {
        if (ws && ws.readyState === 1) {
          ws.send(JSON.stringify(message));
          sentCount++;
        }
      } catch (error) {
        this.logger.warn(`Failed to broadcast message`, error);
      }
    }

    return sentCount;
  }

  /**
   * Queue a message for later processing
   */
  public queueMessage(message: WebSocketMessage): void {
    if (this.messageQueue.length < this.maxQueueSize) {
      this.messageQueue.push(message);
    } else {
      this.logger.warn('Message queue full, dropping oldest message');
      this.messageQueue.shift();
      this.messageQueue.push(message);
    }
  }

  /**
   * Update user presence
   */
  public updatePresence(sessionId: string, status: 'online' | 'idle'): void {
    const presence = this.presence.get(sessionId);
    if (presence) {
      presence.status = status;
      presence.lastActivityAt = new Date();
    }
  }

  /**
   * Get active users count
   */
  public getActiveUsersCount(): number {
    return this.userSessions.size;
  }

  /**
   * Get active connections count
   */
  public getActiveConnectionsCount(): number {
    return this.connections.size;
  }

  /**
   * Get channel subscriber count
   */
  public getChannelSubscriberCount(channel: string): number {
    return this.subscriptions.get(channel)?.size || 0;
  }

  /**
   * Get all channels
   */
  public getAllChannels(): string[] {
    return Array.from(this.subscriptions.keys());
  }

  /**
   * Start periodic presence checker to clean up stale connections
   */
  private startPresenceChecker(): void {
    setInterval(() => {
      const now = Date.now();

      for (const [sessionId, presence] of this.presence) {
        if (now - presence.lastActivityAt.getTime() > this.presenceTimeout) {
          presence.status = 'off line';

          // Unregister if connection is actually closed
          const ws = this.connections.get(sessionId);
          if (!ws || ws.readyState !== 1) {
            this.unregisterConnection(sessionId);
          }
        }
      }
    }, 60000); // Check every minute
  }

  /**
   * Start message processor
   */
  private startMessageProcessor(): void {
    setInterval(() => {
      // Process queued messages
      // This could be used for batching or rate limiting
    }, 1000);
  }
}

export default WebSocketManager;
