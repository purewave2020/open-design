# AIMIX 平台对接（设置 → 平台能力）

OpenDesign 以「伙伴自部署」智能体的身份接入 AIMIX / ESP 平台：平台调度通过 HTTP 调用 OpenDesign 生成设计稿，OpenDesign 以 AG-UI 事件回传过程，并以可访问的文件 URL 交付结果。协议依据仓库根目录 `伙伴-Agent-开发文档/` 中的对接说明（02 第 C、D 节，03 第 5–9 节）。

## 入口

| 面 | 位置 |
| --- | --- |
| Web | 设置 → **平台能力**（`SettingsSection = 'platform'`，组件 `apps/web/src/components/PlatformCapabilitiesSection.tsx`） |
| CLI | `od platform status \| endpoints \| config [set] \| tasks \| test`（`apps/daemon/src/platform-agent-cli.ts`） |
| HTTP | 见下表，契约类型在 `packages/contracts/src/api/platform-agent.ts` |

## 平台调用的接口（访问地址 = 公网地址 + `/api/platform/agent`）

| 方法 | 路径 | 要求 | 说明 |
| --- | --- | --- | --- |
| POST | `/invoke` | 必须 | AG-UI RunRequest → AgentResult `ACCEPTED`，后台执行 |
| GET | `/stream?threadId=&runId=` | 建议 | AG-UI 事件 SSE，支持 `Last-Event-ID` 续订，终态 `RUN_FINISHED` / `RUN_ERROR` |
| POST | `/stream` | 可选 | 提交 RunRequest 并在同一响应里返回事件流 |
| GET | `/health` | 必须 | `{ status, version, load }`；未启用时 503 |
| GET | `/capabilities` | 必须 | `{ agentId, capabilities, skills }` |
| POST | `/cancel` | 可选 | `{ runId }`，取消对应的 OpenDesign 运行 |
| GET | `/progress?runId=` | 建议 | 轮询监控用的 L1 心跳 / 阶段 / 进度 |

`/health`、`/capabilities` 不校验凭据；其余接口按配置校验：无认证、平台内部 Token（`Authorization: Bearer`）或 API Key（自定义请求头或同名 query）。启用且配置了凭据时，这些路径绕过守护进程自身的 `OD_API_TOKEN`，改由平台凭据保护。

## 执行方式

- 每个平台 `threadId` 绑定一个 OpenDesign 项目（映射保存在守护进程数据目录下的 `platform-agent/threads.json`），多轮对话在同一项目中延续；项目被删除时自动重建。
- 运行通过守护进程自身的 `/api/projects` + `/api/runs` + `/api/runs/:id/events` 发起（与 `od run start --follow` 相同路径），并附加“无人值守、不要追问”的系统提示。
- OD Next 任务跨多个物理运行时自动跟随续跑。
- 事件映射：文本 → `TEXT_MESSAGE_*`（整次运行一个消息），思考 → `REASONING_MESSAGE_*`，工具 → `TOOL_CALL_*`，阶段 → `STEP_*` + `ACTIVITY_SNAPSHOT(step-progress)`，交付物 → `CUSTOM output-file`。
- 终态 `RUN_FINISHED.result` 为完整 AgentResult：`reply`（含“在 OpenDesign 中打开项目”链接）、`summary`、`attachments[]`（`/api/projects/:id/raw/<path>`，带 `render_hint`）、`projectId`、`projectUrl`。
- 执行阶段（progress_stages）：`accepted` 任务受理 → `preparing` 准备设计项目 → `generating` 生成设计 → `collecting` 整理交付物 → `completed` 完成。
- 监控契约：默认声明 `polling` + `/progress`；请求带 `forwardedProps.callbackUrl` 时同时以回调上报（重放 `contextHeaders`，1/2/4 秒退避重试 3 次）。
- 超时：`forwardedProps.timeoutPerTask`（秒），缺省用配置的超时；超时后取消运行并以 `TIMEOUT` 结束。

## 平台注册（Step 2 · 伙伴自部署）

1. 在 设置 → 平台能力 打开「启用平台对接」，首次启用会生成一次性显示的访问凭据。
2. 填写「公网访问地址」（平台能访问到的协议 + 域名 + 端口）。
3. 按「平台注册信息」卡片填写：访问地址、调用接口 `/invoke`、流式接口 `/stream`、健康检查 `/health`、伙伴侧 AgentId、认证方式与凭据。
4. 点「开始调测」（或 `od platform test`）确认健康检查、能力声明、认证校验均通过，再到平台执行连通调测与发布。

配置保存在守护进程数据目录下的 `platform-agent/config.json`（文件权限 0600，含凭据），任务列表仅保存在内存中。
