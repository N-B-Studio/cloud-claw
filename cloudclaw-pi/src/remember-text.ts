import { extractFacts } from "./memory-extractor.js";
import { setFact } from "./memory-store.js";

async function main() {
  const text = process.argv.slice(2).join(" ").trim();

  if (!text) {
    throw new Error("Please provide text to remember");
  }

  const facts = await extractFacts(text);

  console.log("Extracted facts:");
  console.dir(facts, { depth: null });

  // extractFacts 已校验全部结果，之后才开始写入。
  for (const fact of facts) {
    await setFact(fact.key, fact.value);
    console.log("Saved:", fact.key, "=", fact.value);
  }

  if (facts.length === 0) {
    console.log("No current facts to save.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});