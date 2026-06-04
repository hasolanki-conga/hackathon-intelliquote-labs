/**
 * Conga CPQ parent-page bridge — add this script to the Conga host shell once.
 *
 * Where to add (Conga Advantage Platform admin):
 * - Application custom script / global header script for CPQ, OR
 * - The page template that wraps custom URL / iframe dialogs
 *
 * Allowed child origins: localhost React dev server (add your deployed URL in production).
 */
(function () {
  var ALLOWED_CHILD_ORIGINS = [
    "https://localhost:3000",
    "http://localhost:3000",
  ];

  var MESSAGE_TYPE = "conga-cpq-navigate";

  window.addEventListener("message", function (event) {
    if (!event.data || event.data.type !== MESSAGE_TYPE || !event.data.url) {
      return;
    }
    if (ALLOWED_CHILD_ORIGINS.indexOf(event.origin) === -1) {
      return;
    }
    window.location.assign(event.data.url);
  });
})();
