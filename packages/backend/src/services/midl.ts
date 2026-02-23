/**
 * Midl Service
 * Lightweight integration helpers for Midl RPC to compile/deploy contracts
 */

import fetch from 'node-fetch';
import { getConfig } from '../utils/config';
import { Logger } from '../utils/logger';

const logger = new Logger('MidlService');

export class MidlService {
  private rpcUrl: string;
  private apiKey: string;

  constructor() {
    const cfg = getConfig();
    this.rpcUrl = cfg.midl.rpcUrl;
    this.apiKey = cfg.midl.apiKey;
  }

  /**
   * Compile a Midl source to contract descriptor (best-effort)
   */
  async compile(source: string): Promise<{ descriptor?: string; compiled?: any }> {
    try {
      const url = `${this.rpcUrl.replace(/\/$/, '')}/compile`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: this.apiKey ? `Bearer ${this.apiKey}` : undefined,
        },
        body: JSON.stringify({ source }),
      });

      if (!resp.ok) {
        const text = await resp.text();
        logger.warn('Midl compile failed', { status: resp.status, body: text });
        return {};
      }

      const data = await resp.json();
      return { descriptor: data.descriptor, compiled: data };
    } catch (error: any) {
      logger.error('Midl compile error', error);
      return {};
    }
  }

  /**
   * Derive a deposit address or contract address from compiled output
   * This is provider-dependent; we try to call /derive-address
   */
  async deriveAddress(descriptorOrCompiled: any): Promise<string | null> {
    try {
      const url = `${this.rpcUrl.replace(/\/$/, '')}/derive-address`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: this.apiKey ? `Bearer ${this.apiKey}` : undefined,
        },
        body: JSON.stringify({ descriptor: descriptorOrCompiled }),
      });

      if (!resp.ok) {
        const text = await resp.text();
        logger.warn('Midl derive address failed', { status: resp.status, body: text });
        return null;
      }

      const data = await resp.json();
      return data.address || null;
    } catch (error: any) {
      logger.error('Midl derive address error', error);
      return null;
    }
  }
}

export const midlService = new MidlService();
