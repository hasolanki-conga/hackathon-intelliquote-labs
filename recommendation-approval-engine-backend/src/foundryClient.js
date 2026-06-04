import { config } from "./config.js";

/**
 * Send the knowledge base + user query to the Foundry model and return the response.
 *
 * @param {string} knowledgeBase - the formatted KB text
 * @param {string} userQuery - the user's question or instruction
 * @param {string} systemInstructions - system prompt instructions for the AI model
 * @returns {Promise<string>} model response text
 */
export async function queryFoundryModel(knowledgeBase, userQuery, systemInstructions) {
  const { endpoint, apiKey, model, temperature, maxTokens } = config.foundry;

  if (!endpoint) {
    throw new Error(
      "[FoundryClient] FOUNDRY_ENDPOINT is not set. Please configure .env"
    );
  }

  // Combine system instructions and knowledgeBase context
  const fullSystemInstructions = `${systemInstructions}\n\n${knowledgeBase}`;

  const messages = [
    {
      role: "system",
      content: fullSystemInstructions,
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
