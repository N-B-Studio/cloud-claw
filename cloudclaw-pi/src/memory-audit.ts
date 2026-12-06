import { appendFile, mkdir } from "node:fs/promises";

interface MemoryWrite {
  key: string;
  value: string;
  evidence: string;
  status: "created" | "updated" | "unchanged";
}

const directory = new URL("../memory/", import.meta.url);
const file = new URL("writes.jsonl", directory);

export async function recordMemoryWrite(
  write: MemoryWrite,
): Promise<void> {
  await mkdir(directory, { recursive: true });

  const entry = {
    recordedAt: new Date().toISOString(),
    source: "user",
    ...write,
  };

  await appendFile(file, JSON.stringify(entry) + "\n", "utf8");
}