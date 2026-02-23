/**
 * OAuth2 & OpenID Connect Provider
 * Allows third-party applications to access user resources
 */

import crypto from 'crypto';
import { Logger } from '../utils/logger';
import { DatabaseManager } from '../database/connection';

export type OAuthScope =
  | 'openid'
  | 'profile'
  | 'email'
  | 'vaults'
  | 'loans'
  | 'admin'
  | 'offline_access';

export interface OAuthClient {
  id: string;
  name: string;
  secret: string;
  redirectUris: string[];
  grantTypes: string[];
  scopes: OAuthScope[];
  refreshTokenLifespan: number;
  accessTokenLifespan: number;
  isActive: boolean;
  createdAt: Date;
}

export interface OAuthAuthorizationCode {
  code: string;
  clientId: string;
  userId: string;
  scopes: OAuthScope[];
  redirectUri: string;
  expiresAt: Date;
  usedAt?: Date;
  codeChallenge?: string; // For PKCE
}

export interface OAuthToken {
  accessToken: string;
  refreshToken?: string;
  tokenType: string;
  expiresIn: number;
  scope: string;
  idToken?: string; // For OpenID Connect
}

export interface OAuthUser {
  sub: string; // User ID
  email?: string;
  email_verified?: boolean;
  name?: string;
  profile?: string;
  picture?: string;
  updated_at?: number;
}

export class OAuth2Provider {
  private logger: Logger;
  private db: DatabaseManager;
  private tokenSecret: string;
  private issuer: string;

  constructor(issuer: string, tokenSecret?: string) {
    this.logger = new Logger('OAuth2Provider');
    this.db = DatabaseManager.getInstance();
    this.issuer = issuer;
    this.tokenSecret = tokenSecret || process.env.JWT_SECRET || '';

    if (!this.tokenSecret) {
      throw new Error('JWT_SECRET required for OAuth2');
    }
  }

  /**
   * Register an OAuth client
   */
  public async registerClient(
    name: string,
    redirectUris: string[],
    scopes: OAuthScope[] = ['openid', 'profile']
  ): Promise<OAuthClient> {
    try {
      const clientId = crypto.randomBytes(16).toString('hex');
      const clientSecret = crypto.randomBytes(32).toString('hex');

      await this.db.query(
        `INSERT INTO oauth_clients 
         (id, name, secret, redirect_uris, scopes, grant_types, 
          refresh_token_lifespan, access_token_lifespan, is_active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, NOW())`,
        [
          clientId,
          name,
          clientSecret,
          JSON.stringify(redirectUris),
          JSON.stringify(scopes),
          JSON.stringify(['authorization_code', 'refresh_token']),
          30 * 24 * 60 * 60, // 30 days
          3600, // 1 hour
        ]
      );

      this.logger.info(`Registered OAuth client`, { clientId, name });

      return {
        id: clientId,
        name,
        secret: clientSecret,
        redirectUris,
        grantTypes: ['authorization_code', 'refresh_token'],
        scopes,
        refreshTokenLifespan: 30 * 24 * 60 * 60,
        accessTokenLifespan: 3600,
        isActive: true,
        createdAt: new Date(),
      };
    } catch (error) {
      this.logger.error(`Failed to register OAuth client`, error);
      throw error;
    }
  }

  /**
   * Validate OAuth client and return client details
   */
  public async validateClient(clientId: string, clientSecret: string): Promise<OAuthClient | null> {
    try {
      const result = await this.db.query(
        `SELECT * FROM oauth_clients WHERE id = $1 AND is_active = true`,
        [clientId]
      );

      if (result.rows.length === 0) {
        return null;
      }

      const client = result.rows[0];

      // Verify secret
      if (!crypto.timingSafeEqual(Buffer.from(clientSecret), Buffer.from(client.secret))) {
        return null;
      }

      return {
        id: client.id,
        name: client.name,
        secret: client.secret,
        redirectUris: client.redirect_uris,
        grantTypes: client.grant_types,
        scopes: client.scopes,
        refreshTokenLifespan: client.refresh_token_lifespan,
        accessTokenLifespan: client.access_token_lifespan,
        isActive: client.is_active,
        createdAt: client.created_at,
      };
    } catch (error) {
      this.logger.error(`Failed to validate OAuth client`, error);
      return null;
    }
  }

  /**
   * Create authorization code
   */
  public async createAuthorizationCode(
    clientId: string,
    userId: string,
    redirectUri: string,
    scopes: OAuthScope[],
    codeChallenge?: string
  ): Promise<string> {
    try {
      const code = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

      await this.db.query(
        `INSERT INTO oauth_authorization_codes 
         (code, client_id, user_id, scopes, redirect_uri, expires_at, code_challenge, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
        [code, clientId, userId, JSON.stringify(scopes), redirectUri, expiresAt, codeChallenge]
      );

      this.logger.info(`Created authorization code`, { clientId, userId });
      return code;
    } catch (error) {
      this.logger.error(`Failed to create authorization code`, error);
      throw error;
    }
  }

  /**
   * Exchange authorization code for tokens
   */
  public async exchangeAuthorizationCode(
    code: string,
    clientId: string,
    clientSecret: string,
    redirectUri: string,
    codeVerifier?: string
  ): Promise<OAuthToken> {
    try {
      // Validate client
      const client = await this.validateClient(clientId, clientSecret);
      if (!client) {
        throw new Error('Invalid client credentials');
      }

      // Get authorization code
      const result = await this.db.query(
        `SELECT * FROM oauth_authorization_codes 
         WHERE code = $1 AND client_id = $2 AND expires_at > NOW()`,
        [code, clientId]
      );

      if (result.rows.length === 0) {
        throw new Error('Authorization code not found or expired');
      }

      const authCode = result.rows[0];

      // Validate redirect URI
      if (authCode.redirect_uri !== redirectUri) {
        throw new Error('Redirect URI mismatch');
      }

      // Validate PKCE if challenge was present
      if (authCode.code_challenge && codeVerifier) {
        const challenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
        if (challenge !== authCode.code_challenge) {
          throw new Error('Invalid code verifier');
        }
      }

      // Mark code as used
      await this.db.query(`UPDATE oauth_authorization_codes SET used_at = NOW() WHERE code = $1`, [
        code,
      ]);

      // Generate tokens
      const accessToken = this.generateAccessToken(
        authCode.user_id,
        client.id,
        authCode.scopes,
        client.accessTokenLifespan
      );

      const refreshToken = this.generateRefreshToken(
        authCode.user_id,
        client.id,
        client.refreshTokenLifespan
      );

      // Store refresh token
      await this.db.query(
        `INSERT INTO oauth_refresh_tokens (token, client_id, user_id, scopes, expires_at, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [
          refreshToken,
          client.id,
          authCode.user_id,
          JSON.stringify(authCode.scopes),
          new Date(Date.now() + client.refreshTokenLifespan * 1000),
        ]
      );

      // Generate ID token if OpenID scope requested
      let idToken: string | undefined;
      if (authCode.scopes.includes('openid')) {
        idToken = await this.generateIDToken(authCode.user_id, client.id, authCode.scopes);
      }

      return {
        accessToken,
        refreshToken,
        tokenType: 'Bearer',
        expiresIn: client.accessTokenLifespan,
        scope: authCode.scopes.join(' '),
        idToken,
      };
    } catch (error) {
      this.logger.error(`Failed to exchange authorization code`, error);
      throw error;
    }
  }

  /**
   * Refresh access token
   */
  public async refreshAccessToken(
    refreshToken: string,
    clientId: string
  ): Promise<OAuthToken> {
    try {
      // Verify refresh token
      const result = await this.db.query(
        `SELECT * FROM oauth_refresh_tokens 
         WHERE token = $1 AND client_id = $2 AND expires_at > NOW()`,
        [refreshToken, clientId]
      );

      if (result.rows.length === 0) {
        throw new Error('Invalid or expired refresh token');
      }

      const tokenRow = result.rows[0];

      // Get client
      const clientResult = await this.db.query(
        `SELECT * FROM oauth_clients WHERE id = $1`,
        [clientId]
      );

      if (clientResult.rows.length === 0) {
        throw new Error('Client not found');
      }

      const client = clientResult.rows[0];

      // Generate new access token
      const accessToken = this.generateAccessToken(
        tokenRow.user_id,
        client.id,
        tokenRow.scopes,
        client.access_token_lifespan
      );

      return {
        accessToken,
        tokenType: 'Bearer',
        expiresIn: client.access_token_lifespan,
        scope: tokenRow.scopes.join(' '),
      };
    } catch (error) {
      this.logger.error(`Failed to refresh access token`, error);
      throw error;
    }
  }

  /**
   * Generate access token (JWT)
   */
  private generateAccessToken(
    userId: string,
    clientId: string,
    scopes: OAuthScope[],
    expiresIn: number
  ): string {
    const payload = {
      sub: userId,
      aud: clientId,
      scope: scopes.join(' '),
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + expiresIn,
    };

    // Note: In production, use a proper JWT library
    return Buffer.from(JSON.stringify(payload)).toString('base64');
  }

  /**
   * Generate refresh token
   */
  private generateRefreshToken(userId: string, clientId: string, expiresIn: number): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Generate ID token (OpenID Connect)
   */
  private async generateIDToken(
    userId: string,
    clientId: string,
    scopes: OAuthScope[]
  ): Promise<string> {
    // Get user info
    const userResult = await this.db.query(`SELECT * FROM users WHERE id = $1`, [userId]);

    if (userResult.rows.length === 0) {
      throw new Error('User not found');
    }

    const user = userResult.rows[0];

    const payload: OAuthUser = {
      sub: userId,
      aud: clientId,
      iss: this.issuer,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    };

    if (scopes.includes('profile')) {
      payload.name = user.name;
      payload.picture = user.profile_picture;
    }

    if (scopes.includes('email')) {
      payload.email = user.email;
      payload.email_verified = user.email_verified;
    }

    // Note: In production, use a proper JWT library with signing
    return Buffer.from(JSON.stringify(payload)).toString('base64');
  }

  /**
   * Get user info (userinfo endpoint)
   */
  public async getUserInfo(accessToken: string): Promise<OAuthUser | null> {
    try {
      // Decode and verify access token
      // Note: Use proper JWT verification in production
      const decoded = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64').toString());

      const userId = decoded.sub;
      const result = await this.db.query(`SELECT * FROM users WHERE id = $1`, [userId]);

      if (result.rows.length === 0) {
        return null;
      }

      const user = result.rows[0];

      return {
        sub: user.id,
        email: user.email,
        email_verified: user.email_verified,
        name: user.name,
        profile: user.profile,
        picture: user.profile_picture,
      };
    } catch (error) {
      this.logger.error(`Failed to get user info`, error);
      return null;
    }
  }

  /**
   * Revoke token
   */
  public async revokeToken(token: string): Promise<boolean> {
    try {
      const result = await this.db.query(
        `DELETE FROM oauth_refresh_tokens WHERE token = $1 RETURNING id`,
        [token]
      );

      return result.rows.length > 0;
    } catch (error) {
      this.logger.error(`Failed to revoke token`, error);
      return false;
    }
  }

  /**
   * Get OpenID Connect configuration
   */
  public getOpenIDConfiguration() {
    return {
      issuer: this.issuer,
      authorization_endpoint: `${this.issuer}/api/oauth/authorize`,
      token_endpoint: `${this.issuer}/api/oauth/token`,
      userinfo_endpoint: `${this.issuer}/api/oauth/userinfo`,
      revocation_endpoint: `${this.issuer}/api/oauth/revoke`,
      introspection_endpoint: `${this.issuer}/api/oauth/introspect`,
      jwks_uri: `${this.issuer}/.well-known/jwks.json`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      subject_types_supported: ['public'],
      scopes_supported: ['openid', 'profile', 'email', 'vaults', 'loans', 'admin', 'offline_access'],
      token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
      code_challenge_methods_supported: ['S256'],
    };
  }
}

export default OAuth2Provider;
