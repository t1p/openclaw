export type RuntimeClass =
  | "routed_event"
  | "reply_to_delivered_item"
  | "operator_command"
  | "plain_chat";

export type OriginDomain = "external" | "internal" | "telegram";

export type CanonicalSourceEnvelope = {
  sourceEventId: string;
  sourceSystem: string;
  sourceKind: string;
  originDomain: OriginDomain;
  runtimeClass: RuntimeClass;
  sourceSubtype: string;
  occurredAt: string;
  receivedAt: string;
  externalObjectId: string | null;
  subject: string | null;
  body: string | null;
  actorRef: string | null;
  caseHint: string | null;
  threadHint: string | null;
  correlationKeys: string[];
  dedupeKey: string;
  rawRef: {
    adapter: string;
    transportMessageId: string | null;
    cursorRef: string | null;
    telegramReplyToMessageId: string | null;
  };
};

export type TelegramRoute = {
  destinationKind: "telegram_topic" | "no_delivery";
  telegramChatId: string | null;
  telegramTopicId: string | null;
};

export type RoutingRule = {
  ruleId: string;
  enabled: boolean;
  priority: number;
  match: {
    sourceSystem: string | null;
    runtimeClass: RuntimeClass | null;
  };
  route: TelegramRoute;
};

export type CaseRecord = {
  caseId: string;
  openedAt: string;
  lastActivityAt: string;
  primarySourceSystem: string;
  primaryExternalObjectId: string | null;
};

export type DeliveryTraceRecord = {
  deliveryId: string;
  sourceEventId: string;
  caseId: string | null;
  routeRuleId: string;
  chatId: string;
  topicId: string | null;
  telegramMessageId: string;
  telegramReplyToMessageId: string | null;
  deliveryStatus: "prepared" | "delivered" | "suppressed";
  deliveredAt: string | null;
  suppressionReason: string | null;
};

export type RoutedDecision =
  | {
      outcome: "delivered";
      caseId: string;
      runtimeClass: RuntimeClass;
      ruleId: string;
      trace: DeliveryTraceRecord;
    }
  | {
      outcome: "suppressed_plain_chat";
      runtimeClass: "plain_chat";
      reason: "plain_chat_no_mutation";
    }
  | {
      outcome: "suppressed_no_rule";
      runtimeClass: RuntimeClass;
      reason: "no_matching_rule";
    }
  | {
      outcome: "rejected_command";
      runtimeClass: "operator_command";
      reason: "unknown_case_context";
    }
  | {
      outcome: "deduped";
      runtimeClass: RuntimeClass;
      reason: "processed_ids_hit";
    };

