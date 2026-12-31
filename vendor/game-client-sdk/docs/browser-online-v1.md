# 浏览器在线桥接 v1

在线桥接只开放场景读取和 Spin。大厅 Host 持有已认证 WebSocket，子游戏只收到展示所需的服务端响应，不接触登录 token、商户身份、房间选择或任意方法名。

## 建立在线会话

Host 必须显式配置在线模式和两个固定 handler：

```js
const host = createGameHost({
  gameId: "mahjong-ways-2",
  targetWindow: iframe.contentWindow,
  targetOrigin: new URL(iframe.src).origin,
  expectedGameVersion: "2026.10.19",
  mode: "online",
  getScene: () => authenticatedClient.getScene(),
  spin: ({ clientActionId, betIndex }) =>
    authenticatedClient.spin({ clientActionId, betIndex }),
});
```

游戏必须声明 `requiredMode: "online"`。Host 未声明在线模式、版本不匹配或握手来源不正确时初始化失败；正式游戏不能降级为 standalone/demo。

## 请求与动作身份

```js
const scene = await game.getScene();
const result = await game.spin({
  clientActionId: pendingAction.id,
  betIndex: pendingAction.betIndex,
  actionType: pendingAction.actionType,
  quoteId: pendingAction.quoteId,
});
```

SDK 为每次窗口消息生成绑定 SDK 会话和序号的 `requestId`，并校验精确 `origin`、`source`、gameId、sessionId、方向和序号。`requestId` 仅关联传输响应。每次玩家主动点击都创建新的 `clientActionId`；请求超时即结束这次浏览器动作，不在刷新或重进后复用。

scene 没有客户端身份或房间参数；Spin 只允许非负 int32 `betIndex` 和受限格式的 `clientActionId`。新动作可成对提供非负 int32 `expectedBetSizeIndex`、`expectedBetLevelIndex`，两项来自同一份权威 Scene 当前 option，Host 原样交给服务端核对并冻结；只提供一项会在 SDK 边界确定拒绝。`actionType` 与 `quoteId` 也必须成对提供，动作只允许 `normal` 或 `buy_free`，报价标识是 Scene 中对应动作的原值。旧客户端两项都省略，Host 按普通 Spin 兼容。SDK 不从 `betIndex`、按钮或总注反推。Host 从当前可信会话决定玩家、商户、游戏和房间。

## 失败和未知结果

- Host 可抛出 `new OnlineRequestError(code, retryable, unknownResult)` 返回固定机器码，不向子游戏透传异常文本。
- scene 超时可重试；Spin 超时返回 `ONLINE_REQUEST_TIMEOUT`、`retryable: true`、`unknownResult: true`。
- 未知或超时 Spin 立即结束本次客户端等待并淘汰动作镜像；迟到回包按旧 `requestId` 丢弃，重新进房和 `resume` 不发送旧 Spin。玩家下一次主动点击才创建新的 `clientActionId`。
- 界面上的“重试”只重新读取 Scene 和服务端绝对余额，不调用 Spin，也不播放旧牌面。只有最终 SpinResponse 可以驱动牌面和正常成功演出。
- Host 可在同一在线 session 内调用 `nativeSpinDebit({ clientActionId, balance, giftBalance, availableBetBalance? })`，Game 通过 `onNativeSpinDebit` 接收已确认的绝对余额。Host 必须先按原 WebSocket 连接和原 `ClientRequest.seq` 完成归属过滤；事件只更新余额，不代表牌面可播放。超时后到达、动作号不匹配或旧 session 的事件必须丢弃。
- 响应载荷只允许最多 128 MiB、最多 32 层的 JSON 数据；int64 金额和标识使用十进制字符串。该上限覆盖 Mahjong Ways 2 运行时允许的 16 MiB protobuf 单条结果和最多 10000 次免费旋转在 JSON 中的展开。SDK 不另设免费次数限制，也不截断整批结果；循环对象、非安全整数或超过资源上限的载荷被拒绝。超过上限的 Spin 响应属于未知结果，调用方必须保留原 `clientActionId`。
- pause 状态不允许发起新在线请求。destroy 会拒绝仍在等待的请求；Spin 的结果仍按未知处理。

SDK 不解释服务端业务 `code`。结算阶段失败即使响应含牌面也不能播放；错误未确认余额时保留当前显示，玩家下一次点击另开新动作。

## 本人自研注单操作

在线 Host 可选提供三个具名 handler，游戏侧对应调用 `listMyNativeGameRecords`、`getMyNativeGameRecordDetail`、`createMyNativeGameRecordShareLink`。它们不接受玩家、商户、渠道、环境或任意 RPC 方法名；Host 必须从现有认证会话决定身份。

| 路径 | SDK 行为 |
| --- | --- |
| 成功 | 列表、详情、签发响应按原 JSON 完整关联回发；SDK 不解释或重写 viewer DTO。 |
| 确定失败 | 非法时间/页大小/locator/语言提示在发消息前拒绝；Host 未提供具名 handler 返回 `ONLINE_OPERATION_UNAVAILABLE`。 |
| 结果未知 | 读取和签发超时均可按同一参数安全重试，`unknownResult=false`；只有资金 Spin 保留 `unknownResult=true`。 |
| 展示持久化失败 | Host 以 `OnlineRequestError` 返回服务端机器码和 retryable，SDK 不降级为摘要、不构造牌面。 |
| 并发 | 每次请求仍按会话序号生成唯一 requestId；多次列表、详情或签发倒序完成也只能结算各自 Promise。 |

`recordKey` 固定为 `native:<record_id>`；`clientActionId` 只用于找回原动作。详情与签发 locator 必须二选一。列表时间为 UTC 秒半开区间 `[fromAt,toAt)`，页大小 1..30。签发返回完整 URL；SDK 不记录、解析或持久化其中的 fragment 凭证。
