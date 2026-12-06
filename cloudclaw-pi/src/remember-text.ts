import { extractFacts } from "./memory-extractor.js";
import { setFact } from "./memory-store.js";
import { recordMemoryWrite } from "./memory-audit.js";
import { rebuildMemoryIndex } from "./memory-index.js";

async function main(): Promise<void> {
  const text = process.argv.slice(2).join(" ").trim();

  if (!text) {
    throw new Error("Provide a statement to remember.");
  }

  const facts = await extractFacts(text);
  console.log("Extracted facts:", facts);

  if (facts.length === 0) {
    console.log("No current facts to save.");
    return;
  }

  let changed = false;

  for (const fact of facts) {
    const status = await setFact(fact.key, fact.value);

    // 任意一条发生变化，最后统一重建一次。
    if (status !== "unchanged") {
      changed = true;
    }

    await recordMemoryWrite({
      key: fact.key,
      value: fact.value,
      evidence: fact.evidence,
      status,
    });

    console.log(status, fact.key, "=", fact.value);
  }

  if (changed) {
    await rebuildMemoryIndex();
  } else {
    console.log("[Memory index] No changes; rebuild skipped");
  }
}

main().catch((error) => {
  console.error(error);
  console.error(
    "If facts were saved before the failure, rebuild the index with:\n" +
    "node --env-file=.env --import tsx src/index-memory.ts",
  );
  process.exitCode = 1;
});