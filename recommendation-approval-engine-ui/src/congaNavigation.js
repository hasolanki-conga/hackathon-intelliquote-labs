/**
 * Navigate the Conga CPQ host window (parent), not the localhost iframe/dialog.
 *
 * Cross-origin iframes cannot use top.location.assign.
 * Auto-redirect uses postMessage (parent must load /conga-parent-bridge.js once in Conga)
 * plus target="_top" link/form navigation.
 */

const CONGA_ORIGIN = "https://rls-dev.congacloud.io";

const MESSAGE_TYPE = "conga-cpq-navigate";

/**
 * Build the Conga CPQ quote detail URL for a proposal/quote id.
 */
export function buildCongaQuoteUrl(quoteId) {
  const params = new URLSearchParams(window.location.search);
  const template =
    params.get("returnUrl") ||
    params.get("quoteUrl") ||
    `${CONGA_ORIGIN}/cpq/quotes/{quoteId}/`;

  return template
    .replace(/\{quoteId\}/gi, quoteId)
    .replace(/\{quote-id\}/gi, quoteId)
    .replace(/\{id\}/gi, quoteId);
}

function postNavigateMessage(quoteUrl, quoteId) {
  const message = { type: MESSAGE_TYPE, url: quoteUrl, quoteId };

  if (!window.parent || window.parent === window) {
    return;
  }

  try {
    window.parent.postMessage(message, CONGA_ORIGIN);
  } catch (err) {
    console.warn("[CongaNavigation] postMessage to Conga origin failed:", err);
  }
  try {
    window.parent.postMessage(message, "*");
  } catch (err) {
    console.warn("[CongaNavigation] postMessage wildcard failed:", err);
  }
}

function navigateViaTopLink(quoteUrl) {
  const link = document.createElement("a");
  link.href = quoteUrl;
  link.target = "_top";
  link.rel = "noopener noreferrer";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function navigateViaTopForm(quoteUrl) {
  const form = document.createElement("form");
  form.action = quoteUrl;
  form.method = "GET";
  form.target = "_top";
  form.style.display = "none";
  document.body.appendChild(form);
  form.submit();
  document.body.removeChild(form);
}

export function isEmbeddedInConga() {
  try {
    return window.top !== window;
  } catch {
    return true;
  }
}

/**
 * Redirect the main Conga CPQ window to the quote page after approval submit.
 */
export function redirectToCongaQuote(quoteId) {
  if (!quoteId || quoteId === "No Proposal ID") {
    console.warn("[CongaNavigation] Missing quote id; cannot redirect.");
    return null;
  }

  const quoteUrl = buildCongaQuoteUrl(quoteId);

  if (isEmbeddedInConga()) {
    postNavigateMessage(quoteUrl, quoteId);
    try {
      window.open(quoteUrl, "_top");
    } catch (err) {
      console.warn("[CongaNavigation] window.open(_top) failed:", err);
    }
    navigateViaTopLink(quoteUrl);
    navigateViaTopForm(quoteUrl);
  } else {
    window.location.assign(quoteUrl);
  }

  return quoteUrl;
}

export { CONGA_ORIGIN, MESSAGE_TYPE };
