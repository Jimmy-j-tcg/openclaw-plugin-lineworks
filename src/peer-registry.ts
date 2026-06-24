import type { LineWorksInboundMessage } from "./inbound-context.js";
import type { ResolvedLineWorksAccount } from "./types.js";

/**
 * A locally-hosted LINE WORKS bot account plus its delivery entrypoint. Used
 * for local mention fan-out: when one bot receives a webhook for a message
 * that @mentions several bots, it re-dispatches the message to the other bots
 * hosted on the same gateway (LINE WORKS only delivers the webhook to the
 * first-mentioned bot — see `fanOutToLineWorksPeers`).
 */
export interface LineWorksPeer {
  account: ResolvedLineWorksAccount;
  deliver: (msg: LineWorksInboundMessage) => Promise<null>;
}

/**
 * Read surface a webhook handler needs to fan out to its co-hosted peers.
 */
export interface LineWorksPeerLookup {
  /** Find a locally-hosted bot account by its `botId` (= mention `botNo`). */
  findByBotId(botId: string): LineWorksPeer | undefined;
  /**
   * All known local bot identities (`botId` + `serviceAccount`). Used to drop
   * messages authored by one of our own bots so fan-out stays single-layer.
   */
  botIdentities(): Set<string>;
}

/**
 * In-memory registry of every LINE WORKS bot account hosted by this gateway
 * process, keyed by `accountId`. Mirrors the module-level lifecycle of
 * `registerLineWorksWebhookRoute` — entries are added when a route registers
 * and removed when it tears down.
 */
export class LineWorksPeerRegistry implements LineWorksPeerLookup {
  private readonly peers = new Map<string, LineWorksPeer>();

  register(peer: LineWorksPeer): void {
    this.peers.set(peer.account.accountId, peer);
  }

  unregister(accountId: string): void {
    this.peers.delete(accountId);
  }

  findByBotId(botId: string): LineWorksPeer | undefined {
    if (!botId) return undefined;
    for (const peer of this.peers.values()) {
      if (peer.account.botId === botId) return peer;
    }
    return undefined;
  }

  botIdentities(): Set<string> {
    const ids = new Set<string>();
    for (const peer of this.peers.values()) {
      if (peer.account.botId) ids.add(peer.account.botId);
      if (peer.account.serviceAccount) ids.add(peer.account.serviceAccount);
    }
    return ids;
  }
}

/** Process-wide registry shared by all LINE WORKS webhook routes. */
export const lineWorksPeers = new LineWorksPeerRegistry();
