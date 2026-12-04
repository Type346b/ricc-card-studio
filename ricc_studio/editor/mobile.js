/* Mobile Studio: separate shell behaviour, loaded only by /m/studio. */
(function () {
  "use strict";
  function setTab(tab) {
    document.body.dataset.mobileTab = tab;
    document.querySelectorAll("#mobile-tabs button").forEach(function (button) {
      button.classList.toggle("on", button.dataset.tab === tab);
    });
    if (tab === "preview") {
      var refresh = document.querySelector("#btn-refresh");
      if (refresh) refresh.click();
    }
  }
  window.__riccSetMobileTab = setTab;
  document.querySelectorAll("#mobile-tabs button").forEach(function (button) {
    button.addEventListener("click", function () { setTab(button.dataset.tab); });
  });
  setTab(document.body.dataset.mobileTab || "list");
})();
