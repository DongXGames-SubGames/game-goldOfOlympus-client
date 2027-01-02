export const SDK_VERSION = "0.4.7";
export const PROTOCOL_VERSION = 1;
export const CHANNEL = "@dongxgames/subgame-lifecycle";

const DEFAULT_READY_TIMEOUT_MS = 30_000;
const DEFAULT_INITIALIZATION_TIMEOUT_MS = 30_000;
const DEFAULT_RETRY_INTERVAL_MS = 250;
const GAME_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const GAME_VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}$/;
const SESSION_ID_PATTERN = /^(?:[0-9a-f]{64}|[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
const ERROR_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_.-]{0,63}$/;
const CLIENT_ACTION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const QUOTE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:+\/-]{0,255}$/;
const SPIN_ACTION_TYPES = new Set(["normal", "buy_free"]);
const RECORD_KEY_PATTERN = /^native:[1-9]\d{0,18}$/;
const LOCALE_HINT_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const EXIT_REASONS = new Set(["user", "completed", "navigation", "fatal-error"]);
const RUNTIME_MODES = new Set(["demo", "online"]);
const ONLINE_OPERATIONS = new Set(["scene", "spin", "native-records-list", "native-record-detail", "native-record-share-link"]);
// Mahjong Ways 2 的权威结果允许 16 MiB protobuf 记录和 10000 次免费旋转；JSON
// 展开后会更大。128 MiB 是传输资源上限，不截断或另行限制合法批次。
const MAX_ONLINE_PAYLOAD_BYTES = 128 * 1_048_576;
const MAX_STORED_SCORE = 9_223_372_036_854_775_807n;

export class LifecycleSdkError extends Error {
  constructor(code, message, cause) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "LifecycleSdkError";
    this.code = code;
  }
}

export class OnlineRequestError extends LifecycleSdkError {
  constructor(code, retryable, unknownResult = false, message = code, cause) {
    super(code, message, cause);
    this.name = "OnlineRequestError";
    this.retryable = retryable;
    this.unknownResult = unknownResult;
  }
}

function sdkError(code, message, cause) {
  return new LifecycleSdkError(code, message, cause);
}

function displayInteger(value) {
  if (typeof value === "number" && !Number.isSafeInteger(value))
    throw Error("INVALID_DISPLAY_AMOUNT");
  if (
    !["string", "number", "bigint"].includes(typeof value) ||
    !/^-?\d{1,19}$/.test(String(value))
  )
    throw Error("INVALID_DISPLAY_AMOUNT");
  const raw = BigInt(value);
  if (raw < -MAX_STORED_SCORE - 1n || raw > MAX_STORED_SCORE)
    throw Error("INVALID_DISPLAY_AMOUNT");
  return raw;
}

export function createScoreFormatter({
  scoreUnit,
  displayDecimals,
  numberLocale = "en-US",
  useGrouping,
}) {
  const unit = displayInteger(scoreUnit);
  if (
    unit <= 0n ||
    !Number.isInteger(displayDecimals) ||
    displayDecimals < 0 ||
    displayDecimals > 6
  )
    throw Error("INVALID_DISPLAY_UNIT");
  let locale = "en-US";
  try {
    if (
      typeof numberLocale === "string" &&
      Intl.NumberFormat.supportedLocalesOf([numberLocale]).length
    )
      locale = numberLocale;
  } catch {
    /* Invalid/reduced ICU locale must not fall back to device notation. */
  }
  const render = createDecimalRenderer(locale, "latn", useGrouping);
  return value => render(formatScoreDecimal(displayInteger(value), unit, displayDecimals));
}

// This is display math only. Callers supply normalized integers and a positive unit.
export function formatScoreDecimal(value, scoreUnit, displayDecimals) {
  const unit = BigInt(scoreUnit);
  const numerator = BigInt(value) * 10n ** BigInt(displayDecimals);
  const scaled = numerator / unit - (numerator % unit < 0n ? 1n : 0n);
  const digits = (scaled < 0n ? -scaled : scaled).toString().padStart(displayDecimals + 1, "0");
  const text = displayDecimals
    ? digits.slice(0, -displayDecimals) + "." + digits.slice(-displayDecimals)
    : digits;
  return scaled < 0n ? "-" + text : text;
}

// Animated meters are already in display units.
export function createDisplayNumberFormatter(numberLocale, displayDecimals, useGrouping) {
  const render = createDecimalRenderer(numberLocale, "latn", useGrouping);
  return {
    format(value) {
      // Preserve the decimal value of a frame, including scientific notation.
      const [mantissa, exponent = "0"] = String(value).split("e");
      const [whole, fraction = ""] = mantissa.split(".");
      const shift = Number(exponent) - fraction.length;
      const digits = BigInt(whole + fraction);
      const numerator = shift > 0 ? digits * 10n ** BigInt(shift) : digits;
      const unit = shift < 0 ? 10n ** BigInt(-shift) : 1n;
      return render(formatScoreDecimal(numerator, unit, displayDecimals));
    },
  };
}

export function createDecimalRenderer(locale, numberingSystem, useGrouping) {
  const whole = new Intl.NumberFormat(locale, {
    numberingSystem, useGrouping, maximumFractionDigits: 0,
  });
  const decimal = new Intl.NumberFormat(locale, {
    numberingSystem, minimumFractionDigits: 1,
  }).formatToParts(1.1).find(part => part.type === "decimal")?.value ?? ".";
  const digits = whole.resolvedOptions().numberingSystem === "latn"
    ? null
    : Array.from({ length: 10 }, (_, digit) => whole.format(digit));
  return text => {
    const negative = text.startsWith("-");
    const [integer, fraction] = (negative ? text.slice(1) : text).split(".");
    const result = (negative ? "-" : "") + whole.format(BigInt(integer));
    if (!fraction) return result;
    return result + decimal + (digits ? fraction.replace(/\d/g, d => digits[Number(d)]) : fraction);
  };
}

// Stake tables use null for an unavailable selection.
export function formatStake(amount, scoreUnit, displayDecimals = 2, numberLocale) {
  return amount == null
    ? "—"
    : createScoreFormatter({ scoreUnit, displayDecimals, numberLocale })(amount);
}

export function createNativeSlotMoneyFormatter(options) {
  if (
    !isPlainRecord(options)
    || typeof options.walletCurrency !== "string"
    || !/^[A-Z]{3,8}$/.test(options.walletCurrency)
    || typeof options.scoreUnit !== "string"
    || !/^[1-9][0-9]*$/.test(options.scoreUnit)
    || BigInt(options.scoreUnit) > MAX_STORED_SCORE
    || !Number.isSafeInteger(options.displayDecimals)
    || options.displayDecimals < 0
    || options.displayDecimals > 12
    || typeof options.numberLocale !== "string"
    || options.numberLocale.length < 2
    || options.numberLocale.length > 64
  ) throw sdkError("INVALID_ARGUMENT", "货币展示合同无效");
  try {
    new Intl.NumberFormat(options.numberLocale);
  } catch (cause) {
    throw sdkError("INVALID_ARGUMENT", "货币区域格式无效", cause);
  }
  const presentation = Object.freeze({
    walletCurrency: options.walletCurrency,
    scoreUnit: options.scoreUnit,
    displayDecimals: options.displayDecimals,
    numberLocale: options.numberLocale,
  });
  const unit = BigInt(presentation.scoreUnit);
  const render = createDecimalRenderer(presentation.numberLocale, undefined, true);
  const symbol = presentation.walletCurrency === "IDR"
    ? "Rp"
    : presentation.walletCurrency;

  function formatValue(value) {
    if (typeof value !== "string" || !/^-?(?:0|[1-9][0-9]*)$/.test(value))
      throw sdkError("INVALID_ARGUMENT", "存储分数格式无效");
    const stored = BigInt(value);
    if (stored < -MAX_STORED_SCORE - 1n || stored > MAX_STORED_SCORE)
      throw sdkError("INVALID_ARGUMENT", "存储分数超出范围");
    return render(formatScoreDecimal(stored, unit, presentation.displayDecimals)).replace(/^-/, "−");
  }

  return Object.freeze({
    ...presentation,
    symbol,
    formatValue,
    format(value) {
      const formatted = formatValue(value);
      return formatted.startsWith("−")
        ? `−${symbol} ${formatted.slice(1)}`
        : `${symbol} ${formatted}`;
    },
  });
}

function requireRuntimeWindow(candidate) {
  const runtimeWindow = candidate ?? globalThis.window;
  if (
    runtimeWindow === undefined
    || typeof runtimeWindow.addEventListener !== "function"
    || typeof runtimeWindow.removeEventListener !== "function"
  ) {
    throw sdkError("WINDOW_REQUIRED", "需要可监听 message 事件的 window");
  }
  return runtimeWindow;
}

function requireTargetWindow(candidate, name) {
  if (candidate === null || candidate === undefined || typeof candidate.postMessage !== "function") {
    throw sdkError("INVALID_WINDOW", `${name} 必须提供 postMessage`);
  }
  return candidate;
}

function requireIdentifier(value, pattern, name) {
  if (typeof value !== "string" || !pattern.test(value)) {
    throw sdkError("INVALID_ARGUMENT", `${name} 格式无效`);
  }
  return value;
}

function requireDuration(value, fallback, name) {
  const duration = value ?? fallback;
  if (!Number.isSafeInteger(duration) || duration <= 0 || duration > 600_000) {
    throw sdkError("INVALID_ARGUMENT", `${name} 必须是 1 到 600000 的整数毫秒`);
  }
  return duration;
}

function normalizeOrigin(value, requiredCode = "INVALID_ORIGIN") {
  if (typeof value !== "string" || value === "*" || value === "null") {
    throw sdkError(requiredCode, "必须配置精确的 http(s) origin");
  }
  let url;
  try {
    url = new URL(value);
  } catch (cause) {
    throw sdkError(requiredCode, "origin 不是有效 URL", cause);
  }
  if (
    (url.protocol !== "https:" && url.protocol !== "http:")
    || url.origin === "null"
    || url.username !== ""
    || url.password !== ""
    || (url.pathname !== "" && url.pathname !== "/")
    || url.search !== ""
    || url.hash !== ""
  ) {
    throw sdkError(requiredCode, "必须配置不带路径、凭据、查询或片段的精确 http(s) origin");
  }
  return url.origin;
}

function createSessionId(cryptoImplementation) {
  if (cryptoImplementation && typeof cryptoImplementation.randomUUID === "function") {
    const sessionId = cryptoImplementation.randomUUID();
    if (typeof sessionId === "string" && SESSION_ID_PATTERN.test(sessionId)) return sessionId;
    throw sdkError("SECURE_RANDOM_UNAVAILABLE", "crypto.randomUUID 返回了无效会话标识");
  }
  if (cryptoImplementation && typeof cryptoImplementation.getRandomValues === "function") {
    const bytes = new Uint8Array(32);
    cryptoImplementation.getRandomValues(bytes);
    return [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
  }
  throw sdkError("SECURE_RANDOM_UNAVAILABLE", "浏览器安全随机源不可用");
}

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  promise.catch(() => undefined);
  return { promise, resolve, reject, settled: false };
}

function settleResolve(deferred, value) {
  if (deferred.settled) return;
  deferred.settled = true;
  deferred.resolve(value);
}

function settleReject(deferred, error) {
  if (deferred.settled) return;
  deferred.settled = true;
  deferred.reject(error);
}

function isPlainRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasExactKeys(value, expectedKeys) {
  const keys = Object.keys(value);
  return keys.length === expectedKeys.length && expectedKeys.every((key) => keys.includes(key));
}

function validNativeServerId(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function validRecordLocator(value) {
  if (!isPlainRecord(value)) return false;
  if (hasExactKeys(value, ["recordKey"])) return typeof value.recordKey === "string" && RECORD_KEY_PATTERN.test(value.recordKey);
  if (hasExactKeys(value, ["clientActionId"])) return typeof value.clientActionId === "string" && CLIENT_ACTION_ID_PATTERN.test(value.clientActionId);
  return false;
}

function normalizedRecordLocator(value) {
  if (!validRecordLocator(value)) throw sdkError("INVALID_ARGUMENT", "locator 必须且只能提供有效 recordKey 或 clientActionId");
  return Object.freeze(hasExactKeys(value, ["recordKey"])
    ? { recordKey: value.recordKey }
    : { clientActionId: value.clientActionId });
}

function validListRecordsRequest(value) {
  return isPlainRecord(value)
    && hasExactKeys(value, ["nativeServerId", "fromAt", "toAt", "cursor", "pageSize"])
    && validNativeServerId(value.nativeServerId)
    && Number.isSafeInteger(value.fromAt)
    && value.fromAt >= 0
    && Number.isSafeInteger(value.toAt)
    && value.toAt > value.fromAt
    && typeof value.cursor === "string"
    && value.cursor.length <= 4096
    && Number.isSafeInteger(value.pageSize)
    && value.pageSize >= 1
    && value.pageSize <= 30;
}

function validDetailRecordsRequest(value) {
  return isPlainRecord(value)
    && hasExactKeys(value, ["nativeServerId", "locator"])
    && validNativeServerId(value.nativeServerId)
    && validRecordLocator(value.locator);
}

function validShareLinkRequest(value) {
  return isPlainRecord(value)
    && hasExactKeys(value, ["nativeServerId", "locator", "localeHint"])
    && validNativeServerId(value.nativeServerId)
    && validRecordLocator(value.locator)
    && typeof value.localeHint === "string"
    && LOCALE_HINT_PATTERN.test(value.localeHint);
}

function hasValidBase(message, direction, type, gameId) {
  return message.channel === CHANNEL
    && message.protocolVersion === PROTOCOL_VERSION
    && message.direction === direction
    && message.type === type
    && message.gameId === gameId
    && typeof message.sessionId === "string"
    && SESSION_ID_PATTERN.test(message.sessionId)
    && Number.isSafeInteger(message.sequence)
    && message.sequence >= 0;
}

function parseInitMessage(value, gameId) {
  const legacyKeys = [
    "channel",
    "protocolVersion",
    "direction",
    "type",
    "gameId",
    "sessionId",
    "sequence",
    "expectedGameVersion",
  ];
  const onlineKeys = [...legacyKeys, "runtimeMode"];
  if (
    !isPlainRecord(value)
    || (!hasExactKeys(value, legacyKeys) && !hasExactKeys(value, onlineKeys))
  ) return null;
  if (!hasValidBase(value, "host-to-game", "init", gameId) || value.sequence !== 0) return null;
  if (
    value.expectedGameVersion !== null
    && (typeof value.expectedGameVersion !== "string" || !GAME_VERSION_PATTERN.test(value.expectedGameVersion))
  ) return null;
  if (value.runtimeMode !== undefined && !RUNTIME_MODES.has(value.runtimeMode)) return null;
  return value;
}

function parseReadyMessage(value, gameId, sessionId) {
  const keys = [
    "channel",
    "protocolVersion",
    "direction",
    "type",
    "gameId",
    "sessionId",
    "sequence",
    "gameVersion",
  ];
  if (!isPlainRecord(value) || !hasExactKeys(value, keys)) return null;
  if (!hasValidBase(value, "game-to-host", "ready", gameId) || value.sequence !== 0) return null;
  if (value.sessionId !== sessionId || typeof value.gameVersion !== "string") return null;
  if (!GAME_VERSION_PATTERN.test(value.gameVersion)) return null;
  return value;
}

function parseControlMessage(value, gameId, sessionId) {
  const keys = ["channel", "protocolVersion", "direction", "type", "gameId", "sessionId", "sequence"];
  if (!isPlainRecord(value) || !hasExactKeys(value, keys)) return null;
  if (value.type !== "pause" && value.type !== "resume") return null;
  if (!hasValidBase(value, "host-to-game", value.type, gameId)) return null;
  if (value.sessionId !== sessionId || value.sequence < 1) return null;
  return value;
}

function parseNativeSpinDebit(value, gameId, sessionId) {
  const hasAvailable = Object.hasOwn(value ?? {}, "availableBetBalance");
  const keys = ["channel", "protocolVersion", "direction", "type", "gameId", "sessionId", "sequence", "clientActionId", "balance", "giftBalance"];
  if (hasAvailable) keys.push("availableBetBalance");
  if (!isPlainRecord(value) || !hasExactKeys(value, keys)) return null;
  if (!hasValidBase(value, "host-to-game", "native-spin-debit", gameId)) return null;
  if (
    value.sessionId !== sessionId
    || value.sequence < 1
    || typeof value.clientActionId !== "string"
    || !CLIENT_ACTION_ID_PATTERN.test(value.clientActionId)
    || !validStoredScore(value.balance)
    || !validStoredScore(value.giftBalance)
    || (hasAvailable && !validStoredScore(value.availableBetBalance))
  ) return null;
  return value;
}

function validStoredScore(value) {
  return typeof value === "string"
    && /^(?:0|[1-9][0-9]*)$/.test(value)
    && BigInt(value) <= MAX_STORED_SCORE;
}

function parseGameEvent(value, gameId, sessionId) {
  if (!isPlainRecord(value)) return null;
  if (value.type === "playing") {
    const keys = ["channel", "protocolVersion", "direction", "type", "gameId", "sessionId", "sequence", "playing"];
    if (!hasExactKeys(value, keys)) return null;
    if (!hasValidBase(value, "game-to-host", "playing", gameId)) return null;
    if (value.sessionId !== sessionId || value.sequence < 1 || typeof value.playing !== "boolean") return null;
    return value;
  }
  if (value.type === "exit") {
    const keys = ["channel", "protocolVersion", "direction", "type", "gameId", "sessionId", "sequence", "reason"];
    if (!hasExactKeys(value, keys)) return null;
    if (!hasValidBase(value, "game-to-host", "exit", gameId)) return null;
    if (value.sessionId !== sessionId || value.sequence < 1 || !EXIT_REASONS.has(value.reason)) return null;
    return value;
  }
  if (value.type === "error") {
    const keys = ["channel", "protocolVersion", "direction", "type", "gameId", "sessionId", "sequence", "code", "recoverable"];
    if (!hasExactKeys(value, keys)) return null;
    if (!hasValidBase(value, "game-to-host", "error", gameId)) return null;
    if (
      value.sessionId !== sessionId
      || value.sequence < 1
      || typeof value.code !== "string"
      || !ERROR_CODE_PATTERN.test(value.code)
      || typeof value.recoverable !== "boolean"
    ) return null;
    return value;
  }
  return null;
}

function parseOnlineRequest(value, gameId, sessionId) {
  if (!isPlainRecord(value)) return null;
  const commonKeys = [
    "channel",
    "protocolVersion",
    "direction",
    "type",
    "gameId",
    "sessionId",
    "sequence",
    "requestId",
  ];
  if (value.type === "scene-request") {
    if (!hasExactKeys(value, commonKeys)) return null;
  } else if (value.type === "spin-request") {
    const hasSize = Object.hasOwn(value, "expectedBetSizeIndex");
    const hasLevel = Object.hasOwn(value, "expectedBetLevelIndex");
    const hasActionType = Object.hasOwn(value, "actionType");
    const hasQuoteId = Object.hasOwn(value, "quoteId");
    if (hasSize !== hasLevel) return null;
    if (hasActionType !== hasQuoteId) return null;
    const spinKeys = [...commonKeys, "clientActionId", "betIndex"];
    if (hasSize)
      spinKeys.push("expectedBetSizeIndex", "expectedBetLevelIndex");
    if (hasActionType) spinKeys.push("actionType", "quoteId");
    if (!hasExactKeys(value, spinKeys)) return null;
    if (
      typeof value.clientActionId !== "string"
      || !CLIENT_ACTION_ID_PATTERN.test(value.clientActionId)
      || !Number.isSafeInteger(value.betIndex)
      || value.betIndex < 0
      || value.betIndex > 2_147_483_647
      || (hasActionType && (
        !SPIN_ACTION_TYPES.has(value.actionType)
        || typeof value.quoteId !== "string"
        || !QUOTE_ID_PATTERN.test(value.quoteId)
      ))
      || (hasSize && (
        !Number.isSafeInteger(value.expectedBetSizeIndex)
        || value.expectedBetSizeIndex < 0
        || value.expectedBetSizeIndex > 2_147_483_647
        || !Number.isSafeInteger(value.expectedBetLevelIndex)
        || value.expectedBetLevelIndex < 0
        || value.expectedBetLevelIndex > 2_147_483_647
      ))
    ) return null;
  } else if (value.type === "native-records-list-request") {
    if (
      !hasExactKeys(value, [...commonKeys, "nativeServerId", "fromAt", "toAt", "cursor", "pageSize"])
      || !validListRecordsRequest({
        nativeServerId: value.nativeServerId,
        fromAt: value.fromAt,
        toAt: value.toAt,
        cursor: value.cursor,
        pageSize: value.pageSize,
      })
    ) return null;
  } else if (value.type === "native-record-detail-request") {
    if (
      !hasExactKeys(value, [...commonKeys, "nativeServerId", "locator"])
      || !validDetailRecordsRequest({ nativeServerId: value.nativeServerId, locator: value.locator })
    ) return null;
  } else if (value.type === "native-record-share-link-request") {
    if (
      !hasExactKeys(value, [...commonKeys, "nativeServerId", "locator", "localeHint"])
      || !validShareLinkRequest({
        nativeServerId: value.nativeServerId,
        locator: value.locator,
        localeHint: value.localeHint,
      })
    ) return null;
  } else {
    return null;
  }
  if (!hasValidBase(value, "game-to-host", value.type, gameId)) return null;
  if (
    value.sessionId !== sessionId
    || value.sequence < 1
    || value.requestId !== `${sessionId}.${value.sequence}`
  ) return null;
  return value;
}

function parseOnlineResponse(value, gameId, sessionId) {
  const keys = [
    "channel",
    "protocolVersion",
    "direction",
    "type",
    "gameId",
    "sessionId",
    "sequence",
    "requestId",
    "operation",
    "ok",
    "payload",
    "errorCode",
    "retryable",
    "unknownResult",
  ];
  if (!isPlainRecord(value) || !hasExactKeys(value, keys)) return null;
  if (!hasValidBase(value, "host-to-game", "online-response", gameId)) return null;
  if (
    value.sessionId !== sessionId
    || value.sequence < 1
    || !ONLINE_OPERATIONS.has(value.operation)
    || typeof value.ok !== "boolean"
    || typeof value.retryable !== "boolean"
    || typeof value.unknownResult !== "boolean"
  ) return null;
  if (typeof value.requestId !== "string" || !value.requestId.startsWith(`${sessionId}.`)) return null;
  if (value.ok) {
    if (value.errorCode !== null || value.retryable || value.unknownResult) return null;
    if (!isOnlinePayload(value.payload)) return null;
  } else {
    if (value.payload !== null || typeof value.errorCode !== "string") return null;
    if (!ERROR_CODE_PATTERN.test(value.errorCode)) return null;
  }
  return value;
}

function isOnlinePayload(value) {
  const seen = new Set();
  function visit(current, depth) {
    if (depth > 32) return false;
    if (current === null || typeof current === "string" || typeof current === "boolean") return true;
    if (typeof current === "number") return Number.isFinite(current) && Number.isSafeInteger(current);
    if (typeof current !== "object" || seen.has(current)) return false;
    seen.add(current);
    const values = Array.isArray(current) ? current : Object.values(current);
    if (!Array.isArray(current)) {
      const prototype = Object.getPrototypeOf(current);
      if (prototype !== Object.prototype && prototype !== null) return false;
    }
    const valid = values.every((item) => visit(item, depth + 1));
    seen.delete(current);
    return valid;
  }
  if (!visit(value, 0)) return false;
  try {
    return new TextEncoder().encode(JSON.stringify(value)).byteLength <= MAX_ONLINE_PAYLOAD_BYTES;
  } catch {
    return false;
  }
}

function baseMessage(direction, type, gameId, sessionId, sequence) {
  return {
    channel: CHANNEL,
    protocolVersion: PROTOCOL_VERSION,
    direction,
    type,
    gameId,
    sessionId,
    sequence,
  };
}

function notify(listeners, event) {
  for (const listener of [...listeners]) listener(event);
}

function subscribe(listeners, listener) {
  if (typeof listener !== "function") throw sdkError("INVALID_ARGUMENT", "listener 必须是函数");
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function createGameHost(options) {
  if (!isPlainRecord(options)) throw sdkError("INVALID_ARGUMENT", "Host 配置不能为空");
  const gameId = requireIdentifier(options.gameId, GAME_ID_PATTERN, "gameId");
  const targetWindow = requireTargetWindow(options.targetWindow, "targetWindow");
  const targetOrigin = normalizeOrigin(options.targetOrigin);
  const expectedGameVersion = options.expectedGameVersion === undefined
    ? null
    : requireIdentifier(options.expectedGameVersion, GAME_VERSION_PATTERN, "expectedGameVersion");
  const runtimeMode = options.mode ?? "demo";
  if (!RUNTIME_MODES.has(runtimeMode)) throw sdkError("INVALID_ARGUMENT", "mode 只支持 demo 或 online");
  const getScene = options.getScene;
  const spin = options.spin;
  const listMyNativeGameRecords = options.listMyNativeGameRecords;
  const getMyNativeGameRecordDetail = options.getMyNativeGameRecordDetail;
  const createMyNativeGameRecordShareLink = options.createMyNativeGameRecordShareLink;
  const optionalOnlineHandlers = [listMyNativeGameRecords, getMyNativeGameRecordDetail, createMyNativeGameRecordShareLink];
  if (
    runtimeMode === "online"
    && (typeof getScene !== "function" || typeof spin !== "function")
  ) {
    throw sdkError("INVALID_ARGUMENT", "online Host 必须提供 getScene 与 spin handler");
  }
  if (runtimeMode === "online" && optionalOnlineHandlers.some((handler) => handler !== undefined && typeof handler !== "function")) {
    throw sdkError("INVALID_ARGUMENT", "注单 handler 必须是函数");
  }
  if (runtimeMode !== "online" && (getScene !== undefined || spin !== undefined || optionalOnlineHandlers.some((handler) => handler !== undefined))) {
    throw sdkError("INVALID_ARGUMENT", "仅 online Host 可以提供业务 handler");
  }
  const readyTimeoutMs = requireDuration(options.readyTimeoutMs, DEFAULT_READY_TIMEOUT_MS, "readyTimeoutMs");
  const retryIntervalMs = requireDuration(options.retryIntervalMs, DEFAULT_RETRY_INTERVAL_MS, "retryIntervalMs");
  if (retryIntervalMs >= readyTimeoutMs) {
    throw sdkError("INVALID_ARGUMENT", "retryIntervalMs 必须小于 readyTimeoutMs");
  }
  const runtimeWindow = requireRuntimeWindow(options.window);
  const cryptoImplementation = options.crypto ?? runtimeWindow.crypto ?? globalThis.crypto;
  const sessionId = createSessionId(cryptoImplementation);
  const playingListeners = new Set();
  let lastPlaying;
  const exitListeners = new Set();
  const errorListeners = new Set();
  let state = "idle";
  let initialization = null;
  let retryTimer = null;
  let timeoutTimer = null;
  let terminalError = null;
  let hostSequence = 0;
  let lastGameSequence = 0;

  const initMessage = Object.freeze({
    ...baseMessage("host-to-game", "init", gameId, sessionId, 0),
    expectedGameVersion,
    ...(runtimeMode === "online" ? { runtimeMode } : {}),
  });

  function clearTimers() {
    if (retryTimer !== null) clearInterval(retryTimer);
    if (timeoutTimer !== null) clearTimeout(timeoutTimer);
    retryTimer = null;
    timeoutTimer = null;
  }

  function fail(code, message, cause) {
    if (state === "failed") return terminalError;
    if (state === "destroyed") return sdkError("SDK_DESTROYED", "Host SDK 已销毁");
    terminalError = sdkError(code, message, cause);
    state = "failed";
    clearTimers();
    if (initialization !== null) settleReject(initialization, terminalError);
    return terminalError;
  }

  function post(message) {
    try {
      targetWindow.postMessage(message, targetOrigin);
      return null;
    } catch (cause) {
      return fail("MESSAGE_SEND_FAILED", "向游戏窗口发送消息失败", cause);
    }
  }

  function handleMessage(event) {
    if (state === "destroyed" || state === "failed") return;
    if (event.source !== targetWindow || event.origin !== targetOrigin) return;
    if (state === "initializing") {
      const ready = parseReadyMessage(event.data, gameId, sessionId);
      if (ready !== null) {
        if (expectedGameVersion !== null && ready.gameVersion !== expectedGameVersion) {
          fail("GAME_VERSION_MISMATCH", "游戏 ready 版本与 Host 期望不一致");
          return;
        }
        state = "ready";
        clearTimers();
        settleResolve(initialization, { gameVersion: ready.gameVersion });
        return;
      }
    }
    if (state !== "initializing" && state !== "ready") return;
    const onlineRequest = state === "ready" && runtimeMode === "online"
      ? parseOnlineRequest(event.data, gameId, sessionId)
      : null;
    if (onlineRequest !== null && onlineRequest.sequence > lastGameSequence) {
      lastGameSequence = onlineRequest.sequence;
      void handleOnlineRequest(onlineRequest);
      return;
    }
    const gameEvent = parseGameEvent(event.data, gameId, sessionId);
    if (gameEvent === null || gameEvent.sequence <= lastGameSequence) return;
    if (gameEvent.type === "playing" && state !== "ready") return;
    lastGameSequence = gameEvent.sequence;
    if (gameEvent.type === "playing") {
      if (gameEvent.playing === lastPlaying) return;
      lastPlaying = gameEvent.playing;
      notify(playingListeners, lastPlaying);
    } else if (gameEvent.type === "exit") notify(exitListeners, { reason: gameEvent.reason });
    else notify(errorListeners, { code: gameEvent.code, recoverable: gameEvent.recoverable });
  }

  async function handleOnlineRequest(request) {
    const operationByType = {
      "scene-request": "scene",
      "spin-request": "spin",
      "native-records-list-request": "native-records-list",
      "native-record-detail-request": "native-record-detail",
      "native-record-share-link-request": "native-record-share-link",
    };
    const operation = operationByType[request.type];
    try {
      const handlerByOperation = {
        scene: getScene,
        spin,
        "native-records-list": listMyNativeGameRecords,
        "native-record-detail": getMyNativeGameRecordDetail,
        "native-record-share-link": createMyNativeGameRecordShareLink,
      };
      const handler = handlerByOperation[operation];
      if (typeof handler !== "function") throw new OnlineRequestError("ONLINE_OPERATION_UNAVAILABLE", false);
      let input;
      if (operation === "spin") input = {
        clientActionId: request.clientActionId,
        betIndex: request.betIndex,
        ...(Object.hasOwn(request, "expectedBetSizeIndex")
          ? {
              expectedBetSizeIndex: request.expectedBetSizeIndex,
              expectedBetLevelIndex: request.expectedBetLevelIndex,
            }
          : {}),
        ...(Object.hasOwn(request, "actionType")
          ? { actionType: request.actionType, quoteId: request.quoteId }
          : {}),
      };
      else if (operation === "native-records-list") input = { nativeServerId: request.nativeServerId, fromAt: request.fromAt, toAt: request.toAt, cursor: request.cursor, pageSize: request.pageSize };
      else if (operation === "native-record-detail") input = { nativeServerId: request.nativeServerId, locator: normalizedRecordLocator(request.locator) };
      else if (operation === "native-record-share-link") input = { nativeServerId: request.nativeServerId, locator: normalizedRecordLocator(request.locator), localeHint: request.localeHint };
      const payload = input === undefined ? await handler() : await handler(Object.freeze(input));
      if (!isOnlinePayload(payload)) {
        throw new OnlineRequestError("INVALID_ONLINE_RESPONSE", false, operation === "spin");
      }
      sendOnlineResponse(request.requestId, operation, {
        ok: true,
        payload,
        errorCode: null,
        retryable: false,
        unknownResult: false,
      });
    } catch (cause) {
      const error = cause instanceof OnlineRequestError
        && typeof cause.code === "string"
        && ERROR_CODE_PATTERN.test(cause.code)
        && typeof cause.retryable === "boolean"
        && typeof cause.unknownResult === "boolean"
        ? cause
        : new OnlineRequestError("ONLINE_HANDLER_FAILED", true, operation === "spin");
      sendOnlineResponse(request.requestId, operation, {
        ok: false,
        payload: null,
        errorCode: error.code,
        retryable: error.retryable,
        unknownResult: error.unknownResult,
      });
    }
  }

  function sendOnlineResponse(requestId, operation, fields) {
    if (state !== "ready") return;
    hostSequence += 1;
    post(Object.freeze({
      ...baseMessage("host-to-game", "online-response", gameId, sessionId, hostSequence),
      requestId,
      operation,
      ...fields,
    }));
  }

  runtimeWindow.addEventListener("message", handleMessage);

  function initialize() {
    if (state === "destroyed") return Promise.reject(sdkError("SDK_DESTROYED", "Host SDK 已销毁"));
    if (state === "failed") return Promise.reject(terminalError);
    if (initialization !== null) return initialization.promise;
    initialization = createDeferred();
    state = "initializing";
    post(initMessage);
    if (state === "failed") return initialization.promise;
    retryTimer = setInterval(() => post(initMessage), retryIntervalMs);
    timeoutTimer = setTimeout(() => {
      fail("READY_TIMEOUT", "等待游戏 ready 超时");
    }, readyTimeoutMs);
    return initialization.promise;
  }

  function sendControl(type) {
    if (state === "destroyed") throw sdkError("SDK_DESTROYED", "Host SDK 已销毁");
    if (state !== "ready") throw sdkError("HOST_NOT_READY", "Host 尚未完成游戏初始化");
    hostSequence += 1;
    const sendError = post(Object.freeze(baseMessage("host-to-game", type, gameId, sessionId, hostSequence)));
    if (sendError !== null) throw sendError;
  }

  function nativeSpinDebit(event) {
    if (!isPlainRecord(event)) throw sdkError("INVALID_ARGUMENT", "扣款确认不能为空");
    const hasAvailable = Object.hasOwn(event, "availableBetBalance");
    if (
      typeof event.clientActionId !== "string"
      || !CLIENT_ACTION_ID_PATTERN.test(event.clientActionId)
      || !validStoredScore(event.balance)
      || !validStoredScore(event.giftBalance)
      || (hasAvailable && !validStoredScore(event.availableBetBalance))
    ) throw sdkError("INVALID_ARGUMENT", "扣款确认格式无效");
    if (state === "destroyed") throw sdkError("SDK_DESTROYED", "Host SDK 已销毁");
    if (state !== "ready") throw sdkError("HOST_NOT_READY", "Host 尚未完成游戏初始化");
    hostSequence += 1;
    const sendError = post(Object.freeze({
      ...baseMessage("host-to-game", "native-spin-debit", gameId, sessionId, hostSequence),
      clientActionId: event.clientActionId,
      balance: event.balance,
      giftBalance: event.giftBalance,
      ...(hasAvailable ? { availableBetBalance: event.availableBetBalance } : {}),
    }));
    if (sendError !== null) throw sendError;
  }

  function destroy() {
    if (state === "destroyed") return;
    const wasPending = state === "initializing";
    state = "destroyed";
    clearTimers();
    runtimeWindow.removeEventListener("message", handleMessage);
    if (wasPending && initialization !== null) {
      settleReject(initialization, sdkError("SDK_DESTROYED", "Host SDK 在初始化完成前被销毁"));
    }
    playingListeners.clear();
    exitListeners.clear();
    errorListeners.clear();
  }

  return {
    get state() { return state; },
    get sessionId() { return sessionId; },
    initialize,
    pause() { sendControl("pause"); },
    resume() { sendControl("resume"); },
    nativeSpinDebit,
    onPlayingChanged(listener) { return subscribe(playingListeners, listener); },
    onExit(listener) { return subscribe(exitListeners, listener); },
    onError(listener) { return subscribe(errorListeners, listener); },
    destroy,
  };
}

export function createGameClient(options) {
  if (!isPlainRecord(options)) throw sdkError("INVALID_ARGUMENT", "Game 配置不能为空");
  const gameId = requireIdentifier(options.gameId, GAME_ID_PATTERN, "gameId");
  const gameVersion = requireIdentifier(options.gameVersion, GAME_VERSION_PATTERN, "gameVersion");
  const runtimeWindow = requireRuntimeWindow(options.window);
  const standalone = runtimeWindow.parent === runtimeWindow;
  const parentWindow = requireTargetWindow(options.parentWindow ?? runtimeWindow.parent, "parentWindow");
  const allowedParentOrigin = standalone
    ? null
    : normalizeOrigin(options.allowedParentOrigin, "PARENT_ORIGIN_REQUIRED");
  const initializationTimeoutMs = requireDuration(
    options.initializationTimeoutMs,
    DEFAULT_INITIALIZATION_TIMEOUT_MS,
    "initializationTimeoutMs",
  );
  const requiredMode = options.requiredMode ?? null;
  if (requiredMode !== null && !RUNTIME_MODES.has(requiredMode)) {
    throw sdkError("INVALID_ARGUMENT", "requiredMode 只支持 demo 或 online");
  }
  const requestTimeoutMs = requireDuration(
    options.requestTimeoutMs,
    DEFAULT_READY_TIMEOUT_MS,
    "requestTimeoutMs",
  );
  const pauseListeners = new Set();
  const resumeListeners = new Set();
  const nativeSpinDebitListeners = new Set();
  const initialization = createDeferred();
  let state = standalone ? "standalone" : "awaiting-init";
  let sessionId = null;
  let expectedGameVersion = null;
  let runtimeMode = standalone ? "demo" : null;
  let readyPromise = null;
  let readySignaled = false;
  let initializationTimer = null;
  let terminalError = null;
  let playing; // Unknown until the game explicitly reports its first state.
  let reportedPlaying;
  let gameSequence = 0;
  let lastHostSequence = 0;
  const pendingRequests = new Map();

  if (standalone) {
    settleResolve(initialization, { mode: "standalone" });
  } else {
    initializationTimer = setTimeout(() => {
      if (state !== "awaiting-init") return;
      fail(sdkError("INITIALIZATION_TIMEOUT", "等待 Host init 超时"));
    }, initializationTimeoutMs);
  }

  function clearInitializationTimer() {
    if (initializationTimer !== null) clearTimeout(initializationTimer);
    initializationTimer = null;
  }

  function fail(error) {
    if (state === "failed") return terminalError;
    if (state === "destroyed") return sdkError("SDK_DESTROYED", "Game SDK 已销毁");
    terminalError = error;
    state = "failed";
    clearInitializationTimer();
    settleReject(initialization, terminalError);
    return terminalError;
  }

  function post(message) {
    try {
      parentWindow.postMessage(message, allowedParentOrigin);
    } catch (cause) {
      throw sdkError("MESSAGE_SEND_FAILED", "向 Host 窗口发送消息失败", cause);
    }
  }

  function sendReady() {
    if (standalone) return;
    post(Object.freeze({
      ...baseMessage("game-to-host", "ready", gameId, sessionId, 0),
      gameVersion,
    }));
  }

  function handleMessage(event) {
    if (standalone || state === "destroyed" || state === "failed") return;
    if (event.source !== parentWindow || event.origin !== allowedParentOrigin) return;
    const init = parseInitMessage(event.data, gameId);
    if (init !== null) {
      if (sessionId !== null && init.sessionId !== sessionId) return;
      if (init.expectedGameVersion !== null && init.expectedGameVersion !== gameVersion) {
        fail(sdkError("GAME_VERSION_MISMATCH", "Game 版本与 Host init 期望不一致"));
        return;
      }
      const initRuntimeMode = init.runtimeMode ?? "demo";
      if (requiredMode !== null && initRuntimeMode !== requiredMode) {
        fail(sdkError("RUNTIME_MODE_MISMATCH", "Game 所需运行模式与 Host 不一致"));
        return;
      }
      if (sessionId === null) {
        sessionId = init.sessionId;
        expectedGameVersion = init.expectedGameVersion;
        runtimeMode = initRuntimeMode;
        state = "initialized";
        clearInitializationTimer();
        settleResolve(initialization, {
          mode: "embedded",
          sessionId,
          expectedGameVersion,
          ...(runtimeMode === "online" ? { runtimeMode } : {}),
        });
      }
      if (readySignaled) {
        try {
          sendReady();
          // The first ready may have been lost. Re-send the latest explicit state with the retry.
          if (state === "ready" || state === "paused") sendPlaying();
        } catch {
          // ready() owns the first-send result; a later retry never broadens trust.
        }
      }
      return;
    }
    if (sessionId === null || (state !== "ready" && state !== "paused")) return;
    const onlineResponse = runtimeMode === "online"
      ? parseOnlineResponse(event.data, gameId, sessionId)
      : null;
    if (onlineResponse !== null && onlineResponse.sequence > lastHostSequence) {
      lastHostSequence = onlineResponse.sequence;
      settleOnlineResponse(onlineResponse);
      return;
    }
    const debit = runtimeMode === "online"
      ? parseNativeSpinDebit(event.data, gameId, sessionId)
      : null;
    if (debit !== null && debit.sequence > lastHostSequence) {
      lastHostSequence = debit.sequence;
      notify(nativeSpinDebitListeners, Object.freeze({
        clientActionId: debit.clientActionId,
        balance: debit.balance,
        giftBalance: debit.giftBalance,
        ...(Object.hasOwn(debit, "availableBetBalance")
          ? { availableBetBalance: debit.availableBetBalance }
          : {}),
      }));
      return;
    }
    const control = parseControlMessage(event.data, gameId, sessionId);
    if (control === null || control.sequence <= lastHostSequence) return;
    lastHostSequence = control.sequence;
    if (control.type === "pause") {
      if (state === "ready") {
        state = "paused";
        notify(pauseListeners, undefined);
      }
    } else if (state === "paused") {
      state = "ready";
      notify(resumeListeners, undefined);
    }
  }

  function settleOnlineResponse(response) {
    const pending = pendingRequests.get(response.requestId);
    if (pending === undefined || pending.operation !== response.operation) return;
    pendingRequests.delete(response.requestId);
    clearTimeout(pending.timer);
    if (response.ok) pending.resolve(response.payload);
    else pending.reject(new OnlineRequestError(
      response.errorCode,
      response.retryable,
      response.unknownResult,
    ));
  }

  runtimeWindow.addEventListener("message", handleMessage);

  function waitForInitialization() {
    if (state === "destroyed") return Promise.reject(sdkError("SDK_DESTROYED", "Game SDK 已销毁"));
    if (state === "failed") return Promise.reject(terminalError);
    return initialization.promise;
  }

  function ready() {
    if (state === "destroyed") return Promise.reject(sdkError("SDK_DESTROYED", "Game SDK 已销毁"));
    if (state === "failed") return Promise.reject(terminalError);
    if (readyPromise !== null) return readyPromise;
    readySignaled = true;
    readyPromise = waitForInitialization().then(() => {
      if (state === "destroyed") throw sdkError("SDK_DESTROYED", "Game SDK 已销毁");
      if (state === "failed") throw terminalError;
      if (standalone) {
        state = "ready";
        return;
      }
      sendReady();
      state = "ready";
      sendPlaying();
    }).catch((error) => {
      if (state === "destroyed") throw error;
      throw fail(error);
    });
    readyPromise.catch(() => undefined);
    return readyPromise;
  }

  function sendGameEvent(type, fields) {
    if (state === "destroyed") throw sdkError("SDK_DESTROYED", "Game SDK 已销毁");
    if (state === "failed") throw terminalError;
    if (standalone) return;
    if (sessionId === null || (state !== "initialized" && state !== "ready" && state !== "paused")) {
      throw sdkError("GAME_NOT_INITIALIZED", "Game 尚未收到有效 Host init");
    }
    if (type === "exit" && state !== "ready" && state !== "paused") {
      throw sdkError("GAME_NOT_READY", "Game 尚未 ready");
    }
    gameSequence += 1;
    post(Object.freeze({
      ...baseMessage("game-to-host", type, gameId, sessionId, gameSequence),
      ...fields,
    }));
  }

  function sendPlaying() {
    if (playing === undefined) return;
    try {
      sendGameEvent("playing", { playing });
      reportedPlaying = playing;
    } catch (error) {
      // A failed status notification must not fail ready() or interrupt a round.
      if (error.code !== "MESSAGE_SEND_FAILED") throw error;
    }
  }

  function setPlaying(active) {
    if (typeof active !== "boolean") throw sdkError("INVALID_ARGUMENT", "playing 必须是 boolean");
    if (standalone || state === "destroyed" || state === "failed") return;
    playing = active;
    if ((state === "ready" || state === "paused") && reportedPlaying !== active) sendPlaying();
  }

  function requestExit(reason = "user") {
    if (!EXIT_REASONS.has(reason)) throw sdkError("INVALID_ARGUMENT", "exit reason 不受协议支持");
    sendGameEvent("exit", { reason });
  }

  function reportError(error) {
    if (!isPlainRecord(error)) throw sdkError("INVALID_ARGUMENT", "error 配置不能为空");
    const code = requireIdentifier(error.code, ERROR_CODE_PATTERN, "error.code");
    if (typeof error.recoverable !== "boolean") {
      throw sdkError("INVALID_ARGUMENT", "error.recoverable 必须是 boolean");
    }
    sendGameEvent("error", { code, recoverable: error.recoverable });
  }

  function requestOnline(operation, fields = {}) {
    if (state === "destroyed") return Promise.reject(sdkError("SDK_DESTROYED", "Game SDK 已销毁"));
    if (state === "failed") return Promise.reject(terminalError);
    if (runtimeMode !== "online") {
      return Promise.reject(sdkError("ONLINE_MODE_REQUIRED", "当前不是正式在线模式"));
    }
    if (state !== "ready") {
      return Promise.reject(sdkError("GAME_NOT_READY", "Game 尚未 ready 或当前已暂停"));
    }
    gameSequence += 1;
    const requestId = `${sessionId}.${gameSequence}`;
    const deferred = createDeferred();
    const timer = setTimeout(() => {
      if (!pendingRequests.delete(requestId)) return;
      deferred.reject(new OnlineRequestError(
        "ONLINE_REQUEST_TIMEOUT",
        true,
        operation === "spin",
        "在线请求结果未知",
      ));
    }, requestTimeoutMs);
    pendingRequests.set(requestId, { ...deferred, timer, operation });
    try {
      post(Object.freeze({
        ...baseMessage("game-to-host", `${operation}-request`, gameId, sessionId, gameSequence),
        requestId,
        ...fields,
      }));
    } catch (error) {
      pendingRequests.delete(requestId);
      clearTimeout(timer);
      deferred.reject(error);
    }
    return deferred.promise;
  }

  function getScene() {
    return requestOnline("scene");
  }

  function spin(request) {
    if (!isPlainRecord(request)) return Promise.reject(sdkError("INVALID_ARGUMENT", "Spin 请求不能为空"));
    let clientActionId;
    try {
      clientActionId = requireIdentifier(
        request.clientActionId,
        CLIENT_ACTION_ID_PATTERN,
        "clientActionId",
      );
    } catch (error) {
      return Promise.reject(error);
    }
    if (!Number.isSafeInteger(request.betIndex) || request.betIndex < 0 || request.betIndex > 2_147_483_647) {
      return Promise.reject(sdkError("INVALID_ARGUMENT", "betIndex 必须是非负 int32"));
    }
    const hasSize = request.expectedBetSizeIndex !== undefined;
    const hasLevel = request.expectedBetLevelIndex !== undefined;
    const hasActionType = request.actionType !== undefined;
    const hasQuoteId = request.quoteId !== undefined;
    if (hasSize !== hasLevel) {
      return Promise.reject(sdkError("INVALID_ARGUMENT", "投注大小与倍数索引必须同时提供"));
    }
    if (hasActionType !== hasQuoteId) {
      return Promise.reject(sdkError("INVALID_ARGUMENT", "动作类型与报价标识必须同时提供"));
    }
    if (
      hasActionType
      && (
        !SPIN_ACTION_TYPES.has(request.actionType)
        || typeof request.quoteId !== "string"
        || !QUOTE_ID_PATTERN.test(request.quoteId)
      )
    ) {
      return Promise.reject(sdkError("INVALID_ARGUMENT", "动作类型或报价标识无效"));
    }
    if (
      hasSize
      && (
        !Number.isSafeInteger(request.expectedBetSizeIndex)
        || request.expectedBetSizeIndex < 0
        || request.expectedBetSizeIndex > 2_147_483_647
        || !Number.isSafeInteger(request.expectedBetLevelIndex)
        || request.expectedBetLevelIndex < 0
        || request.expectedBetLevelIndex > 2_147_483_647
      )
    ) {
      return Promise.reject(sdkError("INVALID_ARGUMENT", "投注大小与倍数索引必须是非负 int32"));
    }
    return requestOnline("spin", {
      clientActionId,
      betIndex: request.betIndex,
      ...(hasSize
        ? {
            expectedBetSizeIndex: request.expectedBetSizeIndex,
            expectedBetLevelIndex: request.expectedBetLevelIndex,
          }
        : {}),
      ...(hasActionType
        ? { actionType: request.actionType, quoteId: request.quoteId }
        : {}),
    });
  }

  function listMyNativeGameRecords(request) {
    if (!validListRecordsRequest(request)) return Promise.reject(sdkError("INVALID_ARGUMENT", "本人注单列表请求格式无效"));
    return requestOnline("native-records-list", {
      nativeServerId: request.nativeServerId,
      fromAt: request.fromAt,
      toAt: request.toAt,
      cursor: request.cursor,
      pageSize: request.pageSize,
    });
  }

  function getMyNativeGameRecordDetail(request) {
    if (!validDetailRecordsRequest(request)) return Promise.reject(sdkError("INVALID_ARGUMENT", "本人注单详情请求格式无效"));
    return requestOnline("native-record-detail", {
      nativeServerId: request.nativeServerId,
      locator: normalizedRecordLocator(request.locator),
    });
  }

  function createMyNativeGameRecordShareLink(request) {
    if (!validShareLinkRequest(request)) return Promise.reject(sdkError("INVALID_ARGUMENT", "本人注单链接请求格式无效"));
    return requestOnline("native-record-share-link", {
      nativeServerId: request.nativeServerId,
      locator: normalizedRecordLocator(request.locator),
      localeHint: request.localeHint,
    });
  }

  function destroy() {
    if (state === "destroyed") return;
    const wasPending = !initialization.settled;
    state = "destroyed";
    clearInitializationTimer();
    runtimeWindow.removeEventListener("message", handleMessage);
    if (wasPending) settleReject(initialization, sdkError("SDK_DESTROYED", "Game SDK 在初始化完成前被销毁"));
    for (const pending of pendingRequests.values()) {
      clearTimeout(pending.timer);
      pending.reject(new OnlineRequestError("SDK_DESTROYED", true, pending.operation === "spin"));
    }
    pendingRequests.clear();
    pauseListeners.clear();
    resumeListeners.clear();
    nativeSpinDebitListeners.clear();
  }

  return {
    get state() { return state; },
    get sessionId() { return sessionId; },
    waitForInitialization,
    ready,
    setPlaying,
    onPause(listener) { return subscribe(pauseListeners, listener); },
    onResume(listener) { return subscribe(resumeListeners, listener); },
    onNativeSpinDebit(listener) { return subscribe(nativeSpinDebitListeners, listener); },
    requestExit,
    reportError,
    getScene,
    spin,
    listMyNativeGameRecords,
    getMyNativeGameRecordDetail,
    createMyNativeGameRecordShareLink,
    destroy,
  };
}

export class NativeHistoryError extends Error {
  constructor(code, retryable, unknownResult, message = code, cause) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "NativeHistoryError";
    this.code = code;
    this.retryable = retryable;
    this.unknownResult = unknownResult;
  }
}

function nativeHistoryFailure(reason) {
  if (reason instanceof NativeHistoryError) throw reason;
  if (reason instanceof OnlineRequestError)
    throw new NativeHistoryError(
      reason.code,
      reason.retryable,
      reason.unknownResult,
      reason.message,
      reason,
    );
  throw new NativeHistoryError(
    "CONNECTION_UNAVAILABLE",
    true,
    true,
    "history result unknown",
    reason,
  );
}

function nativeHistoryResponse(value) {
  if (!isPlainRecord(value) || !Number.isSafeInteger(value.code))
    throw new NativeHistoryError("INVALID_RECORD_RESPONSE", false, false);
  if (value.code !== 0)
    throw new NativeHistoryError(
      `RECORD_REQUEST_${value.code}`,
      [800001, 800003, 800005, 800007].includes(value.code),
      false,
    );
  return value;
}

function nativeHistoryInteger(value, signed, name) {
  const pattern = signed ? /^-?(?:0|[1-9]\d*)$/ : /^(?:0|[1-9]\d*)$/;
  if (typeof value !== "string" || !pattern.test(value))
    throw new NativeHistoryError("INVALID_RECORD_RESPONSE", false, false, name);
  return value;
}

function nativeHistorySecond(value, name) {
  const parsed = Number(nativeHistoryInteger(value, false, name));
  if (!Number.isSafeInteger(parsed) || parsed <= 0)
    throw new NativeHistoryError("INVALID_RECORD_RESPONSE", false, false, name);
  return parsed;
}

export class NativeHistoryService {
  constructor(client, options) {
    if (
      typeof client?.listMyNativeGameRecords !== "function"
      || typeof client?.createMyNativeGameRecordShareLink !== "function"
      || !isPlainRecord(options)
      || !validNativeServerId(options.nativeServerId)
    ) throw sdkError("INVALID_ARGUMENT", "历史服务配置无效");
    const viewerOrigin = normalizeOrigin(
      options.viewerOrigin ?? "https://verify.dxgaming.dev",
      "INVALID_ARGUMENT",
    );
    if (!viewerOrigin.startsWith("https://"))
      throw sdkError("INVALID_ARGUMENT", "验单页必须使用 HTTPS origin");
    this.client = client;
    this.nativeServerId = options.nativeServerId;
    this.viewerOrigin = viewerOrigin;
  }

  async listPage(fromAt, toAt, cursor = "") {
    if (
      !Number.isSafeInteger(fromAt)
      || fromAt < 0
      || !Number.isSafeInteger(toAt)
      || toAt <= fromAt
      || typeof cursor !== "string"
      || cursor.length > 4096
    ) throw new NativeHistoryError("INVALID_ARGUMENT", false, false);
    try {
      const raw = nativeHistoryResponse(
        await this.client.listMyNativeGameRecords({
          nativeServerId: this.nativeServerId,
          fromAt,
          toAt,
          cursor,
          pageSize: 30,
        }),
      );
      if (
        !Array.isArray(raw.records)
        || typeof raw.nextCursor !== "string"
        || raw.nextCursor.length > 4096
        || (raw.nextCursor !== "" && raw.nextCursor === cursor)
      ) throw new NativeHistoryError("INVALID_RECORD_RESPONSE", false, false);
      const records = raw.records.map((item) => {
        if (
          !isPlainRecord(item)
          || item.source !== 2
          || item.status !== 2
          || item.nativeServerId !== String(this.nativeServerId)
          || typeof item.recordKey !== "string"
          || !RECORD_KEY_PATTERN.test(item.recordKey)
          || typeof item.gameName !== "string"
          || item.gameName.length === 0
        ) throw new NativeHistoryError("INVALID_RECORD_RESPONSE", false, false);
        const occurredAt = nativeHistorySecond(item.logTime, "logTime");
        const settledAt = nativeHistorySecond(item.settledAt, "settledAt");
        if (settledAt < occurredAt)
          throw new NativeHistoryError("INVALID_RECORD_RESPONSE", false, false);
        return Object.freeze({
          recordKey: item.recordKey,
          gameName: item.gameName,
          betScore: nativeHistoryInteger(item.betScore, false, "betScore"),
          winScore: nativeHistoryInteger(item.winScore, false, "winScore"),
          netWinScore: nativeHistoryInteger(item.netWinScore, true, "netWinScore"),
          occurredAt,
          settledAt,
        });
      });
      return Object.freeze({ records, nextCursor: raw.nextCursor });
    } catch (reason) {
      nativeHistoryFailure(reason);
    }
  }

  async list(fromAt, toAt) {
    const records = [];
    const keys = new Set();
    const cursors = new Set([""]);
    let cursor = "";
    do {
      const page = await this.listPage(fromAt, toAt, cursor);
      for (const record of page.records) {
        if (keys.has(record.recordKey)) continue;
        keys.add(record.recordKey);
        records.push(record);
      }
      cursor = page.nextCursor;
      if (cursor && cursors.has(cursor))
        throw new NativeHistoryError("INVALID_RECORD_RESPONSE", false, false);
      cursors.add(cursor);
    } while (cursor);
    return records;
  }

  async share(recordKey, localeHint) {
    if (
      typeof recordKey !== "string"
      || !RECORD_KEY_PATTERN.test(recordKey)
      || typeof localeHint !== "string"
      || !LOCALE_HINT_PATTERN.test(localeHint)
    ) throw new NativeHistoryError("INVALID_ARGUMENT", false, false);
    try {
      const raw = nativeHistoryResponse(
        await this.client.createMyNativeGameRecordShareLink({
          nativeServerId: this.nativeServerId,
          locator: { recordKey },
          localeHint,
        }),
      );
      if (typeof raw.shareUrl !== "string" || typeof raw.expiresAt !== "string")
        throw new NativeHistoryError("INVALID_RECORD_RESPONSE", false, false);
      const url = new URL(raw.shareUrl);
      if (
        url.origin !== this.viewerOrigin
        || url.protocol !== "https:"
        || url.username
        || url.password
        || url.search
        || !/^#token=[^&]+(?:&lang=[A-Za-z-]+)?$/.test(url.hash)
      ) throw new NativeHistoryError("INVALID_RECORD_RESPONSE", false, false);
      return Object.freeze({
        shareUrl: url.href,
        expiresAt: nativeHistorySecond(raw.expiresAt, "expiresAt"),
      });
    } catch (reason) {
      nativeHistoryFailure(reason);
    }
  }
}

export class LatestRequestGate {
  #generation = 0;
  begin() {
    const current = ++this.#generation;
    return () => current === this.#generation;
  }
  invalidate() {
    this.#generation += 1;
  }
}

export function createNativeSlotActionController(options) {
  if (!isPlainRecord(options) || typeof options.client?.spin !== "function")
    throw sdkError("INVALID_ARGUMENT", "必须提供在线 Game Client");
  const storage = options.storage;
  if (
    !storage
    || typeof storage.getItem !== "function"
    || typeof storage.setItem !== "function"
    || typeof storage.removeItem !== "function"
  ) throw sdkError("INVALID_ARGUMENT", "必须提供动作持久化存储");
  const storageKey = requireIdentifier(options.storageKey, /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/, "storageKey");
  if (typeof options.createActionId !== "function")
    throw sdkError("INVALID_ARGUMENT", "必须提供动作 ID 工厂");
  if (options.isFinalResponse !== undefined && typeof options.isFinalResponse !== "function")
    throw sdkError("INVALID_ARGUMENT", "isFinalResponse 必须是函数");
  const isFinalResponse = options.isFinalResponse ?? (() => true);
  let quotes = [];
  let pending = readPending();
  let flight = null;

  function validPending(value) {
    if (!isPlainRecord(value)) return false;
    const hasSize = Object.hasOwn(value, "expectedBetSizeIndex");
    const hasLevel = Object.hasOwn(value, "expectedBetLevelIndex");
    return hasSize === hasLevel
      && typeof value.clientActionId === "string"
      && CLIENT_ACTION_ID_PATTERN.test(value.clientActionId)
      && Number.isSafeInteger(value.betIndex)
      && value.betIndex >= 0
      && value.betIndex <= 2_147_483_647
      && SPIN_ACTION_TYPES.has(value.actionType)
      && typeof value.quoteId === "string"
      && QUOTE_ID_PATTERN.test(value.quoteId)
      && (!hasSize || (
        Number.isSafeInteger(value.expectedBetSizeIndex)
        && value.expectedBetSizeIndex >= 0
        && value.expectedBetSizeIndex <= 2_147_483_647
        && Number.isSafeInteger(value.expectedBetLevelIndex)
        && value.expectedBetLevelIndex >= 0
        && value.expectedBetLevelIndex <= 2_147_483_647
      ));
  }

  function readPending() {
    let raw;
    try {
      raw = storage.getItem(storageKey);
    } catch (cause) {
      throw new OnlineRequestError("ACTION_PERSISTENCE_FAILED", false, false, "无法读取待确认动作", cause);
    }
    if (raw === null) return null;
    try {
      // A browser session never resumes a paid action. The old mirror is only a
      // crash marker and must be retired before the player can start a new round.
      storage.removeItem(storageKey);
      return null;
    } catch (cause) {
      throw new OnlineRequestError("ACTION_PERSISTENCE_FAILED", false, true, "无法淘汰过期动作", cause);
    }
  }

  function writePending(value, afterSend = false) {
    if (value === null) pending = null;
    try {
      if (value === null) storage.removeItem(storageKey);
      else storage.setItem(storageKey, JSON.stringify(value));
      if (value !== null) pending = Object.freeze({ ...value });
    } catch (cause) {
      throw new OnlineRequestError(
        "ACTION_PERSISTENCE_FAILED",
        false,
        afterSend,
        afterSend ? "结算已返回但动作状态无法安全落盘" : "动作未能在发送前落盘",
        cause,
      );
    }
  }

  function exactAction(left, right) {
    return left.clientActionId === right.clientActionId
      && left.betIndex === right.betIndex
      && left.actionType === right.actionType
      && left.quoteId === right.quoteId
      && left.expectedBetSizeIndex === right.expectedBetSizeIndex
      && left.expectedBetLevelIndex === right.expectedBetLevelIndex;
  }

  function send(action) {
    if (flight) {
      if (exactAction(flight.action, action)) return flight.promise;
      return Promise.reject(new OnlineRequestError("ACTION_PENDING", false, true));
    }
    const promise = options.client.spin(action).then(
      (result) => {
        let final;
        try {
          final = isFinalResponse(result);
        } catch (cause) {
          writePending(null, true);
          throw new OnlineRequestError(
            "INVALID_SPIN_RESPONSE",
            true,
            true,
            "无法确认动作是否已终态",
            cause,
          );
        }
        if (!final) {
          writePending(null, true);
          throw new OnlineRequestError(
            "SPIN_RESULT_UNKNOWN",
            true,
            true,
            "动作尚未返回可回放终态",
          );
        }
        writePending(null, true);
        return result;
      },
      (reason) => {
        // Unknown is terminal for this browser round as well. A later response
        // is ignored by requestId, and only a fresh user Spin may create an ID.
        writePending(null, true);
        if (reason instanceof OnlineRequestError) {
          throw reason;
        }
        throw new OnlineRequestError(
          "SPIN_RESULT_UNKNOWN",
          true,
          true,
          "Spin 传输结果未知",
          reason,
        );
      },
    );
    flight = { action, promise };
    void promise.then(
      () => { if (flight?.promise === promise) flight = null; },
      () => { if (flight?.promise === promise) flight = null; },
    );
    return promise;
  }

  return Object.freeze({
    get pending() { return pending; },
    setQuotes(next) {
      if (!Array.isArray(next)) throw sdkError("INVALID_ARGUMENT", "quotes 必须是数组");
      const seen = new Set();
      quotes = next.map((quote) => {
        if (
          !isPlainRecord(quote)
          || !SPIN_ACTION_TYPES.has(quote.actionType)
          || typeof quote.quoteId !== "string"
          || !QUOTE_ID_PATTERN.test(quote.quoteId)
          || !Number.isSafeInteger(quote.betIndex)
          || quote.betIndex < 0
          || typeof quote.basisBetScore !== "string"
          || !/^[1-9][0-9]*$/.test(quote.basisBetScore)
          || typeof quote.costScore !== "string"
          || !/^[1-9][0-9]*$/.test(quote.costScore)
          || !Number.isSafeInteger(quote.costMultiplier)
          || quote.costMultiplier < 1
          || typeof quote.resourceVersion !== "string"
          || quote.resourceVersion.length === 0
        ) throw sdkError("INVALID_ARGUMENT", "权威动作报价无效");
        const key = `${quote.betIndex}:${quote.actionType}`;
        if (seen.has(key)) throw sdkError("INVALID_ARGUMENT", "权威动作报价重复");
        seen.add(key);
        return Object.freeze({ ...quote });
      });
    },
    spin(request) {
      if (!isPlainRecord(request) || !SPIN_ACTION_TYPES.has(request.actionType))
        return Promise.reject(sdkError("INVALID_ARGUMENT", "Spin 动作无效"));
      if (pending) {
        if (
          !flight
          || pending.betIndex !== request.betIndex
          || pending.actionType !== request.actionType
          || pending.expectedBetSizeIndex !== request.expectedBetSizeIndex
          || pending.expectedBetLevelIndex !== request.expectedBetLevelIndex
        ) return Promise.reject(new OnlineRequestError("ACTION_PENDING", false, true));
        return send({ ...pending });
      }
      const quote = quotes.find(
        (item) => item.betIndex === request.betIndex && item.actionType === request.actionType,
      );
      if (!quote) return Promise.reject(new OnlineRequestError("QUOTE_UNAVAILABLE", false, false));
      let clientActionId;
      try {
        clientActionId = requireIdentifier(options.createActionId(), CLIENT_ACTION_ID_PATTERN, "clientActionId");
      } catch (reason) {
        return Promise.reject(reason);
      }
      const action = {
        clientActionId,
        betIndex: request.betIndex,
        actionType: request.actionType,
        quoteId: quote.quoteId,
        ...(request.expectedBetSizeIndex === undefined ? {} : {
          expectedBetSizeIndex: request.expectedBetSizeIndex,
          expectedBetLevelIndex: request.expectedBetLevelIndex,
        }),
      };
      if (!validPending(action)) return Promise.reject(sdkError("INVALID_ARGUMENT", "Spin 事实无效"));
      try {
        writePending(action, false);
      } catch (reason) {
        return Promise.reject(reason);
      }
      return send(action);
    },
    retry() {
      return Promise.reject(new OnlineRequestError("NO_PENDING_ACTION", false, false));
    },
  });
}
