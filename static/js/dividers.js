/*
 *  Section dividers
 *
 *  Each <hr> is redrawn as the trace of a nerve cell's voltage: flat, one spike,
 *  flat again. A pulse runs along it when it scrolls into view. The last one,
 *  before the footer, is the cell at rest.
 *
 *  The <hr> stays underneath, invisible, for screen readers. It is the line
 *  people see on paper and without JavaScript.
 */

(function () {
	"use strict";

	var SVG = "http://www.w3.org/2000/svg";
	var SPIKE_AT = [0.135, 0.62, 0.3, 0.8, 0.45, 0.7];   // share of the width, so that no two neighbours match
	// up 18px, 7px under, and back; 46px wide
	var SPIKE = "c5 0 7-1 8-3l4-13c1-3 2-3 3 0l5 21c1 3 3 4 6 2c5-4 8-7 20-7";

	function add(parent, name, className) {
		var node = document.createElementNS(SVG, name);
		node.setAttribute("class", className);
		parent.appendChild(node);
		return node;
	}

	var rules = document.querySelectorAll("hr");
	var traces = Array.prototype.map.call(rules, function (hr, i) {
		var box = document.createElement("div");
		box.className = "trace";
		hr.parentNode.insertBefore(box, hr);
		box.appendChild(hr);

		var svg = add(box, "svg", "trace-line"), resting = i === rules.length - 1;
		svg.setAttribute("aria-hidden", "true");
		var paths = [add(svg, "path", "trace-rest")];
		if (resting) {
			var label = document.createElement("span");
			label.className = "trace-label";
			label.setAttribute("aria-hidden", "true");
			label.textContent = "\u221270 mV";
			box.appendChild(label);
		} else {
			var pulse = add(svg, "path", "trace-pulse");
			pulse.setAttribute("pathLength", "100");
			pulse.addEventListener("animationend", function () { box.classList.remove("is-firing"); });
			paths.push(pulse);
		}

		return { box: box, resting: resting, draw: function () {
			var width = Math.round(box.getBoundingClientRect().width);
			if (!width) { return; }
			var d = "M0 0H" + (resting ? "" : Math.round(width * SPIKE_AT[i % SPIKE_AT.length]) + SPIKE + "H") + width;
			paths.forEach(function (path) { path.setAttribute("d", d); });
		} };
	});

	function draw() { traces.forEach(function (trace) { trace.draw(); }); }
	draw();
	window.addEventListener("resize", draw);

	if (!("IntersectionObserver" in window)) { return; }
	var seen = new IntersectionObserver(function (entries) {
		entries.forEach(function (entry) {
			if (entry.isIntersecting) { entry.target.classList.add("is-firing"); }
		});
	}, { rootMargin: "-12% 0px" });
	traces.forEach(function (trace) { if (!trace.resting) { seen.observe(trace.box); } });
})();
