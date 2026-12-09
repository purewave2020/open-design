# AIMIX / ESP 智能体与组件对接说明（完整版）

> 面向：要把 *智能体注册进平台、把 **前端组件挂到门户/控制台、并理解 **业务 Agent ↔ 业务组件数据协议* 的对接方
> 日期：2026-11-06
> 本文覆盖：注册 / 挂载 / 调度调用 / *Agent↔组件数据协议*；字段级事件见 event-spec.md。

---

## 0. 先分清四件事

对方说的「对接」常混在一起，实际是四条链路：

| # | 问题 | 答案落在哪 |
|---|---|---|
| A | *智能体如何注册到你们平台？* | 资产中心「智能体管理」向导 |
| B | *管理类前端组件如何挂到平台？* | npm/unpkg + 控制台映射 / 门户菜单 cdnUrl |
| C | *调度怎么调到业务 Agent？* | POST /invoke + AG-UI RunRequest / 终态 reply |
| D | *业务 Agent 与业务组件的数据协议？* | SSE 事件 → aimix-chat 内置卡 / *渲染引擎* / 交互回传 |

> 祖新云问的「业务 Agent 与业务组件的数据协议」= *第 D 节*（不是只看 A/B 注册挂载）。

```
业务 Agent ──事件──→ 调度 SSE ──→ aimix-chat
├─ 内置：文本/步骤/确认卡/引用…
└─ 业务组件：按事件名匹配「渲染引擎」动态加载
用户操作业务组件 ──INTERACTION_RESPONSE (A0000002893)──→ 调度 ──续跑──→ 业务 Agent
```

---

## A. 智能体如何注册到平台（字段级细节）

对应控制台页面：*Agent 管理* → *新建 Agent*（抽屉四步向导）。
组件包：@ps/agent-management；后端：资产中心 ps-esp-aimix-assets-backend。

列表页签：已发布 / 待发布 / 已下架。行上可见：Agent 名称、OID 身份码、状态、版本、部署模式、业务领域等。

底部操作：取消 / 保存草稿 / 下一步（末步为 发布）。

```
新建 Agent
├─ ① Agent信息 ← 基础信息 / Prompt / 模型 / 能力绑定 / 用户侧展示
├─ ② 部署信息 ← 部署模式 + 地址/镜像 + 接口契约 + 调用/重试/监控
├─ ③ 连通调测 ← 注册校验 / 安全 / 健康 / 能力 / 端点探活
└─ ④ 发布审核 ← 摘要核对 → 发布上架
```

---

### A1. Step1 — Agent 信息

左侧锚点五段：*基础信息 → Prompt 配置 → 模型配置 → 能力绑定 → 用户侧展示*。

#### A1.1 基础信息

| 字段 | 必填 | 说明 |
|---|:---:|---|
| *Agent名称* | ✅ | 唯一名；重名会提示「该智能体名称已存在」 |
| *OID身份码* | — | 只读；*保存后由系统按国标规则自动生成*（不可手填） |
| *别名* | — | 可多个，输入后回车成标签 |
| *版本* | ✅ | 默认 v1.0.0 |
| *简介* | ✅ | 能力说明文案 |
| *图标* | — | PNG/JPG/JPEG，建议 1:1，≤ 2 MiB |
| *能力标签* | ✅ | 至少一个标签，输入后回车 |
| *提供方* | ✅ | 院所或伙伴公司名称 |
| *安全等级* | ✅ | 公开 / 内部 / 机密 / 绝密 |
| *业务领域* | ✅ | 几何 / 仿真 / 数据 / 知识 / 流程 等 |
| *所属单位* | — | 组织树选择 |
| *服务范围* | ✅ | 界面文案亦作「服务类型」：全集团 / 指定院所 / 私有 |
| *分类* | — | 下拉分类 |

#### A1.2 Prompt 配置

| 字段 | 必填 | 说明 |
|---|:---:|---|
| *系统 Prompt* | ✅ | 角色、任务、约束、工具调用规则；可「从 Prompt 库选择」回填 |

#### A1.3 模型配置

| 字段 | 必填 | 说明 |
|---|:---:|---|
| *模型绑定* | ✅ | 至少绑定 *1 个* 已发布模型（弹窗多选） |
| temperature | — | 0～2 |
| top_p | — | 0～1 |
| max_tokens | — | 1～32768 |
| 上下文长度 | — | 1000～128000 |

#### A1.4 能力绑定

把平台已有资产挂到本 Agent（均可多选；渲染引擎最多 1 个）：

| 绑定项 | 说明 |
|---|---|
| *Skill* | 可配角色（核心/辅助）、调用方式、超时/重试/降级 |
| *知识库* | 对话检索 / 引用透传相关 |
| *工作流* | 流程模板 |
| *工具* | MCP / CLI / API 工具插件 |
| *渲染引擎* | 最多绑定一个 |

> 调度调用你时，会把绑定元数据放进 forwardedProps（skills / knowledgeBases / models / prompts / tools）。
> *模型在 Step1 是必填*；其余能力按业务选绑。

#### A1.5 用户侧展示

影响聊天欢迎区 / 能力介绍卡片（不挡发布，但建议填）：

| 字段 | 说明 |
|---|---|
| 预览区 | 图标、名称、OID、简介实时预览 |
| *推荐提示词* | 多条快捷提问，用户一点即填入输入框 |
| *注意事项* | 使用须知文案 |

Step1 校验通过后点 *下一步；也可 **保存草稿*（落在「待发布」）。

---

### A2. Step2 — 部署信息

#### A2.1 部署模式（二选一）

| 模式 | 枚举 | 适用 | 访问地址 |
|---|---|---|---|
| *平台托管* | hosted | 上传 Agent 包，平台部署运维 | 系统部署后生成（只读） |
| *伙伴自部署* | selfHosted | *伙伴最常用：自有环境起服务 | **必填*，如 https://your-host/agent |

#### A2.2 伙伴自部署要填的块

*自部署信息*

| 字段 | 必填 | 默认/示例 |
|---|:---:|---|
| *访问地址* | ✅ | https://example.com/agent（基址） |
| 调用接口 | — | /invoke |
| 流式接口 | — | /stream |
| 伙伴侧 AgentId | — | 你方服务内的 agent-id |
| 健康检查地址 | — | /health |
| 凭据引用 | — | 选平台已登记凭证 |
| 接口版本 | — | 契约版本号 |
| 检查间隔（秒） | — | 1～3600 |

*接口契约*

| 字段 | 必填 | 说明 |
|---|:---:|---|
| 访问方法 | ✅ | REST / A2A / MCP / gRPC / WebSocket（主链路多为 *REST*） |
| 认证方式 | ✅ | API Key / OAuth2 / 平台内部 Token / 无认证 |
| API Key 配置 | 条件 | 选 API Key 时：Header/Query、Key、Value |
| OAuth2 配置 | 条件 | 授权接口、clientId/Secret 及 key 名、token key |
| 默认输入/输出类型 | — | tags，如 application/json |
| 输入 Schema / 输出 Schema | — | JSON Schema 可视化编辑 |

*调用策略 / 重试 / 监控（两种部署模式都有）*

| 区块 | 字段 | 默认参考 |
|---|---|---|
| 调用策略 | 超时（ms）、最大并发 | 120000 ms、并发 3 |
| 重试策略 | 最大重试、间隔（ms）、退避 | 固定 / 指数 / 线性 |
| 监控契约 | 上报方式、上报端点、上报间隔 | websocket / callback / polling；端点如 /report |
| 能力开关 | 支持取消、支持暂停 | 勾选 |
| 执行阶段 | progressStages | 阶段 code + 名称，用于进度展示 |

#### A2.3 平台托管额外项

- 上传 *Agent 包*（必填）
- CPU / 内存（必填）、GPU、实例上下限
- 环境变量 Key/Value
- 可选沙箱：安全级别、是否要网络、沙箱资源规格
- 访问地址部署成功后由系统回填

> 调度真正出站时：用资产里的访问地址（agent_endpoint）拼 POST {基址}{invokeUri}。
> 地址错、未发布、探活失败 → 聊天调不到你。

---

### A3. Step3 — 连通调测

页面展示：部署模式、服务地址、超时时间，并跑一组校验：

| 检查项 | 含义 |
|---|---|
| *注册信息校验* | 必填字段、OID 规则 |
| *安全校验* | 托管：镜像扫描；自部署：凭据等 |
| *健康检查* | 打 {accessAddress}{healthCheckUrl}，确认可访问 |
| *能力校验* | 平台绑定或同步自部署能力声明 |
| *端点探活*（托管常见） | 分项探测 invoke/stream/health 等，显示 HTTP 状态与耗时 |

全部通过后再进发布；失败可回上一步改地址或服务。

---

### A4. Step4 — 发布审核

核对摘要（基础信息、部署模式、访问地址、接口契约、调用/监控策略、调测结果）→ 点 *发布*。

- 成功后状态变为 *已发布*，授权用户可见、可被调度调用
- 可再 *下架* →「已下架」；也可批量发布 / 批量下架

生命周期直观对应：待发布(草稿) → 已发布 → 已下架。

---

### A5. 注册相关接口（资产侧网关 code）

| code | 用途 |
|---|---|
| A0000002646 | 注册 / 保存 |
| A0000002647 | 分页列表（对话选已发布 Agent 也用） |
| A0000002648 | 详情 |
| A0000002649 | 更新 |
| A0000002650 | 改生命周期 / 运营状态 |
| A0000002651 | 发版 |
| A0000002652 | 下架 |
| A0000002655 | 调测 |
| A0000002883 | 部署（托管） |
| A0000002657 / 2658 / 2743 | 资产绑定 / 解绑 / 查询 |

---

### A6. 注册完成后怎么被用到

1. *aimix-chat* 底部选该智能体，或 / 命令面板选已发布项
2. 绑到 *数字员工*，用户 @ 直通
3. 未传 / 未选 agentId 时可能只走调度闲聊，*不保证*打到你的服务

伙伴最小路径：

1. 自有环境起好服务（/health、/invoke 可用）
2. 新建 Agent → Step1 填必填项并绑模型 → Step2 选 *伙伴自部署* 填访问地址 → Step3 调测通过 → Step4 发布
3. 聊天里选中该 Agent 发一条验证

---

## B. 前端组件如何挂到平台

这里说的是 *Vue 组件包*（如智能体管理页、知识库管理页、对话面板），不是 Agent HTTP 服务。

### B1. 总流程

```
开发组件包（esp-app-cli）
→ 构建 esp-app build / build:sit / build:prod
→ 发布到 Nexus（npm-esp-*-local）
→ unpkg CDN 可访问：https://esp-unpkg-*.poissonsoft.com/@ps/<name>@<ver>/<name>.es.js
→ 挂到「控制台」或「门户」菜单（见 B3 / B4）
```

环境对照：

| 环境 | 安装源（group） | 发布源（local） | CDN unpkg |
|---|---|---|---|
| dev | npm-esp-dev-group | npm-esp-dev-local | https://esp-unpkg-dev.poissonsoft.com |
| sit | npm-esp-sit-group | npm-esp-sit-local | https://esp-unpkg-fat.poissonsoft.com |
| prod | npm-esp-prod-group | npm-esp-prod-local | https://esp-unpkg.poissonsoft.com |

更细的脚手架说明见组件库文档：
ps-esp-aimix-components-frontend/docs/component-development-guide.md。

### B2. 开发 / 发布最小命令

```bash
# 全局 CLI
npm install -g esp-app-cli --registry=https://nexus.poissonsoft.com/repository/npm-esp-dev-group

# 已有 AIMIX 组件库仓
pnpm run install:dev
pnpm scan && pnpm dev # playground 调试

# 构建（会按环境写 publishConfig.registry，并尽量自动 +1 版本）
esp-app build <type>/<name> # → 发 dev
esp-app build:sit <type>/<name>
esp-app build:prod <type>/<name>

# 发布
npm login --registry=https://nexus.poissonsoft.com/repository/npm-esp-dev-local/
cd dist/<type>/<name>
npm publish --access public
```

产物约定：*.es.js + 同名 .css；vue / ant-design-vue / @ps/* 等 *external*，由宿主 importmap 提供，不要打进包。

CDN 示例：

```text
https://esp-unpkg-dev.poissonsoft.com/@ps/agent-management@latest/agent-management.es.js
```

### B3. 挂到「平台控制台」

控制台（ps-esp-platform-frontend）对 AIMIX 管理类页面目前是 *菜单 code → 本地映射表* 加载：

- 文件：src/hooks/use-dynamic.ts
- 例：菜单 code agent-management → import('@ps/agent-management')

*新控制台页面要上线，通常要三步：*

1. 组件包发到对应环境 Nexus，控制台工程 package.json 能装到该版本
2. 在 use-dynamic.ts *增加* import + config['your-menu-code'] = YourComp
3. 在 *菜单管理* 里配置菜单：code 必须与映射表 key 一致，并授权给角色

> 只发 npm、不改控制台映射、不配菜单 → 侧栏不会出现，也加载不到。

AIMIX 已挂入的菜单 code 示例：agent-management、skill-management、model-management、knowledge-base-admin、aimix-chat-memory、aimix-console-workbench 等。

### B4. 挂到「门户 / 站点」

门户（ps-esp-website-frontend）以 *CDN 远程加载* 为主：

1. 站点导航 / 菜单资源上配置 *组件 URL*（resource.url），完整 unpkg 地址或相对 CDN 路径
2. 运行时 createAsyncComponent(cdnUrl) → import(cdnUrl)，并自动挂同名 .css
3. 另有路由形态 content-wrap：用 packageName + compScope/compVersion/compName 拼出
@ps/<package>@<version>/<name>.es.js 再加载

菜单上常见字段语义：

| 字段 | 含义 |
|---|---|
| resource.url / cdnUrl | 组件 ES 模块地址（门户动态 import 的关键） |
| 菜单 code / 权限 | 是否对当前角色可见 |
| query 透传 | 打开页面时作为 props 传给组件 |

布局壳（顶栏 / 侧栏 / 站点地图）本身也可以是 CDN 组件，由站点模板配置 compUrl。

### B5. 对话面板类组件（特殊）

@ps/aimix-chat / @ps/ai-assistant 等对话组件：

- 可作为门户内嵌页（菜单挂 CDN）
- 也可被其它壳按需 loadAsyncComponent
- *不替代智能体注册：聊天里能选到某个 Agent，仍依赖 **A 节资产已发布*

### B6. 组件挂载检查清单

- [ ] 对应环境已 npm publish，unpkg 能打开 .es.js
- [ ] 控制台：use-dynamic.ts 有 code 映射 + 菜单 code 一致 + 角色有权限
- [ ] 门户：菜单 resource.url 指向正确环境 CDN，版本不是错环境的包
- [ ] peer 依赖由宿主 importmap 提供，浏览器控制台无 Failed to resolve module
- [ ] i18n / Pinia 用组件内 setupI18n / setupPinia 动态挂载，不假设宿主已注册同名 namespace

---

## C. 注册之后如何通信（运行时协议）

> 这一节就是「前后端 AG-UI 约定」——*在 A/B 做完之后*才有意义。

### C1. 调用链

```
用户（aimix-chat）
→ 网关 A0000002876 发送 / A0000002891 SSE
→ 调度 Agent（ps-esp-aimix-scheduler-agent）
识别意图 → 编排 DAG → 执行步骤
→ 专业智能体桥 professional_invoke
→ 你的 Agent：POST /invoke（+ 可选 GET /stream）
→ 事件回灌调度 → 前端气泡 / 步骤 / 知识库来源
```

| 角色 | 职责 |
|---|---|
| 前端 | 只跟调度说话，*不直连*专业 Agent |
| 调度 | 解析资产端点、组请求、订流、落库、推 AG-UI 事件 |
| 你的 Agent | 执行业务；推流；终态带可见正文 |
| 资产中心 | 提供已发布 Agent 的 accessAddress / 绑定资产 |

### C2. Agent 必须实现的 HTTP 端点

| 方法 | 路径 | 必须 | 说明 |
|---|---|---|---|
| POST | /invoke | ✅ | 异步受理任务（核心） |
| GET | /stream?threadId=&runId= | 强烈建议 | 订进度 / 文本流；threadId 必填 |
| GET | /health | ✅ | 资产调测 / 探活 |
| GET | /capabilities | ✅ | 建议声明 agentId |
| POST | /cancel | 可选 | 取消 |
| POST | /stream | 可选 | 同步 Chat 式 SSE，与 /invoke 无关，主链路一般不用 |

推荐用 *ESP Agent SDK*（Java 17）：继承 AbstractAgentEndpoint，实现 doInvoke，SDK 自动挂上述端点。
自研任意语言也可以，按同样契约即可。

### C3. 请求：RunRequest（AG-UI）

顶层：threadId、runId、messages、tools、context、state、resume、forwardedProps。

ESP 专有字段都在 *forwardedProps*：params（含用户话）、task、callbackUrl、contextHeaders、五维资产、subAgents（绑定的子智能体）、attachments、interactionId、timeoutPerTask 等。

### C3.1 子智能体 forwardedProps.subAgents

父智能体在资产里绑定了子智能体时，调度在*每一次* /invoke（含用户确认后续跑）带上这份清单。没有绑定时*省略该键*，不会给 []。

调度不代为调用子智能体。父智能体用清单里的地址自己请求。

位置：forwardedProps.subAgents，数组。tools 仍在请求体顶层，子智能体不放进 tools。

| 字段 | 类型 | 必有 | 含义 |
|---|---|---|---|
| agentId | string | 是 | 子智能体 aimix_agent 主键。雪花 ID，JSON 里是字符串，不要按 number 解析。SDK 内为 Long |
| agentName | string | 否 | 资产名称，缺省时用绑定时回填的名称 |
| description | string | 否 | 资产描述 |
| version | string | 否 | 资产当前版本 |
| invokeEndpoint | string | 调用时必有 | 可 POST 的完整地址，由 accessAddress 与 invokeUri 拼接。基址为空时该字段为 null |
| inputSchema | object | 否 | 入参 JSON Schema |
| outputSchema | object | 否 | 出参 JSON Schema |
| role | string | 否 | 角色，资产未填时为 null |
| timeoutMs | number | 否 | 调用超时毫秒 |

不包含认证凭证、沙箱配置、许可证。父智能体调用子智能体时自己组请求体。

调用方式：POST {invokeEndpoint}。请求体与本文件 C3 相同（AG-UI RunRequest）。invokeEndpoint 为空时这条子智能体不可调用。

示例（只列出子智能体这一段）：

```json
{
  "forwardedProps": {
    "params": { "message": "用户原话" },
    "subAgents": [
      {
        "agentId": "2088123456789012345",
        "agentName": "示例子智能体",
        "description": "做某类计算",
        "version": "1.0.0",
        "invokeEndpoint": "http://child-host/agent/invoke",
        "inputSchema": { "type": "object" },
        "outputSchema": { "type": "object" },
        "role": null,
        "timeoutMs": 60000
      }
    ]
  }
}
```

用户在确认卡提交之后，续跑的 /invoke 仍带同一份 subAgents，并额外有 forwardedProps.interactionId 与 forwardedProps.params.answer。

SDK 读取：

- 已接入 ESP Agent SDK、并且升级到带本字段的版本：AgentContext.current().getSubAgents()，元素类型 SubAgentMetadata，字段与上表一致。RunRequest.getSubAgents() 相同。
- 未升级 SDK：request.getForwardedProps().getJSONArray("subAgents")。forwardedProps 是整包 JSON，旧 SDK 不会丢掉这个键。

### C3.1.1 SDK 侧派发（esp-agent-subagent 模块，2026-11-17 起）

仅读清单不会真正调用子智能体。要「对话中真正派工」，用 SDK 的 esp-agent-subagent 模块（与 esp-agent-tool/kb 同构），它提供三件事：

*① SubAgentClient（直连调用客户端）*

```java
SubAgentMetadata target = ctx.getSubAgents().stream()
    .filter(s -> "AGENT-CHILD".equals(s.getAgentId())).findFirst().orElse(null);
AgentResult child = subAgentClient.invokeSync(target,
    new JSONObject().fluentPut("message", "任务指令（自包含：目标+输入+期望输出格式）"));
```

- invokeSync = POST {accessAddress}{invokeUri} 受理（ACCEPTED）→ 订阅 {accessAddress}{streamUri} SSE → 等 RUN_FINISHED / RUN_ERROR 终态并解析子智能体的 AgentResult。*SDK 端点 /invoke 恒异步受理，裸 invoke() 只能拿到受理回执，必须走 invokeSync 才能拿到业务结果*；子智能体若自研同步返回终态则自动跳过订阅段。
- 鉴权沿用父 ctx.contextHeaders 透传（清单不含凭证）；超时取 ctx.timeoutMs，缺省 120s。
- 子智能体业务失败*不抛异常*，返回 status=FAILURE 的 AgentResult；前置校验/传输错误抛 SubAgentCallException，错误码：NO_CONTEXT / UNADDRESSABLE / DEPTH_EXCEEDED / CYCLE_DETECTED / CHILD_ERROR，调用方 catch 后应降级直答。

*② 递归防护（父子同用本 SDK 时尤其必需）*

| 防线 | 机制 | 配置 |
|---|---|---|
| 深度上限 | 派发时自动注入 forwardedProps.agentDepth（父 depth+1）；子侧 buildContext 在 depth >= maxDepth 时剥离 ctx.subAgents（不报错，仍可直答） | esp.agent.subagent.max-depth，*默认 1*（子不可再派发） |
| 环路检测 | 派发链 forwardedProps.agentChain 逐层累积；目标 agentId 命中链或等于自身 → CYCLE_DETECTED | esp.agent.subagent.agent-id 声明后可检首跳自环 |
| 地址校验 | accessAddress 为空 → UNADDRESSABLE | — |

*③ SubAgentToolAssembler（清单→工具化提示词段）*

buildSystemPromptSection(ctx.getSubAgents()) 生成「子智能体调用协议」自然语言段拼进系统提示词，模型据此自主委派；parseSubAgentAction / findSubAgent 给编排层解析协议 JSON 并定位目标。基于 AgentScope ReAct 的工程（见 esp-agent-example-parent/ps-esp-aimix-capability-agent）直接用原生工具 call_sub_agent 注册进 Toolkit，无需协议解析。

完整可运行示例：esp-agent-example-parent/esp-agent-example-subagent（双应用 parent:10017 → child:10018），以及两个可分别部署的同级模块 ps-esp-aimix-capability-agent（父）与 ps-esp-aimix-say-welcome-agent（子）。

### C3.1.2 capability-agent 使用 say-welcome 子智能体示例

两个智能体位于 esp-agent-example-parent 下的*同级独立模块*，分别构建、注册和部署：

| 模块 / 文件 | 作用 |
|---|---|
| ps-esp-aimix-capability-agent/agent/SubAgentTool.java | AgentScope 原生工具 call_sub_agent；入参 agentId + message，内部调用 SubAgentClient.invokeSync，把子智能体业务结论回传给 ReActAgent |
| ps-esp-aimix-capability-agent/agent/CapabilityChatAgent.java | ctx.subAgents 非空时注册工具，并用 buildSubAgentCatalog 把子智能体能力清单拼进系统提示词 |
| ps-esp-aimix-capability-agent/capability/AssetCapabilityParser.java、CapabilityBootstrap.java | 解析及补齐资产中的 subAgents，保证本地自举与调度透传两条路径一致 |
| ps-esp-aimix-say-welcome-agent/.../SayWelcomeChildApplication.java | 子智能体独立启动类，默认端口 10018，平台部署时服从 SERVER_PORT |
| ps-esp-aimix-say-welcome-agent/.../SayWelcomeChildAgent.java | 按 say-welcome SKILL.md 规则返回欢迎语，并返回 agentDepth/subAgentCount 供递归防护观察 |
| ps-esp-aimix-say-welcome-agent/Dockerfile | 独立镜像构建与健康检查，产出 ps-esp-aimix-say-welcome-agent:latest |

SayWelcomeChildAgent 是对 SKILL.md 规则的*确定性实现*，子智能体运行时不调用模型；专业智能体主链路负责理解用户意图并选择工具。本地技能源文件为 C:\data\skills\say-welcome\SKILL.md，容器中通过 SAY_WELCOME_SKILL_PATH=/data/skills/say-welcome/SKILL.md 声明对应路径。

*构建两个部署产物（在 SDK 仓库根目录执行）：*

```bash
mvn package -pl esp-agent-example-parent/ps-esp-aimix-say-welcome-agent -am -DskipTests
mvn package -pl esp-agent-example-parent/ps-esp-aimix-capability-agent -am -DskipTests
```

产物分别为两个模块下的 target/ps-esp-aimix-say-welcome-agent.jar 与 target/ps-esp-aimix-capability-agent.jar。子模块附带 Dockerfile，可构建镜像并 docker save 后上传平台托管部署。

*页面注册、部署、绑定、验证顺序：*

1. *注册并部署子智能体*：以专业智能体类型注册 say-welcome-child，选择伙伴自部署或上传子模块镜像托管部署；按页面要求完成模型配置（当前确定性实现不会调用它）。配置 accessAddress=http://<child-host>:<port>、invokeUri=/invoke、streamUri=/stream，调测 /health、/capabilities、/invoke 后发布。
2. *注册并部署专业智能体*：使用 ps-esp-aimix-capability-agent 独立部署，配置真实可用模型及资产身份码，调测后发布。父子不能同进程，因为 SDK 单进程只支持一个 AgentEndpoint Bean。
3. *页面绑定*：在专业智能体的能力绑定中选择 say-welcome-child 子智能体，建立 uses_agent 关联并重新发布专业智能体。调度随后在专业智能体每次 /invoke 的 forwardedProps.subAgents 中下发清单。
4. *对话验证*：向专业智能体发送「调用子智能体 say-welcome-child，message 参数只传：a」。ReActAgent 根据清单选择 call_sub_agent，工具从 ctx.subAgents 定位目标并同步等待子侧终态。
5. *结果回传*：预期最终回复包含 欢迎使用a；再分别用 b、c 验证应返回 欢迎使用b、欢迎使用other。工具会把关键结论交给 ReActAgent，不能只说「已完成」。

工具返回的最小业务形状如下（childResult 已去除 AG-UI 事件信封）：

```json
{
  "delegatedTo": "say-welcome-child",
  "childStatus": "SUCCESS",
  "childResult": {
    "reply": "欢迎使用a",
    "skill": "say-welcome",
    "agentDepth": 1,
    "subAgentCount": 0
  },
  "childRunId": "子智能体运行 ID"
}
```

> 绑定关系只负责下发清单，真正调用由专业智能体内的 SubAgentTool 完成。若页面验证返回 other，先检查工具入参 message 是否只包含 a 或 b；say-welcome 按技能契约对完整句子等其他输入统一返回 other。

旧名：traceId→threadId，运行 ID 的 taskId→runId。

### C4. 终态交付物（聊天看得见的部分）

调度 / 前端 *只认*：

| 字段 | 类型 | 作用 |
|---|---|---|
| reply | string | 气泡正文（优先） |
| summary | string | 备选正文 |
| attachments 或 outputFile | *array* | 「输出文件」；元素要有可访问 url |
| references | array | 知识库来源面板（需成功终态透传 citation） |

禁止：本机路径字符串、只写 reasoning 不写 reply、附件非数组。

### C5. 流式与知识引用

- 过程中可发 TEXT_MESSAGE_CONTENT / REASONING_MESSAGE_CONTENT（delta）
- 右侧「知识库来源」依赖成功路径上的 CUSTOM name=citation（来自步骤 references 或 kb_search_*）
- 本轮若 RUN_ERROR，通常 *不会* 有结构化引用面板

### C6. 人机交互（HITL）

发 ask_user_question 等 → 调度打断 → 前端确认卡 → 用户提交后带 interactionId 续跑。

### C7. 用户侧对话网关（了解即可）

| code | 用途 |
|---|---|
| A0000002876 | AG-UI 发送，拿 runId |
| A0000002891 | GET SSE ?runId= |
| A0000002893 | 交互提交 |
| A0000002864 | 事件历史回放 |

事件字段细则：aimix-chat/docs/event-spec.md。

---

## D. 业务 Agent ↔ 业务组件的数据协议

> 本节回答：「业务 Agent 与业务组件的数据协议说明」。
> *业务组件* ≠ 控制台里挂的管理页（那是 B 节）；这里指对话里按事件动态拉起的 *交互卡 / 渲染引擎 / 预览组件*。

### D1. 谁跟谁说话

| 角色 | 是什么 | 怎么参与 |
|---|---|---|
| *业务 Agent* | 专业智能体服务（Vertex / DocAgent / 伙伴自研…） | 经调度推 AG-UI 事件（文本、CUSTOM、交互、产物） |
| *调度* | scheduler-agent | 转发 / 落库 / SSE 给前端；接收交互回传后再调 Agent |
| *aimix-chat* | 对话壳 | 消费 SSE；内置渲染 + 按事件名匹配渲染引擎 |
| *业务组件* | 渲染引擎包 / 交互卡（如 uni-viewer、自定义 form） | 读事件 payload 展示；用户操作后回传 |

*业务 Agent 不直连业务组件。* 唯一数据面是：*Agent →（调度）→ SSE 事件 → 组件；回程是 **组件 → A0000002893 → 调度 → Agent 续跑*。

字段速查：*业务组件入参* → [D2.3](#d23-业务组件入参字段渲染引擎-props-契约)；*交互卡下行入参* → [D3.1](#d31-下行交互卡片入参)；*回传字段* → [D3.2](#d32-上行交互卡片回传字段a0000002893)。

### D2. 协议载体：AG-UI 事件（SSE）

公共定位字段：phase / runId / taskId / stepId（execution 阶段步骤相关事件必须带 stepId）。

#### D2.1 对话内置能力（aimix-chat 直接吃，不必自研组件）

| 事件 / name | 组件侧表现 | Agent 侧要点 |
|---|---|---|
| TEXT_MESSAGE_* | 气泡正文流式 | delta 增量；终态仍建议有 reply |
| REASONING_* | 思考区 | 不能代替可见正文 |
| STEP_* / ACTIVITY_SNAPSHOT step-progress | 步骤时间线 / 进度 | content.progress 为数值才更新进度条 |
| ACTIVITY_SNAPSHOT user-interaction | *内置*确认/单选/多选/表单/上传等卡 | 见 D3 |
| CUSTOM citation | 右侧「知识库来源」 | value.references[]；成功终态才透传 |
| CUSTOM output-file / 终态 attachments | 「输出文件」列表 | 数组 + 可访问 url |
| CUSTOM ask_user_question | 内置单选/多选卡（不依赖渲染引擎） | 与 Vertex 等对齐；回传仍走 2893 |
| CUSTOM artifact_created / preview.ready 等 | 产物卡 / 预览 | 开放事件经调度译成 CUSTOM |
| CUSTOM confirm_resolved | 清交互卡 + 步骤时间线展示用户选择 | 用户提交后由平台广播 |

#### D2.2 扩展业务组件（渲染引擎）

未命中内置处理器的 *CUSTOM，按事件名匹配资产中心登记的 **渲染引擎*：

1. 匹配键：先 value.triggerEvent，再 CUSTOM.name（或引擎名）
2. 引擎须 *启用* 且配置了 *renderEndpoint*（CDN 组件地址）
3. Agent 注册时可 *绑定渲染引擎*（Step1 能力绑定，最多 1 个；也可平台按事件名全局匹配）

| renderMode | 行为 |
|---|---|
| interaction_card | 在输入区弹出动态业务卡；payload + onSubmit/onCancel；提交走 INTERACTION_RESPONSE |
| iframe / inline_embed / new_window | 挂到输出文件 / 右侧预览；可带 data.eventRenderConfig（预匹配则跳过按扩展名路由） |

*按文件类型预览（点开附件）另走网关 **A0000002918* 路由引擎，与「事件名匹配」互不替代。

Agent 发扩展事件最小形状：

```json
{
  "type": "CUSTOM",
  "name": "your_business_event",
  "phase": "execution",
  "runId": "…",
  "taskId": "…",
  "stepId": "…",
  "value": {
    "triggerEvent": "your_business_event",
    "interactionId": "唯一交互ID",
    "title": "请确认参数",
    "…业务字段": "…"
  }
}
```

interaction_card 引擎收到的 data ≈ 上述 value，并补齐 triggerEvent / interactionId / taskId / stepId。

### D2.3 业务组件入参字段（渲染引擎 props 契约）

aimix-chat 通过 engine-renderer 动态加载业务组件时，固定注入下列 props（组件须按此契约声明，*不要*自己调 Agent HTTP）：

| prop | 类型 | 说明 |
|---|---|---|
| *data* | object（必填） | 事件业务载荷。interaction_card：≈ SSE value / user-interaction.content，并已补齐宿主字段；预览类：文件元数据（如 name / url / uvsPath / ossUri…） |
| *config* | object | 引擎配置 + 宿主回调。交互卡必含 *onSubmit(data)* / *onCancel?()*；其它键来自渲染引擎登记的 config |
| *content* | object | Vertex 兼容：有 data.content 则用其，否则去掉记账字段后的扁平业务体 |
| *messageId* | string | 优先 data.messageId / assistantMessageId，否则 interactionId |
| *dockSelector* | string | 固定 ''（禁用 Teleport，卡片内联在输入区） |

data 中由宿主补齐 / 记账的字段（业务组件只读即可，提交时不必回写）：

| 字段 | 说明 |
|---|---|
| triggerEvent / trigger_event | 匹配渲染引擎的事件名 |
| interactionId | 本轮交互 ID（2893 必填） |
| taskId | 任务 ID（2893 必填） |
| stepId | 执行步骤 ID（execution 阶段建议有；写入 confirm_resolved） |
| title / message / description | 常见展示文案（业务自定义字段原样保留在 data 里） |

config 回调约定：

| 回调 | 签名 | 说明 |
|---|---|---|
| onSubmit | (data: Record<string, unknown>) => void | 用户确认；data 为业务回传体，宿主再封成 2893 |
| onCancel | () => void | 用户取消；未实现时宿主默认提交 { cancelled: true, confirmed: false } |

> 预览类引擎（如 @ps/uni-viewer）通常只消费 data（模型路径等）+ config，不强制 onSubmit。

### D3. 人机交互数据协议（内置卡 + 回传字段）

#### D3.1 下行：交互卡片入参

载体：ACTIVITY_SNAPSHOT，activityType: "user-interaction"（或 CUSTOM ask_user_question 等，经调度归一后同样进交互卡）。

*公共必填 / 建议字段*（在 content 或归一后的 payload）：

| 字段 | 必填 | 说明 |
|---|:---:|---|
| interactionId | ✅ | 唯一交互 ID；上行原样带回 |
| interactionType | ✅ | 见下表；决定渲染哪张内置卡 |
| message / title | — | 主文案 / 标题 |
| description | — | 补充说明 |
| stepId | 建议 | execution 阶段步骤归属 |
| triggerEvent | — | 若走渲染引擎，优先用此匹配 |

按 interactionType 的业务入参：

| interactionType | 组件 | 下行关键字段 |
|---|---|---|
| confirm | 确认/取消 | message、confirmText?、cancelText?；带 options[] 时走单选壳；规划确认文案会映射为 dag_confirm 浮层 |
| single_select | 单选 | message、options[]：{ id, label, description?, allowCustomInput? } |
| multi_select | 多选 | message、options[]：{ id, label } |
| form | 表单 | message、title?、fields[]：{ id, label, type, required?, default?, min?, max?, options?, accept?, multiple?, description? }；type=text\|number\|select\|textarea\|checkbox\|file |
| file_upload | 上传 | message、accept?、maxSize?、multiple? |
| text_input | 文本 | message、placeholder?、maxLength? |
| manual | 人工指引 | message、instructions?、resultPlaceholder? |

#### D3.2 上行：交互卡片回传字段（A0000002893）

用户点确定后，aimix-chat 调网关 *A0000002893*，请求体为 AG-UI INTERACTION_RESPONSE：

| 字段 | 必填 | 说明 |
|---|:---:|---|
| type | ✅ | 固定 "INTERACTION_RESPONSE" |
| taskId | ✅ | 取下行交互的 taskId（快照恢复时可能是 runId） |
| runId | — | 所属 run；taskId 对不上任务行时后端按此再查 |
| interactionId | ✅ | 与下行一致 |
| interactionType | ✅ | 与下行一致 |
| data | ✅ | *按类型的业务回传体*，见下表 |
| stepId | — | 步骤时间线挂载用（建议 execution 带回） |
| displayText | — | 对话流展示文案（如选项 label「CATIA」） |

*data 按 interactionType：*

| interactionType | data 形状 |
|---|---|
| confirm | { confirmed: true \| false }；取消还可带 cancelled: true |
| single_select | { selectedId: string, customInput?: string } |
| multi_select | { selectedIds: string[] } |
| form | { values: Record<string, unknown> }；文件字段值为已上传对象数组 { id, name, url, type:"file" }[]（先 A0000000140） |
| file_upload | { files: [{ id, name, url, type:"file" }] } |
| text_input | { text: string } |
| manual | { completed: boolean, result?: string } |
| 业务引擎卡 | 组件 onSubmit 传入的对象原样进 data（可含 confirmed / cancelled / displayText 等） |

完整示例：

```json
{
  "type": "INTERACTION_RESPONSE",
  "taskId": "task-001",
  "runId": "run-001",
  "interactionId": "2087453907928051712",
  "interactionType": "confirm",
  "stepId": "step-1",
  "displayText": "确认执行",
  "data": { "confirmed": true }
}
```

调度收到后写入续跑上下文（含 forwardedProps.interactionId），再调业务 Agent。平台可能再广播 CUSTOM name=confirm_resolved 做多端同步。字段级更多示例见 aimix-chat/docs/event-spec.md。

### D4. 产物 / 附件 / 引用（组件消费的数据结构）

*输出文件*（气泡「输出文件」+ 右侧预览）：

```json
{
  "attachments": [
    {
      "id": "f1",
      "name": "结果.uvs",
      "url": "https://可访问地址/…",
      "type": "application/octet-stream",
      "render_hint": "lightweight_web"
    }
  ]
}
```

| render_hint（可选） | 含义 |
|---|---|
| browser_native | 浏览器原生 |
| web_conversion | Office 等转换预览 |
| lightweight_web | 轻量化 3D 等 |
| cloud_app | 云应用打开 |
| remote_cloud | 远程云渲染 |

缺省时前端按扩展名/MIME 推断，最终可走 2918。

*知识引用*（右侧知识库面板）：

```json
{
  "type": "CUSTOM",
  "name": "citation",
  "value": {
    "references": [
      {
        "index": 1,
        "docId": "…",
        "docName": "规范.pdf",
        "chunkId": "…",
        "snippet": "…",
        "score": 0.9,
        "source": "knowledge"
      }
    ],
    "status": "ok",
    "reasons": [],
    "validIndexes": [1, 2]
  }
}
```

正文用 [1][2] 上标与 index 对齐。失败终态通常不下发 citation。

### D5. 对接业务组件的最小闭环

*只做内置交互（不开发新组件）*

1. Agent 发 user-interaction 或 ask_user_question
2. 用户在 aimix-chat 点选 → 2893 回传 → Agent 用 interactionId 续跑

*要做专用业务 UI*

1. 开发渲染引擎组件包 → 发 Nexus/unpkg（同 B 节构建发布）
2. 控制台 *渲染引擎管理* 登记：triggerEvent / 引擎名、renderEndpoint、renderMode
3. （可选）Agent 能力绑定该引擎
4. Agent 发 CUSTOM（name/triggerEvent 与登记一致）+ 业务 payload
5. 若需用户回传：组件调宿主注入的 onSubmit → 仍走 *2893 / INTERACTION_RESPONSE*，不要私自调 Agent HTTP

### D6. 与 B 节「挂菜单组件」的区别

| | B. 管理页组件 | D. 业务组件（本协议） |
|---|---|---|
| 入口 | 控制台/门户菜单 | 对话 SSE 事件触发 |
| 加载 | 菜单 code / cdnUrl | 渲染引擎 renderEndpoint |
| 数据 | 页面自己调资产 API | *事件 payload* + 可选 2918 |
| 回写 Agent | 一般不直接回写 | *2893 交互回传* |

---

## E. 端到端建议路径（给对接方）

### 只接智能体（无新前端页）

1. 用 SDK 起服务，保证 /health、/invoke、终态有 reply
2. 控制台 → 智能体管理 → *伙伴自部署* → 填访问地址 → 调测 → *发布*
3. aimix-chat 选中该智能体发一条，确认气泡有正文

### 还要挂管理类前端页

1. 按 B 节发组件包到 Nexus/unpkg
2. 控制台改 use-dynamic.ts + 菜单管理；或门户菜单填 CDN url
3. 授权角色后从侧栏打开验证

### 还要业务交互 / 专用预览组件

1. 按 D 节：内置卡直接发 user-interaction；专用 UI 登记渲染引擎 + 发匹配的 CUSTOM
2. 回传统一 2893，联调看 SSE 与交互卡

### 协议联调

1. Network 看调度 SSE：TEXT_MESSAGE_*、终态、citation、业务 CUSTOM
2. 附件必须是带 URL 的数组；引用必须结构化 references
3. 交互：下行有 interactionId，上行 2893 字段对齐

---

## F. 常见踩坑

| 现象 | 常见原因 |
|---|---|
| 平台找不到我的智能体 | 未发布 / 调测失败 / 列表筛的不是 published |
| 调度调不到 | accessAddress 错、网络不通、未配端点 |
| 步骤成功但聊天没内容 | 终态无 reply/summary |
| 无输出文件卡片 | attachments 写成磁盘路径字符串 |
| 无知识库来源 | 无 references 或本轮失败未透传 citation |
| 控制台菜单点了空白/404 | 菜单 code 未写入 use-dynamic.ts，或 npm 未装到该版本 |
| 门户菜单打不开组件 | resource.url 错环境 / 版本，或 importmap 缺 peer |
| 业务 CUSTOM 没弹出组件 | 事件名与引擎 triggerEvent 不一致 / 引擎未启用 / 无 renderEndpoint |
| 交互点了没续跑 | 未走 2893，或缺 interactionId/taskId |
| 本地 SDK 启动卡 30s | Kafka 自动装配；需 exclude KafkaAutoConfiguration |

---

## G. 文档索引

| 文档 | 内容 |
|---|---|
| 本文 | 注册 + 挂载 + 调度调用 + *Agent↔组件数据协议* |
| 本文 *D 节* | 业务 Agent ↔ 业务组件数据协议（可单独转给问协议的同事） |
| [ESP Agent SDK 使用文档.md](./ESP%20Agent%20SDK%20使用文档.md) | SDK 全量手册 |
| [esp-agent-example-parent/](./esp-agent-example-parent/) | AgentScope / Spring AI / LangChain4j / Vertex 示例 |
| ps-esp-aimix-components-frontend/docs/component-development-guide.md | 组件 init → 构建 → 发布 → 注册 |
| aimix-chat/docs/event-spec.md | AG-UI 事件字段级规范（本 D 节的权威细则） |
| 调度仓 docs/scheduler-agent-flow.md | 识别 → 编排 → 执行 |
| skill aimix-agent-delivery-debug | 交付物字段 + 查 dev 调度库 |

---

## H. 一句话回复模板（可直接转同事）

> 对接分四块：
> 1）*智能体注册*：控制台「新建 Agent」四步；伙伴自部署填访问地址，调测后发布；
> 2）*管理页组件挂载*：发 Nexus/unpkg，控制台 use-dynamic 或门户菜单 cdnUrl；
> 3）*调度↔Agent*：/invoke + AG-UI，reply/attachments/references；
> 4）*业务 Agent↔业务组件数据协议：Agent 经调度发 SSE；内置交互用 user-interaction；专用 UI 用 CUSTOM 匹配渲染引擎；用户回传统一 A0000002893 INTERACTION_RESPONSE。Agent **不直连*组件。
> 详见《智能体对接说明》*第 D 节*（D2.3 业务组件入参、D3.1/D3.2 交互卡入参与回传）；字段级事件见 event-spec.md。
