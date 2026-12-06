import { getFact } from "./memory-store.js";

export async function retrieveFacts(question: string) {
  const rules = [
    {
      key: "office.printer",
      pattern: /打印机|printer/i,
    },
    {
      key: "agent.server",
      pattern: /服务器|server/i,
    },
    {
      key: "user.name",
      pattern: /我的名字|我叫什么|my name/i,
    },
  ];

  const keys = rules
    .filter((rule) => rule.pattern.test(question))
    .map((rule) => rule.key);

  const results = await Promise.all(keys.map(getFact));

  return results.filter((fact) => fact !== undefined);
}