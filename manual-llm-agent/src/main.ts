import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { chat } from "./llm-client.js";
import type { Message } from "./messages.js";
import { loadSession, saveSession } from "./session.js";

async function main() {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;

  if (!apiKey || !model) {
    throw new Error("Missing OPENAI_API_KEY or OPENAI_MODEL");
  }

  const session = await loadSession();

  console.log(
    `Session: ${session.id}, restored ${session.messages.length} messages`,
  );

  const cli = createInterface({ input: stdin, output: stdout });

  try {
    while (true) {
      const input = await cli.question("\nYou > ");

      if (input.trim() === "/exit") break;
      if (!input.trim()) continue;

      const userMessage: Message = {
        role: "user",
        content: input,
      };

      try {
        const result = await chat({
          apiKey,
          model,
          instructions: "You are a helpful assistant. Keep replies concise.",
          messages: [...session.messages, userMessage],
        });

        console.log("\nAI >", result.text);
        console.log("Status:", result.status);
        console.log("Usage:", result.usage);
        console.log("Elapsed:", result.elapsedMs, "ms");

        if (result.status !== "completed" || !result.text) {
          console.log("Turn was not committed to history.");
          continue;
        }

        session.messages.push(
          userMessage,
          { role: "assistant", content: result.text },
        );

        try {
          await saveSession(session);
        } catch (error) {
          console.error(
            "Session save failed; history remains in RAM:",
            error,
          );
        }
      } catch (error) {
        console.error("Request failed:", error);
      }
    }
  } finally {
    cli.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});