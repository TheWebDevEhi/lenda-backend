/**
 * Logger Utility
 * Winston-based structured logging
 */

export class Logger {
  private context: string;

  constructor(context: string) {
    this.context = context;
  }

  /**
   * Log info level message
   */
  public info(message: string, meta?: any): void {
    console.log(`[${this.context}] INFO: ${message}`, meta ? JSON.stringify(meta) : '');
  }

  /**
   * Log debug level message
   */
  public debug(message: string, meta?: any): void {
    console.debug(`[${this.context}] DEBUG: ${message}`, meta ? JSON.stringify(meta) : '');
  }

  /**
   * Log warning level message
   */
  public warn(message: string, meta?: any): void {
    console.warn(`[${this.context}] WARN: ${message}`, meta ? JSON.stringify(meta) : '');
  }

  /**
   * Log error level message
   */
  public error(message: string, error?: Error | any): void {
    console.error(`[${this.context}] ERROR: ${message}`);
    if (error) {
      if (error instanceof Error) {
        console.error(error.stack);
      } else {
        console.error(JSON.stringify(error));
      }
    }
  }
}
