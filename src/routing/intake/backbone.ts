import { parseOperatorCommand } from "./operator-commands.js";
import { InMemoryRoutingStateStore, type RoutingStateStore } from "./store.js";
import type {
  CanonicalSourceEnvelope,
  DeliveryTraceRecord,
  RoutedDecision,
  RoutingRule,
  RuntimeClass,
} from "./types.js";

export type TelegramMessageInput = {
  sourceSystem: "telegram";
  sourceKind: "telegram_message";
  text: string;
  chatId: string;
  topicId: string | null;
  messageId: string;
  replyToMessageId: string | null;
  actorRef: string | null;
  occurredAt: string;
};

export type GristMailboxInput = {
  sourceSystem: "grist_mailbox";
  sourceKind: "grist_record";
  recordId: string;
  subject: string | null;
  body: string | null;
  occurredAt: string;
};

export type IntakeInput = TelegramMessageInput | GristMailboxInput;

export type DeliveryGateway = {
  send(input: {
    caseId: string;
    chatId: string;
    topicId: string | null;
    text: string;
    replyToMessageId: string | null;
  }): { telegramMessageId: string };
};

type BackboneOptions = {
  rules: RoutingRule[];
  state: RoutingStateStore;
  delivery: DeliveryGateway;
  now: () => string;
};

function selectRule(rules: RoutingRule[], envelope: CanonicalSourceEnvelope): RoutingRule | null {
  const sorted = [...rules].filter((rule) => rule.enabled).sort((a, b) => a.priority - b.priority);
  for (const rule of sorted) {
    const sourceSystemMatches =
      rule.match.sourceSystem == null || rule.match.sourceSystem === envelope.sourceSystem;
    const runtimeClassMatches =
      rule.match.runtimeClass == null || rule.match.runtimeClass === envelope.runtimeClass;
    if (sourceSystemMatches && runtimeClassMatches) {
      return rule;
    }
  }
  return null;
}

function classifyRuntimeClass(input: IntakeInput, state: RoutingStateStore): RuntimeClass {
  if (input.sourceSystem !== "telegram") {
    return "routed_event";
  }

  const parsed = parseOperatorCommand(input.text);
  if (parsed) {
    return "operator_command";
  }

  if (input.replyToMessageId) {
    const trace = state.findDeliveryTraceByTelegramMessageId(input.replyToMessageId);
    if (trace) {
      return "reply_to_delivered_item";
    }
  }

  return "plain_chat";
}

function buildEnvelope(input: IntakeInput, runtimeClass: RuntimeClass, nowIso: string): CanonicalSourceEnvelope {
  if (input.sourceSystem === "grist_mailbox") {
    const sourceEventId = `grist:${input.recordId}`;
    return {
      sourceEventId,
      sourceSystem: input.sourceSystem,
      sourceKind: input.sourceKind,
      originDomain: "external",
      runtimeClass,
      sourceSubtype: "external_inbound",
      occurredAt: input.occurredAt,
      receivedAt: nowIso,
      externalObjectId: input.recordId,
      subject: input.subject,
      body: input.body,
      actorRef: null,
      caseHint: null,
      threadHint: null,
      correlationKeys: [input.recordId],
      dedupeKey: `grist:${input.recordId}`,
      rawRef: {
        adapter: "grist_mailbox_poller",
        transportMessageId: input.recordId,
        cursorRef: input.recordId,
        telegramReplyToMessageId: null,
      },
    };
  }

  const sourceEventId = `tg:${input.chatId}:${input.messageId}`;
  return {
    sourceEventId,
    sourceSystem: input.sourceSystem,
    sourceKind: input.sourceKind,
    originDomain: "telegram",
    runtimeClass,
    sourceSubtype:
      runtimeClass === "operator_command"
        ? "operator_instruction"
        : runtimeClass === "reply_to_delivered_item"
          ? "telegram_reply"
          : "plain_chat",
    occurredAt: input.occurredAt,
    receivedAt: nowIso,
    externalObjectId: null,
    subject: null,
    body: input.text,
    actorRef: input.actorRef,
    caseHint: null,
    threadHint: input.topicId,
    correlationKeys: [input.chatId],
    dedupeKey: sourceEventId,
    rawRef: {
      adapter: "telegram_intake",
      transportMessageId: input.messageId,
      cursorRef: null,
      telegramReplyToMessageId: input.replyToMessageId,
    },
  };
}

export function createRoutingIntakeBackbone(options: BackboneOptions) {
  return {
    process(input: IntakeInput): RoutedDecision {
      const nowIso = options.now();
      const runtimeClass = classifyRuntimeClass(input, options.state);
      const envelope = buildEnvelope(input, runtimeClass, nowIso);

      if (options.state.hasProcessed("canonical_event", envelope.dedupeKey)) {
        return { outcome: "deduped", runtimeClass, reason: "processed_ids_hit" };
      }

      options.state.markProcessed("canonical_event", envelope.dedupeKey);

      if (runtimeClass === "plain_chat") {
        return {
          outcome: "suppressed_plain_chat",
          runtimeClass: "plain_chat",
          reason: "plain_chat_no_mutation",
        };
      }

      let caseId: string | null = null;
      if (runtimeClass === "routed_event") {
        if (envelope.externalObjectId) {
          const existing = options.state.findCaseByExternalObjectId(envelope.externalObjectId);
          if (existing) {
            caseId = existing.caseId;
            options.state.touchCase(existing.caseId, nowIso);
          } else {
            const created = options.state.createCase({
              sourceSystem: envelope.sourceSystem,
              externalObjectId: envelope.externalObjectId,
              nowIso,
            });
            caseId = created.caseId;
          }
        }
      } else if (runtimeClass === "reply_to_delivered_item") {
        const replyToId = envelope.rawRef.telegramReplyToMessageId;
        if (replyToId) {
          caseId = options.state.getCaseIdByTelegramMessageId(replyToId);
        }
      } else if (runtimeClass === "operator_command") {
        const replyToId = envelope.rawRef.telegramReplyToMessageId;
        if (replyToId) {
          caseId = options.state.getCaseIdByTelegramMessageId(replyToId);
        }
        if (!caseId) {
          return { outcome: "rejected_command", runtimeClass: "operator_command", reason: "unknown_case_context" };
        }
      }

      const rule = selectRule(options.rules, envelope);
      if (!rule || rule.route.destinationKind === "no_delivery" || !rule.route.telegramChatId) {
        return { outcome: "suppressed_no_rule", runtimeClass, reason: "no_matching_rule" };
      }

      const ensuredCaseId =
        caseId ??
        options.state.createCase({
          sourceSystem: envelope.sourceSystem,
          externalObjectId: envelope.externalObjectId,
          nowIso,
        }).caseId;

      const sent = options.delivery.send({
        caseId: ensuredCaseId,
        chatId: rule.route.telegramChatId,
        topicId: rule.route.telegramTopicId,
        text: envelope.body ?? envelope.subject ?? "(empty)",
        replyToMessageId: runtimeClass === "reply_to_delivered_item" ? envelope.rawRef.telegramReplyToMessageId : null,
      });

      const store = options.state as InMemoryRoutingStateStore;
      const deliveryId = typeof store.nextDeliveryId === "function" ? store.nextDeliveryId() : `delivery_${nowIso}`;
      const trace: DeliveryTraceRecord = {
        deliveryId,
        sourceEventId: envelope.sourceEventId,
        caseId: ensuredCaseId,
        routeRuleId: rule.ruleId,
        chatId: rule.route.telegramChatId,
        topicId: rule.route.telegramTopicId,
        telegramMessageId: sent.telegramMessageId,
        telegramReplyToMessageId: envelope.rawRef.telegramReplyToMessageId,
        deliveryStatus: "delivered",
        deliveredAt: nowIso,
        suppressionReason: null,
      };
      options.state.putDeliveryTrace(trace);
      options.state.touchCase(ensuredCaseId, nowIso);

      return {
        outcome: "delivered",
        runtimeClass,
        caseId: ensuredCaseId,
        ruleId: rule.ruleId,
        trace,
      };
    },
  };
}

