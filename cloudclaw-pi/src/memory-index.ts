import { mkdir, writeFile, rename } from "node:fs/promises";
import { loadFacts } from "./memory-store.js";
import { embedTexts, EMBEDDING_MODEL } from "./embeddings.js";

const directory = new URL("../memory/", import.meta.url);
const file = new URL("index.json", directory);
const temporaryFile = new URL("index.json.tmp", directory);

function describeFact(fact: { key: string; value: string }): string {
  switch (fact.key) {
    case "office.printer":
      return `用户的办公室打印机是 ${fact.value}。`;
    case "agent.server":
      return `用户的 Agent 服务器运行在 ${fact.value} 上。`;
    case "user.name":
      return `用户的名字是 ${fact.value}。`;
    default:
      return `${fact.key}: ${fact.value}`;
  }
}

export async function rebuildMemoryIndex(): Promise<void> {
  const facts = await loadFacts();
  const texts = facts.map(describeFact);

  // 空记忆无需调用 Embedding API。
  const vectors = texts.length > 0 ? await embedTexts(texts) : [];

  const entries = facts.map((fact, index) => {
    const vector = vectors[index];

    if (!vector) {
      throw new Error(`Missing embedding: ${fact.key}`);
    }

    return {
      ...fact,
      text: texts[index],
      vector,
    };
  });

  const memoryIndex = {
    version: 1,
    model: EMBEDDING_MODEL,
    indexedAt: new Date().toISOString(),
    entries,
  };

  await mkdir(directory, { recursive: true });
  await writeFile(
    temporaryFile,
    JSON.stringify(memoryIndex, null, 2),
    "utf8",
  );
  await rename(temporaryFile, file);

  console.log(`[Memory index] Rebuilt ${entries.length} entries`);
}