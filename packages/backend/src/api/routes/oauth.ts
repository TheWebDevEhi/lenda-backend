/**
 * API Routes for OAuth2 & OpenID Connect
 */

import { Router, Request, Response } from 'express';
import { OAuth2Provider } from '../../auth/oauth2';
import { validateRequest } from '../../api/validation';
import { errorHandler } from '../../api/errors';

const router = Router();
const oauth2 = new OAuth2Provider('https://lenda.example.com');

/**
 * POST /api/oauth/register-client
 * Register a new OAuth client
 */
router.post('/register-client', validateRequest('POST', '/api/oauth/register-client'), async (req: Request, res: Response) => {
  try {
    const { name, redirectUris, scopes } = req.body;

    if (!name || !redirectUris || redirectUris.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'name and redirectUris are required',
      });
    }

    const client = await oauth2.registerClient(name, redirectUris, scopes);

    res.json({
      success: true,
      data: {
        clientId: client.id,
        clientSecret: client.secret,
        name: client.name,
        redirectUris: client.redirectUris,
        scopes: client.scopes,
      },
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * GET /api/oauth/authorize
 * OAuth authorization endpoint
 */
router.get('/authorize', async (req: Request, res: Response) => {
  try {
    const { client_id, redirect_uri, scope, state, code_challenge } = req.query;

    if (!client_id || !redirect_uri) {
      return res.status(400).json({
        success: false,
        error: 'client_id and redirect_uri are required',
      });
    }

    // In production, this would show a consent screen
    // For now, return authorization code
    const userId = 'user-123'; // Would come from session
    const scopes = (scope as string)?.split(' ') || ['openid'];

    const code = await oauth2.createAuthorizationCode(
      client_id as string,
      userId,
      redirect_uri as string,
      scopes as any,
      code_challenge as string
    );

    // Redirect to client with authorization code
    const redirectUrl = new URL(redirect_uri as string);
    redirectUrl.searchParams.append('code', code);
    if (state) {
      redirectUrl.searchParams.append('state', state as string);
    }

    res.redirect(redirectUrl.toString());
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * POST /api/oauth/token
 * OAuth token endpoint
 */
router.post('/token', validateRequest('POST', '/api/oauth/token'), async (req: Request, res: Response) => {
  try {
    const { grant_type, code, client_id, client_secret, redirect_uri, refresh_token, code_verifier } = req.body;

    if (!grant_type) {
      return res.status(400).json({
        success: false,
        error: 'grant_type is required',
      });
    }

    if (grant_type === 'authorization_code') {
      const tokens = await oauth2.exchangeAuthorizationCode(
        code,
        client_id,
        client_secret,
        redirect_uri,
        code_verifier
      );

      res.json({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
        token_type: tokens.tokenType,
        expires_in: tokens.expiresIn,
        scope: tokens.scope,
        id_token: tokens.idToken,
      });
    } else if (grant_type === 'refresh_token') {
      const tokens = await oauth2.refreshAccessToken(refresh_token, client_id);

      res.json({
        access_token: tokens.accessToken,
        token_type: tokens.tokenType,
        expires_in: tokens.expiresIn,
        scope: tokens.scope,
      });
    } else {
      res.status(400).json({
        success: false,
        error: 'Unsupported grant_type',
      });
    }
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * GET /api/oauth/userinfo
 * OpenID Connect userinfo endpoint
 */
router.get('/userinfo', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: 'Authorization header required',
      });
    }

    const accessToken = authHeader.substring(7);
    const userInfo = await oauth2.getUserInfo(accessToken);

    if (!userInfo) {
      return res.status(401).json({
        success: false,
        error: 'Invalid token',
      });
    }

    res.json(userInfo);
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * POST /api/oauth/revoke
 * Token revocation endpoint
 */
router.post('/revoke', validateRequest('POST', '/api/oauth/revoke'), async (req: Request, res: Response) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        error: 'token is required',
      });
    }

    const revoked = await oauth2.revokeToken(token);

    res.json({
      success: revoked,
      message: revoked ? 'Token revoked' : 'Token not found',
    });
  } catch (error) {
    errorHandler(error, req, res);
  }
});

/**
 * GET /.well-known/openid-configuration
 * OpenID Connect configuration endpoint
 */
router.get('/.well-known/openid-configuration', (req: Request, res: Response) => {
  const config = oauth2.getOpenIDConfiguration();
  res.json(config);
});

export default router;
