import type { CaseRecord, DeliveryTraceRecord, RuntimeClass } from "./types.js";

export type RoutingStateStore = {
  getLastSeen(adapterId: string, sourcePartition: string): string | null;
  setLastSeen(adapterId: string, sourcePartition: string, cursorValue: string): void;

  hasProcessed(scope: "raw_transport" | "canonical_event", key: string): boolean;
  markProcessed(scope: "raw_transport" | "canonical_event", key: string): void;

  findCaseByExternalObjectId(externalObjectId: string): CaseRecord | null;
  createCase(input: {
    sourceSystem: string;
    externalObjectId: string | null;
    nowIso: string;
  }): CaseRecord;
  touchCase(caseId: string, nowIso: string): void;

  bindExternalObject(caseId: string, externalObjectId: string): void;

  putDeliveryTrace(record: DeliveryTraceRecord): void;
  findDeliveryTraceByTelegramMessageId(telegramMessageId: string): DeliveryTraceRecord | null;

  getAwaitingGo(caseId: string): boolean;
  setAwaitingGo(caseId: string, pending: boolean): void;

  getCaseById(caseId: string): CaseRecord | null;
  getCaseIdByTelegramMessageId(telegramMessageId: string): string | null;
};

type ProcessedScope = "raw_transport" | "canonical_event";

function makeCaseId(seed: number): string {
  return `case_${seed.toString().padStart(6, "0")}`;
}

function makeDeliveryId(seed: number): string {
  return `delivery_${seed.toString().padStart(6, "0")}`;
}

export class InMemoryRoutingStateStore implements RoutingStateStore {
  private readonly lastSeen = new Map<string, string>();
  private readonly processedIds = new Set<string>();
  private readonly casesById = new Map<string, CaseRecord>();
  private readonly caseByExternalObject = new Map<string, string>();
  private readonly deliveryByTelegramMessage = new Map<string, DeliveryTraceRecord>();
  private readonly awaitingGo = new Map<string, boolean>();
  private caseCounter = 0;
  private deliveryCounter = 0;

  getLastSeen(adapterId: string, sourcePartition: string): string | null {
    return this.lastSeen.get(`${adapterId}::${sourcePartition}`) ?? null;
  }

  setLastSeen(adapterId: string, sourcePartition: string, cursorValue: string): void {
    this.lastSeen.set(`${adapterId}::${sourcePartition}`, cursorValue);
  }

  hasProcessed(scope: ProcessedScope, key: string): boolean {
    return this.processedIds.has(`${scope}::${key}`);
  }

  markProcessed(scope: ProcessedScope, key: string): void {
    this.processedIds.add(`${scope}::${key}`);
  }

  findCaseByExternalObjectId(externalObjectId: string): CaseRecord | null {
    const caseId = this.caseByExternalObject.get(externalObjectId);
    if (!caseId) {
      return null;
    }
    return this.casesById.get(caseId) ?? null;
  }

  createCase(input: {
    sourceSystem: string;
    externalObjectId: string | null;
    nowIso: string;
  }): CaseRecord {
    this.caseCounter += 1;
    const caseId = makeCaseId(this.caseCounter);
    const record: CaseRecord = {
      caseId,
      openedAt: input.nowIso,
      lastActivityAt: input.nowIso,
      primarySourceSystem: input.sourceSystem,
      primaryExternalObjectId: input.externalObjectId,
    };
    this.casesById.set(caseId, record);
    if (input.externalObjectId) {
      this.caseByExternalObject.set(input.externalObjectId, caseId);
    }
    return record;
  }

  touchCase(caseId: string, nowIso: string): void {
    const record = this.casesById.get(caseId);
    if (!record) {
      return;
    }
    this.casesById.set(caseId, { ...record, lastActivityAt: nowIso });
  }

  bindExternalObject(caseId: string, externalObjectId: string): void {
    this.caseByExternalObject.set(externalObjectId, caseId);
  }

  putDeliveryTrace(record: DeliveryTraceRecord): void {
    this.deliveryByTelegramMessage.set(record.telegramMessageId, record);
  }

  findDeliveryTraceByTelegramMessageId(telegramMessageId: string): DeliveryTraceRecord | null {
    return this.deliveryByTelegramMessage.get(telegramMessageId) ?? null;
  }

  getAwaitingGo(caseId: string): boolean {
    return this.awaitingGo.get(caseId) === true;
  }

  setAwaitingGo(caseId: string, pending: boolean): void {
    this.awaitingGo.set(caseId, pending);
  }

  getCaseById(caseId: string): CaseRecord | null {
    return this.casesById.get(caseId) ?? null;
  }

  getCaseIdByTelegramMessageId(telegramMessageId: string): string | null {
    const trace = this.findDeliveryTraceByTelegramMessageId(telegramMessageId);
    return trace?.caseId ?? null;
  }

  nextDeliveryId(): string {
    this.deliveryCounter += 1;
    return makeDeliveryId(this.deliveryCounter);
  }
}

export function isRuntimeClass(value: string): value is RuntimeClass {
  return (
    value === "routed_event" ||
    value === "reply_to_delivered_item" ||
    value === "operator_command" ||
    value === "plain_chat"
  );
}

