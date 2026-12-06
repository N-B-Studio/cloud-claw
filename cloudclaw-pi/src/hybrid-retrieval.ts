import {
  retrieveFacts as keywordSearch,
} from "./memory-retrieval.js";

import {
  retrieveFacts as semanticSearch,
} from "./semantic-retrieval.js";

interface Candidate {
  key: string;
  value: string;
  updatedAt: string;
}

interface HybridHit extends Candidate {
  rrfScore: number;
  matchedBy: string[];
}

export async function retrieveFacts(question: string) {
  const [keywordResults, semanticResults] = await Promise.all([
    keywordSearch(question),
    semanticSearch(question),
  ]);

  const merged = new Map<string, HybridHit>();

  function addRanking(results: Candidate[], source: string) {
    results.forEach((fact, index) => {
      const rank = index + 1;

      let hit = merged.get(fact.key);

      if (!hit) {
        hit = {
          key: fact.key,
          value: fact.value,
          updatedAt: fact.updatedAt,
          rrfScore: 0,
          matchedBy: [],
        };

        merged.set(fact.key, hit);
      }

      hit.rrfScore += 1 / (60 + rank);
      hit.matchedBy.push(source);
    });
  }

  addRanking(keywordResults, "keyword");
  addRanking(semanticResults, "semantic");

  const results = [...merged.values()]
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, 3);

  console.table(results);

  return results;
}