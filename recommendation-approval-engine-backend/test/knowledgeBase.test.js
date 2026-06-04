import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildKnowledgeBase } from "../src/knowledgeBase.js";

describe("buildKnowledgeBase", () => {
  it("returns header and footer markers", () => {
    const kb = buildKnowledgeBase({});
    assert.match(kb, /=== KNOWLEDGE BASE/);
    assert.match(kb, /=== END OF KNOWLEDGE BASE ===/);
  });

  it("includes section per object", () => {
    const kb = buildKnowledgeBase({
      Product: [{ id: "1", name: "Widget" }],
      Account: { records: [{ id: "2", name: "Acme" }] },
    });
    assert.match(kb, /## Product/);
    assert.match(kb, /## Account/);
    assert.match(kb, /Widget/);
    assert.match(kb, /Acme/);
  });

  it("truncates arrays > 20 records", () => {
    const big = Array.from({ length: 25 }, (_, i) => ({ id: i }));
    const kb = buildKnowledgeBase({ Big: big });
    assert.match(kb, /and 5 more records/);
  });
});
