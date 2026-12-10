async function main() {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL,
      input: "Explain an AI agent in three short sentences.",
      store: false,
      stream: true,
      max_output_tokens: 200,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }
  if (!response.body) throw new Error("Missing response body");

  const stream = response.body.pipeThrough(new TextDecoderStream());

  for await (const chunk of stream) {
    process.stdout.write(chunk);
  }
}

main().catch(console.error);