import { describe, expect, it } from "vitest";
import { createRoutingIntakeBackbone } from "./backbone.js";
import { parseOperatorCommand } from "./operator-commands.js";
import { InMemoryRoutingStateStore } from "./store.js";
import type { RoutingRule } from "./types.js";

const REFERENCE_RULES: RoutingRule[] = [
  {
    ruleId: "grist-mailbox-topic-55",
    enabled: true,
    priority: 10,
    match: { sourceSystem: "grist_mailbox", runtimeClass: "routed_event" },
    route: { destinationKind: "telegram_topic", telegramChatId: "-100123", telegramTopicId: "55" },
  },
  {
    ruleId: "telegram-reply-topic-55",
    enabled: true,
    priority: 20,
    match: { sourceSystem: "telegram", runtimeClass: "reply_to_delivered_item" },
    route: { destinationKind: "telegram_topic", telegramChatId: "-100123", telegramTopicId: "55" },
  },
  {
    ruleId: "telegram-command-topic-55",
    enabled: true,
    priority: 30,
    match: { sourceSystem: "telegram", runtimeClass: "operator_command" },
    route: { destinationKind: "telegram_topic", telegramChatId: "-100123", telegramTopicId: "55" },
  },
];

describe("routing intake MVP backbone", () => {
  it("routes grist mailbox event into telegram topic 55 and creates case+trace", () => {
    const state = new InMemoryRoutingStateStore();
    const sent: string[] = [];
    const backbone = createRoutingIntakeBackbone({
      rules: REFERENCE_RULES,
      state,
      now: () => "2026-04-04T10:00:00.000Z",
      delivery: {
        send: (input) => {
          sent.push(`${input.chatId}:${input.topicId}:${input.text}`);
          return { telegramMessageId: "5001" };
        },
      },
    });

    const result = backbone.process({
      sourceSystem: "grist_mailbox",
      sourceKind: "grist_record",
      recordId: "rec_1",
      subject: "Inbox",
      body: "Need review",
      occurredAt: "2026-04-04T09:59:00.000Z",
    });

    expect(result.outcome).toBe("delivered");
    if (result.outcome !== "delivered") {
      return;
    }
    expect(result.runtimeClass).toBe("routed_event");
    expect(result.ruleId).toBe("grist-mailbox-topic-55");
    expect(result.trace.topicId).toBe("55");
    expect(sent).toHaveLength(1);
  });

  it("dedupes by canonical dedupe key", () => {
    const state = new InMemoryRoutingStateStore();
    const backbone = createRoutingIntakeBackbone({
      rules: REFERENCE_RULES,
      state,
      now: () => "2026-04-04T10:00:00.000Z",
      delivery: { send: () => ({ telegramMessageId: "5002" }) },
    });

    backbone.process({
      sourceSystem: "grist_mailbox",
      sourceKind: "grist_record",
      recordId: "rec_2",
      subject: null,
      body: "once",
      occurredAt: "2026-04-04T10:00:00.000Z",
    });

    const second = backbone.process({
      sourceSystem: "grist_mailbox",
      sourceKind: "grist_record",
      recordId: "rec_2",
      subject: null,
      body: "once",
      occurredAt: "2026-04-04T10:00:00.000Z",
    });

    expect(second).toEqual({ outcome: "deduped", runtimeClass: "routed_event", reason: "processed_ids_hit" });
  });

  it("classifies plain chat and suppresses automation mutation", () => {
    const state = new InMemoryRoutingStateStore();
    const backbone = createRoutingIntakeBackbone({
      rules: REFERENCE_RULES,
      state,
      now: () => "2026-04-04T10:00:00.000Z",
      delivery: { send: () => ({ telegramMessageId: "5003" }) },
    });

    const result = backbone.process({
      sourceSystem: "telegram",
      sourceKind: "telegram_message",
      text: "просто болтовня",
      chatId: "-100123",
      topicId: "55",
      messageId: "9001",
      replyToMessageId: null,
      actorRef: "user42",
      occurredAt: "2026-04-04T10:00:00.000Z",
    });

    expect(result).toEqual({
      outcome: "suppressed_plain_chat",
      runtimeClass: "plain_chat",
      reason: "plain_chat_no_mutation",
    });
  });

  it("classifies reply to delivered item and continues existing case", () => {
    const state = new InMemoryRoutingStateStore();
    const sentIds = ["seed-1", "seed-2"];
    const backbone = createRoutingIntakeBackbone({
      rules: REFERENCE_RULES,
      state,
      now: () => "2026-04-04T10:00:00.000Z",
      delivery: {
        send: () => ({ telegramMessageId: sentIds.shift() ?? "seed-x" }),
      },
    });

    const first = backbone.process({
      sourceSystem: "grist_mailbox",
      sourceKind: "grist_record",
      recordId: "rec_3",
      subject: "s",
      body: "b",
      occurredAt: "2026-04-04T09:58:00.000Z",
    });
    expect(first.outcome).toBe("delivered");
    if (first.outcome !== "delivered") {
      return;
    }

    const reply = backbone.process({
      sourceSystem: "telegram",
      sourceKind: "telegram_message",
      text: "взял в работу",
      chatId: "-100123",
      topicId: "55",
      messageId: "9002",
      replyToMessageId: first.trace.telegramMessageId,
      actorRef: "user43",
      occurredAt: "2026-04-04T10:01:00.000Z",
    });

    expect(reply.outcome).toBe("delivered");
    if (reply.outcome !== "delivered") {
      return;
    }
    expect(reply.runtimeClass).toBe("reply_to_delivered_item");
    expect(reply.caseId).toBe(first.caseId);
  });

  it("rejects strict operator command without known case context", () => {
    const state = new InMemoryRoutingStateStore();
    const backbone = createRoutingIntakeBackbone({
      rules: REFERENCE_RULES,
      state,
      now: () => "2026-04-04T10:00:00.000Z",
      delivery: { send: () => ({ telegramMessageId: "5004" }) },
    });

    const result = backbone.process({
      sourceSystem: "telegram",
      sourceKind: "telegram_message",
      text: "/go",
      chatId: "-100123",
      topicId: "55",
      messageId: "9003",
      replyToMessageId: null,
      actorRef: "user44",
      occurredAt: "2026-04-04T10:02:00.000Z",
    });

    expect(result).toEqual({
      outcome: "rejected_command",
      runtimeClass: "operator_command",
      reason: "unknown_case_context",
    });
  });
});

describe("operator command grammar (strict MVP)", () => {
  it("parses supported commands and rejects natural-language variants", () => {
    expect(parseOperatorCommand("/go")?.name).toBe("go");
    expect(parseOperatorCommand("GO relay")).toBeNull();
    expect(parseOperatorCommand("/route triage")?.arg).toBe("triage");
    expect(parseOperatorCommand("/route")).toBeNull();
  });
});

