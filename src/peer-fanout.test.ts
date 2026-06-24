import { describe, expect, it, vi } from "vitest";
import type { LineWorksInboundMessage } from "./inbound-context.js";
import { LineWorksPeerRegistry, type LineWorksPeer } from "./peer-registry.js";
import type { ResolvedLineWorksAccount } from "./types.js";
import { fanOutToLineWorksPeers } from "./webhook-handler.js";

function account(overrides: Partial<ResolvedLineWorksAccount> = {}): ResolvedLineWorksAccount {
  return {
    accountId: "acc",
    enabled: true,
    clientId: "cid",
    clientSecret: "csec",
    serviceAccount: "svc@e.com",
    privateKey: "PEM",
    botId: "bot-1",
    botSecret: "secret",
    webhookPath: "/lineworks/acc/webhook",
    dmPolicy: "pairing",
    groupPolicy: "open",
    groupRequireMention: true,
    requireMention: true,
    botMentionHandle: undefined,
    allowFrom: [],
    groupAllowFrom: [],
    channels: {},
    extraScopes: [],
    senderProfileEnrichment: false,
    mailPreFetchEnabled: false,
    mailPreFetchCount: 10,
    publicBaseUrl: undefined,
    oauthEnabled: false,
    oauthStartPath: "/oauth/lineworks/start",
    oauthCallbackPath: "/oauth/lineworks/callback",
    oauthScopes: "",
    config: {},
    ...overrides,
  };
}

function peer(acc: ResolvedLineWorksAccount): { peer: LineWorksPeer; deliver: ReturnType<typeof vi.fn> } {
  const deliver = vi.fn().mockResolvedValue(null);
  return { peer: { account: acc, deliver }, deliver };
}

const TEXT = (...botNos: string[]) =>
  botNos.map((n) => `<dm botNo="${n}">@bot</dm>`).join(" ") + " Hello 大家";

describe("fanOutToLineWorksPeers", () => {
  it("dispatches to a co-hosted peer matched by botNo, with cleaned body", async () => {
    const registry = new LineWorksPeerRegistry();
    const { peer: p2, deliver: d2 } = peer(account({ accountId: "a2", botId: "222" }));
    registry.register(p2);

    await fanOutToLineWorksPeers({
      text: TEXT("111", "222"),
      selfBotId: "111",
      channelId: "Cabc12345",
      senderId: "U-human",
      from: "U-human",
      senderName: "U-human",
      peers: registry,
    });

    expect(d2).toHaveBeenCalledTimes(1);
    const msg = d2.mock.calls[0]![0] as LineWorksInboundMessage;
    expect(msg.body).toBe("Hello 大家");
    expect(msg.accountId).toBe("a2");
    expect(msg.conversationId).toBe("Cabc12345");
    expect(msg.chatType).toBe("group");
  });

  it("excludes the receiving bot itself", async () => {
    const registry = new LineWorksPeerRegistry();
    const { peer: self, deliver: dSelf } = peer(account({ accountId: "self", botId: "111" }));
    registry.register(self);

    await fanOutToLineWorksPeers({
      text: TEXT("111"),
      selfBotId: "111",
      channelId: "C1",
      senderId: "U1",
      from: "U1",
      senderName: "U1",
      peers: registry,
    });

    expect(dSelf).not.toHaveBeenCalled();
  });

  it("skips a mentioned botNo that is not hosted locally", async () => {
    const registry = new LineWorksPeerRegistry();
    const { peer: p2, deliver: d2 } = peer(account({ accountId: "a2", botId: "222" }));
    registry.register(p2);

    await fanOutToLineWorksPeers({
      text: TEXT("111", "222", "333"),
      selfBotId: "111",
      channelId: "C1",
      senderId: "U1",
      from: "U1",
      senderName: "U1",
      peers: registry,
    });

    // 222 is local → delivered; 333 has no local account → silently skipped.
    expect(d2).toHaveBeenCalledTimes(1);
  });

  it("does not fan out a message authored by one of our own bots (echo guard)", async () => {
    const registry = new LineWorksPeerRegistry();
    const { peer: p2, deliver: d2 } = peer(account({ accountId: "a2", botId: "222" }));
    registry.register(p2);

    await fanOutToLineWorksPeers({
      text: TEXT("111", "222"),
      selfBotId: "111",
      channelId: "C1",
      // sender IS bot 222's identity → must be dropped
      senderId: "222",
      from: "222",
      senderName: "222",
      peers: registry,
    });

    expect(d2).not.toHaveBeenCalled();
  });

  it("re-applies the peer's own channel access control (blocks disabled group)", async () => {
    const registry = new LineWorksPeerRegistry();
    const { peer: p2, deliver: d2 } = peer(
      account({ accountId: "a2", botId: "222", groupPolicy: "disabled" }),
    );
    registry.register(p2);

    await fanOutToLineWorksPeers({
      text: TEXT("111", "222"),
      selfBotId: "111",
      channelId: "C1",
      senderId: "U1",
      from: "U1",
      senderName: "U1",
      peers: registry,
    });

    expect(d2).not.toHaveBeenCalled();
  });

  it("re-applies the peer's own sender allowlist", async () => {
    const registry = new LineWorksPeerRegistry();
    const { peer: p2, deliver: d2 } = peer(
      account({
        accountId: "a2",
        botId: "222",
        groupPolicy: "allowlist",
        channels: { C1: { enabled: true, requireMention: undefined, users: ["U-ok"] } },
      }),
    );
    registry.register(p2);

    await fanOutToLineWorksPeers({
      text: TEXT("111", "222"),
      selfBotId: "111",
      channelId: "C1",
      senderId: "U-blocked",
      from: "U-blocked",
      senderName: "U-blocked",
      peers: registry,
    });

    expect(d2).not.toHaveBeenCalled();
  });

  it("no-ops when no other bot is mentioned", async () => {
    const registry = new LineWorksPeerRegistry();
    const { peer: p2, deliver: d2 } = peer(account({ accountId: "a2", botId: "222" }));
    registry.register(p2);

    await fanOutToLineWorksPeers({
      text: "no mentions here, just text",
      selfBotId: "111",
      channelId: "C1",
      senderId: "U1",
      from: "U1",
      senderName: "U1",
      peers: registry,
    });

    expect(d2).not.toHaveBeenCalled();
  });
});

describe("LineWorksPeerRegistry", () => {
  it("finds by botId and reports bot identities, and unregisters", () => {
    const registry = new LineWorksPeerRegistry();
    const { peer: p } = peer(account({ accountId: "a2", botId: "222", serviceAccount: "svc2@e.com" }));
    registry.register(p);

    expect(registry.findByBotId("222")?.account.accountId).toBe("a2");
    expect(registry.findByBotId("999")).toBeUndefined();
    expect(registry.botIdentities().has("222")).toBe(true);
    expect(registry.botIdentities().has("svc2@e.com")).toBe(true);

    registry.unregister("a2");
    expect(registry.findByBotId("222")).toBeUndefined();
  });
});
