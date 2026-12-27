import { EventEmitter } from 'node:events';
import type { WsServerMessage } from '../../../shared/src/types.js';

export type BusHandler = (msg: WsServerMessage) => void;

/**
 * Lightweight pub/sub bus abstraction.
 * Uses an in-process EventEmitter by default; Phase 9 (G1) swaps in Redis pub/sub
 * when REDIS_URL is configured so multiple server instances share every event.
 */
export interface MessageBus {
  publish(matchId: string, msg: WsServerMessage): Promise<void>;
  subscribe(matchId: string, handler: BusHandler): () => void;
  close(): Promise<void>;
}

export class LocalMessageBus implements MessageBus {
  private emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(0);
  }

  async publish(matchId: string, msg: WsServerMessage): Promise<void> {
    this.emitter.emit(`match:${matchId}`, msg);
  }

  subscribe(matchId: string, handler: BusHandler): () => void {
    const channel = `match:${matchId}`;
    this.emitter.on(channel, handler);
    return () => {
      this.emitter.off(channel, handler);
    };
  }

  async close(): Promise<void> {
    this.emitter.removeAllListeners();
  }
}
