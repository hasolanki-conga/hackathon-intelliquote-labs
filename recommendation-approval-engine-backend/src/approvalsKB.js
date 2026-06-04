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
 * Build a compact approvals-focused knowledge base from the CSV dataset.
 */
export async function buildApprovalsKBFromCSV() {
  const raw = readFileSync(CSV_PATH, "utf-8");
  const rows = parseCSV(raw);

  // Build a map: Product -> { listPrice, approvals }
  const productMap = new Map();

  for (const row of rows) {
    const name = row["Name"];
    if (!name) continue;

    if (!productMap.has(name)) {
      productMap.set(name, {
        listPrice: row["ListPrice"] || "",
        approvals: {}, // role -> array of discount values
      });
    }

    const entry = productMap.get(name);
    const approvalRole = row["ApprovalRole"];
    const discountStr = row["NetAdjustmentPercent"];
    if (approvalRole && discountStr) {
      const discountVal = parseFloat(discountStr);
      if (!isNaN(discountVal)) {
        if (!entry.approvals[approvalRole]) {
          entry.approvals[approvalRole] = [];
        }
        entry.approvals[approvalRole].push(discountVal);
      }
    }
  }

  // Format into KB text
  const lines = [
    "=== KNOWLEDGE BASE (Discount Approvals Dataset) ===",
    "",
    `Total unique products: ${productMap.size}`,
    `Total historical records: ${rows.length}`,
    "",
  ];

  for (const [product, data] of productMap) {
    const approvalSummaries = [];
    for (const [role, discounts] of Object.entries(data.approvals)) {
      const minD = Math.min(...discounts);
      const maxD = Math.max(...discounts);
      approvalSummaries.push(`${role} (${minD}% to ${maxD}%)`);
    }

    lines.push(`## ${product}`);
    lines.push(`  ListPrice: ${data.listPrice}`);
    lines.push(`  HistoricalApprovals: ${approvalSummaries.join(", ") || "None"}`);
    lines.push("");
  }

  lines.push("=== END OF KNOWLEDGE BASE ===");
  return lines.join("\n");
}
