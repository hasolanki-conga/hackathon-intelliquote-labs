import { config } from "./config.js";

/**
 * Retrieve the OAuth token dynamically on every call, or fallback to the static CONGA_AUTH_TOKEN.
 * @returns {Promise<string>} Bearer token
 */
export async function getAuthToken() {
  const { authUrl, clientId, clientSecret, oauthUserId, orgId, orgFid } = config.conga;

  // If clientId/clientSecret are missing, fallback to static authToken
  if (!clientId || !clientSecret) {
    if (config.conga.authToken) {
      return config.conga.authToken.startsWith("Bearer ")
        ? config.conga.authToken
        : `Bearer ${config.conga.authToken}`;
    }
    throw new Error("[CongaClient] Conga credentials (clientId, clientSecret) are not configured in .env");
  }

  const params = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
    user_id: oauthUserId,
    organization_id: orgId,
    organization_fid: orgFid,
  });

  const res = await fetch(authUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: "Basic Og==",
    },
    body: params,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `[CongaClient] Failed to fetch auth token: ${res.status} ${res.statusText} - ${body}`
    );
  }

  const data = await res.json();
  if (!data.access_token) {
    throw new Error(
      `[CongaClient] Token response did not contain access_token: ${JSON.stringify(data)}`
    );
  }

  return `Bearer ${data.access_token}`;
}

/**
 * Extract the base URL / origin from the configured CONGA_API_BASE.
 * Defaults to "https://rls.congacloud.eu" if invalid or missing.
 * @returns {string} origin URL
 */
export function getCongaBaseUrl() {
  try {
    const parsed = new URL(config.conga.baseUrl);
    return parsed.origin;
  } catch (e) {
    return "https://rls-dev.congacloud.io";
  }
}

/**
 * Get HTTP headers for Conga API calls (token + org/user context).
 * @returns {Promise<object>} headers object
 */
export async function getHeaders() {
  const token = await getAuthToken();
  const { orgId, orgFid, userIdHeader } = config.conga;
  return {
    "Content-Type": "application/json",
    ...(token && { Authorization: token }),
    ...(orgId && { "organization-id": orgId }),
    ...(orgFid && { "organization-fid": orgFid }),
    ...(userIdHeader && { "user-id": userIdHeader }),
    ...config.conga.extraHeaders,
  };
}

/**
 * Fetch a single Conga object by name.
 * @param {string} name - e.g. "Product", "Account"
 * @returns {Promise<object>} parsed JSON response
 */
export async function fetchObject(name) {
  const url = `${config.conga.baseUrl.replace(/\/+$/, "")}/${encodeURIComponent(name)}`;
  const headers = await getHeaders();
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
  const url = `${getCongaBaseUrl()}/api/search/v1/objects/Proposal/query?includeTotalCount=true`;
  const headers = await getHeaders();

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
  const url = `${getCongaBaseUrl()}/api/cart/v1/carts/${encodeURIComponent(cartId)}/items`;
  const headers = await getHeaders();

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
 * @returns {Promise<object>} cart items response
 */
export async function getCartItems(cartId) {
  const url = `${getCongaBaseUrl()}/api/cart/v1/carts/${encodeURIComponent(cartId)}/items`;
  const headers = await getHeaders();

  const res = await fetch(url, { headers });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `[CongaClient] ${res.status} ${res.statusText} for getCartItems: ${body}`
    );
  }

  return res.json();
}

/**
 * Search for a product by name to retrieve its Conga ID.
 * POST https://rls.congacloud.eu/api/search/v1/objects/Product/query?includeTotalCount=true
 *
 * @param {string} name
 * @returns {Promise<object|null>} product object or null
 */
export async function searchProductByName(name) {
  const url = `${getCongaBaseUrl()}/api/search/v1/objects/Product/query?includeTotalCount=true`;
  const headers = await getHeaders();

  const body = {
    ObjectName: "Product",
    Criteria: `Name.Contains ('${name.replace(/'/g, "\\'")}')`,
    Select: ["Name", "ProductCode", "Description", "ConfigurationType", "ProductType", "IsActive", "ModifiedDate", "Id"],
    Skip: 0,
    Limit: 1,
  };

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `[CongaClient] ${res.status} ${res.statusText} for searchProductByName: ${text}`
    );
  }

  const json = await res.json();
  const records = json.Data || json.records || (Array.isArray(json) ? json : []);
  return records[0] || null;
}

/**
 * Normalize a Conga data API response into a single ProductConfiguration object.
 * GET responses often wrap the record in Data as an array.
 */
function extractProductConfigurationRecord(json, configId) {
  if (Array.isArray(json)) {
    const match = json.find((r) => r?.Id === configId);
    if (match) return match;
    if (json.length === 1) return json[0];
  }

  const data = json?.Data ?? json?.data;
  if (Array.isArray(data)) {
    const match = data.find((r) => r?.Id === configId);
    if (match) return match;
    if (data.length === 1) return data[0];
    throw new Error(
      `[CongaClient] Expected one ProductConfiguration for ${configId}, got ${data.length}`
    );
  }
  if (data && typeof data === "object" && !Array.isArray(data)) {
    return data;
  }
  if (json?.Id) {
    return json;
  }
  throw new Error(
    `[CongaClient] Could not parse ProductConfiguration response for ${configId}`
  );
}

/** Fields Conga accepts on ProductConfiguration PUT (from admin UI / API contract). */
const PRODUCT_CONFIGURATION_PUT_FIELDS = new Set([
  "Name",
  "ETag",
  "Account",
  "ApprovalStatus",
  "BusinessObjectId",
  "BusinessObjectProfile",
  "BusinessObjectType",
  "ContractNumbers",
  "EffectiveDate",
  "EffectivePriceList",
  "IsPricePending",
  "IsTaskPending",
  "IsTransient",
  "IsValidationPending",
  "NumberOfItems",
  "PriceList",
  "PricingDate",
  "Status",
  "SummaryGroupType",
  "UseType",
  "VersionNumber",
  "ActivationDate",
  "ParentProposal",
  "Owner",
  "Currency",
  "AutoGeneratedNumber",
  "Total_Net_Price_c",
]);

function buildProductConfigurationPutBody(record, updates) {
  const merged = { ...record, ...updates };
  const payload = {};
  for (const key of PRODUCT_CONFIGURATION_PUT_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(merged, key)) {
      payload[key] = merged[key];
    }
  }
  if (!payload.ETag) {
    throw new Error("[CongaClient] ProductConfiguration record is missing ETag (required for PUT)");
  }
  return payload;
}

/**
 * Fetch a ProductConfiguration (cart) record by ID.
 * GET /api/data/v1/objects/ProductConfiguration/{id}
 *
 * @param {string} configId
 * @returns {Promise<object>} ProductConfiguration record
 */
export async function getProductConfiguration(configId) {
  const base = config.conga.baseUrl.replace(/\/+$/, "");
  const url = `${base}/ProductConfiguration/${encodeURIComponent(configId)}`;
  const headers = await getHeaders();

  const res = await fetch(url, { headers });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `[CongaClient] ${res.status} ${res.statusText} for getProductConfiguration: ${body}`
    );
  }

  const json = await res.json();
  return extractProductConfigurationRecord(json, configId);
}

/**
 * Update ProductConfiguration fields (e.g. ApprovalStatus, Status).
 * Fetches the current record, merges updates, and PUTs the full body.
 * PUT /api/data/v1/objects/ProductConfiguration/{id}
 *
 * @param {string} configId
 * @param {object} updates - fields to change on the configuration
 * @returns {Promise<object>} API response
 */
export async function updateProductConfiguration(configId, updates) {
  const existing = await getProductConfiguration(configId);
  const payload = buildProductConfigurationPutBody(existing, updates);

  const base = config.conga.baseUrl.replace(/\/+$/, "");
  const url = `${base}/ProductConfiguration/${encodeURIComponent(configId)}`;
  const headers = await getHeaders();

  const res = await fetch(url, {
    method: "PUT",
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `[CongaClient] ${res.status} ${res.statusText} for updateProductConfiguration: ${body}`
    );
  }

  return res.json();
}

/**
 * Create an adhoc approval process configuration.
 * POST /api/approvals/v1/adhoc-process
 *
 * @param {object} payload
 * @returns {Promise<object>} API response
 */
export async function createAdhocProcess(payload) {
  const url = `${getCongaBaseUrl()}/api/approvals/v1/adhoc-process`;
  const headers = await getHeaders();

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `[CongaClient] ${res.status} ${res.statusText} for createAdhocProcess: ${body}`
    );
  }

  return res.json();
}

/**
 * Submit an adhoc approval process configuration.
 * POST /api/approvals/v1/adhoc-process/submit
 *
 * @param {object} payload
 * @returns {Promise<object>} API response
 */
export async function submitAdhocProcess(payload) {
  const url = `${getCongaBaseUrl()}/api/approvals/v1/adhoc-process/submit`;
  const headers = await getHeaders();

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `[CongaClient] ${res.status} ${res.statusText} for submitAdhocProcess: ${body}`
    );
  }

  return res.json();
}
