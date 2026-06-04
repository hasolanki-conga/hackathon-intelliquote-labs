import { config } from "./config.js";

/**
 * Send the knowledge base + user query to the Foundry model and return the response.
 *
 * @param {string} knowledgeBase - the formatted KB text
 * @param {string} userQuery - the user's question or instruction
 * @returns {Promise<string>} model response text
 */
export async function queryFoundryModel(knowledgeBase, userQuery) {
  const { endpoint, apiKey, model, temperature, maxTokens } = config.foundry;

  if (!endpoint) {
    throw new Error(
      "[FoundryClient] FOUNDRY_ENDPOINT is not set. Please configure .env"
    );
  }

  const systemInstructions = `You are IntelliQuote — an intelligent product recommendation engine for CPQ (Configure, Price, Quote) workflows.

## Your Role
You help sales representatives by analyzing each product in the cart individually and recommending complementary products for each one.

## Knowledge Base Context
The knowledge base contains historical line item data with:
- **Product names** and their list/net pricing
- **Recommended Product** — the historically proven best complementary product for each product (from past successful quotes)
- **Market Segments** — which market segments each product is sold to (Enterprise, Mid-Market, Partner, etc.)
- **Industries** — which industries each product is commonly sold to

## Instructions
- For EACH product in the cart, provide a separate recommendation section.
- For each product, recommend exactly 1 complementary product based on the "RecommendedProduct" field in the knowledge base.
- If the knowledge base shows "RecommendedProduct: None" for a product, explicitly say "No recommendations available" — do NOT force irrelevant suggestions.
- Match by product name from the cart to the knowledge base entries.
- Do NOT recommend products that are already in the cart.
- Be concise but specific — always include the recommended product name.

## Response Format
Structure your response per cart product:

### For [Product Name]:
**Recommendation:** **[Recommended Product Name]** — Reason: brief explanation based on historical data

OR if no good match exists:

### For [Product Name]:
**No recommendations available** — Reason: no historical recommendation found in the dataset.

${knowledgeBase}`;

  const messages = [
    {
      role: "system",
      content: systemInstructions,
    },
    {
      role: "user",
      content: userQuery,
    },
  ];

  const body = {
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
  };

  // Build the full chat completions URL for Azure OpenAI
  const baseHost = endpoint.replace(/\/api\/projects\/.*$/, "").replace(/\/+$/, "");
  const url = `${baseHost}/openai/deployments/${encodeURIComponent(model)}/chat/completions?api-version=2024-10-21`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey && { "api-key": apiKey }),
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `[FoundryClient] ${res.status} ${res.statusText}: ${text}`
    );
  }

  const json = await res.json();

  // Support OpenAI-style and simple {response} payloads
  return (
    json.choices?.[0]?.message?.content ||
    json.response ||
    JSON.stringify(json)
  );
}
