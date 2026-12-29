/*
 *  Skills
 *
 *  On screen, the timeline shows the skills at work (static/js/unfurl.js). On
 *  paper there is nothing to point at, so every group in static/data/skills.json
 *  is listed in full. Keys starting with "_" are comments.
 *
 *  The languages each order a coffee. Pointing at one pours a third of a cup;
 *  a full cup steams, and sets off a burst in the voltage trace below it, since
 *  caffeine makes neurons fire more. The next order starts a new cup.
 */

(function () {
	"use strict";

	var NAMES = {
		neuroscience: "Neuroscience", datascience: "Data Science",
		mlengineering: "ML Engineering", programming: "Programming", general: "General"
	};
	var BURST_MS = 2300;             // three quick pulses: see .is-wired in resume.css

	d3.json("./static/data/skills.json", function (error, json) {
		var section = d3.select("#languages");
		if (error || section.empty()) { return console.warn(error); }
		var paper = section.append("dl").attr("class", "skills-paper");
		Object.keys(json).forEach(function (key) {
			if (key.charAt(0) === "_") { return; }
			paper.append("dt").text(NAMES[key] || key);
			// the dot stays with the skill before it, never at the start of a line
			paper.append("dd").text(json[key].join("\u00a0\u00b7 "));
		});
	});

	var cup = document.querySelector(".cup"), orders = document.querySelectorAll(".order");
	if (!cup) { return; }
	var poured = [];

	function burst() {
		var trace = Array.prototype.filter.call(document.querySelectorAll(".trace"), function (t) {
			return cup.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING;
		})[0];
		if (!trace || trace.classList.contains("is-wired")) { return; }
		trace.classList.add("is-wired");
		window.setTimeout(function () { trace.classList.remove("is-wired"); }, BURST_MS);
	}

	Array.prototype.forEach.call(orders, function (order) {
		order.addEventListener("pointerenter", function () {
			if (poured.length === orders.length) {
				poured = [];
				Array.prototype.forEach.call(orders, function (o) { o.classList.remove("is-served"); });
			}
			if (poured.indexOf(order) !== -1) { return; }
			poured.push(order);
			order.classList.add("is-served");
			cup.style.setProperty("--full", poured.length / orders.length);
			cup.classList.remove("is-pouring");
			cup.getBoundingClientRect();             // so that the stream starts again
			cup.classList.add("is-pouring");
			cup.classList.toggle("is-hot", poured.length === orders.length);
			if (poured.length === orders.length) { burst(); }
		});
	});
})();
