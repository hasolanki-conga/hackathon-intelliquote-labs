import React, { useEffect, useState, useMemo, useRef } from "react";
import { BrowserRouter as Router, Routes, Route, Link } from "react-router-dom";
import axios from "axios";
import "./App.css";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend
} from "chart.js";
import { Bar, Line, Pie } from "react-chartjs-2";
import { redirectToCongaQuote, isEmbeddedInConga } from "./congaNavigation";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend
);

// Constants for Conga API and local Backend API
const CONGA_AUTH_ENDPOINT = "https://login-rlsdev.congacloud.io/api/v1/auth/connect/token";
const CONGA_BASE_URL = "https://rls-dev.congacloud.io";
const LOCAL_API_URL = "https://intelliquote-labs-be-gwfugugjc2fwbddj.centralus-01.azurewebsites.net/api";
const USER_ID_HEADER = "f602ddc5-2d4f-b9ad-f206-ebeca02f58a9";
const ORGANIZATION_ID = "6e8bd371-e5f5-4762-a8e5-a6b94d74b8c3";
const ORGANIZATION_FID = "rlsdev-cpqpricing-6e8bd371-e5f5-4762-a8e5-a6b94d74b8c3";

/** Headers required by Conga cart/data APIs (kebab-case). */
function getCongaApiHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    "organization-id": ORGANIZATION_ID,
    "organization-fid": ORGANIZATION_FID,
    "user-id": USER_ID_HEADER,
  };
}

/**
 * Shared helper to get active cart details
 */
async function fetchActiveCart(proposalID) {
  console.log("Fetching Conga Auth Token...");
  const tokenResponse = await axios.post(
    CONGA_AUTH_ENDPOINT,
    new URLSearchParams({
      grant_type: "client_credentials",
      client_id: "rls-dev-cc",
      client_secret: "!Ltrinasl3$0iwrabrid",
      user_id: USER_ID_HEADER,
      organization_id: ORGANIZATION_ID,
      organization_fid: ORGANIZATION_FID,
    }),
    {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: "Basic Og==",
      },
    }
  );

  const token = tokenResponse.data.access_token;

  console.log("Fetching Active Cart ID...");
  const cartResponse = await axios.get(
    `${CONGA_BASE_URL}/api/cart/v1/quotes/${proposalID}/carts/active`,
    { headers: getCongaApiHeaders(token) }
  );

  const cartId = cartResponse.data.Id;

  // Fetch cart item details
  const cartItemsResponse = await axios.get(
    `${CONGA_BASE_URL}/api/cart/v1/carts/${cartId}/items`,
    { headers: getCongaApiHeaders(token) }
  );

  return {
    cartId,
    cartItems: cartItemsResponse.data || []
  };
}

/**
 * PAGE 1: Product Recommendations
 */
function RecommendationsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cartId, setCartId] = useState("");
  const [cartItems, setCartItems] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [addingItem, setAddingItem] = useState(null);
  const [successItems, setSuccessItems] = useState(new Set());
  const [alert, setAlert] = useState(null);

  const proposalID = new URLSearchParams(window.location.search).get("businessObjectId") || "No Proposal ID";

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!proposalID || proposalID === "No Proposal ID") {
        throw new Error("Missing 'businessObjectId' (Proposal ID) query parameter in URL.");
      }

      const { cartId: fetchedCartId, cartItems: fetchedCartItems } = await fetchActiveCart(proposalID);
      setCartId(fetchedCartId);
      setCartItems(fetchedCartItems);

      console.log("Requesting AI recommendations...");
      const recoResponse = await axios.get(
        `${LOCAL_API_URL}/recommendations?cartId=${fetchedCartId}`
      );
      
      setRecommendations(recoResponse.data.recommendations || []);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || err.message || "Failed to load recommendations.");
    } finally {
      setLoading(false);
    }
  };

  const handleAddToCart = async (recommendedProductName) => {
    if (addingItem) return;

    try {
      setAddingItem(recommendedProductName);
      showAlert(null);

      const response = await axios.post(`${LOCAL_API_URL}/cart/add`, {
        cartId: cartId,
        productName: recommendedProductName,
      });

      if (response.data.success) {
        setSuccessItems((prev) => new Set([...prev, recommendedProductName]));
        showAlert("success", `Successfully added "${recommendedProductName}" to cart!`);
      } else {
        throw new Error(response.data.message || "Could not add product to cart.");
      }
    } catch (err) {
      console.error(err);
      showAlert("error", err.response?.data?.error || err.message || "Failed to add product.");
    } finally {
      setAddingItem(null);
    }
  };

  const showAlert = (type, text) => {
    if (!text) {
      setAlert(null);
      return;
    }
    setAlert({ type, text });
    setTimeout(() => setAlert(null), 5000);
  };

  const matchedCount = recommendations.filter((r) => r.hasRecommendation).length;
  const coveragePercent = recommendations.length
    ? Math.round((matchedCount / recommendations.length) * 100)
    : 0;

  return (
    <div className="bg-[#f3f2f1] text-slate-800 h-screen max-h-screen overflow-hidden flex flex-col font-sans transition-all duration-300">
      <div className="flex-1 flex flex-col w-full overflow-hidden bg-white shadow-lg border border-slate-200">
        
        {/* Alerts */}
        {alert && (
          <div className={`fixed top-4 right-4 z-50 p-3 rounded shadow-lg flex items-center space-x-2 border animate-slide-up text-sm ${
            alert.type === "success" ? "bg-emerald-50 border-emerald-300 text-emerald-800" : "bg-rose-50 border-rose-300 text-rose-800"
          }`}>
            <span className="font-semibold">{alert.text}</span>
            <button onClick={() => setAlert(null)} className="text-slate-500 hover:text-slate-800 transition">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        {/* Header */}
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3 bg-white">
          <div className="flex items-center space-x-2.5">
            <img src="https://conga.com/themes/custom/themekit/images/branding/favicon-conga.ico" alt="Conga" className="w-5 h-5" />
            <h1 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <span>AI Product Recommendations</span>
              <span className="text-[10px] uppercase tracking-wider font-extrabold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">INTELLIQUOTE</span>
            </h1>
          </div>

          <div className="flex items-center space-x-3">
            <Link to={`/approvals?businessObjectId=${proposalID}`} className="text-xs font-semibold text-[#0070d2] hover:underline mr-2">
              Switch to Approvals ➜
            </Link>
            <Link to={`/viewchart?businessObjectId=${proposalID}`} className="text-xs font-semibold text-[#0070d2] hover:underline mr-2">
              Switch to Charts ➜
            </Link>
            <div className="text-xs text-slate-600 font-mono bg-slate-50 px-2.5 py-1 rounded border border-slate-200">
              <span className="text-slate-500 mr-1 font-semibold">PROPOSAL:</span> 
              <span className="font-bold text-slate-800">{proposalID}</span>
            </div>
            <button
              onClick={loadData}
              disabled={loading}
              className="p-1.5 bg-[#0070d2] hover:bg-[#005fb2] disabled:bg-slate-200 text-white rounded flex items-center justify-center transition active:scale-95 w-7 h-7"
            >
              {loading ? (
                <svg className="w-4 h-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 10H18.2" />
                </svg>
              )}
            </button>
          </div>
        </header>

        {/* Stats */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 font-semibold py-2 px-4 bg-slate-50 border-b border-slate-200">
          <div>Cart Items: <span className="text-slate-900 font-bold">{loading ? "..." : cartItems.length}</span></div>
          <span className="text-slate-300">|</span>
          <div>AI Matches: <span className="text-[#0070d2] font-bold">{loading ? "..." : matchedCount}</span></div>
          <span className="text-slate-300">|</span>
          <div>Coverage: <span className="text-emerald-700 font-bold">{loading ? "..." : `${coveragePercent}%`}</span></div>
        </div>

        {/* List */}
        <main className="flex-1 overflow-hidden flex flex-col min-h-0 bg-white p-4">
          {loading ? (
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {[1, 2, 3].map((n) => (
                <div key={n} className="conga-panel p-3 space-y-3 animate-pulse-subtle">
                  <div className="flex items-center justify-between"><div className="h-5 bg-slate-100 rounded w-1/3"></div><div className="h-8 bg-slate-100 rounded w-24"></div></div>
                  <div className="h-4 bg-slate-50 rounded w-5/6"></div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="conga-panel p-5 text-center max-w-md mx-auto my-auto space-y-4">
              <p className="text-sm text-slate-700 font-medium">{error}</p>
              <button onClick={loadData} className="px-4 py-2 bg-[#0070d2] hover:bg-[#005fb2] text-white rounded text-sm font-semibold">Retry</button>
            </div>
          ) : recommendations.length === 0 ? (
            <div className="conga-panel p-8 text-center max-w-sm mx-auto my-auto space-y-2">
              <h3 className="text-sm font-bold text-slate-800">Cart is Empty</h3>
              <p className="text-xs text-slate-500">Add items to see recommendations.</p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-0 scrollbar-thin">
              {recommendations.map((item, idx) => {
                const cartItemMatch = cartItems.find((ci) => ci.Product?.Name === item.product || ci.Name === item.product);
                const listPrice = cartItemMatch?.ListPrice ? `$${parseFloat(cartItemMatch.ListPrice).toFixed(2)}` : "Included";
                const quantity = cartItemMatch?.Quantity || 1;
                const isAlreadyInCart = cartItems.some((ci) => ci.Product?.Name === item.recommendedProduct || ci.Name === item.recommendedProduct);

                return (
                  <div key={idx} className="conga-panel conga-panel-hover p-3.5 transition duration-155 flex flex-col shadow-sm">
                    <div className="flex items-center justify-between gap-4 flex-wrap sm:flex-nowrap">
                      <div className="flex-1 min-w-[200px] truncate">
                        <div className="flex items-center space-x-2">
                          <span className="text-xs text-slate-400 font-semibold font-mono">#{idx + 1}</span>
                          <span className="text-sm font-bold text-slate-800 truncate">{item.product}</span>
                        </div>
                        <div className="text-xs text-slate-500 flex items-center space-x-2 mt-1 font-medium">
                          <span>Quantity: <strong className="text-slate-700">{quantity}</strong></span>
                          <span>•</span>
                          <span>Price: <strong className="text-slate-700">{listPrice}</strong></span>
                        </div>
                      </div>

                      <div className="flex-1 min-w-[220px] truncate flex items-center space-x-2">
                        <span className="text-slate-400 font-bold text-sm">➜</span>
                        <div className="truncate">
                          {item.hasRecommendation ? (
                            <div className="flex items-center space-x-2">
                              <span className="text-sm font-bold text-[#0070d2] truncate">{item.recommendedProduct}</span>
                              <span className="text-[9px] bg-emerald-50 border border-emerald-250 text-emerald-700 font-extrabold px-1.5 py-0.5 rounded">RECOMMENDED</span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic">No recommendations available</span>
                          )}
                        </div>
                      </div>

                      {item.hasRecommendation && (
                        <div>
                          {isAlreadyInCart || successItems.has(item.recommendedProduct) ? (
                            <div className="conga-btn-success px-4 py-1.5 text-xs font-bold text-center select-none">Already Added</div>
                          ) : (
                            <button
                              onClick={() => handleAddToCart(item.recommendedProduct)}
                              disabled={addingItem !== null}
                              className={`px-4 py-1.5 text-xs font-bold transition min-w-[100px] ${
                                addingItem === item.recommendedProduct ? "bg-slate-100 border border-slate-300 text-slate-400 cursor-wait" : "conga-btn-outline"
                              }`}
                            >
                              {addingItem === item.recommendedProduct ? "Adding..." : "Add to Cart"}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {item.hasRecommendation && (
                      <div className="mt-2.5 bg-slate-50 border border-slate-200 p-2.5 rounded text-xs text-slate-600 italic leading-relaxed">
                        <strong className="text-indigo-700 not-italic mr-1.5">AI Reason:</strong>
                        {item.reason}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

/**
 * PAGE 2: Discount Approvals Evaluation
 */
function ApprovalsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cartId, setCartId] = useState("");
  const [cartItems, setCartItems] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [submittingApproval, setSubmittingApproval] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(null);
  const redirectTimeoutRef = useRef(null);

  const proposalID = new URLSearchParams(window.location.search).get("businessObjectId") || "No Proposal ID";

  useEffect(() => {
    loadApprovals();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (redirectTimeoutRef.current) {
        clearTimeout(redirectTimeoutRef.current);
      }
    };
  }, []);

  const loadApprovals = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!proposalID || proposalID === "No Proposal ID") {
        throw new Error("Missing 'businessObjectId' (Proposal ID) query parameter in URL.");
      }

      const { cartId: fetchedCartId, cartItems: fetchedCartItems } = await fetchActiveCart(proposalID);
      setCartId(fetchedCartId);
      setCartItems(fetchedCartItems);

      console.log("Requesting AI discount approvals check...");
      const approvalsResponse = await axios.get(
        `${LOCAL_API_URL}/approvals?cartId=${fetchedCartId}`
      );
      
      setApprovals(approvalsResponse.data.approvals || []);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || err.message || "Failed to load approvals.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitApproval = async () => {
    try {
      setSubmittingApproval(true);
      setError(null);
      setSubmitSuccess(null);

      const response = await axios.post(`${LOCAL_API_URL}/approvals/submit`, {
        cartId: cartId,
      });

      if (response.data.success) {
        setSubmitSuccess(
          isEmbeddedInConga()
            ? "Approval submitted"
            : "Approval submitted successfully."
        );

        if (redirectTimeoutRef.current) {
          clearTimeout(redirectTimeoutRef.current);
        }
        redirectTimeoutRef.current = setTimeout(() => {
          redirectToCongaQuote(proposalID);
          redirectTimeoutRef.current = null;
        }, 2000);
      } else {
        throw new Error(response.data.message || "Failed to submit adhoc approval.");
      }
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || err.message || "Failed to submit approvals.");
    } finally {
      setSubmittingApproval(false);
    }
  };

  const requiredCount = approvals.filter((a) => a.approvalRequired).length;

  return (
    <div className="bg-[#f3f2f1] text-slate-800 h-screen max-h-screen overflow-hidden flex flex-col font-sans transition-all duration-300">
      <div className="flex-1 flex flex-col w-full overflow-hidden bg-white shadow-lg border border-slate-200">
        
        {/* Header */}
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3 bg-white">
          <div className="flex items-center space-x-2.5">
            <img src="https://conga.com/themes/custom/themekit/images/branding/favicon-conga.ico" alt="Conga" className="w-5 h-5" />
            <h1 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <span>AI Discount Approvals</span>
              <span className="text-[10px] uppercase tracking-wider font-extrabold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">INTELLIQUOTE</span>
            </h1>
          </div>

          <div className="flex items-center space-x-3">
            <Link to={`/?businessObjectId=${proposalID}`} className="text-xs font-semibold text-[#0070d2] hover:underline mr-2">
              ➜ Switch to Recommendations
            </Link>
            <Link to={`/viewchart?businessObjectId=${proposalID}`} className="text-xs font-semibold text-[#0070d2] hover:underline mr-2">
              ➜ Switch to Charts
            </Link>
            <div className="text-xs text-slate-600 font-mono bg-slate-50 px-2.5 py-1 rounded border border-slate-200">
              <span className="text-slate-500 mr-1 font-semibold">PROPOSAL:</span> 
              <span className="font-bold text-slate-800">{proposalID}</span>
            </div>
            <button
              onClick={loadApprovals}
              disabled={loading}
              className="p-1.5 bg-[#0070d2] hover:bg-[#005fb2] disabled:bg-slate-200 text-white rounded flex items-center justify-center transition active:scale-95 w-7 h-7"
            >
              {loading ? (
                <svg className="w-4 h-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 10H18.2" />
                </svg>
              )}
            </button>
          </div>
        </header>

        {/* Stats */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 font-semibold py-2 px-4 bg-slate-50 border-b border-slate-200">
          <div>Cart Items: <span className="text-slate-900 font-bold">{loading ? "..." : cartItems.length}</span></div>
          <span className="text-slate-300">|</span>
          <div>Approval Required: <span className="text-rose-600 font-bold">{loading ? "..." : requiredCount}</span></div>
          <span className="text-slate-300">|</span>
          <div>Auto-Approved: <span className="text-emerald-700 font-bold">{loading ? "..." : (approvals.length - requiredCount)}</span></div>
          <span className="text-slate-300">|</span>
          <div className="flex items-center gap-1.5 truncate max-w-[200px]" title={cartId}>
            <span className="text-slate-500">Active Cart:</span>
            <span className="text-slate-700 font-mono">{loading ? "..." : (cartId ? `${cartId.slice(0, 8)}...` : "None")}</span>
          </div>
        </div>

        {submitSuccess && (
          <div className="bg-emerald-50 border-b border-emerald-300 text-emerald-800 px-4 py-2.5 text-xs font-semibold flex items-center justify-between animate-fade-in">
            <span>{submitSuccess}</span>
            <button onClick={() => setSubmitSuccess(null)} className="text-slate-500 hover:text-slate-800 font-bold text-sm">×</button>
          </div>
        )}

        {requiredCount > 0 && !loading && (
          <div className="bg-rose-50 border-b border-rose-200 px-4 py-2.5 flex items-center justify-between animate-fade-in">
            <div className="flex items-center space-x-2 text-xs text-rose-800 font-semibold">
              <svg className="w-4 h-4 text-rose-605" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>This configuration requires approval from the designated roles before finalizing.</span>
            </div>
            <button
              onClick={handleSubmitApproval}
              disabled={submittingApproval}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-350 text-white text-xs font-bold rounded shadow transition active:scale-95 flex items-center gap-1.5"
            >
              {submittingApproval ? (
                <>
                  <svg className="w-3.5 h-3.5 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Submitting...
                </>
              ) : (
                "Submit Approval"
              )}
            </button>
          </div>
        )}

        {/* List */}
        <main className="flex-1 overflow-hidden flex flex-col min-h-0 bg-white p-4">
          {loading ? (
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {[1, 2, 3].map((n) => (
                <div key={n} className="conga-panel p-3 space-y-3 animate-pulse-subtle">
                  <div className="flex items-center justify-between"><div className="h-5 bg-slate-100 rounded w-1/3"></div><div className="h-8 bg-slate-100 rounded w-24"></div></div>
                  <div className="h-4 bg-slate-50 rounded w-5/6"></div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="conga-panel p-5 text-center max-w-md mx-auto my-auto space-y-4">
              <p className="text-sm text-slate-700 font-medium">{error}</p>
              <button onClick={loadApprovals} className="px-4 py-2 bg-[#0070d2] hover:bg-[#005fb2] text-white rounded text-sm font-semibold">Retry</button>
            </div>
          ) : approvals.length === 0 ? (
            <div className="conga-panel p-8 text-center max-w-sm mx-auto my-auto space-y-2">
              <h3 className="text-sm font-bold text-slate-800">Cart is Empty</h3>
              <p className="text-xs text-slate-500">Add items to see approval predictions.</p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-0 scrollbar-thin">
              {approvals.map((item, idx) => {
                const cartItemMatch = cartItems.find((ci) => ci.Product?.Name === item.product || ci.Name === item.product);
                const listPrice = cartItemMatch?.ListPrice || 0;
                const netPrice = cartItemMatch?.NetPrice || 0;
                const discount = cartItemMatch?.NetAdjustmentPercent !== undefined && cartItemMatch?.NetAdjustmentPercent !== null
                  ? parseFloat(cartItemMatch.NetAdjustmentPercent)
                  : (listPrice > 0 ? Math.round(((listPrice - netPrice) / listPrice) * 100) : 0);

                return (
                  <div key={idx} className="conga-panel conga-panel-hover p-3.5 transition duration-155 flex flex-col shadow-sm">
                    <div className="flex items-center justify-between gap-4 flex-wrap sm:flex-nowrap">
                      
                      {/* Left: Product and discount */}
                      <div className="flex-1 min-w-[200px] truncate">
                        <div className="flex items-center space-x-2">
                          <span className="text-xs text-slate-400 font-semibold font-mono">#{idx + 1}</span>
                          <span className="text-sm font-bold text-slate-800 truncate">{item.product}</span>
                        </div>
                        <div className="text-xs text-slate-500 flex items-center space-x-2 mt-1 font-medium">
                          <span>Discount Given: <strong className="text-rose-600 text-sm font-bold">{discount}%</strong></span>
                          <span>•</span>
                          <span>ListPrice: ${parseFloat(listPrice).toFixed(2)}</span>
                        </div>
                      </div>

                      {/* Middle: Required Role */}
                      <div className="flex-1 min-w-[220px] truncate flex items-center space-x-2">
                        <span className="text-slate-400 font-bold text-sm">➜</span>
                        <div className="truncate">
                          {item.approvalRequired ? (
                            <div className="flex items-center space-x-2">
                              <span className="text-xs font-extrabold bg-rose-50 border border-rose-200 text-rose-700 px-2 py-0.5 rounded">APPROVAL REQUIRED</span>
                              <span className="text-xs text-slate-500 font-semibold">To:</span>
                              <span className="text-sm font-bold text-rose-700">{item.approvalRole}</span>
                            </div>
                          ) : (
                            <div className="flex items-center space-x-2">
                              <span className="text-xs font-extrabold bg-emerald-50 border border-emerald-250 text-emerald-700 px-2 py-0.5 rounded">AUTO-APPROVED</span>
                              <span className="text-xs text-slate-400 italic">No approvals required</span>
                            </div>
                          )}
                        </div>
                      </div>

                    </div>
                    
                    {/* Justification Reason */}
                    <div className="mt-2.5 bg-slate-50 border border-slate-200 p-2.5 rounded text-xs text-slate-650 italic leading-relaxed">
                      <strong className="text-indigo-700 not-italic mr-1.5">AI Justification:</strong>
                      {item.reason}
                    </div>

                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

const EMPTY_ARRAY = [];

/**
 * PAGE 3: AI Chat & Charts Widget (Split-Screen Dashboard)
 */
function ChartWidgetPage() {
  const [messages, setMessages] = useState([
    {
      sender: "agent",
      text: "Hello! I am Waterfall AI. Ask me any pricing questions (e.g. 'show top quotes by margin' or 'show sales trend') and I'll generate interactive charts and insights."
    }
  ]);
  const [query, setQuery] = useState("show top quotes by margin");
  const [loading, setLoading] = useState(false);
  const [activeChart, setActiveChart] = useState(null);
  const [activeInsights, setActiveInsights] = useState([]);
  const [activeMessage, setActiveMessage] = useState("");
  
  const messagesEndRef = useRef(null);
  const proposalID = new URLSearchParams(window.location.search).get("businessObjectId") || "No Proposal ID";

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (customQuery) => {
    const textToSend = customQuery || query;
    if (!textToSend.trim() || loading) return;

    setMessages((prev) => [...prev, { sender: "user", text: textToSend }]);
    if (!customQuery) {
      setQuery("");
    }
    setLoading(true);

    try {
      const res = await axios.post(
        "https://search-agent-app.politeground-abe6e8dd.eastus.azurecontainerapps.io/api/chat",
        { query: textToSend }
      );

      const data = res.data;
      
      setMessages((prev) => [
        ...prev,
        {
          sender: "agent",
          text: data.message || "I've loaded the chart and insights."
        }
      ]);

      if (data.chart) {
        setActiveChart(data.chart);
      }
      if (data.insights) {
        setActiveInsights(data.insights);
      }
      if (data.message) {
        setActiveMessage(data.message);
      }
    } catch (err) {
      console.error(err);
      setMessages((prev) => [
        ...prev,
        {
          sender: "agent",
          text: `Error fetching data: ${err.response?.data?.error || err.message}`
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const chartType = (activeChart?.type || "bar").toLowerCase();
  const labels = activeChart?.labels || EMPTY_ARRAY;
  const values = activeChart?.values || EMPTY_ARRAY;

  const chartData = useMemo(() => {
    return {
      labels,
      datasets: [
        {
          label: "Value",
          data: values,
          borderWidth: 2,
          borderColor: "#0070d2",
          backgroundColor:
            chartType === "pie"
              ? [
                  "#0070d2",
                  "#2e7d32",
                  "#f59f00",
                  "#8b5cf6",
                  "#ec4899",
                  "#14b8a6",
                  "#d32f2f"
                ]
              : "rgba(0, 112, 210, 0.15)",
          fill: chartType !== "line",
          tension: 0.25
        }
      ]
    };
  }, [labels, values, chartType]);

  const ChartComponent = chartType === "line" ? Line : chartType === "pie" ? Pie : Bar;

  return (
    <div className="bg-[#f3f2f1] text-slate-800 h-screen max-h-screen overflow-hidden flex flex-col font-sans transition-all duration-300">
      <div className="flex-1 flex flex-col w-full overflow-hidden bg-white shadow-lg border border-slate-200">
        
        {/* Header */}
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3 bg-white">
          <div className="flex items-center space-x-2.5">
            <img src="https://conga.com/themes/custom/themekit/images/branding/favicon-conga.ico" alt="Conga" className="w-5 h-5" />
            <h1 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <span>Waterfall AI Chat</span>
              <span className="text-[10px] uppercase tracking-wider font-extrabold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">CHARTS</span>
            </h1>
          </div>

          <div className="flex items-center space-x-3">
            <Link to={`/?businessObjectId=${proposalID}`} className="text-xs font-semibold text-[#0070d2] hover:underline mr-2">
              ➜ Switch to Recommendations
            </Link>
            <Link to={`/approvals?businessObjectId=${proposalID}`} className="text-xs font-semibold text-[#0070d2] hover:underline mr-2">
              ➜ Switch to Approvals
            </Link>
            <div className="text-xs text-slate-600 font-mono bg-slate-50 px-2.5 py-1 rounded border border-slate-200">
              <span className="text-slate-500 mr-1 font-semibold">PROPOSAL:</span> 
              <span className="font-bold text-slate-800">{proposalID}</span>
            </div>
          </div>
        </header>

        {/* Split container (left chat, right visual) */}
        <div className="split-container">
          
          {/* Left: Chatbot Interface */}
          <div className="chat-panel">
            <div className="chat-messages">
              {messages.map((msg, i) => (
                <div key={i} className={`chat-bubble ${msg.sender}`}>
                  {msg.text}
                </div>
              ))}
              {loading && (
                <div className="chat-bubble agent flex items-center space-x-2">
                  <span className="text-xs text-slate-500">Thinking</span>
                  <span className="flex space-x-1">
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></span>
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></span>
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></span>
                  </span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Suggestions Chips & Input */}
            <div className="chat-input-area">
              <div className="suggestion-chips mb-2">
                <button className="suggestion-chip" onClick={() => handleSend("show top quotes by margin")}>
                  Top Quotes by Margin
                </button>
                <button className="suggestion-chip" onClick={() => handleSend("show sales trend")}>
                  Sales Trend
                </button>
                <button className="suggestion-chip" onClick={() => handleSend("top products")}>
                  Top Products
                </button>
              </div>

              <div className="chat-textarea-container">
                <textarea
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Ask a question about quotes, margins, trends..."
                  disabled={loading}
                />
                <button
                  className="chat-send-btn"
                  onClick={() => handleSend()}
                  disabled={loading || !query.trim()}
                >
                  Ask
                </button>
              </div>
            </div>
          </div>

          {/* Right: Charts and Insights Panel */}
          <div className="chart-panel">
            {activeChart || activeMessage || activeInsights.length > 0 ? (
              <>
                {/* Active Message card */}
                {activeMessage && (
                  <div className="chart-card">
                    <h3>
                      <svg className="w-4 h-4 text-[#0070d2]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                      </svg>
                      Response Summary
                    </h3>
                    <div className="response-message">{activeMessage}</div>
                  </div>
                )}

                {/* Chart visualization card */}
                {labels.length > 0 && values.length > 0 && (
                  <div className="chart-card">
                    <h3>
                      <svg className="w-4 h-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2m0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                      </svg>
                      Interactive {chartType.toUpperCase()} Chart
                    </h3>
                    <div className="chart-container-wrapper">
                      <ChartComponent data={chartData} options={{ responsive: true, maintainAspectRatio: false }} />
                    </div>
                  </div>
                )}

                {/* AI Insights Card */}
                {activeInsights.length > 0 && (
                  <div className="chart-card">
                    <h3>
                      <svg className="w-4 h-4 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                      </svg>
                      AI Insights & Details
                    </h3>
                    <ul className="insights-list">
                      {activeInsights.map((insight, idx) => (
                        <li key={idx}>{insight}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <div className="m-auto text-center p-8 max-w-sm">
                <svg className="w-12 h-12 text-slate-300 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
                </svg>
                <h3 className="text-slate-700 font-bold text-sm">Visualizations Panel</h3>
                <p className="text-xs text-slate-400 mt-1">Submit a question in the chat to see charts and data insights here.</p>
              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
}

/**
 * Root Routing App
 */
function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<RecommendationsPage />} />
        <Route path="/recommendations" element={<RecommendationsPage />} />
        <Route path="/approvals" element={<ApprovalsPage />} />
        <Route path="/viewchart" element={<ChartWidgetPage />} />
      </Routes>
    </Router>
  );
}

export default App;
