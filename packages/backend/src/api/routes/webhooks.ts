/**
 * API Routes for Webhook Management
 */

import { Router, Request, Response } from 'express';
import { WebhookManager } from '../../webhooks/manager';
import { validateRequest } from '../../api/validation';
import { errorHandler } from '../../api/errors';

const router = Router();
const webhookManager = new WebhookManager();

/**
 * POST /api/webhooks
 * Create a new webhook
 */
router.post('/', validateRequest('POST', '/api/webhooks'), async (req: Request, res: Response) => {
  try {
    const { userId } = req.user as any; // From JWT middleware
    const { url, events, retryPolicy } = req.body;

    if (!url || !events || events.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'url and events are required',
      });
    }

    const webhook = await webhookManager.registerWebhook(userId, url, events, retryPolicy);

    res.json({
      success: true,
      data: {
        id: webhook.id,
        url: webhook.url,
        events: webhook.events,
        secret: webhook.secret,
        isActive: webhook.isActive,
        retryPolicy: webhook.retryPolicy,
        createdAt: webhook.createdAt,
      },
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * GET /api/webhooks
 * List user's webhooks
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const { userId } = req.user as any;
    const webhooks = await webhookManager.getUserWebhooks(userId);

    res.json({
      success: true,
      data: webhooks,
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * PUT /api/webhooks/:id
 * Update webhook
 */
router.put('/:id', validateRequest('PUT', '/api/webhooks/:id'), async (req: Request, res: Response) => {
  try {
    const { userId } = req.user as any;
    const { id } = req.params;
    const updates = req.body;

    const webhook = await webhookManager.updateWebhook(id, userId, updates);

    res.json({
      success: true,
      data: webhook,
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * DELETE /api/webhooks/:id
 * Delete webhook
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { userId } = req.user as any;
    const { id } = req.params;

    const deleted = await webhookManager.deleteWebhook(id, userId);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: 'Webhook not found',
      });
    }

    res.json({
      success: true,
      message: 'Webhook deleted',
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * GET /api/webhooks/:id/logs
 * Get delivery logs for a webhook
 */
router.get('/:id/logs', async (req: Request, res: Response) => {
  try {
    const { userId } = req.user as any;
    const { id } = req.params;
    const { limit = 100 } = req.query;

    // Verify webhook belongs to user
    const webhooks = await webhookManager.getUserWebhooks(userId);
    if (!webhooks.find((w) => w.id === id)) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
      });
    }

    const logs = await webhookManager.getDeliveryLogs(id, Number(limit));

    res.json({
      success: true,
      data: logs,
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * POST /api/webhooks/:id/retry/:deliveryId
 * Retry a failed delivery
 */
router.post('/:id/retry/:deliveryId', async (req: Request, res: Response) => {
  try {
    const { userId } = req.user as any;
    const { id, deliveryId } = req.params;

    // Verify webhook belongs to user
    const webhooks = await webhookManager.getUserWebhooks(userId);
    if (!webhooks.find((w) => w.id === id)) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
      });
    }

    const retried = await webhookManager.retryDelivery(deliveryId);

    res.json({
      success: retried,
      message: retried ? 'Delivery queued for retry' : 'Delivery not found',
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * POST /api/webhooks/events/:eventType
 * Publish a webhook event (admin only)
 */
router.post('/events/:eventType', validateRequest('POST', '/api/webhooks/events/:eventType'), async (req: Request, res: Response) => {
  try {
    const { eventType } = req.params;
    const { data } = req.body;

    // Check admin permission
    const userRole = (req.user as any).role;
    if (userRole !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Admin permission required',
      });
    }

    const count = await webhookManager.publishEvent(eventType as any, data);

    res.json({
      success: true,
      data: {
        eventType,
        webhooksNotified: count,
      },
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

export default router;
