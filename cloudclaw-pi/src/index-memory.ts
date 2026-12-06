import { mkdir, writeFile, rename } from "node:fs/promises";
import { loadFacts } from "./memory-store.js";
import { EMBEDDING_MODEL, embedTexts } from "./embeddings.js";

async function main() {
  const facts = await loadFacts();

  // 用自然语言表达事实，比孤立的型号更容易匹配问题。
  const texts = facts.map((fact) => {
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
  });

  const vectors = await embedTexts(texts);

  const index = {
    version: 1,
    model: EMBEDDING_MODEL,
    indexedAt: new Date().toISOString(),
    entries: facts.map((fact, i) => ({
      ...fact,
      text: texts[i],
      vector: vectors[i],
    })),
  };

  const directory = new URL("../memory/", import.meta.url);
  const file = new URL("index.json", directory);
  const temporaryFile = new URL("index.json.tmp", directory);

  await mkdir(directory, { recursive: true });
  await writeFile(temporaryFile, JSON.stringify(index, null, 2), "utf8");
  await rename(temporaryFile, file);

  console.table(
    index.entries.map((entry) => ({
      key: entry.key,
      text: entry.text,
      dimensions: entry.vector.length,
    })),
  );

  console.log("Memory index saved.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});