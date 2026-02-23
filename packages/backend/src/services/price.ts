/**
 * Price Feed Service
 * Fetches and manages BRC-20/USD price data from Pyth Network
 */

import { Logger } from '../utils/logger';
import { getConfig } from '../utils/config';

export interface PriceData {
  token: string;
  price: number; // USD price
  confidence: number; // Confidence interval
  timestamp: number;
}

export class PriceService {
  private logger: Logger;
  private pythApiUrl: string;
  private priceCache: Map<string, { price: PriceData; expiresAt: number }>;
  private cacheTtlSeconds: number = 60; // Cache prices for 60 seconds

  constructor() {
    this.logger = new Logger('PriceService');
    const config = getConfig();
    this.pythApiUrl = config.pyth.serviceUrl;
    this.priceCache = new Map();
  }

  /**
   * Fetches the current USD price of a token from Pyth
   * Supports BRC-20 tokens and other crypto assets
   */
  public async getTokenPrice(token: string): Promise<number> {
    // Check cache first
    const cached = this.priceCache.get(token);
    if (cached && cached.expiresAt > Date.now()) {
      this.logger.debug(`Using cached price for ${token}:`, cached.price.price);
      return cached.price.price;
    }

    try {
      this.logger.debug(`Fetching price for ${token} from Pyth`);

      // Map token identifiers to Pyth feed IDs
      const feedId = this.getTokenFeedId(token);
      
      // Fetch from Pyth API (v2 REST endpoint)
      const response = await fetch(
        `${this.pythApiUrl}/api/latest_price_feeds?ids[]=${feedId}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.ok) {
        throw new Error(`Pyth API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json() as any;

      // Parse Pyth response format
      if (!data.result?.price_feeds || data.result.price_feeds.length === 0) {
        throw new Error(`No price data found for ${token}`);
      }

      const priceFeed = data.result.price_feeds[0];
      const price = this.parsePythPrice(priceFeed);

      // Cache the result
      this.priceCache.set(token, {
        price: {
          token,
          price,
          confidence: priceFeed.price?.conf ? parseInt(priceFeed.price.conf, 10) : 0,
          timestamp: Date.now(),
        },
        expiresAt: Date.now() + this.cacheTtlSeconds * 1000,
      });

      this.logger.debug(`Price for ${token}: $${price}`);
      return price;
    } catch (error) {
      this.logger.error(`Failed to fetch price for ${token}`, error);
      throw new Error(`Price fetch failed for ${token}: ${error}`);
    }
  }

  /**
   * Fetches prices for multiple tokens
   * Returns a map of token to price
   */
  public async getMultiplePrices(tokens: string[]): Promise<Map<string, number>> {
    const prices = new Map<string, number>();

    // Fetch in parallel, but with some error handling
    const pricePromises = tokens.map(async (token) => {
      try {
        const price = await this.getTokenPrice(token);
        prices.set(token, price);
      } catch (error) {
        this.logger.warn(`Failed to fetch price for ${token}`, error);
      }
    });

    await Promise.all(pricePromises);
    return prices;
  }

  /**
   * Maps token identifiers to Pyth feed IDs
   * This mapping needs to be updated as new tokens are supported
   */
  private getTokenFeedId(token: string): string {
    // Common mappings for Pyth Network
    const feedIdMap: Record<string, string> = {
      // BTC and derivatives
      'BTC': 'e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43',
      'WBTC': 'e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43',
      
      // USD stablecoin (using USD feed)
      'USDC': 'eaa020c61cc479712813461ce153894a96a6c00b21ed0cfc2798d1f9a9e9e34',
      'USDT': 'eaa020c61cc479712813461ce153894a96a6c00b21ed0cfc2798d1f9a9e9e34',
      'USD': 'eaa020c61cc479712813461ce153894a96a6c00b21ed0cfc2798d1f9a9e9e34',
      
      // Ethereum
      'ETH': 'ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874508cc0812',
      'WETH': 'ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874508cc0812',
    };

    const feedId = feedIdMap[token.toUpperCase()];
    if (!feedId) {
      throw new Error(`No Pyth feed mapping for token: ${token}`);
    }

    return feedId;
  }

  /**
   * Parses Pyth price feed response
   */
  private parsePythPrice(priceFeed: any): number {
    try {
      const price = priceFeed.price?.price;
      const expo = priceFeed.price?.expo;

      if (price === undefined || expo === undefined) {
        throw new Error('Invalid price feed structure');
      }

      // Pyth prices are in the format: price * 10^expo
      const pythPrice = parseInt(price, 10);
      const exponent = parseInt(expo, 10);
      
      const result = pythPrice * Math.pow(10, exponent);
      return result;
    } catch (error) {
      throw new Error(`Failed to parse Pyth price: ${error}`);
    }
  }

  /**
   * Clears the price cache
   */
  public clearCache(): void {
    this.priceCache.clear();
    this.logger.debug('Price cache cleared');
  }

  /**
   * Sets custom cache TTL (for testing)
   */
  public setCacheTtl(seconds: number): void {
    this.cacheTtlSeconds = seconds;
  }
}
