# 伙伴 Agent 开发注意事项

> 整理自《伙伴Agent开发与注册指南 v2.3》（AI应用协同管理平台 - 伙伴集成规范）
> 文档日期：2026-12-07 ｜ 适用平台版本：v3.23+
> 适用对象：第三方伙伴开发者

---

## 目录

- [一、接入模式选择](#一接入模式选择)
- [二、开发必做清单](#二开发必做清单必做项约-45-天)
- [三、技术栈与依赖要求](#三技术栈与依赖要求)
- [四、接口契约开发要点](#四接口契约开发要点最容易卡审核)
- [五、进度上报监控契约要点](#五进度上报监控契约要点不声明不予上线)
- [六、鉴权与安全红线](#六鉴权与安全红线)
- [七、六维资产 Context 处理](#七六维资产-context-处理)
- [八、输出渲染与人工接管](#八输出渲染与人工接管)
- [九、注册上架与评估](#九注册上架与评估)
- [十、踩坑清单](#十踩坑清单)
- [附录：关键字段与接口速查](#附录关键字段与接口速查)

---

## 一、接入模式选择

| 维度 | 快速接入模式（已有 Agent） | 完整开发模式（新开发） |
|---|---|---|
| 适用场景 | 已有成熟 Agent 服务，不想/不能大改代码；临时方案、快速验证、遗留系统接入 | 从头开发，或愿意改造现有 Agent；长期方案、生产环境 |
| 代码改动 | 最小，可能只需加 /health | 完整使用平台 SDK |
| 注册字段 | 简化版 5 个必填 | 完整版 10 组字段 |
| 工作量 | 0.5–1 天 | 3–5 天 |
| 功能完整度 | 约 60%（基本调用 + 健康检查） | 100%（全部平台能力） |
| Context 处理 | 透传（不处理也不报错） | 完整处理六维资产 |
| 进度上报 | 适配器基于响应时间/日志估算，不精确 | SDK 精确上报（L1/L2/L3 三层） |
| 工具调用 | ❌ 不支持 | ✅ 支持（用 licenseToken） |
| Skill 调用 | ❌ 不支持 | ✅ 支持 |
| 知识库检索 | ❌ 不支持 | ✅ 支持 |
| 模型调用 | ❌ 不支持 | ✅ 支持 |

*注意事项：*
- 建议先用快速接入模式跑通流程、验证业务价值，再*渐进式迁移*到完整开发模式。
- 升级时 agent_id 不变、引用关系保留；支持灰度切换，新版本审核期间老版本继续服务，审核通过后自动切换。

---

## 二、开发必做清单（必做项约 4–5 天）

| 序号 | 必做项 | 产出物 | 工作量 |
|---|---|---|---|
| 1 | 实现 Agent 核心接口 | POST /invoke + GET /health（可选 /stream、/cancel） | 2–3 天 |
| 2 | 实现进度上报 | 选一种上报方式（WebSocket / callback / polling），实现心跳 + 进度 | 1 天 |
| 3 | 填写注册信息 | 10 组字段（含 output_formats / output_render_hints 渲染声明）+ 建立引用关系 | 0.5 天 |
| 4 | 提交评估集 | ≥ 5 个测试用例（含输入、期望输出、评判标准） | 0.5 天 |
| 5 | 提交注册、配合审核 | 自动校验 → 安全审核 → 评估测试 → 连通性测试 → 上架 | 1 天 |

*可选工作（如有需要）：*

| 可选工作 | 场景 | 工作量 |
|---|---|---|
| 注册 Skill | Agent 有多个独立能力，需分别声明 | 0.5 天 |
| 声明工具集成 | 需调用外部工具（ANSYS、CAD 等） | 1–2 天 |
| 注册提示词模板 | 有好的 Prompt 想分享给其他院所复用 | 0.5 天 |
| 注册私有知识库 | 需要专属知识增强 | 1 天 |

---

## 三、技术栈与依赖要求

### 3.1 平台与协议要求

| 项目 | 要求 | 说明 |
|---|---|---|
| 平台版本 | v3.23+ | 指南适用版本 |
| 通信协议 | *AG-UI 协议* | /invoke 请求体遵循 AG-UI 标准字段命名（threadId/runId/messages/tools/context/state/resume/forwardedProps），ESP 平台专有字段统一放 forwardedProps |
| 流式协议 | *SSE*（AG-UI 标准事件，28 种事件类型） | 用于 GET /stream（订阅）与 POST /stream（同步流式输出）；前端可用 JavaScript EventSource 接收 |
| 进度上报 | WebSocket / HTTP callback / REST 轮询 | 三选一，注册时声明 |
| 鉴权协议 | JWT（Bearer Token）、AK/SK 签名（SHA256） | L1 统一签发 JWT；平台 API 用 AK/SK 签名获取 Token |
| 安全标准 | GB/Z 185.2（OID 编码）、GB/Z 185.3（双向鉴别 + 动态凭证） | agent_id 采用 OID 编码 |
| 数据交换格式 | JSON，Schema 用 JSON Schema | input_schema / output_schema / CLI 模板变量 |

### 3.2 推荐 SDK（完整开发模式）

| 项目 | 要求 |
|---|---|
| 语言 | *Java 17* |
| 框架 | *Spring Boot 3.5.10* |
| 构建工具 | Maven |
| SDK 名称 | ps-esp-aimix-agent-sdk |
| Maven 依赖 | com.poissonsoft:esp-agent-all-starter:1.0.22-SNAPSHOT |

```xml
<!-- Maven 依赖（Spring Boot 3.5.10 + Java 17） -->
<dependency>
    <groupId>com.poissonsoft</groupId>
    <artifactId>esp-agent-all-starter</artifactId>
    <version>1.0.22-SNAPSHOT</version>
</dependency>
```

*SDK 提供的主要组件（无需自己实现）：*

| 能力 | SDK 组件 |
|---|---|
| 上下文管理（TransmittableThreadLocal） | AgentContext |
| 模板方法基类（Context 初始化、后处理、端点路由） | AbstractAgentEndpoint |
| AG-UI 事件发射（28 种事件） | AgentAguiEmitter |
| 工具调用（自动注入 licenseToken、重试） | PlatformToolService / DefaultPlatformToolService |
| Skill 调用 | PlatformSkillService |
| 模型调用（自动注入 vendor API key、限流熔断） | PlatformModelService |
| 知识库检索（RAG 双路召回 + 图谱检索） | PlatformKbService |
| 提示词渲染 | PlatformPromptService |
| 异步任务生命周期管理 | AsyncAgentTaskService / AgentTaskStore |
| 进度回调（自动消费 callbackUrl，含签名与重试） | CallbackProgressReporter |

> 使用 SDK 可减少约 60% 开发工作量；自己实现需手动处理协议、认证、重试、进度回调、事件发射等全部细节。非 Java 技术栈伙伴建议走*快速接入模式（适配器）*。

### 3.3 快速接入模式的技术组件

| 项目 | 说明 |
|---|---|
| 适配器镜像 | registry.cmct.com/adapter/partner-agent-adapter:latest（Docker Sidecar，推荐） |
| 适配器端口 | 9090（平台网关调用此端口，非 Agent 原始地址） |
| 配置项 | PARTNER_AGENT_URL、PARTNER_HEALTH_URL、ADAPTER_PORT |
| 备选方式 | Maven 依赖 com.poissonsoft:esp-agent-all-starter + adapter_config.yaml 配置响应字段映射 |
| 响应字段映射 | result.status→status、result.data→result、result.error→error；threadId 自动生成、durationMs 自动计算 |
| 进度估算 | progress_estimation: true（基于 HTTP 响应时间估算，不精确） |

### 3.4 部署模式

| 模式 | 部署位置 | 适用场景 | 伙伴职责 |
|---|---|---|---|
| hosted（平台托管） | 集团数据中心 K8s 集群 | 非涉密、通用型 Agent | 提供容器镜像，平台自动部署/弹性伸缩/健康检查 |
| self_hosted（自部署） | 院所内网服务器 | 涉密数据、需要专业软件环境 | 自行部署、注册 endpoint、自行运维；平台经 VPN/专线加密隧道访问 |
| hybrid（混合） | 部分在平台、部分在院所 | 需调用院所内网资源但非涉密 | 核心逻辑在平台，数据获取在院所 |

> *涉密原则*：涉密数据在院所内网闭环处理，不出域。链路为「平台网关 → 院所内网 Agent → 院所内网模型/工具 → 结果返回平台」。sandbox_required 仅在需要隔离执行环境（不可信代码、涉密中间数据、临时文件）时置 true；沙箱是任务级一次性工作台，非 Agent 运行容器。

### 3.5 工具集成技术栈（如需调用外部工具）

| 接入方式 | 适用场景 | 关键技术点 |
|---|---|---|
| *MCP Server* | 标准化 AI 工具协议、函数调用 | 注册到 L5 连接器库；connector_type=mcp；传输 stdio/sse/streamable_http；协议版本 2024-11-05；认证 none/bearer/api_key/oauth2；平台自动管理工具发现（tools/list）与调用（tools/call），Schema 由 MCP 协议定义 |
| *CLI* | 命令行批处理工具（ANSYS 批处理、Python 脚本） | 部署在 L2 物理节点；命令模板 {{变量}} 占位符；注册时声明 input_schema/output_schema（JSON Schema）；os_compatibility（如 linux_x86_64）；凭证经环境变量 LICENSE_TOKEN 注入 |
| *API* | RESTful 企业系统接口、SaaS 服务 | connector_type=api；认证 none/bearer/api_key/basic/oauth2/mtls；auth_config 只存 credential_ref，密钥由平台 KMS 存储并运行时注入；凭证经 Header X-License-Token 注入 |

> 同一工具（如 ANSYS）可配置多种接入方式，运行时由调度 Agent 选择最优方式。Agent 通过 uses_tool 引用关系声明依赖，而非在注册 JSON 里填工具名。

---

## 四、接口契约开发要点（最容易卡审核）

### 4.1 必须实现的接口

| 接口 | 方法 | 必填 | 说明 |
|---|---|---|---|
| /invoke | POST | ✅ 是 | 核心接口，请求体为 AG-UI RunRequest，返回 AgentResult |
| /health | GET | ✅ 是 | 健康检查，网关每 30 秒调用一次 |
| /capabilities | GET | ✅ 是 | 返回运行时能力声明（agentId/capabilities/skills），平台调度时动态查询，须与注册信息一致 |
| GET /stream | GET (SSE) | ❌ 否 | 订阅异步任务 AG-UI 事件流（参数 threadId + runId） |
| POST /stream | POST (SSE) | ❌ 否 | 同步 SSE 流式输出（请求体为 RunRequest） |
| /cancel | POST | ❌ 否 | 取消任务（请求体 CancelRequest，仅含 runId） |

### 4.2 /invoke 关键要点

- 请求体遵循 *AG-UI 协议*：标准字段 threadId/runId/messages/tools/context/state；平台专有字段（params、licenseToken、resourceToken、callbackUrl、contextHeaders、timeoutPerTask、skills、knowledgeBases、models、prompts、subAgents、agentDepth、agentChain 等）放 forwardedProps。
- 响应 AgentResult 的 status 取值：SUCCESS / FAILURE / PARTIAL / ACCEPTED（ACCEPTED 表示异步任务已受理，客户端据此订阅 GET /stream）。
- 失败时 error 填 code（如 CALCULATION_FAILED）、message、detail，并尽量给出结构化失败信息（错误码 + failure_reason + 文件引用）。
- *验证 token*：验证 Authorization 头中平台签发的 JWT。
- *验证 licenseToken*：调用许可证工具前向资源 Agent 验证许可证可用性。
- *异步执行 + 进度上报*：任务耗时超过 5 秒应异步执行并启动进度上报。
- *threadId/runId 透传*：所有日志、进度上报、响应中必须携带与请求一致的 threadId/runId。
- *超时处理：timeoutPerTask 单位为秒*（SDK 内部 timeoutMs = timeoutPerTask * 1000），即将超时返回 PARTIAL 或 FAILURE。
- *生命周期模式*：getTaskLifecycleMode() 返回 AUTO（默认，SDK 自动管理异步任务）或 MANUAL（伙伴自行管理）。
- *HITL 中断恢复*：需人工介入时用 interactionId 标记中断点；恢复时平台在 forwardedProps 携带 resume 和 interactionId。
- *SDK 自动回填*：agentId/threadId/runId/durationMs 由 postProcessResult() 自动填充，不要手动设置。
- *附件标注 render_hint*：平台渲染路由器据此匹配展示方式。

### 4.3 /health 与 L1 心跳的区别

| 机制 | 时机 | 作用 |
|---|---|---|
| /health | Agent *空闲时*，网关每 30 秒探测 | 判断"能否接新任务"，决定 Agent 是否出现在可调度列表；返回 status（healthy/degraded/unhealthy）、version、load（0–1） |
| L1 心跳 | Agent *执行任务期间*主动推送 | 判断"正在干的活进展如何"，用于过程监控和超时判断；返回当前阶段、进度百分比 |

> 两者互补，都必须实现。/health 必须独立于业务线程。

---

## 五、进度上报（监控契约）要点（不声明不予上线）

- *监控字段为注册必填*，不声明过程监控能力的 Agent 不予上线。
- 三种上报方式必须选一种：

| 方式 | 标识 | 实现要求 | 适用场景 |
|---|---|---|---|
| WebSocket 长连接（推荐） | websocket | 实现 /progress WebSocket 端点，调度 Agent 主动连接 | 耗时较长的计算任务（仿真、优化），需实时推送 |
| HTTP 回调（SDK 自动处理） | callback | Agent 主动向 callbackUrl POST 进度；SDK 的 CallbackProgressReporter 自动消费 forwardedProps.callbackUrl，携带 ak/sk 签名四件套，固定重试 3 次（1s/2s/4s 退避） | Agent 部署在伙伴内网、平台无法直连 WebSocket |
| 轮询（兜底） | polling | 实现 /progress REST 接口供平台定时拉取 | 轻量级 Agent、进度更新频率低 |

- *三层监控*：L1 心跳（必做，每 report_interval_sec 秒）、L2 进度（阶段变更事件触发，建议）、L3 资源（每 30 秒，建议）。
- *上报触发时机*：任务启动（立即上报首条）、定时心跳、阶段切换、里程碑达成、每 30 秒资源上报、任务完成（progress=100）、任务异常（alive:false + 错误信息）。
- *契约约束*：
1. 注册审核连通性测试会发测试任务，检查 report_interval_sec 内是否收到首条心跳。
2. cancellable/pausable 声明必须与实际能力一致，否则审核不通过。
- *进度上报与 /invoke 响应是并行独立通道*：进度持续推送，/invoke 一次性返回结果，两者无依赖关系；最后一帧 progress=100 通常与响应几乎同时，但不互相依赖。
- *平台侧处理（了解即可）*：进度持续增长时动态续期超时；连续 3 次心跳进度未增长告警"进度停滞"；超 timeoutPerTask 且进度不增长会终止并触发降级/重试。

---

## 六、鉴权与安全红线

- 调用鉴权：Authorization: Bearer {token}，token 由 L1 统一签发（JWT），Agent 需验证有效性；支持双向鉴别 + 动态凭证（GB/Z 185.3）。
- 资源凭证：licenseToken（许可证）与 resourceToken（GPU/沙箱等资源）经 forwardedProps 传入；任务完成后由调度 Agent 通知资源 Agent 释放，Agent 无需自行管理许可证池。
- *不要硬编码工具/模型地址*：工具地址可能变化，始终用 Context 中的 connector_url / invoke_endpoint。
- *必须走工具网关*：网关处理认证、路由、限流、审计，不要绕过直接调用工具。
- *secretKey 严禁前端暴露，签名计算必须在服务端完成；Token 不要硬编码*在代码仓库或镜像中。AK/SK 在「租户管理后台 → 设置 → 基础数据 → 凭证管理」获取，Token 有效期默认 86400 秒（24 小时），过期需重新获取。
- 内容安全审核：输入输出经 L1 统一审核（含 /invoke 参数、结果及附件文本、进度上报内容），被拦截时任务终止并记录 content_moderation_logs；不得绕过审核通道，频繁命中涉敏内容影响可信评级。
- 审计日志由平台统一记录（threadId、调用方、目标、入/出参摘要、status、durationMs、resource_usage、timestamp），伙伴无需自行实现。

---

## 七、六维资产 Context 处理

平台在阶段⑥通过 /invoke 注入六维资产，SDK 会自动解析到 AgentContext，通过 AgentContext.current() 获取。

| 维度 | 字段名 | 位置 | Agent 需要做什么 |
|---|---|---|---|
| Skill | skills[] | forwardedProps | 多 Skill 时按 skill_id 选择执行哪个；单 Skill 可忽略 |
| Tool | tools[] | AG-UI 顶层 | 用 connector_url 调用工具，不要硬编码地址 |
| Knowledge Base | knowledgeBases[] | forwardedProps | 通过 kb_token 调用 KB Gateway 检索 |
| Model | models[] | forwardedProps | 通过 invoke_endpoint 调用模型，不要直接调模型地址 |
| Prompt | prompts[] | forwardedProps | 用 template_content 填充 variables 后调用模型 |
| SubAgent | subAgents[] | forwardedProps | 通过 invoke_endpoint 调用子 Agent，注意 agentDepth/agentChain 递归防护 |

> 平台在注入前执行六维引用完整性校验，不完整则报错 CONTEXT_INCOMPLETE 并中止，平台在调用前拦截，Agent 无需处理该情况。

---

## 八、输出渲染与人工接管

### 8.1 渲染声明（只声明，不选择引擎）

- Agent 注册填 output_render_hints（Agent 级），附件带 attachments[].render_hint（文件级，优先）。
- *不得直接选择具体渲染引擎*：渲染引擎注册在平台 L2 工具层，由渲染路由器动态匹配，保证平台可独立升级渲染能力。
- render_hint 非强制但强烈建议；未声明时降级链：附件 render_hint → Agent 注册 output_render_hints → MIME 类型推断 → 默认下载。

| 渲染模式 | render_category | 适用输出 |
|---|---|---|
| 浏览器原生 | browser_native | PDF、图片、CSV/JSON、HTML 报告 |
| Web 转换 | web_conversion | DOCX/XLSX/PPTX |
| 轻量化 Web 引擎 | lightweight_web | CAD 模型（DWG/STEP/IGES/STL/SLDPRT） |
| 云应用打开 | cloud_app | CAE 后处理（ANSYS rst/Abaqus odb/Nastran op2）等需原生专业工具的文件 |
| 远程云渲染 | remote_cloud | 超大模型（>500MB）/复杂仿真动画 |

### 8.2 人工接管（平台自动，伙伴无需实现）

- Agent 失败后平台自动触发 L4 人工兜底：生成接管工单 → 通知责任人 → 匹配云应用工作台（CAD/CAE）→ 远程打开专业工具手工处理 → 结果回传任务管道。
- 伙伴只需返回*结构化失败信息*（错误码 + failure_reason + 相关文件引用），无需实现接管界面或远程连接逻辑。

---

## 九、注册上架与评估

- *agent_id*：OID 编码 1.2.156.3088.{注册方编号}.{请求方编号}.{序列号}（符合 GB/Z 185.2），全局唯一、一码一 Agent，废弃编码不重分配。
- *评估集*：≥ 5 个测试用例，含输入、期望输出、评判标准；评估不通过按平台流程修改后重新提交。
- *审核流程*：自动校验 → 安全审核 → 评估测试 → 连通性测试 → 上架。连通性测试会验证 /invoke、/health 与进度上报通道；如实现 /stream 也需一并验证。
- *版本更新*：在管理界面注册新版本（新镜像或 endpoint），支持灰度发布（grayscale_ratio），新版本需重新审核和评估测试。
- *引用关系*：通过 uses_model/uses_tool/uses_kb 等引用关系声明依赖；被引用方下架时引用关系标记 broken，不影响已有调用，但新任务调度会告警，需及时在界面更新。
- *下线*：支持主动下线与被动下架（如可信评级过低、长期不可用）。

---

## 十、踩坑清单

| 坑点 | 正确做法 |
|---|---|
| 把 /health 当心跳用 | /health 是空闲探测，L1 心跳是执行中推送，两者都要做 |
| 进度上报与 /invoke 响应互相等待 | 两个独立并行通道，不要互相依赖 |
| 硬编码工具/模型地址 | 用 Context 的 connector_url/invoke_endpoint |
| 绕过工具网关直调工具 | 必须走网关，否则丢失认证、路由、限流、审计 |
| 把 timeoutPerTask 当毫秒 | 单位是秒，SDK 内部 ×1000 |
| threadId/runId 不一致 | 日志、上报、响应全程与请求保持一致 |
| 手动回填 agentId/threadId/runId/durationMs | 用 SDK 时由 postProcessResult() 自动回填 |
| 声明 cancellable: true 但不支持取消 | 审核不通过，声明必须与实际能力一致 |
| 注册时选具体渲染引擎 | 只能声明 render_category，引擎由平台动态匹配 |
| secretKey 放前端或硬编码进代码/镜像 | 签名在服务端完成，用 KMS/凭证引用 |
| 不走引用关系、在 JSON 里填工具名 | 用 uses_tool 等引用关系声明依赖 |
| 快速接入模式期望工具/Skill/知识库能力 | 这些功能快速模式不支持，需升级到完整开发模式 |

---

## 附录：关键字段与接口速查

*AG-UI RunRequest 关键字段*：threadId、runId、messages、tools、context、state、resume、forwardedProps（内含 params、licenseToken、resourceToken、callbackUrl、contextHeaders、timeoutPerTask、skills、knowledgeBases、models、prompts、subAgents、agentDepth、agentChain、currentStep、interactionId、metadata）。

*AgentResult 结构*：status、agentId、result、error、threadId、runId、durationMs。

*HealthResponse*：status（healthy/degraded/unhealthy）、version、load（0–1）。

*CapabilitiesResponse*：agentId、capabilities、skills[]。

*进度上报 ProgressReport*：threadId、runId、agentId、timestamp、heartbeat（alive/stage/progress）、progress_event（可选）、resource_usage（可选）。

*注册监控字段*：report_method（websocket/callback/polling）、report_endpoint、report_interval_sec、progress_stages、cancellable、pausable。

*平台 API 统一响应结构*：code（0=成功）、msg、data、currentTime、traceId。

*平台 API 错误码*：0 成功 ｜ 406 参数错误 ｜ 401 未认证 ｜ 403 无权限 ｜ 500 服务器错误。

*技术支持*：正式注册前建议先用测试环境验证 /invoke、/health 和进度上报通道；如有集成问题可通过平台工单系统提交。
