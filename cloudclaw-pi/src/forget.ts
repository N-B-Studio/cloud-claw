import { deleteFact } from "./memory-store.js";

async function main(): Promise<void> {
  const key = process.argv[2]?.trim();

  if (!key) {
    throw new Error(
      "Usage: node --import tsx src/forget.ts <memory-key>",
    );
  }

  const deleted = await deleteFact(key);

  console.log(deleted ? `Deleted: ${key}` : `Not found: ${key}`);

  if (deleted) {
    console.log("Rebuild the memory index before the next query.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});