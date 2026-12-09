# AIMIX Agent SDK 开发指导

编写日期：2026-12-08
适用对象：开发、改造并接入 AIMIX 平台的专业业务 Agent。
依据仓库：D:\aimix-code\ps-esp-aimix-agent-sdk
源码基线：main，提交 3af0182919574242ccf52fa03c8e7ed3647e3d8a，SDK 版本 1.0.22-SNAPSHOT。

本文依据仓库文档、端点实现、配置类及示例工程整理。发生差异时，SDK 行为按上述提交的源码说明；平台注册、界面展示和审核规则按接入文档说明，并在目标环境联调确认。相同 SNAPSHOT 版本的远端制品可能与本地提交不同。

文中“必须”表示接口契约或接入所需条件；“建议”表示实施建议；“按需”表示声明了对应能力才需要实现。本文中的最小工程和命令用于后续开发，本次未编译、启动、调用真实模型或执行部署。

## 1. 开发目标与职责

开发目标是交付一个能被平台发现、调用、跟踪并展示结果的业务服务。先完成 POST /invoke → GET /stream → 业务终态，再接入模型、工具、Skill 和业务产物。

| 参与方 | 主要职责 |
| --- | --- |
| 平台资产中心 | 注册 Agent、管理模型和能力绑定、提供部署地址及发布状态 |
| 调度服务 | 组装运行请求、选择 Agent、订阅事件、向对话界面转发结果 |
| SDK | 提供标准端点、构建运行上下文、调度异步任务、管理事件存储和默认终态 |
| 业务 Agent | 校验业务输入、执行专业逻辑、调用平台能力、产生可交付结果、落实已声明的控制能力 |
| 前端对话组件 | 消费平台事件并展示文本、文件、引用和交互卡片 |

平台对话主链路由前端连接调度服务，再由调度调用业务 Agent。业务组件通过平台交互入口回传用户操作。

### 1.1 技术基线与选型

| 项目 | 当前仓库基线 | 说明 |
| --- | --- | --- |
| Java | 17 | SDK 主工程及常规示例 |
| Spring Boot | 3.5.10 | MVC 或 WebFlux 二选一作为宿主 Web 栈 |
| SDK | com.poissonsoft:esp-agent-all-starter:1.0.22-SNAPSHOT | 使用 esp-agent-bom 管理 SDK 子模块版本 |
| AgentScope | 2.0.3，按需 | 需要 ReAct、平台工具适配时增加 esp-agent-agentscope-starter |
| LangChain4j 示例 | 1.20.1 / Boot 3.5.10 / Java 17 | 可选框架路线 |
| Spring AI 示例 | 2.0.2 / Boot 4.1.0 / Java 21 | 独立技术基线，不能直接混入下文的 Boot 3.5 工程 |

SDK 不要求每个业务 Agent 都使用 AgentScope，也不要求业务无关的数据库、Skill 或子智能体。已有其他语言服务可以按相同 HTTP 契约接入；本文实现步骤采用 Java SDK。

## 2. 标准接口及实现边界

以下路径相对于 Agent 服务基址。平台登记基址和路径时，避免重复拼接 /invoke。

| 方法与路径 | 接入要求 | 开发方工作 |
| --- | --- | --- |
| POST /invoke | 必须，业务执行入口 | 继承 AbstractAgentEndpoint，实现 doInvoke(RunRequest) |
| GET /stream?threadId=...&runId=... | 异步主链路需要 | SDK 自动订阅任务事件，通常无需实现；业务翻译可用 AgentStreamExtension |
| GET /health | 必须可用 | SDK 默认返回 healthy；按实际服务就绪情况重写 |
| GET /capabilities | 必须可用 | 建议重写，声明 Agent 身份和能力；SDK 默认声明为空 |
| POST /cancel | 按需 | 默认返回 NOT_IMPLEMENTED；实际取消由业务方实现 |
| POST /stream | 按需，独立流式场景 | 实现 doStreamAgui()；未实现返回 STREAM_NOT_SUPPORTED |

正常装配了 AsyncAgentTaskService 时，HTTP POST /invoke 创建任务并立即返回 ACCEPTED + runId，业务逻辑在 SDK 工作线程执行。doInvoke() 本身可以直接完成业务并返回最终结果。

GET /stream 用于订阅上述任务，threadId 和 runId 都要提供。POST /stream 使用完整 RunRequest，不走上述异步任务创建流程，但请求仍要带 threadId/runId 并满足同样的入口校验。不能将“不创建任务”理解为“不需要 runId”。

装配核查：当前 AgentEndpointSupport 在缺少异步服务时会回退为同步调用。启动成功后，要确认实际存在 AgentTaskStore、AsyncAgentTaskService，并用请求验证 ACCEPTED → 订阅终态。

## 3. 最小 Java 工程

本示例返回用户输入，用于验证 HTTP、上下文、异步任务和结果展示。专业业务逻辑按第 5 章替换。

### 3.1 工程结构

在独立业务工程中组织以下文件，不需要修改 SDK 源码：

```text
my-business-agent/
├── pom.xml
└── src/main/
    ├── java/com/poissonsoft/aimix/agent/demo/
    │   ├── DemoAgentApplication.java
    │   └── DemoBusinessAgent.java
    └── resources/
        ├── application.yml
        └── application-local.yml
```

### 3.2 pom.xml

下面采用 Boot 3.5.10、Java 17 和 MVC。私有依赖的访问凭证按团队方式配置在 Maven settings.xml 中。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>3.5.10</version>
        <relativePath/>
    </parent>
    <groupId>com.poissonsoft</groupId>
    <artifactId>my-business-agent</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <properties>
        <java.version>17</java.version>
        <esp.agent.version>1.0.22-SNAPSHOT</esp.agent.version>
    </properties>
    <dependencyManagement>
        <dependencies>
            <dependency>
                <groupId>com.poissonsoft</groupId>
                <artifactId>esp-agent-bom</artifactId>
                <version>${esp.agent.version}</version>
                <type>pom</type>
                <scope>import</scope>
            </dependency>
        </dependencies>
    </dependencyManagement>
    <dependencies>
        <dependency>
            <groupId>com.poissonsoft</groupId>
            <artifactId>esp-agent-all-starter</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-web</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>
    <repositories>
        <repository>
            <id>ps-releases</id>
            <url>https://nexus.poissonsoft.com/repository/ps-releases/</url>
            <releases><enabled>true</enabled></releases>
            <snapshots><enabled>false</enabled></snapshots>
        </repository>
        <repository>
            <id>ps-snapshots</id>
            <url>https://nexus.poissonsoft.com/repository/ps-snapshots/</url>
            <releases><enabled>false</enabled></releases>
            <snapshots><enabled>true</enabled></snapshots>
        </repository>
    </repositories>
    <build>
        <finalName>my-business-agent</finalName>
        <plugins>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
```

只有使用 AgentScope 时，才额外增加 com.poissonsoft:esp-agent-agentscope-starter。如果选择 WebFlux，将 spring-boot-starter-web 替换为 spring-boot-starter-webflux，并按该栈检查依赖与运行行为。

### 3.3 application.yml

```yaml
server:
  port: ${SERVER_PORT:10020}

spring:
  application:
    name: my-business-agent

esp:
  agent:
    gateway-base-url: ${ESP_AGENT_GATEWAY_BASE_URL}
    agent-id: ${ESP_AGENT_AGENT_ID:demo-business-agent}
    default-timeout: 120000
    auth:
      type: ${ESP_AGENT_AUTH_TYPE:platformToken}
    task:
      core-pool-size: 4
      max-pool-size: 16
      queue-capacity: 100
      task-expire-ms: 3600000
      default-timeout-ms: 600000
      sse-timeout-ms: 0
```

demo-business-agent 仅用于本地标识。部署时将 Agent 身份、网关和认证方式与平台登记信息对齐；平台资产 ID、系统生成的 OID、服务声明的身份字符串分别按对应字段传递。

以上配置采用 platformToken，会校验入口 Authorization: Bearer ...。如果平台注册为 API Key，将 esp.agent.auth.type 设为 apiKey，同时配置 esp.agent.auth.api-key-header 和 esp.agent.auth.api-key-value，与平台出站请求保持一致。

### 3.4 application-local.yml

以下配置用于本地验证。未使用 Kafka 时显式排除自动装配，使用 SDK 的日志降级实现。

```yaml
spring:
  autoconfigure:
    exclude:
      - org.springframework.boot.autoconfigure.kafka.KafkaAutoConfiguration

esp:
  agent:
    auth:
      type: none
```

接入环境按实际契约启用认证和审计，使用对应部署配置。SDK 自身的认证默认值为 none；本文主配置显式选择了 platformToken。

### 3.5 启动类

```java
package com.poissonsoft.aimix.agent.demo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class DemoAgentApplication {
    public static void main(String[] args) {
        SpringApplication.run(DemoAgentApplication.class, args);
    }
}
```

### 3.6 最小业务实现

```java
package com.poissonsoft.aimix.agent.demo;

import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import com.poissonsoft.agent.enums.ResultStatusEnum;
import com.poissonsoft.agent.request.RunRequest;
import com.poissonsoft.agent.result.AgentError;
import com.poissonsoft.agent.result.AgentResult;
import com.poissonsoft.agent.starter.endpoint.AbstractAgentEndpoint;
import com.poissonsoft.agent.starter.endpoint.CapabilitiesResponse;
import com.poissonsoft.agent.task.TaskEventPublisher;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class DemoBusinessAgent extends AbstractAgentEndpoint {
    private final String agentId;

    public DemoBusinessAgent(
        @Value("${esp.agent.agent-id:demo-business-agent}") String agentId) {
        this.agentId = agentId;
    }

    @Override
    protected AgentResult doInvoke(RunRequest request) {
        String message = extractText(request);
        if (message == null || message.isBlank()) {
            return AgentResult.builder()
                .status(ResultStatusEnum.FAILURE)
                .error(AgentError.builder()
                    .code("MESSAGE_REQUIRED")
                    .message("请提供需要处理的文本")
                    .build())
                .build();
        }

        TaskEventPublisher publisher = TaskEventPublisher.current();
        if (publisher != null) {
            publisher.publishProgress(new JSONObject()
                    .fluentPut("step", "processing")
                    .fluentPut("progress", 50));
        }

        // 在这里替换为专业业务逻辑。
        return AgentResult.builder()
            .status(ResultStatusEnum.SUCCESS)
            .result(new JSONObject()
                .fluentPut("reply", "已收到：" + message)
                .fluentPut("attachments", new JSONArray()))
            .build();
    }

    private String extractText(RunRequest request) {
        JSONObject params = request.getParams();
        String text = params != null ? params.getString("message") : null;
        if (text != null && !text.isBlank()) {
            return text;
        }
        JSONArray messages = request.getMessages();
        if (messages != null) {
            for (int i = messages.size() - 1; i >= 0; i--) {
                JSONObject message = messages.getJSONObject(i);
                if (message != null && "user".equals(message.getString("role"))
                    && message.get("content") instanceof String content
                    && !content.isBlank()) {
                    return content;
                }
            }
        }
        return null;
    }

    @Override
    public CapabilitiesResponse capabilities() {
        return CapabilitiesResponse.builder()
            .agentId(agentId)
            .capabilities(new JSONObject()
                .fluentPut("type", "business_agent")
                .fluentPut("description", "业务 Agent 接入示例"))
            .skills(new JSONArray())
            .build();
    }
}
```

模板方法自动绑定并清理上下文、补齐 threadId/runId/durationMs，并尝试从 capabilities() 回填 agentId。示例使用默认 AUTO 生命周期和默认健康响应。接入实际模型、工具后，应补充业务就绪检查。

上述文本提取只覆盖 params.message 和纯文本 user 消息。多模态、工具消息和历史对话应按业务契约处理；AgentScope 可参考 AgentScopeSseHelper.buildUserMessage(request)。

## 4. 请求协议与输入校验

### 4.1 字段分层

| 所在位置 | 字段 | 使用要求 |
| --- | --- | --- |
| 顶层 | threadId、runId | 非空字符串；新任务使用新的 runId，已有 runId 再次提交会被拒绝 |
| 顶层 | messages | 对话消息；明确需要哪些角色、历史和内容块 |
| 顶层 | tools | ESP 工具连接器元数据，包含嵌套子工具；区别于模型请求里的 function calling 定义 |
| 顶层 | context、state、resume | 按 AG-UI 和业务恢复协议使用 |
| 顶层 | forwardedProps | ESP 运行参数容器 |
| forwardedProps | params、task、metadata | 业务参数、任务说明、组织和提交信息 |
| forwardedProps | models、skills、knowledgeBases、prompts | 平台下发的绑定资产 |
| forwardedProps | contextHeaders | 后续平台请求需要的认证、租户和路由上下文 |
| forwardedProps | attachments、stepsOutput、currentStep | 输入附件、前序输出、当前步骤 |
| forwardedProps | timeoutPerTask | 单任务超时，单位为秒，提供时必须大于 0 |
| forwardedProps | subAgents、interactionId | 子智能体清单和人工交互恢复标识，按需 |
| forwardedProps | licenseToken、resourceToken、callbackUrl | 平台运行凭据及回调地址，按下发契约使用 |

RunRequest.validate() 已检查入口 ID、超时及部分资产结构。例如工具项要求 toolId/connectorId/connectorType/timeoutMs/tools，子工具要求 name/inputSchema，非 API 子工具还要求 description；Prompt 提供时要求 templateContent。业务字段仍需在业务 Agent 校验。

### 4.2 最小请求示例

```json
{
  "threadId": "demo-thread-001",
  "runId": "替换为每次新生成的运行ID",
  "messages": [
    { "id": "user-001", "role": "user", "content": "请处理这条任务" }
  ],
  "tools": [],
  "forwardedProps": {
    "params": { "message": "请处理这条任务" },
    "timeoutPerTask": 120
  }
}
```

此请求适合验证最小示例。接入真实模型和工具时，使用平台实际下发的资产和上下文请求头。

## 5. 专业能力开发

### 5.1 模型调用

从运行上下文选择模型资产，通过 PlatformModelService 或框架对应的上下文模型工厂调用。AgentScope 的 ContextAwareModelFactory 默认使用下发模型列表中的第一个模型；无模型资产会报错。

下面是 doInvoke() 中的扩展片段，modelService 需通过构造方法注入。所需类型来自 com.poissonsoft.agent.context.AgentContext、com.poissonsoft.agent.model.model、com.poissonsoft.agent.model.service 及 java.util。

```java
AgentContext ctx = AgentContext.current();
if (ctx.getModels() == null || ctx.getModels().isEmpty()) {
    throw new IllegalStateException("未下发模型资产，请检查平台注册绑定");
}
Long modelId = ctx.getModels().get(0).getModelId();
if (modelId == null) {
    throw new IllegalStateException("模型资产 modelId 为空");
}
ModelInvokeParam param = ModelInvokeParam.builder()
    .messages(List.of(
        Map.<String, Object>of("role", "system", "content", "你是业务分析助手"),
        Map.<String, Object>of("role", "user", "content", "待处理的业务问题")))
    .maxTokens(1024)
    .traceId(ctx.getThreadId())
    .build();
ModelInvokeResult output = modelService.invoke(modelId, param);
return AgentResult.builder()
    .status(ResultStatusEnum.SUCCESS)
    .result(new JSONObject().fluentPut("reply", output.getContent()))
    .build();
```

当前 ModelInvokeParam 仍有 traceId 字段，上面的 .traceId(...) 与源码一致；外层 AG-UI 请求继续使用 threadId。不要将两类 DTO 的字段机械替换。

### 5.2 AgentScope 与提示词

需要模型自主选择工具时，可参考 ps-esp-aimix-capability-agent：

1. 读取当前 AgentContext，按实际需要补齐平台资产。
2. 用 EspToolkitFactory.buildToolkit(ctx) 构建本次调用的工具集。
3. 用 ContextAwareModelFactory.getModel(ctx) 获取模型。
4. 组装角色职责、行为约束、工具说明和当前任务上下文。
5. 执行 ReAct，将事件交给 AgentScopeEventPublisher，最终返回 result.reply。

系统 Prompt 应说明任务目标、输入输出、限制和工具选择规则。缺少必需业务参数时发起澄清；工具调用参数按实际 Schema 填写。示例工程采用“平台 Prompt 资产优先、内置提示词兜底，并追加工具约束”，这是示例实现，SDK 没有强制所有 Agent 使用这一优先级。

### 5.3 工具调用

- 使用平台下发的连接器和子工具信息，通过 PlatformToolService 或 SDK 适配器调用。
- params 按子工具 inputSchema 组织；CLI flag 参数名保留连接器定义的前缀。
- 按工具定义执行前置操作。例如远端 CLI 需要先上传输入文件，再使用上传返回的远端路径。
- 工具返回 PENDING 时，继续查询终态；使用 AgentScope 平台工具适配器可复用其轮询逻辑。
- 返回值要区分受理、完成和业务失败；ACCEPTED/PENDING 不能当作业务成功。

工具网关负责连接器执行及 CLI 命令组装，业务 Agent 负责业务意图和参数。沙箱命令执行是另一条按需能力，应遵循该沙箱的输入和凭据契约。

### 5.4 Skill、知识库与附件

Skill 分为可通过端点调用的技能和本地技能包。只有 SKILL.md 不会自动产生 HTTP、CLI 等执行能力，需要同时提供工具和可读的技能仓库。

启用 Skill 同步时，在 esp.agent 下增加配置：

```yaml
esp:
  agent:
    agent-token: ${ESP_AGENT_AGENT_TOKEN}
    skill-sync:
      enabled: true
      base-dir: /data/skills
      sync-on-startup: true
      interval-ms: 300000
      ttl-ms: 300000
      download-timeout-ms: 120000
      max-bytes: 104857600
```

这里是对主配置的合并片段，保留已有网关等配置，避免重复声明 YAML 根键。同步与本地技能仓库共用目录；同步目录由平台内容维护。环境变量名在本文中通过占位符显式映射，部署时与实际注入项对齐。

知识库检索可使用 PlatformKnowledgeBaseService，需要展示来源时保留结构化 references。输入附件从 forwardedProps.attachments 获取；AgentScope 消息构建助手会补充文件元数据及图片内容块，PDF、Word 等文件内容处理仍需相应工具或业务实现。

## 6. 结果与可见交付物

### 6.1 统一结果

| 状态 | 含义 |
| --- | --- |
| ACCEPTED | 已受理，后续仍需等待业务终态 |
| SUCCESS | 业务成功完成 |
| FAILURE | 业务失败，提供 error.code/message |
| PARTIAL | 部分完成，明确已完成内容和剩余问题，并核对平台消费方式 |

正文放在 result.reply，或接入文档支持的备选 result.summary。thinking/reasoning 只用于过程展示。SDK 不会把任意 answer/message 自动转换成平台可见正文。

成功结果示例：

```json
{
  "status": "SUCCESS",
  "agentId": "demo-business-agent",
  "threadId": "demo-thread-001",
  "runId": "demo-run-001",
  "durationMs": 1234,
  "result": {
    "reply": "分析已完成，报告见附件。",
    "attachments": [
      {
        "id": "file-001",
        "name": "分析报告.pdf",
        "url": "https://files.example.com/report.pdf",
        "type": "application/pdf",
        "render_hint": "browser_native"
      }
    ]
  }
}
```

文件地址为格式示例，实际结果使用已上传并可由目标用户访问的 URL。附件通过 PlatformFileService、沙箱下载服务或已接入的文件服务取得地址后，再组织返回数组。

### 6.2 事件与引用

- 文本流使用 TEXT_MESSAGE_*；需要时增加工具、推理和步骤事件。
- 成功完成和失败分别按 RUN_FINISHED/RUN_ERROR 收尾，错误信息提供可读原因。
- 知识库来源按接入文档使用 CUSTOM name=citation 和 value.references[]，正文引用编号与来源编号对齐。
- 最终附件使用 attachments 或契约支持的 outputFile 数组，包含可访问 url。
- 业务只返回进度达到 100% 仍不足以完成交付，还需要统一结果和终态。

## 7. 生命周期、超时和监控

### 7.1 AUTO 与 MANUAL

优先使用默认 AUTO：SDK 创建任务、标记运行、执行 doInvoke()、写入成功或失败终态；业务方法不重复创建任务或调用 finishTask()。

只有需要把业务派发到自己的后台任务时，才使用 MANUAL：重写 getTaskLifecycleMode() 返回 TaskLifecycleMode.MANUAL；当前 HTTP 链路下 SDK 仍创建任务并标记运行，Agent 返回 ACCEPTED 后，由自己的后台任务完成终态收口。

当前源码中，两种模式的 FAILURE 都由 SDK 收口；MANUAL + SUCCESS/PARTIAL 也会由 SDK 收口。自管后台任务必须覆盖成功、失败和中断，避免返回 ACCEPTED 后任务一直悬挂。用 ctx.isTaskManagedBySdk() 区分 SDK 托管调用和直接调用场景，避免重复创建或更新任务。

### 7.2 当前超时配置

| 配置或字段 | 单位 | 当前行为 |
| --- | --- | --- |
| forwardedProps.timeoutPerTask | 秒 | 传入且大于 0 时作为任务 watchdog 超时来源 |
| esp.agent.task.default-timeout-ms | 毫秒 | 未提供任务超时时使用，默认 600000 |
| esp.agent.default-timeout | 毫秒 | SDK 网关调用默认超时，默认 120000；区别于任务 watchdog |
| esp.agent.task.sse-timeout-ms | 毫秒 | 默认 0，连接通过终态、心跳等管理；正数可限制连接时长 |
| esp.agent.task.task-expire-ms | 毫秒 | 任务数据存活时间，默认 3600000 |
| esp.agent.tool-poll-interval-ms | 毫秒 | 工具查询间隔，默认 2000 |

根据任务耗时对齐平台注册策略、调度超时、SDK watchdog、下游请求和反向代理配置。SSE 连接默认不设置固定超时，不代表任务、模型请求或网络代理均无限等待。

### 7.3 上下文、进度与任务存储

- 在 SDK 模板绑定的范围内读取 AgentContext.current()；自建线程和 Reactor 链显式传递所需上下文。
- TaskEventPublisher 使用普通 ThreadLocal。需要在异步回调中发事件时，先在 doInvoke() 线程捕获 publisher，再显式交给回调；不要假定回调线程的 current() 一定有值。
- AgentScope 模型流参考现有示例，将上下文写入 ContextAwareHttpTransport.CONTEXT_KEY 对应的 Reactor Context。
- 当前 Redisson 存储在具有相关类和 RedissonClient Bean 时自动装配；内存兜底在缺少 RedissonClient 类时装配。只有依赖类但没有客户端 Bean 时，需要检查是否缺少任务存储。
- 多实例应使用共享任务存储，使受理与 SSE 订阅可以落在不同实例。内存存储适合单进程验证。

### 7.4 区分三类监控信号

/health 表示服务可用性，SSE 注释心跳维持连接，任务心跳和业务进度表达任务是否存活及当前阶段，分别验证。SDK 的开始/完成回调不等于已经实现周期业务心跳。

既有《平台智能体开发注意事项-v2.3》整理的指南将 L1 任务心跳列为要求、L2 进度和 L3 资源上报列为推荐。实际接入时按目标平台的监控契约落实 report_method/report_endpoint/report_interval_sec/progress_stages，确认首次上报及运行期上报能被消费。该指南描述的平台默认阈值和动态续期能力，本次未核实部署行为。

## 8. 按需能力

### 8.1 人机交互与恢复

需要用户确认或补充参数时，按平台事件协议发送交互，提供唯一 interactionId、交互类型及必要的任务、步骤标识。用户在对话界面提交后，通过 A0000002893 / INTERACTION_RESPONSE 回传，由调度携带 forwardedProps.interactionId 等信息再次调用 Agent。

具体回答在续跑请求中的承载位置要与调度契约对齐；接入文档对子智能体续跑示例使用 forwardedProps.params.answer。业务方需要保存并恢复执行状态，避免重复执行已经完成或具有副作用的操作。

### 8.2 子智能体

平台绑定的子智能体清单从 forwardedProps.subAgents 下发，父 Agent 负责选择和调用。使用 SubAgentClient.invokeSync(...) 可完成“受理 → 订阅 → 获取业务终态”。普通受理回执只能说明请求已接收。

沿用 SDK 的深度和环路检测，默认最大派发深度为 1。目标无地址、超时、传输错误及子任务业务失败分别处理；子智能体资产 ID 在 JSON 中按字符串传输。

### 8.3 业务渲染组件

内置文本、文件、引用和交互卡先使用现有平台能力。需要专用 UI 时，按接入文档登记渲染引擎、对齐 CUSTOM.name/triggerEvent 和业务 payload；组件使用宿主提供的提交回调回传平台。

仓库接入文档与既有 v2.3 指南对“Agent 是否直接绑定渲染引擎”的表述存在差异：接入文档包含绑定及全局事件匹配，指南强调平台按渲染提示路由。具体采用哪条链路，以当前平台资产配置和事件路由确认，不能假定两份说明已统一。

## 9. 本地验证步骤

### 9.1 编译和启动

以下命令在实际创建的业务工程目录执行。先确认 Java 17、Maven 和私有仓库可用。

```powershell
java -version
mvn -version
mvn clean verify
```

启动最小示例：

```powershell
$env:ESP_AGENT_GATEWAY_BASE_URL = 'http://127.0.0.1:19090'
mvn spring-boot:run '-Dspring-boot.run.profiles=local'
```

这个占位网关地址仅供最小文本示例启动使用，该示例不调用网关；测试真实平台能力时改为实际可用地址，并提供对应资产和凭据。

### 9.2 请求和订阅

在另一个 PowerShell 终端执行，临时请求文件放在约定目录。

```powershell
$agentGuideCheckDir = 'D:\aimix-code\.check-screens'
New-Item -ItemType Directory -Path $agentGuideCheckDir -Force | Out-Null
$agentGuideRunId = [guid]::NewGuid().ToString()
$agentGuideThreadId = 'demo-thread-001'
$agentGuideRequestPath = Join-Path $agentGuideCheckDir 'agent-guide-request.json'
$agentGuideRequest = @{
    threadId = $agentGuideThreadId
    runId = $agentGuideRunId
    messages = @(@{ id = 'user-001'; role = 'user'; content = '你好，Agent' })
    tools = @()
    forwardedProps = @{
        params = @{ message = '你好，Agent' }
        timeoutPerTask = 120
    }
}
$agentGuideJson = $agentGuideRequest | ConvertTo-Json -Depth 10
[System.IO.File]::WriteAllText(
    $agentGuideRequestPath, $agentGuideJson, [System.Text.UTF8Encoding]::new($false))

curl.exe -sS 'http://127.0.0.1:10020/health'
curl.exe -sS 'http://127.0.0.1:10020/capabilities'
curl.exe -sS -X POST 'http://127.0.0.1:10020/invoke' `
    -H 'Content-Type: application/json' --data-binary "@$agentGuideRequestPath"
curl.exe -N "http://127.0.0.1:10020/stream?threadId=$agentGuideThreadId&runId=$agentGuideRunId"
```

预期：健康检查返回 healthy；能力声明包含 Agent 身份；调用返回 ACCEPTED 及对应 runId；订阅最终收到 RUN_FINISHED，终态业务结果中含 reply: 已收到：你好，Agent。任务很快完成时，订阅可以通过已保存事件获取结果。

缺少 threadId/runId 应触发校验错误；复用已经创建的 runId 应返回 DUPLICATE_RUN_ID。测试失败分支时生成新 runId 并将业务文本设为空，检查业务错误能形成 RUN_ERROR 终态。

检查后删除本次临时请求文件；如另做浏览器检查，也删除本次在 .check-screens 中生成的截图：

```powershell
Remove-Item -LiteralPath $agentGuideRequestPath
```

### 9.3 分层验证范围

| 层次 | 至少确认的结果 |
| --- | --- |
| 接入外壳 | 入口校验、受理回执、任务订阅、成功和失败终态 |
| 真实业务 | 输入输出、边界条件、模型与工具真实调用、文件及引用可访问 |
| 控制能力 | 已声明的取消、超时、交互恢复和子智能体调用实际生效 |
| 部署链路 | 认证、上下文透传、多实例任务订阅、监控上报 |
| 平台聊天 | 选中已发布 Agent，正文、文件、引用及交互能正确展示和回传 |

本地文本回显、Mock 模型或孤立 HTTP 请求的结果，只覆盖对应层次的验证。

## 10. 注册、部署与交付

### 10.1 注册准备

按仓库《智能体对接说明》的四步流程：Agent 信息 → 部署信息 → 连通调测 → 发布审核。

- 基础资料：名称、版本、简介、能力标签、提供方、安全等级、业务领域和服务范围；OID 保存后由平台生成。
- 模型与 Prompt：填写系统 Prompt，至少绑定一个已发布模型；Skill、工具、知识库和子智能体按业务需要绑定。
- 部署信息：伙伴自部署填写平台可达的服务基址和相对端点；平台托管按实际流程交付包或镜像及资源配置。
- 调用策略：明确超时、并发、重试、监控方式和阶段，以及是否支持取消或暂停。
- 连通调测：通过健康、能力和调用探测，完成发布，再从聊天入口验证。

### 10.2 部署要求

1. 应用端口读取 SERVER_PORT 等实际注入配置，健康检查和容器监听使用同一端口。
2. 配置真实平台网关、Agent 身份及认证方式；只有启用 Skill 同步时才需要对应同步令牌和目录。
3. 多实例接入共享任务存储，并核查任务和异步服务实际装配。
4. 有审计要求时配置目标 Kafka；本地排除配置与接入环境分开管理。
5. 输出文件使用平台或用户可访问的存储地址，确认目标环境的下载和预览权限。
6. 发布后从真实平台聊天发起调用，验证调度确实选中该 Agent，并检查业务终态和已声明能力。

### 10.3 交付清单

- [ ] 业务代码、依赖版本、配置模板及启动说明。
- [ ] 输入输出 Schema、能力声明和业务错误码。
- [ ] 部署制品、资源需求、端口及必要环境变量说明。
- [ ] 可见正文、附件和引用样例；涉及交互时提供恢复协议。
- [ ] 相关业务测试及接口、平台联调的实际结果，明确未覆盖项。
- [ ] 平台登记信息、能力绑定和发布状态与已部署服务一致。

## 11. 已核实的文档差异

| 容易误用的说明 | 当前源码或接入边界 |
| --- | --- |
| README 中仍描述旧的 Accessor/运行时层和 TODO 骨架 | 现有业务入口使用 AgentContext 及各平台服务；以实际模块和类为准 |
| 工具资产也放在 forwardedProps.tools | 当前 RunRequest.getToolMetadataList() 读取顶层 tools |
| 请求中继续使用 traceId/taskId | AG-UI 入口使用 threadId/runId；内部模型 DTO 等保留的旧命名要分别对照 |
| ModelInvokeParam.builder().threadId(...) | 当前 DTO 字段是 traceId，使用 .traceId(ctx.getThreadId()) |
| 任务超时沿用 forwardedProps.timeoutMs | 当前构建上下文和 watchdog 使用 timeoutPerTask，单位秒；旧 getter 已弃用 |
| esp.agent.token.server-url、esp.agent.token.token | 当前同步读取 esp.agent.gateway-base-url、esp.agent.agent-token |
| SSE 默认 300000ms | 当前 AgentTaskProperties.sseTimeoutMs 默认 0 |
| 配置 esp.agent.task.store-type 即可切换存储 | 当前配置类没有该字段，按 Redisson 类和 Bean 条件装配 |
| SDK 自动鉴权意味着入口默认已保护 | 当前 esp.agent.auth.type 默认 none，需按契约显式配置 |
| 存在 /cancel 就表示支持取消 | 默认返回 NOT_IMPLEMENTED，需实际完成中断、清理及状态处理 |
| POST /stream 不创建任务，因此可以省略 runId | 该入口仍校验同一个 RunRequest，threadId/runId 仍需提供 |
| 返回 message/answer 就能展示业务正文 | 接入文档指定 result.reply 或备选 result.summary |

## 12. 常见问题定位

| 现象 | 优先核查 |
| --- | --- |
| 启动失败或网关配置报错 | esp.agent.gateway-base-url 是否存在且非空，私有依赖是否完整 |
| 本地启动等待 Kafka | local profile 是否生效，Kafka 自动装配是否按配置排除 |
| /invoke 返回同步结果或订阅找不到任务 | AgentTaskStore/AsyncAgentTaskService 是否实际装配，Redisson 依赖和客户端 Bean 是否匹配 |
| 401 或平台模型请求被拒绝 | 入口认证与登记是否一致，运行 contextHeaders 是否完整传播 |
| 任务刚受理就结束 | AUTO 模式下自行启动了后台任务但提前返回，应核对生命周期模式 |
| 任务一直运行 | MANUAL 后台任务未收口，或工具轮询、下游请求缺少有效终态处理 |
| 步骤成功但聊天无正文 | 最终业务结果是否包含 reply/summary |
| 文件卡片缺失或打不开 | 附件是否为数组、URL 是否可访问、权限及环境是否正确 |
| Skill 可见但没有执行动作 | 技能目录、同步配置及配套执行工具是否完整 |
| 多副本下偶发找不到任务 | 是否使用共享任务存储，订阅是否落在另一个内存实例 |
| 用户提交后未续跑 | 是否经过平台交互接口，interactionId 和业务恢复状态是否对齐 |

## 13. 依据与参考实现

以下链接指向本地实际文件；SDK 更新后需重新核对相关行为。

| 来源 | 用途 |
| --- | --- |
| [根 POM](D:/aimix-code/ps-esp-aimix-agent-sdk/pom.xml) | 技术基线与 SDK 版本 |
| [SDK 使用文档](<D:/aimix-code/ps-esp-aimix-agent-sdk/AI智能体协同平台 Agent SDK 使用文档v1.1.md>) | 开发方式、平台能力及示例；旧配置需结合源码 |
| [智能体对接说明](D:/aimix-code/ps-esp-aimix-agent-sdk/智能体对接说明.md) | 注册、交付物、事件、人工交互和渲染约定 |
| [提示词与工具设计](D:/aimix-code/ps-esp-aimix-agent-sdk/Agent提示词与工具调用设计.md) | 工具描述、参数及命令组装职责 |
| [RunRequest](D:/aimix-code/ps-esp-aimix-agent-sdk/esp-agent-common/esp-agent-common-core/src/main/java/com/poissonsoft/agent/request/RunRequest.java) | 实际输入层级和校验 |
| [AbstractAgentEndpoint](D:/aimix-code/ps-esp-aimix-agent-sdk/esp-agent-starter/esp-agent-all-starter/src/main/java/com/poissonsoft/agent/starter/endpoint/AbstractAgentEndpoint.java) | 上下文构建、结果补齐和默认端点能力 |
| [AgentEndpointSupport](D:/aimix-code/ps-esp-aimix-agent-sdk/esp-agent-starter/esp-agent-all-starter/src/main/java/com/poissonsoft/agent/starter/endpoint/AgentEndpointSupport.java) | 入口校验、异步受理、流式处理和取消转发 |
| [任务执行服务](D:/aimix-code/ps-esp-aimix-agent-sdk/esp-agent-starter/esp-agent-all-starter/src/main/java/com/poissonsoft/agent/starter/task/AsyncAgentTaskService.java) | 生命周期、队列和任务超时 |
| [任务配置](D:/aimix-code/ps-esp-aimix-agent-sdk/esp-agent-starter/esp-agent-all-starter/src/main/java/com/poissonsoft/agent/starter/task/AgentTaskProperties.java) / [任务装配](D:/aimix-code/ps-esp-aimix-agent-sdk/esp-agent-starter/esp-agent-all-starter/src/main/java/com/poissonsoft/agent/starter/task/AgentTaskAutoConfiguration.java) | 当前默认值与存储选择 |
| [网关配置](D:/aimix-code/ps-esp-aimix-agent-sdk/esp-agent-common/esp-agent-common-gateway/src/main/java/com/poissonsoft/agent/gateway/config/GatewayAutoConfiguration.java) / [认证配置](D:/aimix-code/ps-esp-aimix-agent-sdk/esp-agent-starter/esp-agent-all-starter/src/main/java/com/poissonsoft/agent/starter/auth/AgentAuthProperties.java) | 网关、同步令牌、入口认证 |
| [模型调用参数](D:/aimix-code/ps-esp-aimix-agent-sdk/esp-agent/esp-agent-model/src/main/java/com/poissonsoft/agent/model/model/ModelInvokeParam.java) | 下游模型 DTO 的真实字段 |
| [最小子智能体示例](D:/aimix-code/ps-esp-aimix-agent-sdk/esp-agent-example-parent/ps-esp-aimix-say-welcome-agent/src/main/java/com/poissonsoft/aimix/agent/saywelcome/SayWelcomeChildAgent.java) | 独立业务端点与结果结构 |
| [AgentScope 能力示例](D:/aimix-code/ps-esp-aimix-agent-sdk/esp-agent-example-parent/ps-esp-aimix-capability-agent/README.md) | 模型、工具、Skill 和子智能体集成 |
| [既有平台指南整理](D:/aimix-code/docs/平台智能体开发注意事项-v2.3.md) | 补充监控、注册及交付要求；平台行为与仓库差异另行确认 |
