import { rebuildMemoryIndex } from "./memory-index.js";

rebuildMemoryIndex().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});