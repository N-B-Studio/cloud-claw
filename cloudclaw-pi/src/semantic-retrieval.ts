import { readFile } from "node:fs/promises";
import { loadFacts } from "./memory-store.js";
import {
  EMBEDDING_MODEL,
  embedTexts,
  cosineSimilarity,
} from "./embeddings.js";

interface IndexEntry {
  key: string;
  value: string;
  updatedAt: string;
  text: string;
  vector: number[];
}

interface MemoryIndex {
  version: number;
  model: string;
  entries: IndexEntry[];
}

export async function retrieveFacts(question: string) {
  const file = new URL("../memory/index.json", import.meta.url);

  // 学习版：读取自己生成的索引，未进行完整 schema 校验。
  const index = JSON.parse(
    await readFile(file, "utf8"),
  ) as MemoryIndex;

  if (index.version !== 1 || index.model !== EMBEDDING_MODEL) {
    throw new Error("Index format or embedding model changed. Rebuild index.");
  }

  // 防止事实已经更新，但查询仍使用旧索引。
  const facts = await loadFacts();

  const stale =
    facts.length !== index.entries.length ||
    facts.some((fact) =>
      !index.entries.some((entry) =>
        entry.key === fact.key &&
        entry.value === fact.value &&
        entry.updatedAt === fact.updatedAt
      )
    );

  if (stale) {
    throw new Error(
      "Memory index is stale. Run src/index-memory.ts again.",
    );
  }

  if (index.entries.length === 0) return [];

  // 查询时只计算问题的向量。
  const [questionVector] = await embedTexts([question]);

  if (!questionVector) throw new Error("Missing question embedding");

  const ranked = index.entries
    .map((entry) => ({
      entry,
      score: cosineSimilarity(questionVector, entry.vector),
    }))
    .sort((a, b) => b.score - a.score);

  console.table(
    ranked.map(({ entry, score }) => ({
      key: entry.key,
      text: entry.text,
      score,
    })),
  );

  // 仅用于当前小实验，需要根据真实数据调整。
  const minScore = 0.30;
  const topK = 3;

  return ranked
    .filter(({ score }) => score >= minScore)
    .slice(0, topK)
    .map(({ entry, score }) => ({
      key: entry.key,
      value: entry.value,
      updatedAt: entry.updatedAt,
      score,
    }));
}