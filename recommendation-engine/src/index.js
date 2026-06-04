#!/usr/bin/env node
import { getCartItems } from "./congaClient.js";
import { buildKnowledgeBaseFromCSV } from "./knowledgeBase.js";
import { queryFoundryModel } from "./foundryClient.js";
import { config } from "./config.js";

/**
 * Flow:
 *  1. Build knowledge base from CSV dataset
 *  2. GET current cart items by cart ID
 *  3. Ask Foundry to recommend products based on cart contents
 */
async function main() {
  const cartId = process.argv[2] || config.conga.launchCartId;
  const token = process.argv[3] || "";
  if (!cartId) {
    throw new Error("Usage: node src/index.js <cartId> [token]");
  }

  // --- Step 1: Build knowledge base from CSV ---
  console.log("Loading knowledge base from CSV dataset...");
  const kb = await buildKnowledgeBaseFromCSV();
  console.log(`KB size: ${kb.length} chars\n`);

  // --- Step 2: Get current cart items ---
  console.log(`Fetching cart items for cart: ${cartId}...`);
  const cartItems = await getCartItems(cartId, token);
  const items = Array.isArray(cartItems) ? cartItems : cartItems?.Items || cartItems?.data || [];
  console.log(`Cart has ${items.length} item(s)\n`);

  if (items.length === 0) {
    console.log("Cart is empty. No recommendations to make.");
    return;
  }

  // --- Step 3: Get recommendation from Foundry ---
  const cartSummary = items
    .map((item, idx) => `  ${idx + 1}. ${JSON.stringify(item)}`)
    .join("\n");

  const userQuery = [
    `Here are the current products in the cart (${items.length} total):`,
    cartSummary,
    "",
    "For EACH product in the cart, recommend exactly 1 best complementary product.",
    "If no suitable recommendation exists for a product based on the knowledge base, say so explicitly.",
    "Do not recommend products already present in the cart.",
  ].join("\n");

  console.log("Querying Foundry for recommendations...\n");
  const answer = await queryFoundryModel(kb, userQuery);
  console.log("--- Product Recommendations ---");
  console.log(answer);
}

main().catch((err) => {
  console.error("Fatal:", err.message || err);
  process.exit(1);
});
