/*
 *  Disclosure (show/hide) widgets
 *
 *  Replaces Bootstrap's collapse plugin, which was the only reason this page
 *  loaded jQuery and bootstrap.bundle.js at all (~166 KB for one interaction).
 *
 *  Markup contract:
 *      <button class="disclosure-toggle" aria-controls="PANEL_ID"
 *              aria-expanded="false"
 *              data-label-collapsed="Read abstract"
 *              data-label-expanded="Hide abstract">Read abstract</button>
 *      <div id="PANEL_ID" class="disclosure-panel">...</div>
 *
 *  A real <button> is used rather than an <a href="#">, so keyboard and screen
 *  reader behaviour comes for free. Clicks are handled by one delegated
 *  listener, so panels rendered later by D3 work without re-binding.
 */

(function () {
	"use strict";

	var DURATION = 260;

	function prefersReducedMotion() {
		return window.matchMedia &&
		       window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	}

	function toggle(button) {
		var panel = document.getElementById(button.getAttribute("aria-controls"));
		if (!panel) { return; }

		var willOpen = button.getAttribute("aria-expanded") !== "true";
		var startHeight = panel.getBoundingClientRect().height;

		// flip to the final state first, then animate from the remembered height:
		// the end state lives in CSS, so nothing has to be cleaned up afterwards
		panel.classList.toggle("is-open", willOpen);
		button.setAttribute("aria-expanded", String(willOpen));
		button.classList.toggle("is-open", willOpen);

		var label = willOpen ? button.dataset.labelExpanded : button.dataset.labelCollapsed;
		if (label) {
			button.textContent = label;
		}

		if (prefersReducedMotion() || typeof panel.animate !== "function") { return; }

		var endHeight = panel.getBoundingClientRect().height;
		if (startHeight === endHeight) { return; }

		panel.animate(
			[{ height: startHeight + "px" }, { height: endHeight + "px" }],
			{ duration: DURATION, easing: "cubic-bezier(0.4, 0, 0.2, 1)" }
		);
	}

	document.addEventListener("click", function (event) {
		var button = event.target.closest(".disclosure-toggle");
		if (!button) { return; }
		event.preventDefault();
		toggle(button);
	});
})();
