import { setFact } from "./memory-store.js";

const status = await setFact("office.printer", "Bambu H2D");

console.log("Memory write:", status);