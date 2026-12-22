export interface WailsGatewayContext {
  readonly app: any;
  readonly runtime: any;
  emitEvent(eventName: string, ...args: any[]): void;
  writeLog(category: string, level: string, message: string): Promise<boolean>;
}
