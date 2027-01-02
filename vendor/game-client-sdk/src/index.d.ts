export declare const SDK_VERSION: "0.4.7";
export declare const PROTOCOL_VERSION: 1;
export declare const CHANNEL: "@dongxgames/subgame-lifecycle";

export type HostState = "idle" | "initializing" | "ready" | "failed" | "destroyed";
export type GameState =
  | "standalone"
  | "awaiting-init"
  | "initialized"
  | "ready"
  | "paused"
  | "failed"
  | "destroyed";
export type ExitReason = "user" | "completed" | "navigation" | "fatal-error";
export type RuntimeMode = "demo" | "online";
export type SpinActionType = "normal" | "buy_free";
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export interface GameExitEvent {
  reason: ExitReason;
}

export interface GameErrorEvent {
  code: string;
  recoverable: boolean;
}

export interface HostReadyResult {
  gameVersion: string;
}

export type GameInitializationResult =
  | { mode: "standalone" }
  | {
      mode: "embedded";
      sessionId: string;
      expectedGameVersion: string | null;
      runtimeMode?: "online";
    };

export interface SpinRequest {
  clientActionId: string;
  betIndex: number;
  /** 新动作从权威 Scene 当前 option 冻结；旧动作缺事实时两项都省略。 */
  expectedBetSizeIndex?: number;
  expectedBetLevelIndex?: number;
  /** 新客户端从同一份权威 Scene 冻结；旧客户端两项都省略并按普通 Spin 处理。 */
  actionType?: SpinActionType;
  quoteId?: string;
}

export interface NativeSpinDebitEvent {
  clientActionId: string;
  balance: string;
  giftBalance: string;
  availableBetBalance?: string;
}

export type NativeGameRecordLocator = { recordKey: string } | { clientActionId: string };

export interface ListMyNativeGameRecordsRequest {
  nativeServerId: number;
  fromAt: number;
  toAt: number;
  cursor: string;
  pageSize: number;
}

export interface GetMyNativeGameRecordDetailRequest {
  nativeServerId: number;
  locator: NativeGameRecordLocator;
}

export interface CreateMyNativeGameRecordShareLinkRequest {
  nativeServerId: number;
  locator: NativeGameRecordLocator;
  localeHint: string;
}

export interface CryptoSource {
  randomUUID?: () => string;
  getRandomValues?: <T extends ArrayBufferView | null>(array: T) => T;
}

export interface GameHostOptions {
  gameId: string;
  targetWindow: Window;
  targetOrigin: string;
  expectedGameVersion?: string;
  readyTimeoutMs?: number;
  retryIntervalMs?: number;
  window?: Window;
  crypto?: CryptoSource;
  mode?: RuntimeMode;
  getScene?: () => Promise<JsonValue> | JsonValue;
  spin?: (request: SpinRequest) => Promise<JsonValue> | JsonValue;
  listMyNativeGameRecords?: (request: ListMyNativeGameRecordsRequest) => Promise<JsonValue> | JsonValue;
  getMyNativeGameRecordDetail?: (request: GetMyNativeGameRecordDetailRequest) => Promise<JsonValue> | JsonValue;
  createMyNativeGameRecordShareLink?: (request: CreateMyNativeGameRecordShareLinkRequest) => Promise<JsonValue> | JsonValue;
}

export interface GameClientOptions {
  gameId: string;
  gameVersion: string;
  parentWindow?: Window;
  allowedParentOrigin?: string;
  initializationTimeoutMs?: number;
  window?: Window;
  requiredMode?: RuntimeMode;
  requestTimeoutMs?: number;
}

export interface GameHost {
  readonly state: HostState;
  readonly sessionId: string;
  initialize(): Promise<HostReadyResult>;
  pause(): void;
  resume(): void;
  nativeSpinDebit(event: NativeSpinDebitEvent): void;
  onPlayingChanged(listener: (active: boolean) => void): () => void;
  onExit(listener: (event: GameExitEvent) => void): () => void;
  onError(listener: (event: GameErrorEvent) => void): () => void;
  destroy(): void;
}

export interface GameClient {
  readonly state: GameState;
  readonly sessionId: string | null;
  waitForInitialization(): Promise<GameInitializationResult>;
  ready(): Promise<void>;
  setPlaying(active: boolean): void;
  onPause(listener: () => void): () => void;
  onResume(listener: () => void): () => void;
  onNativeSpinDebit(listener: (event: NativeSpinDebitEvent) => void): () => void;
  requestExit(reason?: ExitReason): void;
  reportError(error: GameErrorEvent): void;
  getScene(): Promise<JsonValue>;
  spin(request: SpinRequest): Promise<JsonValue>;
  listMyNativeGameRecords(request: ListMyNativeGameRecordsRequest): Promise<JsonValue>;
  getMyNativeGameRecordDetail(request: GetMyNativeGameRecordDetailRequest): Promise<JsonValue>;
  createMyNativeGameRecordShareLink(request: CreateMyNativeGameRecordShareLinkRequest): Promise<JsonValue>;
  destroy(): void;
}

export interface OnlineHistoryRecord {
  recordKey: string;
  gameName: string;
  betScore: string;
  winScore: string;
  netWinScore: string;
  occurredAt: number;
  settledAt: number;
}

export interface OnlineHistoryPage {
  records: ReadonlyArray<OnlineHistoryRecord>;
  nextCursor: string;
}

export class NativeHistoryError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly unknownResult: boolean;
  constructor(
    code: string,
    retryable: boolean,
    unknownResult: boolean,
    message?: string,
    cause?: unknown,
  );
}

export class NativeHistoryService {
  constructor(
    client: Pick<
      GameClient,
      "listMyNativeGameRecords" | "createMyNativeGameRecordShareLink"
    >,
    options: { nativeServerId: number; viewerOrigin?: string },
  );
  list(fromAt: number, toAt: number): Promise<OnlineHistoryRecord[]>;
  listPage(fromAt: number, toAt: number, cursor?: string): Promise<OnlineHistoryPage>;
  share(
    recordKey: string,
    localeHint: string,
  ): Promise<{ shareUrl: string; expiresAt: number }>;
}

export class LatestRequestGate {
  begin(): () => boolean;
  invalidate(): void;
}

export interface NativeSlotQuote {
  actionType: SpinActionType;
  quoteId: string;
  betIndex: number;
  basisBetScore: string;
  costScore: string;
  costMultiplier: number;
  resourceVersion: string;
}

export interface NativeSlotPendingAction extends SpinRequest {
  actionType: SpinActionType;
  quoteId: string;
}

export interface NativeSlotActionController {
  readonly pending: NativeSlotPendingAction | null;
  setQuotes(quotes: readonly NativeSlotQuote[]): void;
  spin(request: Omit<SpinRequest, "clientActionId" | "quoteId">): Promise<JsonValue>;
  retry(): Promise<JsonValue>;
}

export interface NativeSlotActionControllerOptions {
  client: Pick<GameClient, "spin">;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  storageKey: string;
  createActionId: () => string;
  /** 仅在业务回执已确认可回放终态时清理持久化动作；省略时兼容既有 fulfilled 即终态的客户端。 */
  isFinalResponse?: (response: JsonValue) => boolean;
}

export declare class LifecycleSdkError extends Error {
  readonly code: string;
  constructor(code: string, message: string, cause?: unknown);
}

export declare class OnlineRequestError extends LifecycleSdkError {
  readonly retryable: boolean;
  readonly unknownResult: boolean;
  constructor(
    code: string,
    retryable: boolean,
    unknownResult?: boolean,
    message?: string,
    cause?: unknown,
  );
}

export type DisplayInteger = string | bigint | number;
export interface ScoreDisplayPolicy {
  scoreUnit: DisplayInteger;
  displayDecimals: number;
  numberLocale?: string;
  useGrouping?: boolean;
}
/** Mathematical floor, Latin digits; no conversion of stored amounts to Number. */
export declare function createScoreFormatter(
  policy: ScoreDisplayPolicy,
): (value: DisplayInteger) => string;
/** Localize canonical decimal text without converting its digits to Number. */
export declare function createDecimalRenderer(
  locale: string,
  numberingSystem?: string,
  useGrouping?: boolean,
): (text: string) => string;
/** Animated amounts already in display units. */
export declare function createDisplayNumberFormatter(
  numberLocale: string,
  displayDecimals: number,
  useGrouping?: boolean,
): { format(value: number): string };
export declare function formatStake(
  amount: DisplayInteger | null | undefined,
  scoreUnit: DisplayInteger,
  displayDecimals?: number,
  numberLocale?: string,
): string;
/** Canonical ungrouped decimal for normalized integers and a positive unit. */
export declare function formatScoreDecimal(
  value: string | bigint,
  scoreUnit: string | bigint,
  displayDecimals: number,
): string;

export interface NativeSlotMoneyPresentation {
  walletCurrency: string;
  scoreUnit: string;
  displayDecimals: number;
  numberLocale: string;
}

export interface NativeSlotMoneyFormatter
  extends Readonly<NativeSlotMoneyPresentation> {
  readonly symbol: string;
  formatValue(storedScore: string): string;
  format(storedScore: string): string;
}

export declare function createNativeSlotMoneyFormatter(
  options: NativeSlotMoneyPresentation,
): NativeSlotMoneyFormatter;

export declare function createGameHost(options: GameHostOptions): GameHost;
export declare function createGameClient(options: GameClientOptions): GameClient;
export declare function createNativeSlotActionController(
  options: NativeSlotActionControllerOptions,
): NativeSlotActionController;
