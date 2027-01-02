# 浏览器生命周期协议 v1

## 范围

`@dongxgames-subgames/game-client-sdk` 的生命周期协议只负责大厅与子游戏窗口之间的浏览器生命周期。它不负责登录、玩家身份、钱包、下注、结算、游戏规则或原生桥接，也不会持久化任何会话或业务数据。

SDK 是协议源码的唯一编辑真相。子游戏可以固定完整 Git SHA 后复制以下只读最小包：

- `package.json`
- `src/index.js`
- `src/index.d.ts`
- `docs/browser-lifecycle-v1.md`

该包是纯 ES module，零运行时依赖，不需要编译 SDK 源码。

## 消息信封

所有消息都使用以下固定基础字段：

| 字段 | 含义 |
| --- | --- |
| `channel` | 固定为 `@dongxgames/subgame-lifecycle` |
| `protocolVersion` | 固定为数字 `1` |
| `direction` | `host-to-game` 或 `game-to-host` |
| `type` | `init`、`ready`、`playing`、`pause`、`resume`、`exit`、`error` |
| `gameId` | Host 与 Game 预先约定的非身份游戏标识 |
| `sessionId` | Host 用浏览器 `crypto` 生成的会话标识 |
| `sequence` | `init`/`ready` 为 `0`；其余事件从 `1` 单调递增 |

消息只接受各类型列出的精确字段。未知字段也会导致该消息被忽略，避免把生命周期通道扩成任意业务或敏感数据通道。

| 类型 | 方向 | 附加字段 |
| --- | --- | --- |
| `init` | Host → Game | `expectedGameVersion: string \| null` |
| `ready` | Game → Host | `gameVersion: string` |
| `playing` | Game → Host | `playing: boolean`，仅在 ready 后发送 |
| `pause` | Host → Game | 无 |
| `resume` | Host → Game | 无 |
| `exit` | Game → Host | `reason: user \| completed \| navigation \| fatal-error` |
| `error` | Game → Host | `code` 为最多 64 位大写机器码；`recoverable: boolean` |

错误消息没有自由文本和 metadata。调用方不得把钱包、凭据、token、玩家标识、昵称、设备标识、结算数据或其他业务内容编码进 `gameId`、`gameVersion`、`code` 等字段。

## 初始化和 ready 的实际含义

Host 在 `initialize()` 时创建单一 session，立即发送 `init`，并以同一 session 有界重发，直到收到合法 `ready` 或超时。默认超时为 30 秒、重试间隔为 250 毫秒；大资源游戏可显式增大 `readyTimeoutMs`，上限 10 分钟。重复调用 `initialize()` 返回同一个 Promise，不创建新 session 或重挂载游戏。

Game 创建 SDK 后即监听 `init`。`waitForInitialization()` 只表示它收到并校验了 Host 的 `init`，不表示资源或 UI 已可操作。游戏完成资源加载、规则初始化和首屏交互准备后调用 `ready()`；该调用等待 init 后才发送 `ready`。Host 与 Game 分别在 init 和 ready 侧核对 `gameVersion`。

如果 init 或 ready 丢失，Host 会重发原 init；已 ready 的 Game 会重发原 ready。重复 init 不会改变 Game 的 ready/paused 状态。两个等待都有明确超时，销毁会立即拒绝仍在等待的 Promise。

顶层打开时，`window.parent === window`，Game 自动进入 `standalone` 模式：`waitForInitialization()` 立即返回 `{ mode: "standalone" }`，`ready()` 不发送消息。嵌入 iframe 时必须配置精确 `allowedParentOrigin`，缺失即创建失败。试玩 query 与返回路径继续由各游戏现有 helper 处理，SDK 不改写 URL。

## 游戏状态（SDK 0.4.7 起）

`game.setPlaying(active)` 只接受布尔值。游戏处于进行中、自动局间、免费或小游戏、领奖、结算与恢复过程时传 `true`，实际待机时传 `false`。首次调用前状态未知，SDK 不根据 ready、暂停、恢复或在线请求结果推断待机。ready 前多次调用只保留最后一个值，ready 后按游戏侧统一序号发送。暂停期间仍可更新。若浏览器同步拒绝状态消息，SDK 保留该值，允许下一次调用重试，握手与游戏流程继续。独立页面和已销毁实例不发送状态。

宿主在 `initialize()` 前调用 `host.onPlayingChanged(listener)` 订阅，回调直接接收布尔值。新会话到达首个明确的 `false` 前保持侧边栏禁用。相同值连续上报只通知一次。同会话重试 init 时，游戏会在补发 ready 后补发已知状态。旧会话、ready 前的状态消息和倒序消息均被忽略。

## 双端校验

Host 必须显式提供实际游戏 `targetWindow` 和精确 `targetOrigin`。Game 可显式提供实际 `parentWindow`，默认使用 `window.parent`；嵌入模式必须提供精确 `allowedParentOrigin`。每条入站消息同时校验：

1. `event.source` 是配置的实际对端窗口；
2. `event.origin` 与配置的 origin 完全一致；
3. channel、协议版本、方向、消息类型和字段集合精确匹配；
4. `gameId`、`sessionId` 和双方 gameVersion 匹配；
5. 生命周期序号大于已接收序号。

SDK 拒绝 `*`、`null`、带路径/凭据/query/hash 的 origin，从不使用 `postMessage(..., "*")`，也不会根据消息正文学习或放宽 origin。不同 session 的重复 init、旧 session 消息和重复/倒退序号均不能驱动当前窗口。

## API

Host：

```js
const host = createGameHost({
  gameId: "candy",
  targetWindow: iframe.contentWindow,
  targetOrigin: "https://games.example.com",
  expectedGameVersion: "2026.10.09",
  readyTimeoutMs: 60_000,
});

const unsubscribe = host.onPlayingChanged((active) => setSidebarEnabled(!active));
await host.initialize();
host.pause();
host.resume();
host.onExit(({ reason }) => {});
host.onError(({ code, recoverable }) => {});
unsubscribe();
host.destroy();
```

`pause()`、`resume()` 只在 Host ready 后可调用，否则同步抛出 `HOST_NOT_READY`。`destroy()` 幂等，移除 listener、重试和 timeout；之后同步控制方法抛出 `SDK_DESTROYED`。

如果 ready 后的控制消息被浏览器同步拒绝，Host 进入 terminal `failed` 并抛出 `MESSAGE_SEND_FAILED`；之后再次调用 `initialize()` 会拒绝同一个终态错误，不会复用较早已成功的初始化结果。正常 `ready` 状态仍会复用原初始化 Promise。

Game：

```js
const game = createGameClient({
  gameId: "candy",
  gameVersion: "2026.10.09",
  parentWindow: window.parent,
  allowedParentOrigin: "https://lobby.example.com",
  initializationTimeoutMs: 60_000,
});

const initialization = await game.waitForInitialization();
// 实际加载完成后：
await game.ready();
game.onPause(() => stopAnimation());
game.onResume(() => resumeAnimation());
game.requestExit("user");
game.reportError({ code: "RENDER_FAILED", recoverable: true });
game.destroy();
```

`requestExit()` 在 standalone 模式为无消息的 no-op；嵌入模式只在 ready/paused 后允许。`reportError()` 可在合法 init 后上报固定错误码。`destroy()` 幂等并立即拒绝未完成的初始化等待，销毁后的事件不会再生效。

Game 一旦因超时、版本冲突或 ready 发送失败进入 terminal `failed`，后续 `waitForInitialization()` 和 `ready()` 都拒绝该终态错误，即使较早的初始化或 ready Promise 已完成；`destroy()` 后改为 `SDK_DESTROYED` 优先。

所有 `on*` 方法返回解除订阅函数。完整 TypeScript 接口以 `src/index.d.ts` 为准。

## 失败分类

- 配置错误、版本不符、消息发送异常和主动销毁以带稳定 `code` 的 `LifecycleSdkError` 失败。
- 来源、窗口、session、协议或字段不可信的入站消息静默忽略，不向不可信来源回包。
- 超时分别使用 `READY_TIMEOUT` 和 `INITIALIZATION_TIMEOUT`；超时后不把半初始化会话当成 ready。
- SDK 不写 localStorage、IndexedDB、cookie 或其他持久化存储。刷新后必须建立新 session。

稳定错误码及抛出位置：

| 错误码 | 位置与含义 |
| --- | --- |
| `INVALID_ARGUMENT` | 创建参数、时长、标识、playing、exit reason 或 error 字段非法；同步抛出 |
| `WINDOW_REQUIRED` / `INVALID_WINDOW` | 本端或对端窗口接口缺失；创建时同步抛出 |
| `INVALID_ORIGIN` | Host 的目标 origin 不精确；创建时同步抛出 |
| `PARENT_ORIGIN_REQUIRED` | 嵌入 Game 缺少或配置了非法 parent origin；创建时同步抛出 |
| `SECURE_RANDOM_UNAVAILABLE` | Host 无法生成安全 session ID；创建时同步抛出 |
| `READY_TIMEOUT` | Host `initialize()` 有界等待超时；Promise reject |
| `INITIALIZATION_TIMEOUT` | Game `waitForInitialization()` / `ready()` 有界等待超时；Promise reject |
| `GAME_VERSION_MISMATCH` | Game 收到不匹配的 init 时拒绝初始化，或 Host 收到不匹配的 ready；Promise reject |
| `MESSAGE_SEND_FAILED` | 浏览器同步拒绝 `postMessage`。除上述 playing 通知外，对应调用失败 |
| `HOST_NOT_READY` | Host 在 ready 前调用 `pause()` / `resume()`；同步抛出 |
| `GAME_NOT_INITIALIZED` / `GAME_NOT_READY` | 嵌入 Game 在允许状态前发送 error / exit；同步抛出 |
| `SDK_DESTROYED` | 销毁时拒绝未完成等待，或销毁后再次调用；Promise reject 或同步抛出，取决于原 API |
