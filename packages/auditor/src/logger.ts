/**
 * Auditor Logger Utility
 */

export class Logger {
  private context: string;

  constructor(context: string) {
    this.context = context;
  }

  public info(message: string, meta?: any): void {
    console.log(`[${this.context}] INFO: ${message}`, meta ? JSON.stringify(meta) : '');
  }

  public debug(message: string, meta?: any): void {
    console.debug(`[${this.context}] DEBUG: ${message}`, meta ? JSON.stringify(meta) : '');
  }

  public warn(message: string, meta?: any): void {
    console.warn(`[${this.context}] WARN: ${message}`, meta ? JSON.stringify(meta) : '');
  }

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
