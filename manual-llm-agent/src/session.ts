import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import type { Message } from "./messages.js";

export interface Session {
  version: 1;
  id: string;
  createdAt: string;
  updatedAt: string;
  messages: Message[];
}

const directory = new URL("../sessions/", import.meta.url);
const file = new URL("default.json", directory);
const temporaryFile = new URL("default.json.tmp", directory);

function isMessage(value: unknown): value is Message {
  if (typeof value !== "object" || value === null) return false;

  const message = value as Record<string, unknown>;

  return (
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string"
  );
}

function isSession(value: unknown): value is Session {
  if (typeof value !== "object" || value === null) return false;

  const session = value as Record<string, unknown>;

  return (
    session.version === 1 &&
    typeof session.id === "string" &&
    typeof session.createdAt === "string" &&
    typeof session.updatedAt === "string" &&
    Array.isArray(session.messages) &&
    session.messages.every(isMessage)
  );
}

export async function loadSession(): Promise<Session> {
  let raw: string;

  try {
    raw = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;

    const now = new Date().toISOString();

    return {
      version: 1,
      id: "default",
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
  }

  const parsed: unknown = JSON.parse(raw);

  if (!isSession(parsed)) {
    throw new Error("Invalid session file: sessions/default.json");
  }

  return parsed;
}

export async function saveSession(session: Session): Promise<void> {
  await mkdir(directory, { recursive: true });

  session.updatedAt = new Date().toISOString();

  await writeFile(
    temporaryFile,
    JSON.stringify(session, null, 2),
    "utf8",
  );

  await rename(temporaryFile, file);
}