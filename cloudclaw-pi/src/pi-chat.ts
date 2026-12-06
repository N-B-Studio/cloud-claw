import { Agent } from "@earendil-works/pi-agent-core";
import { createModels } from "@earendil-works/pi-ai";
import { openaiProvider } from "@earendil-works/pi-ai/providers/openai";
import { temperatureTool, fanTool } from "./office-tools.js";

// memory:
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import type { AgentMessage } from "@earendil-works/pi-agent-core";

const sessionDirectory = new URL("../sessions/", import.meta.url);
const sessionFile = new URL("pi-session.json", sessionDirectory);
const temporaryFile = new URL("pi-session.json.tmp", sessionDirectory);


async function main() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("Missing OPENAI_API_KEY");
  }

  // 1. 建立模型集合，注册 OpenAI 适配器。
  const models = createModels();
  models.setProvider(openaiProvider());

  const modelId = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
  const model = models.getModel("openai", modelId);

  if (!model) {
    throw new Error(`Model not found in Pi catalog: ${modelId}`);
  }

  // 2. 创建 Agent。此时还没有发送模型请求。
  let modelRequests = 0;
  type Permission = "read" | "write";

const permissions = new Set<Permission>(["read", "write"]);

  const toolPermissions = new Map<string, Permission>([
    ["getTemperature", "read"],
    ["setFan", "write"],
  ]);

  const agent = new Agent({
        initialState: {
        systemPrompt: `
        You are AI assistant.`,
        model,
        tools: [temperatureTool, fanTool],
        },
        streamFn: (selectedModel, context, options) => {
          modelRequests++;

          console.log(`\n[model request ${modelRequests}]`);
          console.log("Model:", selectedModel.id);

          console.table(
            context.messages.map((message, index) => ({
              index,
              role: message.role,
            })),
          );

          console.log("lastmessage  ：");
          console.dir(context.messages.at(-1), { depth: null });

          // 观察完后，继续调用原来的模型适配层。
          return models.streamSimple(selectedModel, context, options);
        },
        toolExecution: "sequential",
        beforeToolCall: async ({ toolCall, args }) => {
          console.log("\n[check access]", toolCall.name, args);

          const required = toolPermissions.get(toolCall.name);

          if (!required || !permissions.has(required)) {
            console.log("[blocked]", toolCall.name);

            return {
              block: true,
              reason:
                "PERMISSION_DENIED: This run is not authorized to execute this tool. Do not retry.",
            };
          }

          return undefined;
        },
        transformContext: async (messages) => {
          if (process.env.CONTEXT_MODE !== "latest") {
            return messages;
          }

          // 找到最新一次用户输入。
          const lastUserIndex = messages.findLastIndex(
            (message) => message.role === "user",
          );

          if (lastUserIndex < 0) return messages;

          // 保留 system，以及最新用户输入之后的完整执行链。
          const selected = messages.filter(
            (message, index) =>
              message.role === "system" || index >= lastUserIndex,
          );

          console.log(
            `\n[Context 筛选] ${messages.length} → ${selected.length} 条消息`,
          );

          return selected;
        },                            
    });

  // memory:
  try {
    const raw = await readFile(sessionFile, "utf8");
    const saved: unknown = JSON.parse(raw);

    if (!Array.isArray(saved)) {
      throw new Error("Invalid session: expected a message array");
    }

    // 学习版：信任自己生成的本地文件，尚未校验每个消息字段。
    agent.state.messages = saved as AgentMessage[];

    console.log(`Restored ${saved.length} messages`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }

    console.log("Starting a new session");
  }
  

  // 3. 订阅运行事件。
  const unsubscribe = agent.subscribe((event) => {
    if (
      event.type === "agent_start" ||
      event.type === "turn_start" ||
      event.type === "agent_end"
    ) {
      console.log(`\n[${event.type}]`);
    }

    if (
      event.type === "message_update" &&
      event.assistantMessageEvent.type === "text_delta"
    ) {
      process.stdout.write(event.assistantMessageEvent.delta);
    }

    if (
      event.type === "message_end" &&
      event.message.role === "assistant" &&
      event.message.stopReason === "error"
    ) {
      console.error("\nModel error:", event.message.errorMessage);
    }

    if (event.type === "tool_execution_start") {
    console.log("\n[tool start]", event.toolName, event.args);
    }

    if (event.type === "tool_execution_end") {
    console.log("\n[tool end]", {
        toolCallId: event.toolCallId,
        isError: event.isError,
        result: event.result,
    });
    }
  });

  try {

    // 4. 两次调用使用同一个 Agent 实例。
    //await agent.prompt("Remember: my office printer is a Bambu P1S.");
    await agent.prompt("What is my office printer?");
    // 5. save session to disk
    if (
        agent.state.messages.some(
          (message) =>
            message.role === "assistant" &&
            (message.stopReason === "error" ||
              message.stopReason === "aborted"),
        )
      ) {
        console.log("Session not saved: transcript contains an error or abort.");
      } else {
        await mkdir(sessionDirectory, { recursive: true });

        await writeFile(
          temporaryFile,
          JSON.stringify(agent.state.messages, null, 2),
          "utf8",
        );

        await rename(temporaryFile, sessionFile);

        console.log("Session saved");
      }

      // summary logging
    console.log("\nlocal model requests:", modelRequests);
    console.log(
      "\nMessages in agent state:",
      agent.state.messages.length,
    );
    
    console.table(
        agent.state.messages.map((message, index) => ({
            index,
            role: message.role,
        })),
    );

  } finally {
    unsubscribe();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;

  
});