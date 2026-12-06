import { mkdir, readFile, writeFile, rename } from "node:fs/promises";

interface Fact {
  key: string;
  value: string;
  source: "user";
  updatedAt: string;
}

const directory = new URL("../memory/", import.meta.url);
const file = new URL("facts.json", directory);
const temporaryFile = new URL("facts.json.tmp", directory);

export async function loadFacts(): Promise<Fact[]> {
  let raw: string;

  try {
    raw = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }

  const parsed: unknown = JSON.parse(raw);

  if (!Array.isArray(parsed)) {
    throw new Error("Invalid memory file: expected an array");
  }

  // 学习版：信任自己生成的本地文件，未做完整字段校验。
  return parsed as Fact[];
}

export async function getFact(key: string): Promise<Fact | undefined> {
  const facts = await loadFacts();
  return facts.find((fact) => fact.key === key);
}

export async function setFact(
  key: string,
  value: string,
): Promise<"created" | "updated" | "unchanged"> {
  const normalizedValue = value.trim();

  if (!normalizedValue) {
    throw new Error("Fact value cannot be empty");
  }

  const facts = await loadFacts();
  const index = facts.findIndex((fact) => fact.key === key);

  // 相同 key、相同值：不写文件，不修改更新时间。
  if (index !== -1 && facts[index].value === normalizedValue) {
    return "unchanged";
  }

  const updated: Fact = {
    key,
    value: normalizedValue,
    source: "user",
    updatedAt: new Date().toISOString(),
  };

  const status = index === -1 ? "created" : "updated";

  if (index === -1) {
    facts.push(updated);
  } else {
    facts[index] = updated;
  }

  await mkdir(directory, { recursive: true });
  await writeFile(temporaryFile, JSON.stringify(facts, null, 2), "utf8");
  await rename(temporaryFile, file);

  return status;
}

export async function deleteFact(key: string): Promise<boolean> {
  const facts = await loadFacts();
  const remaining = facts.filter((fact) => fact.key !== key);

  if (remaining.length === facts.length) {
    return false;
  }

  await mkdir(directory, { recursive: true });

  await writeFile(
    temporaryFile,
    JSON.stringify(remaining, null, 2),
    "utf8",
  );

  await rename(temporaryFile, file);

  return true;
}