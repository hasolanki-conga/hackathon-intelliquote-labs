import { config } from "./config.js";

/**
 * Fetch a single Conga object by name.
 * @param {string} name - e.g. "Product", "Account"
 * @returns {Promise<object>} parsed JSON response
 */
export async function fetchObject(name) {
  const url = `${config.conga.baseUrl.replace(/\/+$/, "")}/${encodeURIComponent(name)}`;

  const headers = {
    "Content-Type": "application/json",
    ...(config.conga.authToken && {
      Authorization: config.conga.authToken.startsWith("Bearer ")
        ? config.conga.authToken
        : `Bearer ${config.conga.authToken}`,
    }),
    ...config.conga.extraHeaders,
  };

  const res = await fetch(url, { headers });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `[CongaClient] ${res.status} ${res.statusText} for ${name}: ${body}`
    );
  }

  return res.json();
}

/**
 * Fetch all configured object types in parallel, plus past quotes (Proposals).
 * @returns {Promise<Record<string, object>>} map of name → response data
 */
export async function fetchAllObjects() {
  const results = {};
  const settled = await Promise.allSettled([
    ...config.conga.objects.map(async (name) => {
      const data = await fetchObject(name);
      results[name] = data;
    }),
    (async () => {
      const data = await fetchProposals();
      results["Proposal"] = data;
    })(),
  ]);

  // Log failures but don't crash the whole pipeline
  for (const r of settled) {
    if (r.status === "rejected") {
      console.error("[CongaClient]", r.reason?.message || r.reason);
    }
  }

  return results;
}

/**
 * Fetch past quotes/proposals via the search endpoint.
 * @returns {Promise<object>} parsed JSON response
 */
export async function fetchProposals() {
  const url = "https://rls-dev.congacloud.io/api/search/v1/objects/Proposal/query?includeTotalCount=true";

  const headers = {
    "Content-Type": "application/json",
    ...(config.conga.authToken && {
      Authorization: config.conga.authToken.startsWith("Bearer ")
        ? config.conga.authToken
        : `Bearer ${config.conga.authToken}`,
    }),
    ...config.conga.extraHeaders,
  };

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({}),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `[CongaClient] ${res.status} ${res.statusText} for Proposal: ${body}`
    );
  }

  return res.json();
}

/**
 * Add line item(s) to a cart.
 * POST https://rls-dev.congacloud.io/api/cart/v1/carts/{cartId}/items
 *
 * @param {string} cartId
 * @param {Array<object>} items - array of line item objects
 * @returns {Promise<object>} API response
 */
export async function addItemToCart(cartId, items) {
  const url = `https://rls-dev.congacloud.io/api/cart/v1/carts/${encodeURIComponent(cartId)}/items`;

  const headers = {
    "Content-Type": "application/json",
    ...(config.conga.authToken && {
      Authorization: config.conga.authToken.startsWith("Bearer ")
        ? config.conga.authToken
        : `Bearer ${config.conga.authToken}`,
    }),
    ...config.conga.extraHeaders,
  };

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(items),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `[CongaClient] ${res.status} ${res.statusText} for addItemToCart: ${body}`
    );
  }

  return res.json();
}

/**
 * Get all items currently in a cart.
 * GET https://rls-dev.congacloud.io/api/cart/v1/carts/{cartId}/items
 *
 * @param {string} cartId
 * @param {string} [token] - optional auth token override
 * @returns {Promise<object>} cart items response
 */
export async function getCartItems(cartId, token) {
  const url = `https://rls-dev.congacloud.io/api/cart/v1/carts/${encodeURIComponent(cartId)}/items`;

  const authToken = token || config.conga.authToken;
  const headers = {
    "Content-Type": "application/json",
    ...(authToken && {
      Authorization: authToken.startsWith("Bearer ")
        ? authToken
        : `Bearer ${authToken}`,
    }),
    ...config.conga.extraHeaders,
  };

  const res = await fetch(url, { headers });

  const body = await res.text();

  if (!res.ok) {
    throw new Error(
      `[CongaClient] ${res.status} ${res.statusText} for getCartItems: ${body}`
    );
  }

  if (!body || !body.trim()) {
    return [];
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new Error(`[CongaClient] Invalid JSON from getCartItems: ${body.slice(0, 200)}`);
  }
}
