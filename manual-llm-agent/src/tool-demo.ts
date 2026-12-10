
import { setTimeout as delay } from "node:timers/promises";


interface FunctionCall {
  type: "function_call";
  name: string;
  call_id: string;
  arguments: string;
}

interface AssistantMessage {
  type: "message";
  content: Array<{ type: string; text?: string }>;
}

interface ModelResponse {
  status: string;
  output: Array<FunctionCall | AssistantMessage>;
}

// 工具说明发给模型；函数实现不会发给模型。
interface LocalTool {
  description: string;
  parameters: Record<string, unknown>;
  permission: "read" | "write";
execute: (args: unknown, signal: AbortSignal) => Promise<unknown>;
}


class ToolExecutionError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly retryable: boolean,
  ) {
    super(message);
  }
}

let fanOn = false;
let temperatureReads = 0;


const registry = new Map<string, LocalTool>([
  [
    "getTemperature",
    {
      description: "Read the office temperature in Celsius.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
        additionalProperties: false,
      },
      // getTemperature
      permission: "read",
      execute: async (_args, signal) => {
        temperatureReads++;

        if (temperatureReads === 1) {
            throw new ToolExecutionError(
            "SENSOR_BUSY",
            "The simulated temperature sensor is warming up. Try again.",
            true,
            );
        }
        // 模拟一次耗时读取；signal 可以中断这段等待。
        await delay(1_500, undefined, { signal });

        return {
            temperature: 29,
            unit: "celsius",
            source: "simulated",
            };
        },
    },
  ],
  [
    "setFan",
    {
      description: "Set the simulated office fan on or off.",
      parameters: {
        type: "object",
        properties: {
          enabled: {
            type: "boolean",
            description: "true turns the fan on; false turns it off.",
          },
        },
        required: ["enabled"],
        additionalProperties: false,
      },
      // setFan
      permission: "write",
      execute: async (args, signal) => {
        if (
          typeof args !== "object" ||
          args === null ||
          !("enabled" in args) ||
          typeof args.enabled !== "boolean" ||
          Object.keys(args).length !== 1
        ) {
          throw new Error("Expected { enabled: boolean }");
        }

        fanOn = args.enabled;

        return { fanOn, source: "simulated" };
      },
    },
  ],
]);

// 只把描述和 schema 发给模型，execute 留在本地。
const tools = [...registry].map(([name, tool]) => ({
  type: "function",
  name,
  description: tool.description,
  parameters: tool.parameters,
  strict: true,
}));


// request() 发送请求给模型，返回模型的响应。
async function request(
  input: unknown[],
  toolChoice: "auto" | "none",
): Promise<ModelResponse> {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL,
      instructions: `
        You control simulated office devices.
        Read the temperature before deciding whether to change the fan.
        Tool results contain either { ok: true, data } or { ok: false, error }.
        If error.retryable is true, retry that failed operation at most once.
        If it still fails, explain the failure and stop.
        Do not claim an action succeeded unless its tool result confirms success.
        Answer briefly.If a tool returns PERMISSION_DENIED, do not retry or attempt a workaround.Explain that the action was not performed.
        `,      
      input,
      tools,
      tool_choice: toolChoice,
      parallel_tool_calls: false,
      store: false,
      max_output_tokens: 300,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  const body = await response.json();

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${JSON.stringify(body)}`);
  }
  if (body.status !== "completed") {
    throw new Error(`Response not completed: ${JSON.stringify(body)}`);
  }

  return body as ModelResponse;
}

async function main() {
  if (!process.env.OPENAI_API_KEY || !process.env.OPENAI_MODEL) {
    throw new Error("Missing API key or model");
  }

  const input: unknown[] = [
    {
      role: "user",
      content:
        "Check the office temperature. If above 28°C, turn on the fan. Report the result.",
    },
  ];

  const maxSteps = 6;
  const permissions = new Set<LocalTool["permission"]>(["read"]);

  for (let step = 1; step <= maxSteps; step++) {
    console.log(`\n--- Model request ${step} ---`);

    const response = await request(input, "auto");

    // 保留所有输出，包括模型发出的工具调用。
    input.push(...response.output);

    const calls = response.output.filter(
      (item): item is FunctionCall => item.type === "function_call",
    );

    // 没有工具调用：本次任务结束。
    if (calls.length === 0) {
      for (const item of response.output) {
        if (item.type !== "message") continue;

        for (const part of item.content) {
          if (part.type === "output_text") {
            console.log("AI >", part.text);
          }
        }
      }

      return;
    }

    console.log(`Model requested ${calls.length} tool call(s)`);
    for (const call of calls) {
        console.log("Tool request:", call.name, call.arguments);

        let output: unknown;

        try {
            const tool = registry.get(call.name);

            if (!tool) {
            throw new ToolExecutionError(
                "UNKNOWN_TOOL",
                `Tool '${call.name}' is not available.`,
                false,
            );
            }

            let args: unknown;

            try {
            args = JSON.parse(call.arguments);
            } catch {
            throw new ToolExecutionError(
                "INVALID_JSON",
                "Tool arguments must be valid JSON.",
                false,
            );
            }

            if (!permissions.has(tool.permission)) {
            throw new ToolExecutionError(
                "PERMISSION_DENIED",
                `This run is not authorized to execute '${call.name}'.`,
                false,
            );
            }
            const toolSignal = AbortSignal.timeout(1_000);
            let data: unknown;
            try {
              data = await tool.execute(args, toolSignal);
            } catch (error) {
              if (toolSignal.aborted) {
                throw new ToolExecutionError(
                  "TOOL_TIMEOUT",
                  `Tool '${call.name}' exceeded its time limit. Completion is unknown.`,
                  false,
                );
              }

              throw error;
            }
            output = { ok: true, data };
            } catch (error) {
                output = {
                ok: false,
                error: {
                    code:
                    error instanceof ToolExecutionError
                        ? error.code
                        : "TOOL_FAILED",
                    message:
                    error instanceof Error ? error.message : "Unknown tool error",
                    retryable:
                    error instanceof ToolExecutionError && error.retryable,
                },
            };
        }

        console.log("Tool result:", output);

        input.push({
            type: "function_call_output",
            call_id: call.call_id,
            output: JSON.stringify(output),
        });
        }
  }

  throw new Error(`Agent stopped: reached ${maxSteps} model requests`);
}

main().catch(console.error);