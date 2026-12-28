/*
 *  Expanding cards
 *
 *  "Read more" and "Read abstract" slide a card open over whatever is below it.
 *  The open card is lifted out of the grid and an empty placeholder keeps its
 *  slot, so nothing else on the page moves.
 *
 *  Markup contract, inside a .card or .pub-card that is a direct child of its grid:
 *      <div id="PANEL_ID" class="disclosure-panel">...</div>
 *      <button class="disclosure-toggle" aria-controls="PANEL_ID"
 *              aria-expanded="false"
 *              data-label-collapsed="Read abstract"
 *              data-label-expanded="Hide abstract">Read abstract</button>
 *
 *  One card is open at a time. Its button, Escape, or a click anywhere else
 *  closes it. Only the card's height is animated: the panel is the one part that
 *  can shrink (see resume.css), so the button and footer ride the moving edge.
 *  Clicks are handled by one delegated listener, so cards rendered later by D3
 *  work without re-binding.
 */

(function () {
	"use strict";

	var DURATION = 320;
	var current = null;   // { card, button, panel, slot, animation }

	function prefersReducedMotion() {
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	}

	function height(node) { return node.getBoundingClientRect().height; }

	function setButton(button, isOpen) {
		button.setAttribute("aria-expanded", String(isOpen));
		button.classList.toggle("is-open", isOpen);
		button.textContent = isOpen ? button.dataset.labelExpanded : button.dataset.labelCollapsed;
	}

	function slide(item, from, to, done) {
		if (item.animation) { item.animation.cancel(); }
		if (prefersReducedMotion() || from === to) { done(); return; }
		item.animation = item.card.animate(
			[{ height: from + "px" }, { height: to + "px" }],
			{ duration: DURATION, easing: "cubic-bezier(0.3, 0, 0.1, 1)", fill: "forwards" }
		);
		item.animation.onfinish = done;
	}

	function open(button) {
		var card = button.closest(".card, .pub-card");
		var panel = document.getElementById(button.getAttribute("aria-controls"));
		if (!card || !panel) { return; }

		var grid = card.parentNode;
		var box = card.getBoundingClientRect();
		var gridBox = grid.getBoundingClientRect();

		var slot = document.createElement("div");
		slot.style.height = box.height + "px";
		grid.insertBefore(slot, card);

		card.style.top = (box.top - gridBox.top) + "px";
		card.style.left = (box.left - gridBox.left) + "px";
		card.style.width = box.width + "px";
		card.style.minHeight = box.height + "px";
		card.classList.add("is-raised");
		panel.classList.add("is-open");
		setButton(button, true);

		var item = current = { card: card, button: button, panel: panel, slot: slot, animation: null };
		slide(item, box.height, height(card), function () {
			// back to automatic height, so the card still fits if fonts load late
			if (item.animation) { item.animation.cancel(); }
		});
	}

	function settle(item) {
		if (item.animation) { item.animation.cancel(); }
		item.panel.classList.remove("is-open");
		item.card.classList.remove("is-raised", "is-closing");
		["top", "left", "width", "minHeight"].forEach(function (name) { item.card.style[name] = ""; });
		item.slot.remove();
	}

	function close(instantly) {
		var item = current;
		if (!item) { return; }
		current = null;

		setButton(item.button, false);
		if (instantly) { settle(item); return; }

		item.card.classList.add("is-closing");

		// closing from the end of a long abstract: bring the card back into view
		if (item.slot.getBoundingClientRect().bottom < 80) {
			item.slot.scrollIntoView({
				block: "center",
				behavior: prefersReducedMotion() ? "auto" : "smooth"
			});
		}
		slide(item, height(item.card), height(item.slot), function () { settle(item); });
	}

	document.addEventListener("click", function (event) {
		var button = event.target.closest(".disclosure-toggle");
		if (button) {
			var wasOpen = current && current.button === button;
			// a card still sliding shut has to land before it can open again
			if (!wasOpen && button.closest(".is-closing")) { return; }
			close();
			if (!wasOpen) { open(button); }
		} else if (current && !current.card.contains(event.target)) {
			close();
		}
	});

	document.addEventListener("keydown", function (event) {
		if (event.key === "Escape" && current) {
			var button = current.button;
			close();
			button.focus({ preventScroll: true });
		}
	});

	// the raised card is placed for the current column width; phones also fire
	// resize when the address bar hides, which changes only the height
	var pageWidth = window.innerWidth;
	window.addEventListener("resize", function () {
		if (window.innerWidth === pageWidth) { return; }
		pageWidth = window.innerWidth;
		close(true);
	});
	window.addEventListener("beforeprint", function () { close(true); });
})();
