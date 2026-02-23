/**
 * Analytics & Reporting Module
 * Collects and analyzes business metrics
 */

import { Logger } from '../utils/logger';
import { DatabaseManager } from '../database/connection';

export interface UserAnalytics {
  totalUsers: number;
  activeUsers: number;
  newUsersToday: number;
  newUsersThisWeek: number;
  averageSessionDuration: number;
  userRetention: {
    day1: number; // Percentage of users active on day 1
    day7: number;
    day30: number;
  };
}

export interface LoanAnalytics {
  totalLoansCreated: number;
  totalLoansRepaid: number;
  totalLoansLiquidated: number;
  averageLoanAmount: number;
  averageLoanDuration: number;
  totalVolumeUSD: number;
  liquidationRate: number;
  averageLTV: number;
}

export interface LiquidationAnalytics {
  totalLiquidations: number;
  successfulLiquidations: number;
  failedLiquidations: number;
  averageRecoveryTime: number;
  totalLossesUSD: number;
  lossCoverage: number;
}

export interface PriceAnalytics {
  assetPriceHistory: {
    asset: string;
    prices: { timestamp: Date; price: number }[];
  }[];
  volatilityIndex: number;
  priceCorrelations: Record<string, number>;
}

export class AnalyticsEngine {
  private logger: Logger;
  private db: DatabaseManager;
  private cacheExpiry = 5 * 60 * 1000; // 5 minutes
  private analyticsCache: Map<string, { data: any; expiry: number }> = new Map();

  constructor() {
    this.logger = new Logger('AnalyticsEngine');
  }

  /**
   * Get user analytics
   */
  public async getUserAnalytics(timeframe: 'day' | 'week' | 'month' = 'week'): Promise<UserAnalytics> {
    const cacheKey = `user_analytics_${timeframe}`;

    // Check cache
    if (this.analyticsCache.has(cacheKey)) {
      const cached = this.analyticsCache.get(cacheKey)!;
      if (cached.expiry > Date.now()) {
        return cached.data;
      }
    }

    try {
      const timeframeMs =
        timeframe === 'day' ? 24 * 60 * 60 * 1000 : timeframe === 'week' ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;

      const sinceDate = new Date(Date.now() - timeframeMs);

      // Total users
      const totalResult = await this.db.query(`SELECT COUNT(*) as count FROM users`, []);
      const totalUsers = totalResult.rows[0].count;

      // Active users (users with activity in timeframe)
      const activeResult = await this.db.query(
        `SELECT COUNT(DISTINCT user_id) as count FROM audit_logs 
         WHERE created_at > $1`,
        [sinceDate]
      );
      const activeUsers = activeResult.rows[0].count;

      // New users today
      const todayResult = await this.db.query(
        `SELECT COUNT(*) as count FROM users WHERE created_at > NOW() - INTERVAL '1 day'`,
        []
      );
      const newUsersToday = todayResult.rows[0].count;

      // New users this week
      const weekResult = await this.db.query(
        `SELECT COUNT(*) as count FROM users WHERE created_at > NOW() - INTERVAL '7 days'`,
        []
      );
      const newUsersThisWeek = weekResult.rows[0].count;

      // Average session duration (from audit logs)
      const sessionResult = await this.db.query(
        `SELECT AVG(EXTRACT(EPOCH FROM (ended_at - started_at))) as avg_duration 
         FROM sessions WHERE started_at > $1 AND ended_at IS NOT NULL`,
        [sinceDate]
      );
      const averageSessionDuration = sessionResult.rows[0].avg_duration || 0;

      // User retention
      const day1Retention = await this.calculateRetention(1);
      const day7Retention = await this.calculateRetention(7);
      const day30Retention = await this.calculateRetention(30);

      const analytics: UserAnalytics = {
        totalUsers,
        activeUsers,
        newUsersToday,
        newUsersThisWeek,
        averageSessionDuration,
        userRetention: {
          day1: day1Retention,
          day7: day7Retention,
          day30: day30Retention,
        },
      };

      // Cache result
      this.analyticsCache.set(cacheKey, {
        data: analytics,
        expiry: Date.now() + this.cacheExpiry,
      });

      return analytics;
    } catch (error) {
      this.logger.error('Failed to get user analytics', error);
      throw error;
    }
  }

  /**
   * Get loan analytics
   */
  public async getLoanAnalytics(timeframe: 'day' | 'week' | 'month' = 'week'): Promise<LoanAnalytics> {
    const cacheKey = `loan_analytics_${timeframe}`;

    if (this.analyticsCache.has(cacheKey)) {
      const cached = this.analyticsCache.get(cacheKey)!;
      if (cached.expiry > Date.now()) {
        return cached.data;
      }
    }

    try {
      const timeframeMs =
        timeframe === 'day' ? 24 * 60 * 60 * 1000 : timeframe === 'week' ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;

      const sinceDate = new Date(Date.now() - timeframeMs);

      // Total loans created
      const createdResult = await this.db.query(
        `SELECT COUNT(*) as count, AVG(CAST(loan_amount AS DECIMAL)) as avg_amount, SUM(CAST(loan_amount AS DECIMAL)) as total_volume
         FROM loans WHERE created_at > $1`,
        [sinceDate]
      );
      const totalLoansCreated = createdResult.rows[0].count;
      const averageLoanAmount = createdResult.rows[0].avg_amount || 0;
      const totalVolumeUSD = createdResult.rows[0].total_volume || 0;

      // Total loans repaid
      const repaidResult = await this.db.query(
        `SELECT COUNT(*) as count FROM loans WHERE status = 'repaid' AND repaid_at > $1`,
        [sinceDate]
      );
      const totalLoansRepaid = repaidResult.rows[0].count;

      // Total loans liquidated
      const liquidatedResult = await this.db.query(
        `SELECT COUNT(*) as count FROM loans WHERE status = 'liquidated' AND liquidated_at > $1`,
        [sinceDate]
      );
      const totalLoansLiquidated = liquidatedResult.rows[0].count;

      // Average loan duration
      const durationResult = await this.db.query(
        `SELECT AVG(EXTRACT(EPOCH FROM (COALESCE(repaid_at, liquidated_at, NOW()) - created_at)) / 86400) as avg_days
         FROM loans WHERE created_at > $1 AND status != 'active'`,
        [sinceDate]
      );
      const averageLoanDuration = durationResult.rows[0].avg_days || 0;

      // Liquidation rate
      const allLoansResult = await this.db.query(
        `SELECT COUNT(*) as total, SUM(CASE WHEN status = 'liquidated' THEN 1 ELSE 0 END) as liquidated
         FROM loans WHERE created_at > $1`,
        [sinceDate]
      );
      const liquidationRate =
        allLoansResult.rows[0].total > 0
          ? (allLoansResult.rows[0].liquidated / allLoansResult.rows[0].total) * 100
          : 0;

      // Average LTV
      const ltvResult = await this.db.query(
        `SELECT AVG(current_ltv_percent) as avg_ltv FROM loans WHERE created_at > $1`,
        [sinceDate]
      );
      const averageLTV = ltvResult.rows[0].avg_ltv || 0;

      const analytics: LoanAnalytics = {
        totalLoansCreated,
        totalLoansRepaid,
        totalLoansLiquidated,
        averageLoanAmount,
        averageLoanDuration,
        totalVolumeUSD,
        liquidationRate,
        averageLTV,
      };

      // Cache result
      this.analyticsCache.set(cacheKey, {
        data: analytics,
        expiry: Date.now() + this.cacheExpiry,
      });

      return analytics;
    } catch (error) {
      this.logger.error('Failed to get loan analytics', error);
      throw error;
    }
  }

  /**
   * Get liquidation analytics
   */
  public async getLiquidationAnalytics(): Promise<LiquidationAnalytics> {
    const cacheKey = 'liquidation_analytics';

    if (this.analyticsCache.has(cacheKey)) {
      const cached = this.analyticsCache.get(cacheKey)!;
      if (cached.expiry > Date.now()) {
        return cached.data;
      }
    }

    try {
      // Total liquidations
      const totalResult = await this.db.query(
        `SELECT COUNT(*) as count FROM liquidation_events`,
        []
      );
      const totalLiquidations = totalResult.rows[0].count;

      // Successful vs failed
      const statusResult = await this.db.query(
        `SELECT 
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as successful,
           SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
         FROM liquidation_events`,
        []
      );
      const successfulLiquidations = statusResult.rows[0].successful || 0;
      const failedLiquidations = statusResult.rows[0].failed || 0;

      // Average recovery time
      const recoveryResult = await this.db.query(
        `SELECT AVG(EXTRACT(EPOCH FROM (completed_at - initiated_at)) / 3600) as avg_hours
         FROM liquidation_events WHERE completed_at IS NOT NULL`,
        []
      );
      const averageRecoveryTime = recoveryResult.rows[0].avg_hours || 0;

      // Total losses and coverage
      const lossResult = await this.db.query(
        `SELECT 
           SUM(CAST(loss_usd AS DECIMAL)) as total_loss,
           AVG(CAST(loss_coverage_percent AS DECIMAL)) as avg_coverage
         FROM liquidation_events WHERE status = 'failed'`,
        []
      );
      const totalLossesUSD = lossResult.rows[0].total_loss || 0;
      const lossCoverage = lossResult.rows[0].avg_coverage || 0;

      const analytics: LiquidationAnalytics = {
        totalLiquidations,
        successfulLiquidations,
        failedLiquidations,
        averageRecoveryTime,
        totalLossesUSD,
        lossCoverage,
      };

      // Cache result
      this.analyticsCache.set(cacheKey, {
        data: analytics,
        expiry: Date.now() + this.cacheExpiry,
      });

      return analytics;
    } catch (error) {
      this.logger.error('Failed to get liquidation analytics', error);
      throw error;
    }
  }

  /**
   * Calculate user retention rate
   */
  private async calculateRetention(days: number): Promise<number> {
    try {
      const result = await this.db.query(
        `WITH cohort AS (
          SELECT DISTINCT user_id, DATE(created_at) as signup_date
          FROM users
          WHERE created_at > NOW() - INTERVAL '${days + 1} days' AND created_at <= NOW() - INTERVAL '${days} days'
        )
        SELECT 
          COUNT(DISTINCT c.user_id) as cohort_size,
          COUNT(DISTINCT CASE WHEN al.user_id IS NOT NULL THEN al.user_id END) as active_users
        FROM cohort c
        LEFT JOIN audit_logs al ON c.user_id = al.user_id 
          AND al.created_at > NOW() - INTERVAL '${days} days'`,
        []
      );

      if (result.rows[0].cohort_size === 0) {
        return 0;
      }

      return (result.rows[0].active_users / result.rows[0].cohort_size) * 100;
    } catch (error) {
      this.logger.warn(`Failed to calculate ${days}-day retention`, error);
      return 0;
    }
  }

  /**
   * Generate daily report
   */
  public async generateDailyReport(): Promise<void> {
    try {
      this.logger.info('Generating daily analytics report');

      const userAnalytics = await this.getUserAnalytics('day');
      const loanAnalytics = await this.getLoanAnalytics('day');
      const liquidationAnalytics = await this.getLiquidationAnalytics();

      const report = {
        generatedAt: new Date(),
        userAnalytics,
        loanAnalytics,
        liquidationAnalytics,
      };

      // Store report in database
      await this.db.query(
        `INSERT INTO analytics_reports (report_type, data, generated_at)
         VALUES ($1, $2, NOW())`,
        ['daily', JSON.stringify(report)]
      );

      this.logger.info('Daily analytics report generated');
    } catch (error) {
      this.logger.error('Failed to generate daily report', error);
    }
  }

  /**
   * Clear analytics cache
   */
  public clearCache(): void {
    this.analyticsCache.clear();
    this.logger.info('Analytics cache cleared');
  }
}

export default AnalyticsEngine;
