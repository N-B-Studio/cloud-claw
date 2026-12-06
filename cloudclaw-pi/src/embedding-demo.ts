// 以下三条是实验数据，不会写入你的实际记忆。
const memories = [
  "用户的办公室打印机是 Bambu H2D。",
  "用户的 Agent 服务器运行在 Rock 5C 上。",
  "用户喜欢喝不加糖的咖啡。",
];

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error("Vector dimensions do not match");
  }

  let dot = 0;
  let lengthA = 0;
  let lengthB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    lengthA += a[i] ** 2;
    lengthB += b[i] ** 2;
  }

  const denominator = Math.sqrt(lengthA) * Math.sqrt(lengthB);

  return denominator === 0 ? 0 : dot / denominator;
}

async function main() {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) throw new Error("Missing OPENAI_API_KEY");

  const question =
    process.argv.slice(2).join(" ").trim() ||
    "我用什么设备打印模型？";

  // 同一次请求中，把问题和三条记忆分别转换成向量。
  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "text-embedding-3-small",
      input: [question, ...memories],
      encoding_format: "float",
    }),
    signal: AbortSignal.timeout(30_000),
  });

  const body = await response.json();

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${JSON.stringify(body)}`);
  }

  const items = body.data as Array<{
    index: number;
    embedding: number[];
  }>;

  // 通过 index 对齐输入顺序。
  const vectors = new Map(
    items.map((item) => [item.index, item.embedding]),
  );

  const questionVector = vectors.get(0);

  if (!questionVector) throw new Error("Missing question vector");

  const ranked = memories.map((memory, index) => {
    const vector = vectors.get(index + 1);

    if (!vector) throw new Error("Missing memory vector");

    return {
      memory,
      score: cosineSimilarity(questionVector, vector),
    };
  });

  ranked.sort((a, b) => b.score - a.score);

  console.log("Question:", question);
  console.log("Vector dimensions:", questionVector.length);
  console.table(ranked);
  console.log("Usage:", body.usage);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});