import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, unlinkSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// --- Test: buildKnowledgeBaseFromCSV (uses real CSV file) ---
describe("buildKnowledgeBaseFromCSV", () => {
  let buildKnowledgeBaseFromCSV;

  before(async () => {
    const mod = await import("../src/knowledgeBase.js");
    buildKnowledgeBaseFromCSV = mod.buildKnowledgeBaseFromCSV;
  });

  it("loads CSV and returns KB with header/footer markers", async () => {
    const kb = await buildKnowledgeBaseFromCSV();
    assert.match(kb, /=== KNOWLEDGE BASE/);
    assert.match(kb, /=== END OF KNOWLEDGE BASE ===/);
  });

  it("includes product sections with expected fields", async () => {
    const kb = await buildKnowledgeBaseFromCSV();
    assert.match(kb, /## /);
    assert.match(kb, /ListPrice:/);
    assert.match(kb, /AvgNetPrice:/);
    assert.match(kb, /MarketSegments:/);
    assert.match(kb, /Industries:/);
    assert.match(kb, /RecommendedProduct:/);
  });

  it("reports total unique products and records", async () => {
    const kb = await buildKnowledgeBaseFromCSV();
    assert.match(kb, /Total unique products: \d+/);
    assert.match(kb, /Total historical records: \d+/);
  });

  it("stays within token budget (~50K tokens max)", async () => {
    const kb = await buildKnowledgeBaseFromCSV();
    const estimatedTokens = Math.round(kb.length / 4);
    assert.ok(estimatedTokens < 50000, `KB too large: ~${estimatedTokens} tokens`);
  });
});

// --- Test: splitCSVLine logic (inline re-implementation for unit testing) ---
function splitCSVLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

describe("splitCSVLine", () => {
  it("splits simple comma-separated values", () => {
    assert.deepStrictEqual(splitCSVLine("a,b,c"), ["a", "b", "c"]);
  });

  it("handles quoted fields with commas", () => {
    assert.deepStrictEqual(
      splitCSVLine('"ABC Corporation, Japan",100,Gold'),
      ["ABC Corporation, Japan", "100", "Gold"]
    );
  });

  it("handles empty fields", () => {
    assert.deepStrictEqual(splitCSVLine("a,,c"), ["a", "", "c"]);
  });

  it("handles single field", () => {
    assert.deepStrictEqual(splitCSVLine("hello"), ["hello"]);
  });
});

// --- Test: getCartItems error handling ---
describe("getCartItems", () => {
  let getCartItems;

  before(async () => {
    const mod = await import("../src/congaClient.js");
    getCartItems = mod.getCartItems;
  });

  it("throws on invalid cart ID with bad token", async () => {
    await assert.rejects(
      () => getCartItems("non-existent-cart-id", "Bearer invalid-token"),
      (err) => {
        assert.ok(err.message.includes("[CongaClient]"));
        return true;
      }
    );
  });
});
