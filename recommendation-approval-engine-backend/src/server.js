import http from "http";
import { getCartItems, fetchObject, addItemToCart, searchProductByName, updateProductConfiguration, createAdhocProcess, submitAdhocProcess } from "./congaClient.js";
import { buildKnowledgeBaseFromCSV } from "./knowledgeBase.js";
import { buildApprovalsKBFromCSV } from "./approvalsKB.js";
import { queryFoundryModel } from "./foundryClient.js";

const PORT = process.env.PORT || 8001;

// Pre-load recommendations knowledge base
console.log("Loading recommendations knowledge base...");
const recoKbPromise = buildKnowledgeBaseFromCSV()
  .then((kb) => {
    console.log(`Recommendations knowledge base preloaded. Size: ${kb.length} chars.`);
    return kb;
  })
  .catch((err) => {
    console.error("Failed to preload recommendations knowledge base:", err);
    return "";
  });

// Pre-load approvals knowledge base
console.log("Loading approvals knowledge base...");
const approvalsKbPromise = buildApprovalsKBFromCSV()
  .then((kb) => {
    console.log(`Approvals knowledge base preloaded. Size: ${kb.length} chars.`);
    return kb;
  })
  .catch((err) => {
    console.error("Failed to preload approvals knowledge base:", err);
    return "";
  });

const server = http.createServer(async (req, res) => {
  // Set CORS headers for local frontend integration
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, user-id, organization-id, organization-fid"
  );

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  // Endpoint: GET /api/recommendations?cartId=<cartId>
  if (parsedUrl.pathname === "/api/recommendations" && req.method === "GET") {
    const cartId = parsedUrl.searchParams.get("cartId");
    if (!cartId) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Missing cartId query parameter" }));
      return;
    }

    try {
      console.log(`[API] Processing recommendations request for cart: ${cartId}`);
      const kb = await recoKbPromise;

      console.log(`[API] Fetching cart items for cart: ${cartId}...`);
      const cartItems = await getCartItems(cartId);
      const items = Array.isArray(cartItems) ? cartItems : cartItems?.Items || cartItems?.data || [];
      console.log(`[API] Cart has ${items.length} item(s)`);

      if (items.length === 0) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          cartId,
          itemsCount: 0,
          textResponse: "Cart is empty. No recommendations to make.",
          recommendations: []
        }));
        return;
      }

      // Format current cart items for the prompt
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

      console.log("[API] Querying Foundry for recommendations...");
      const recommendationsInstructions = `You are IntelliQuote — an intelligent product recommendation engine for CPQ (Configure, Price, Quote) workflows.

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
**No recommendations available** — Reason: no historical recommendation found in the dataset.`;

      const answer = await queryFoundryModel(kb, userQuery, recommendationsInstructions);
      console.log("[API] Foundry response received.");

      // Parse text response into a structured JSON array
      const recommendations = parseRecommendations(answer);

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        cartId,
        itemsCount: items.length,
        textResponse: answer,
        recommendations
      }));
    } catch (err) {
      console.error("[API Error]", err);
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err.message || "Internal server error" }));
    }
    return;
  }

  // Endpoint: POST /api/cart/add
  // Payload: { "cartId": "...", "productName": "..." }
  if (parsedUrl.pathname === "/api/cart/add" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });

    req.on("end", async () => {
      try {
        const payload = JSON.parse(body);
        const { cartId, productName } = payload;

        if (!cartId || !productName) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Missing cartId or productName in request body" }));
          return;
        }

        console.log(`[API] Adding recommended product '${productName}' to cart: ${cartId}`);

        // 1. Search for matching product in Conga by Name
        console.log(`[API] Searching for product '${productName}' in Conga...`);
        const match = await searchProductByName(productName);

        if (!match) {
          throw new Error(`Product '${productName}' was not found in Conga product query search.`);
        }

        console.log(`[API] Match found: ${match.Name} (ID: ${match.Id}). Adding to cart...`);

        // 2. Fetch current cart items to determine next line numbers
        console.log("[API] Fetching current cart items for line number matching...");
        const cartItems = await getCartItems(cartId);
        const items = Array.isArray(cartItems) ? cartItems : cartItems?.Items || cartItems?.data || [];

        let maxLineNo = 0;
        let maxTxnLineNo = 100000;
        for (const item of items) {
          if (item.LineNumber && item.LineNumber > maxLineNo) {
            maxLineNo = item.LineNumber;
          }
          if (item.PrimaryTxnLineNumber && item.PrimaryTxnLineNumber > maxTxnLineNo) {
            maxTxnLineNo = item.PrimaryTxnLineNumber;
          }
        }

        const nextLineNo = maxLineNo + 1;
        const nextTxnLineNo = maxTxnLineNo + 1;

        console.log(`[API] Next LineNumber: ${nextLineNo}, Next PrimaryTxnLineNumber: ${nextTxnLineNo}`);

        // 3. Construct cart line item payload with all required Conga parameters
        const itemPayload = [
          {
            ProductId: match.Id,
            Product: {
              Id: match.Id
            },
            Quantity: 1,
            LineType: "Product/Service",
            PricingStatus: "Pending",
            LineNumber: nextLineNo,
            PrimaryTxnLineNumber: nextTxnLineNo
          }
        ];

        // 4. Send addition request to Conga
        const addResponse = await addItemToCart(cartId, itemPayload);

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          success: true,
          message: `Product '${productName}' successfully added to cart.`,
          data: addResponse
        }));
      } catch (err) {
        console.error("[API Add Item Error]", err);
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err.message || "Failed to add item to cart" }));
      }
    });
    return;
  }

  // Endpoint: GET /api/approvals?cartId=<cartId>
  if (parsedUrl.pathname === "/api/approvals" && req.method === "GET") {
    const cartId = parsedUrl.searchParams.get("cartId");
    const overrideProduct = parsedUrl.searchParams.get("productName");
    const overrideDiscount = parsedUrl.searchParams.get("discountPercent");

    if (!cartId) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Missing cartId query parameter" }));
      return;
    }

    try {
      console.log(`[API] Processing approvals request for cart: ${cartId}`);
      if (overrideProduct && overrideDiscount) {
        console.log(`[API] Proposed override requested for approvals: product='${overrideProduct}', discount=${overrideDiscount}%`);
      }
      const kb = await approvalsKbPromise;

      console.log(`[API] Fetching cart items for approvals cart: ${cartId}...`);
      const cartItems = await getCartItems(cartId);
      const items = Array.isArray(cartItems) ? cartItems : cartItems?.Items || cartItems?.data || [];
      console.log(`[API] Cart has ${items.length} item(s) for approvals`);

      if (items.length === 0 && (!overrideProduct || !overrideDiscount)) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          cartId,
          itemsCount: 0,
          textResponse: "Cart is empty. No approvals required.",
          approvals: []
        }));
        return;
      }

      // Format current cart items for the prompt, applying proposed override if found
      let foundOverride = false;
      const cartSummaryList = items.map((item, idx) => {
        const name = item.Product?.Name || item.Name || "Unknown Product";
        const listPrice = item.ListPrice || 0;
        const netPrice = item.NetPrice || 0;
        
        let discount;
        if (overrideProduct && overrideDiscount && name.toLowerCase() === overrideProduct.toLowerCase()) {
          discount = parseFloat(overrideDiscount);
          foundOverride = true;
        } else {
          discount = item.NetAdjustmentPercent !== undefined && item.NetAdjustmentPercent !== null
            ? parseFloat(item.NetAdjustmentPercent)
            : (listPrice > 0 ? Math.round(((listPrice - netPrice) / listPrice) * 100) : 0);
        }
        
        return `  ${idx + 1}. Product: ${name} | ListPrice: ${listPrice} | NetPrice: ${netPrice} | Current Discount: ${discount}%`;
      });

      if (overrideProduct && overrideDiscount && !foundOverride) {
        cartSummaryList.push(`  ${items.length + 1}. Product: ${overrideProduct} | ListPrice: 0 | NetPrice: 0 | Current Discount: ${overrideDiscount}%`);
      }

      const cartSummary = cartSummaryList.join("\n");

      const userQuery = [
        `Here are the current products in the cart with their current/proposed discount levels:`,
        cartSummary,
        "",
        "For EACH product in the cart, determine:",
        "1. Is approval required based on the current discount percentage and the HistoricalApprovals thresholds in the Knowledge Base?",
        "2. If yes, what is the minimum required approval role (e.g. Manager, Sr. Manager, Director, VP, CRO) that historically approves this discount level?",
        "3. Provide a brief reason detailing why it requires approval or why it is auto-approved based on historical discount boundaries.",
        "",
        "Ensure your response uses this exact markdown structure for EACH product:",
        "### For [Product Name]:",
        "**Approval Required:** [Yes/No]",
        "**Approval Role:** [Role Name or No Approval]",
        "**Reason:** [Reason detailing historical threshold comparison]",
        "---"
      ].join("\n");

      console.log("[API] Querying Foundry for approvals...");
      const approvalsInstructions = `You are IntelliQuote — an intelligent discount approvals validator for CPQ (Configure, Price, Quote) workflows.

## Your Role
You analyze the current discount percentage given on each product in the cart, compare it against historical approval thresholds, and determine if approval is required and who the minimum approval role is.

## Knowledge Base Context
The knowledge base contains historical approvals data with:
- **Product names** and list prices.
- **HistoricalApprovals** — a list of observed approval roles (e.g. CRO, VP, Director, Sr. Manager, Manager, No Approval) and the corresponding discount percentage ranges (min to max) that they have historically approved.

## Instructions
- Match by product name from the cart to the knowledge base entries.
- For EACH product in the cart, evaluate if the current discount exceeds the historical limits for "No Approval".
- If a discount requires approval, identify the lowest approval role (Manager, Sr. Manager, Director, VP, CRO) that historically has approved this discount level.
- Provide a brief reason detailing why it requires approval or why it is auto-approved, referencing the historical discount boundaries.

## Response Format
Structure your response per cart product:

### For [Product Name]:
**Approval Required:** [Yes/No]
**Approval Role:** [Role Name or No Approval]
**Reason:** [Reason detailing historical threshold comparison]`;

      const answer = await queryFoundryModel(kb, userQuery, approvalsInstructions);
      console.log("[API] Foundry response received for approvals.");

      // Parse text response into a structured JSON array
      const approvals = parseApprovals(answer);

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        cartId,
        itemsCount: items.length,
        textResponse: answer,
        approvals
      }));
    } catch (err) {
      console.error("[API Approvals Error]", err);
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err.message || "Internal server error" }));
    }
    return;
  }

  // Endpoint: POST /api/approvals/submit
  if (parsedUrl.pathname === "/api/approvals/submit" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body);
        const { cartId } = payload;
        if (!cartId) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Missing cartId in body" }));
          return;
        }

        console.log(`[API] Starting adhoc approval submission for cart: ${cartId}`);

        // 1. Update ProductConfiguration approval fields (cart id is the configuration id)
        console.log(`[API] Updating ProductConfiguration ${cartId} ApprovalStatus...`);
        await updateProductConfiguration(cartId, {
          Status: "Approval Required",
          ApprovalStatus: "Approval Required",
        });

        // 2. Call approvals/v1/adhoc-process
        const approvalProcessId = "3ae11819-7a3e-449d-9808-12696017624b";
        const approvalProcessName = "Generic Approval Hackathon";
        const assigneeId = "e5bc0513-9273-b221-95d0-cf02f1f2733c";
        const assigneeName = "Mary Manager";

        const nameSuffix = cartId.replace(/-/g, "").slice(-12);
        const processName = `${approvalProcessName}-ProductConfiguration-${nameSuffix}`;

        console.log(`[API] Creating adhoc process for cart ${cartId}...`);
        const createPayload = {
          AdhocGroups: [
            {
              GroupName: "Line Item Approval",
              GroupSequence: 1,
              Sequence: 1,
              ApproverList: [
                {
                  AssigneeId: assigneeId,
                  AssigneeName: assigneeName,
                  AssigneeType: "User",
                  ApproverSequence: 1,
                  AutoReapprovalEnabled: false,
                  IsReviewer: false,
                  SendEmail: false,
                  DependsOn: "",
                  Name: assigneeName,
                  Sequence: 1
                }
              ]
            }
          ],
          AdhocInfo: {
            ApprovalProcessId: approvalProcessId,
            ApprovalProcessName: approvalProcessName,
            DisplayFields: "",
            DisplayHeaderFields: "",
            BusinessObjectId: cartId,
            BusinessObjectType: "ProductConfiguration",
            ModifiedPropertyNames: [],
            Persist: true,
            Delete: false,
            Name: processName,
            CreatedDate: "0001-01-01T00:00:00",
            ModifiedDate: "0001-01-01T00:00:00",
            CustomProperties: {}
          },
          AllowApprovedRequestDelete: false,
          AutoReApprovalEnabled: false,
          RequireCommentsOnReject: false,
          RequireCommentsOnApprove: false,
          submission_comments: null,
          submission_comments_enabled: true,
          submission_comments_mandatory: false,
          submission_comment1_label: null,
          submission_date: null
        };

        const createRes = await createAdhocProcess(createPayload);

        // 3. Call approvals/v1/adhoc-process/submit
        console.log(`[API] Submitting adhoc process for cart ${cartId}...`);
        const submitPayload = {
          objectId: cartId,
          objectType: "ProductConfiguration",
          Comments: "Submitted automatically via AI recommendations engine",
          AttachmentIds: ""
        };

        const submitRes = await submitAdhocProcess(submitPayload);

        console.log(`[API] Adhoc approval process submitted successfully for cart: ${cartId}`);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          success: true,
          message: "Adhoc approval process created and submitted successfully.",
          createResponse: createRes,
          submitResponse: submitRes
        }));
      } catch (err) {
        console.error("[API Submit Approvals Error]", err);
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err.message || "Failed to submit approvals" }));
      }
    });
    return;
  }

  // Fallback 404
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not Found" }));
});

/**
 * Parser to convert Foundry's text/markdown response into structured JSON
 */
function parseRecommendations(text) {
  const sections = text.split(/###\s+For\s+/i);
  const results = [];

  for (const sec of sections) {
    const trimmed = sec.trim();
    if (!trimmed) continue;

    const lines = trimmed.split("\n");
    let productLine = lines[0].trim();
    if (productLine.endsWith(":")) {
      productLine = productLine.slice(0, -1).trim();
    }

    // Skip preamble or header text
    if (productLine.includes("Product Recommendations")) {
      continue;
    }

    const rest = lines.slice(1).join("\n").trim();
    
    let recommendedProduct = null;
    let hasRecommendation = false;
    let reason = "";

    const recRegex = /\*\*Recommendation:\*\*\s+\*\*([^*]+)\*\*\s*—\s*Reason:\s*([\s\S]+)/i;
    const noRecRegex = /\*\*No recommendations available\*\*\s*—\s*Reason:\s*([\s\S]+)/i;

    const recMatch = rest.match(recRegex);
    if (recMatch) {
      recommendedProduct = recMatch[1].trim();
      hasRecommendation = true;
      reason = recMatch[2].trim();
    } else {
      const noRecMatch = rest.match(noRecRegex);
      if (noRecMatch) {
        reason = noRecMatch[1].trim();
      } else {
        reason = rest.replace(/\*\*/g, "").trim();
      }
    }

    // Strip trailing markdown line dividers (---)
    reason = reason.replace(/\s*---\s*$/, "").trim();

    results.push({
      product: productLine,
      recommendedProduct,
      hasRecommendation,
      reason
    });
  }

  return results;
}

/**
 * Parser to convert Foundry's text/markdown response into structured JSON for Approvals
 */
function parseApprovals(text) {
  const sections = text.split(/###\s+For\s+/i);
  const results = [];

  for (const sec of sections) {
    const trimmed = sec.trim();
    if (!trimmed) continue;

    const lines = trimmed.split("\n");
    let productLine = lines[0].trim();
    if (productLine.endsWith(":")) {
      productLine = productLine.slice(0, -1).trim();
    }

    if (productLine.includes("Approvals Analysis") || productLine.includes("Current discount levels")) {
      continue;
    }

    const rest = lines.slice(1).join("\n").trim();
    
    let approvalRequired = "No";
    let approvalRole = "No Approval";
    let reason = "";

    const reqMatch = rest.match(/\*\*Approval\s+Required:\*\*\s*(Yes|No)/i);
    if (reqMatch) {
      approvalRequired = reqMatch[1].trim();
    }

    const roleMatch = rest.match(/\*\*Approval\s+Role:\*\*\s*([^*\n]+)/i);
    if (roleMatch) {
      approvalRole = roleMatch[1].trim();
    }

    const reasonMatch = rest.match(/\*\*Reason:\*\*\s*([\s\S]+)/i);
    if (reasonMatch) {
      reason = reasonMatch[1].trim();
    } else {
      reason = rest.replace(/\*\*/g, "").trim();
    }

    reason = reason.replace(/\s*---\s*$/, "").trim();

    results.push({
      product: productLine,
      approvalRequired: approvalRequired.toLowerCase() === "yes",
      approvalRole,
      reason
    });
  }

  return results;
}

server.listen(PORT, () => {
  console.log(`[Server] Recommendation engine API running on http://localhost:${PORT}`);
});
