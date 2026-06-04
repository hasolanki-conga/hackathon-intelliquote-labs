import express from "express";
import cors from "cors";
import { config } from "./config.js";
import { getCartItems } from "./congaClient.js";
import { buildKnowledgeBaseFromCSV } from "./knowledgeBase.js";
import { queryFoundryModel } from "./foundryClient.js";

const app = express();
app.use(cors());
app.use(express.json());

// --- Pre-load knowledge base at startup ---
let knowledgeBase = "";

async function loadKnowledgeBase() {
  console.log("Loading knowledge base from CSV...");
  knowledgeBase = await buildKnowledgeBaseFromCSV();
  console.log(`KB loaded: ${knowledgeBase.length} chars`);
}

// --- Health check ---
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    kbLoaded: knowledgeBase.length > 0,
    kbSize: knowledgeBase.length,
  });
});

// --- Main recommendation endpoint ---
app.get("/api/recommend/:cartId", async (req, res) => {
  try {
    const { cartId } = req.params;
    if (!cartId) {
      return res.status(400).json({ error: "cartId is required" });
    }

    // Token can come from query param, x-conga-token header, or .env fallback
    const token = req.query.token || req.headers["x-conga-token"] || "";

    if (!knowledgeBase) {
      return res.status(503).json({ error: "Knowledge base not loaded yet" });
    }

    // Step 1: Get current cart items
    const cartItems = await getCartItems(cartId, token);
    const items = Array.isArray(cartItems)
      ? cartItems
      : cartItems?.Items || cartItems?.data || [];

    if (items.length === 0) {
      return res.json({ cartId, items: [], recommendations: "Cart is empty. No recommendations to make." });
    }

    // Step 2: Build query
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

    // Step 3: Get recommendation
    const answer = await queryFoundryModel(knowledgeBase, userQuery);

    res.json({
      cartId,
      cartItemCount: items.length,
      recommendations: answer,
    });
  } catch (err) {
    console.error("Recommendation error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// --- Token refresh endpoint (POST) ---
app.post("/api/config/token", (req, res) => {
  const { token } = req.body;
  if (!token) {
    return res.status(400).json({ error: "token is required in request body" });
  }
  config.conga.authToken = token.startsWith("Bearer ") ? token : `Bearer ${token}`;
  console.log("Conga auth token updated at", new Date().toISOString());
  res.json({ status: "ok", message: "Token updated successfully" });
});

// --- Reload knowledge base endpoint ---
app.post("/api/config/reload-kb", async (_req, res) => {
  try {
    await loadKnowledgeBase();
    res.json({ status: "ok", kbSize: knowledgeBase.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Start server ---
const PORT = process.env.PORT || 3000;

loadKnowledgeBase().then(() => {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Recommendation engine API running on http://0.0.0.0:${PORT}`);
    console.log(`  GET  /api/health`);
    console.log(`  GET  /api/recommend/:cartId`);
    console.log(`  POST /api/config/token`);
    console.log(`  POST /api/config/reload-kb`);
  });
});

export default app;
