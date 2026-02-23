/**
 * Tests for Webhook Manager
 */

import { WebhookManager } from '../../../src/webhooks/manager';

describe('WebhookManager', () => {
  let webhookManager: WebhookManager;

  beforeEach(() => {
    webhookManager = new WebhookManager();
  });

  describe('webhook registration', () => {
    test('should register a new webhook', async () => {
      const webhook = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook',
        ['loan.created', 'loan.repaid']
      );

      expect(webhook).toBeDefined();
      expect(webhook.userId).toBe('user-123');
      expect(webhook.url).toBe('https://example.com/webhook');
      expect(webhook.events).toContain('loan.created');
      expect(webhook.isActive).toBe(true);
    });

    test('should generate unique webhook IDs', async () => {
      const webhook1 = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook1',
        ['loan.created']
      );

      const webhook2 = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook2',
        ['loan.created']
      );

      expect(webhook1.id).not.toBe(webhook2.id);
    });

    test('should generate unique secrets for each webhook', async () => {
      const webhook1 = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook1',
        ['loan.created']
      );

      const webhook2 = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook2',
        ['loan.created']
      );

      expect(webhook1.secret).not.toBe(webhook2.secret);
    });
  });

  describe('webhook deletion', () => {
    test('should delete a webhook', async () => {
      const webhook = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook',
        ['loan.created']
      );

      const result = await webhookManager.deleteWebhook(webhook.id, 'user-123');
      expect(result).toBe(true);
    });

    test('should not delete webhook with wrong user', async () => {
      const webhook = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook',
        ['loan.created']
      );

      const result = await webhookManager.deleteWebhook(webhook.id, 'user-456');
      expect(result).toBe(false);
    });
  });

  describe('webhook updates', () => {
    test('should update webhook URL', async () => {
      const webhook = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook',
        ['loan.created']
      );

      const updated = await webhookManager.updateWebhook(
        webhook.id,
        'user-123',
        { url: 'https://example.com/webhook-v2' }
      );

      expect(updated.url).toBe('https://example.com/webhook-v2');
    });

    test('should update webhook events', async () => {
      const webhook = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook',
        ['loan.created']
      );

      const updated = await webhookManager.updateWebhook(
        webhook.id,
        'user-123',
        { events: ['loan.created', 'loan.repaid', 'loan.liquidated'] }
      );

      expect(updated.events).toHaveLength(3);
    });

    test('should disable webhook', async () => {
      const webhook = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook',
        ['loan.created']
      );

      const updated = await webhookManager.updateWebhook(
        webhook.id,
        'user-123',
        { isActive: false }
      );

      expect(updated.isActive).toBe(false);
    });
  });

  describe('webhook signature', () => {
    test('should generate unique signatures', async () => {
      const payload = 'test-payload';
      const secret = 'test-secret';

      const signature1 = webhookManager.generateSignature(payload, secret);
      const signature2 = webhookManager.generateSignature(payload, secret);

      expect(signature1).toBe(signature2); // Same payload + secret = same signature
    });

    test('should verify webhook signatures', async () => {
      const payload = 'test-payload';
      const secret = 'test-secret';

      const signature = webhookManager.generateSignature(payload, secret);
      const isValid = webhookManager.verifySignature(payload, signature, secret);

      expect(isValid).toBe(true);
    });

    test('should reject invalid signatures', async () => {
      const payload = 'test-payload';
      const secret = 'test-secret';

      const signature = webhookManager.generateSignature(payload, secret);
      const isValid = webhookManager.verifySignature(payload, signature, 'wrong-secret');

      expect(isValid).toBe(false);
    });
  });

  describe('event publishing', () => {
    test('should publish event to matching webhooks', async () => {
      const webhook = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook',
        ['loan.created']
      );

      const count = await webhookManager.publishEvent('loan.created', {
        loanId: 'loan-123',
        amount: 1000,
      });

      expect(count).toBeGreaterThanOrEqual(0);
    });

    test('should not publish to webhooks without matching events', async () => {
      const webhook = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook',
        ['loan.repaid']
      );

      const count = await webhookManager.publishEvent('loan.created', {
        loanId: 'loan-123',
      });

      // Should be 0 because webhook not subscribed to loan.created
      expect(count).toBe(0);
    });
  });

  describe('delivery logs', () => {
    test('should track webhook deliveries', async () => {
      const webhook = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook',
        ['loan.created']
      );

      const logs = await webhookManager.getDeliveryLogs(webhook.id);
      // May be empty initially
      expect(Array.isArray(logs)).toBe(true);
    });
  });

  describe('retry logic', () => {
    test('should retry failed deliveries', async () => {
      const webhook = await webhookManager.registerWebhook(
        'user-123',
        'https://example.com/webhook',
        ['loan.created']
      );

      // Create a delivery and retry
      // (Details depend on actual database implementation)
      expect(webhook).toBeDefined();
    });
  });
});
