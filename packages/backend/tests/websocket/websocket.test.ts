/**
 * Tests for WebSocket Manager
 */

import { WebSocketManager } from '../../../src/websocket/manager';

describe('WebSocketManager', () => {
  let wsManager: WebSocketManager;

  beforeEach(() => {
    wsManager = new WebSocketManager();
  });

  describe('connection management', () => {
    test('should register a new connection', () => {
      const mockWs = { readyState: 1, send: jest.fn() };
      wsManager.registerConnection('session-123', 'user-123', mockWs);
      
      expect(wsManager.getActiveConnectionsCount()).toBe(1);
      expect(wsManager.getActiveUsersCount()).toBe(1);
    });

    test('should unregister a connection', () => {
      const mockWs = { readyState: 1, send: jest.fn() };
      wsManager.registerConnection('session-123', 'user-123', mockWs);
      wsManager.unregisterConnection('session-123');
      
      expect(wsManager.getActiveConnectionsCount()).toBe(0);
    });

    test('should handle multiple sessions per user', () => {
      const mockWs1 = { readyState: 1, send: jest.fn() };
      const mockWs2 = { readyState: 1, send: jest.fn() };
      
      wsManager.registerConnection('session-1', 'user-123', mockWs1);
      wsManager.registerConnection('session-2', 'user-123', mockWs2);
      
      expect(wsManager.getActiveConnectionsCount()).toBe(2);
      expect(wsManager.getActiveUsersCount()).toBe(1);
    });
  });

  describe('subscriptions', () => {
    test('should subscribe to channel', () => {
      const mockWs = { readyState: 1, send: jest.fn() };
      wsManager.registerConnection('session-123', 'user-123', mockWs);
      
      const result = wsManager.subscribe('session-123', 'loans');
      expect(result.success).toBe(true);
      expect(wsManager.getChannelSubscriberCount('loans')).toBe(1);
    });

    test('should unsubscribe from channel', () => {
      const mockWs = { readyState: 1, send: jest.fn() };
      wsManager.registerConnection('session-123', 'user-123', mockWs);
      wsManager.subscribe('session-123', 'loans');
      
      const result = wsManager.unsubscribe('session-123', 'loans');
      expect(result.success).toBe(true);
      expect(wsManager.getChannelSubscriberCount('loans')).toBe(0);
    });

    test('should list all channels', () => {
      const mockWs = { readyState: 1, send: jest.fn() };
      wsManager.registerConnection('session-123', 'user-123', mockWs);
      wsManager.subscribe('session-123', 'loans');
      
      const channels = wsManager.getAllChannels();
      expect(channels).toContain('loans');
    });
  });

  describe('broadcasting', () => {
    test('should broadcast to channel subscribers', () => {
      const mockSend = jest.fn();
      const mockWs = { readyState: 1, send: mockSend };
      
      wsManager.registerConnection('session-123', 'user-123', mockWs);
      wsManager.subscribe('session-123', 'loans');
      
      const message = {
        type: 'loan-update' as const,
        channel: 'loans',
        data: { loanId: 'loan-123', status: 'repaid' },
        timestamp: new Date()
      };
      
      const count = wsManager.broadcastToChannel('loans', message);
      expect(count).toBe(1);
      expect(mockSend).toHaveBeenCalled();
    });

    test('should broadcast to user sessions', () => {
      const mockSend1 = jest.fn();
      const mockSend2 = jest.fn();
      const mockWs1 = { readyState: 1, send: mockSend1 };
      const mockWs2 = { readyState: 1, send: mockSend2 };
      
      wsManager.registerConnection('session-1', 'user-123', mockWs1);
      wsManager.registerConnection('session-2', 'user-123', mockWs2);
      
      const message = {
        type: 'price-update' as const,
        data: { asset: 'BTC', price: 50000 },
        timestamp: new Date()
      };
      
      const count = wsManager.broadcastToUser('user-123', message);
      expect(count).toBe(2);
      expect(mockSend1).toHaveBeenCalled();
      expect(mockSend2).toHaveBeenCalled();
    });

    test('should broadcast to all connections', () => {
      const mockSend1 = jest.fn();
      const mockSend2 = jest.fn();
      const mockWs1 = { readyState: 1, send: mockSend1 };
      const mockWs2 = { readyState: 1, send: mockSend2 };
      
      wsManager.registerConnection('session-1', 'user-123', mockWs1);
      wsManager.registerConnection('session-2', 'user-456', mockWs2);
      
      const message = {
        type: 'system-error' as const,
        data: { error: 'System maintenance' },
        timestamp: new Date()
      };
      
      const count = wsManager.broadcastToAll(message);
      expect(count).toBe(2);
    });
  });

  describe('presence management', () => {
    test('should update user presence', () => {
      const mockWs = { readyState: 1, send: jest.fn() };
      wsManager.registerConnection('session-123', 'user-123', mockWs);
      
      wsManager.updatePresence('session-123', 'idle');
      // Presence updated internally
      expect(wsManager.getActiveConnectionsCount()).toBe(1);
    });
  });
});
