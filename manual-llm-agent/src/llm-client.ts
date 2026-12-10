import type { Message } from "./messages.js";

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
}

interface ResponseBody {
  id: string;
  status: string;
  output?: Array<{
    type: string;
    content?: Array<{
      type: string;
      text?: string;
    }>;
  }>;
  usage?: TokenUsage;
}

interface ChatOptions {
  apiKey: string;
  model: string;
  instructions: string;
  messages: Message[];
  signal?: AbortSignal;
}

export interface ChatResult {
  id: string;
  status: string;
  text: string;
  usage?: TokenUsage;
  elapsedMs: number;
}

export async function chat(options: ChatOptions): Promise<ChatResult> {
  const request = {
    model: options.model,
    instructions: options.instructions,
    input: options.messages,
    store: false,
    max_output_tokens: 300,
  };

  if (process.env.DEBUG_LLM === "1") {
    console.log("\nRequest:", JSON.stringify(request, null, 2));
  }

  const timeout = AbortSignal.timeout(60_000);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;

  const startedAt = performance.now();

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(request),
    signal,
  });

  const body: unknown = await response.json();
  const elapsedMs = Math.round(performance.now() - startedAt);

  if (process.env.DEBUG_LLM === "1") {
    console.log("\nResponse:", JSON.stringify(body, null, 2));
  }

  if (!response.ok) {
    throw new Error(
      `OpenAI HTTP ${response.status}: ${JSON.stringify(body)}`,
    );
  }

  // 本课先使用类型断言；它不执行运行时 schema 校验。
  const result = body as ResponseBody;

  const text = (result.output ?? [])
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content ?? [])
    .filter((part) => part.type === "output_text")
    .map((part) => part.text ?? "")
    .join("");

  return {
    id: result.id,
    status: result.status,
    text,
    usage: result.usage,
    elapsedMs,
  };
}