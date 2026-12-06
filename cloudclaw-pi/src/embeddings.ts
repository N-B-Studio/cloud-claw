export const EMBEDDING_MODEL = "text-embedding-3-small";

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) throw new Error("Missing OPENAI_API_KEY");

  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: EMBEDDING_MODEL,
      input: texts,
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

  const byIndex = new Map(
    items.map((item) => [item.index, item.embedding]),
  );

  return texts.map((_, index) => {
    const vector = byIndex.get(index);

    if (!vector) throw new Error(`Missing embedding at index ${index}`);

    return vector;
  });
}

export function cosineSimilarity(a: number[], b: number[]): number {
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