import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CSV_PATH = resolve(__dirname, "../data/LineItems_With_MarketSegment 1.csv");

/**
 * Parse CSV into array of objects using the header row.
 */
function parseCSV(text) {
  const lines = text.split("\n").filter((l) => l.trim());
  const headers = lines[0].split(",").map((h) => h.trim());
  const rows = [];

  for (let i = 1; i < lines.length; i++) {
    const values = splitCSVLine(lines[i]);
    const row = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = values[j] || "";
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Split a CSV line respecting quoted fields.
 */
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

/**
 * Build a compact knowledge base from the CSV dataset.
 * Summarizes product-to-recommendation mappings, pricing patterns,
 * and market segment associations.
 */
export async function buildKnowledgeBaseFromCSV() {
  const raw = readFileSync(CSV_PATH, "utf-8");
  const rows = parseCSV(raw);

  // Build a map: Product -> { recommendations, segments, industries, avg pricing }
  const productMap = new Map();

  for (const row of rows) {
    const name = row["Name"];
    if (!name) continue;

    if (!productMap.has(name)) {
      productMap.set(name, {
        recommendations: new Set(),
        segments: new Set(),
        industries: new Set(),
        prices: [],
        listPrice: row["ListPrice"] || "",
      });
    }

    const entry = productMap.get(name);
    if (row["Recommended Product"]) entry.recommendations.add(row["Recommended Product"]);
    if (row["MarketSegment"]) entry.segments.add(row["MarketSegment"]);
    if (row["Account_Industry__c"]) entry.industries.add(row["Account_Industry__c"]);
    if (row["NetPrice"]) entry.prices.push(parseFloat(row["NetPrice"]));
  }

  // Format into KB text
  const lines = [
    "=== KNOWLEDGE BASE (Product Recommendations Dataset) ===",
    "",
    `Total unique products: ${productMap.size}`,
    `Total historical records: ${rows.length}`,
    "",
  ];

  for (const [product, data] of productMap) {
    const avgPrice = data.prices.length
      ? (data.prices.reduce((a, b) => a + b, 0) / data.prices.length).toFixed(2)
      : "N/A";

    const recs = [...data.recommendations].filter(Boolean);
    lines.push(`## ${product}`);
    lines.push(`  ListPrice: ${data.listPrice} | AvgNetPrice: ${avgPrice}`);
    lines.push(`  MarketSegments: ${[...data.segments].join(", ") || "N/A"}`);
    lines.push(`  Industries: ${[...data.industries].join(", ") || "N/A"}`);
    lines.push(`  RecommendedProduct: ${recs.length ? recs.join(", ") : "None"}`);
    lines.push("");
  }

  lines.push("=== END OF KNOWLEDGE BASE ===");
  return lines.join("\n");
}
