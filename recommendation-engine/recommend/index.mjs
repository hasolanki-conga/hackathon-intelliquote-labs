const { getCartItems } = await import("../src/congaClient.js");
const { buildKnowledgeBaseFromCSV } = await import("../src/knowledgeBase.js");
const { queryFoundryModel } = await import("../src/foundryClient.js");

// Cache KB in memory across invocations
let knowledgeBase = null;

async function getKB() {
  if (!knowledgeBase) {
    knowledgeBase = await buildKnowledgeBaseFromCSV();
  }
  return knowledgeBase;
}

export default async function (context, req) {
  try {
    const cartId = context.bindingData.cartId;
    if (!cartId) {
      context.res = {
        status: 400,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: "cartId is required" }),
      };
      return;
    }

    const token = req.query.token || req.headers["x-conga-token"] || "";

    const kb = await getKB();

    const cartItems = await getCartItems(cartId, token);
    const items = Array.isArray(cartItems)
      ? cartItems
      : cartItems?.Items || cartItems?.data || [];

    if (items.length === 0) {
      context.res = {
        status: 200,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cartId, items: [], recommendations: "Cart is empty. No recommendations to make." }),
      };
      return;
    }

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

    const answer = await queryFoundryModel(kb, userQuery);

    context.res = {
      status: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cartId, cartItemCount: items.length, recommendations: answer }),
    };
  } catch (err) {
    context.log.error("Recommendation error:", err.message);
    context.res = {
      status: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: err.message }),
    };
  }
}
