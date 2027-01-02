import type { ConnectorState, LiveEvent } from '../../Shared/contracts/index.ts';
/** Every source of LIVE events implements this; the game and backend never talk to TikTok directly. */
export interface LiveAdapter {
  readonly id: string;
  connect(url: string): Promise<void>;
  disconnect(): Promise<void>;
  onEvent: (e: LiveEvent) => void;
  onStatus: (state: ConnectorState, detail: string) => void;
}
