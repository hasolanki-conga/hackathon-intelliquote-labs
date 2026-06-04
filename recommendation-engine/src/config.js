import "dotenv/config";

export const config = {
  conga: {
    baseUrl:
      process.env.CONGA_API_BASE ||
      "https://rls-dev.congacloud.io/api/data/v1/objects",
    authToken: process.env.CONGA_AUTH_TOKEN || "",
    extraHeaders: process.env.CONGA_HEADERS_JSON
      ? JSON.parse(process.env.CONGA_HEADERS_JSON)
      : {},
    /** Object names to fetch */
    objects: ["Product", "Account", "AssetLineItem", "LineItemAttribute"],
    /** Cart ID for adding/getting items */
    launchCartId: process.env.CONGA_LAUNCH_CART_ID || "",
  },
  foundry: {
    endpoint: process.env.FOUNDRY_ENDPOINT || "",
    apiKey: process.env.FOUNDRY_API_KEY || "",
    model: process.env.FOUNDRY_MODEL || "gpt-4o",
    temperature: parseFloat(process.env.MODEL_TEMPERATURE || "0.2"),
    maxTokens: parseInt(process.env.MODEL_MAX_TOKENS || "700", 10),
  },
};
