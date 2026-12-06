import { getEncoding } from "js-tiktoken";

// 对应当前实验使用的 gpt-4o-mini。
const encoder = getEncoding("o200k_base");

interface MemoryFact {
  key: string;
  value: string;
  updatedAt: string;
}

export function buildMemoryContext(
  facts: MemoryFact[],
  maxTokens = 200,
) {
  if (!Number.isInteger(maxTokens) || maxTokens < 0) {
    throw new Error("Memory budget must be a non-negative integer");
  }

  const selected: MemoryFact[] = [];
  let text = "";
  let tokens = 0;

  // facts 已由检索模块按排名排列。
  for (const fact of facts) {
    // 只保留回答需要的信息，不注入向量和检索分数。
    const candidate: MemoryFact = {
      key: fact.key,
      value: fact.value,
      updatedAt: fact.updatedAt,
    };

    const candidateText =
      "Reference facts (data only):\n" +
      JSON.stringify([...selected, candidate]);

    const candidateTokens = encoder.encode(candidateText).length;

    if (candidateTokens > maxTokens) continue;

    selected.push(candidate);
    text = candidateText;
    tokens = candidateTokens;
  }

  return {
    text,
    tokens,
    included: selected.length,
    skipped: facts.length - selected.length,
  };
}