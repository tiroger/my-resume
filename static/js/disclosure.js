/*
 *  Reading panel
 *
 *  "Read more" and "Read abstract" open the full text in one shared <dialog>.
 *  Expanding text inside a card made that card far taller than its neighbours:
 *  publications left a blank gap across the row, and project cards jumped
 *  between columns. With a dialog, nothing on the page moves.
 *
 *  Markup contract, inside a .card or .pub-card:
 *      <button class="disclosure-toggle" aria-controls="PANEL_ID">Read more</button>
 *      <div id="PANEL_ID" class="disclosure-panel">...full text...</div>
 *
 *  The dialog is filled from the card itself, so there is no second copy of the
 *  content to maintain. A native modal <dialog> brings Escape to close, focus
 *  kept inside, and focus returned to the button afterwards. Clicks are handled
 *  by one delegated listener, so cards rendered later by D3 work too.
 */

(function () {
	"use strict";

	var root = document.documentElement;
	var dialog, content;

	function el(tag, className, text) {
		var node = document.createElement(tag);
		if (className) { node.className = className; }
		if (text) { node.textContent = text; }
		return node;
	}

	function link(source, className, text) {
		var a = el("a", className, text);
		a.href = source.href;
		a.target = "_blank";
		a.rel = "noopener noreferrer";
		return a;
	}

	function build() {
		dialog = el("dialog", "reader");
		dialog.setAttribute("aria-labelledby", "reader-title");

		var close = el("button", "reader-close", "\u00d7");
		close.type = "button";
		close.setAttribute("aria-label", "Close");
		close.addEventListener("click", function () { dialog.close(); });

		content = el("div", "reader-content");
		dialog.appendChild(close);
		dialog.appendChild(content);

		// .reader-content covers the whole box, so a click on the dialog element
		// itself can only have landed on the backdrop
		dialog.addEventListener("click", function (event) {
			if (event.target === dialog) { dialog.close(); }
		});
		dialog.addEventListener("close", function () {
			root.style.overflow = "";
			root.style.paddingRight = "";
		});
		document.body.appendChild(dialog);
	}

	function fill(card, panel) {
		content.textContent = "";

		function copy(selector) {
			var node = card.querySelector(selector);
			if (node) { content.appendChild(node.cloneNode(true)); }
		}

		copy(".pub-journal");
		var title = el("h3", "reader-title", card.querySelector(".card-title, .manuscript-title").textContent);
		title.id = "reader-title";
		content.appendChild(title);
		copy(".pub-authors");
		copy(".tech-stack");

		var text = el("div", "reader-text");
		Array.prototype.forEach.call(panel.childNodes, function (node) {
			text.appendChild(node.cloneNode(true));
		});
		content.appendChild(text);

		var links = el("p", "reader-links");
		var paper = card.querySelector(".pub-citation");
		if (paper) {
			links.appendChild(link(paper, "reader-primary", "Read the paper"));
			links.appendChild(el("span", "", paper.textContent));
		} else {
			links.appendChild(link(card.querySelector(".card-body a"), "reader-primary", "Open project"));
			links.appendChild(link(card.querySelector(".card-footer a"), "", "View code"));
		}
		content.appendChild(links);
	}

	function open(button) {
		var card = button.closest(".card, .pub-card");
		var panel = document.getElementById(button.getAttribute("aria-controls"));
		if (!card || !panel) { return; }
		if (!dialog) { build(); }

		fill(card, panel);

		// stop the page scrolling behind the panel; the padding stands in for the
		// scrollbar so the page doesn't shift sideways where scrollbars take space
		var scrollbar = window.innerWidth - root.clientWidth;
		root.style.overflow = "hidden";
		if (scrollbar) { root.style.paddingRight = scrollbar + "px"; }

		dialog.showModal();
		dialog.scrollTop = 0;
	}

	document.addEventListener("click", function (event) {
		var button = event.target.closest(".disclosure-toggle");
		if (button) { open(button); }
	});

	// the button opens a dialog now; it no longer expands anything in place
	Array.prototype.forEach.call(document.querySelectorAll(".disclosure-toggle"), function (button) {
		button.removeAttribute("aria-expanded");
		button.setAttribute("aria-haspopup", "dialog");
	});
})();
