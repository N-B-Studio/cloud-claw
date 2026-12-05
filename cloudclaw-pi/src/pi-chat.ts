import { Agent } from "@earendil-works/pi-agent-core";
import { createModels } from "@earendil-works/pi-ai";
import { openaiProvider } from "@earendil-works/pi-ai/providers/openai";
import { temperatureTool, fanTool } from "./office-tools.js";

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
  const agent = new Agent({
        initialState: {
        systemPrompt: `
        You are CloudClaw.
        Read the office temperature before deciding whether to change the fan.
        Only claim success after the tool confirms it.Answer briefly.`,
        model,
        tools: [temperatureTool, fanTool],
        },
        streamFn: models.streamSimple.bind(models),
        toolExecution: "sequential",
    });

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
    await agent.prompt(
        "Check the office temperature. If above 28°C, turn on the fan. Report the result.",
    );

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