/*
 *  A job unfurling from its bar on the timeline
 *
 *  Pointing at a bar uncurls a neurite for each skill used there, the way a fern
 *  frond opens, and the job's own sentences appear beside them with the words
 *  that show each skill at work marked. Pointing at a skill picks out its
 *  sentences, and the other bars where it was used. A click goes to the full
 *  entry. Nothing on the page moves.
 *
 *  Where there is no room beside the bars, a tap opens the job underneath.
 *
 *  Skills come from "skills" in static/data/timeline.json: the name to show, and
 *  the exact words in the description that show it in use.
 */

function unfurl(dataset, page) {
	"use strict";

	var WIDE = 1000;                                 // room for skills and sentences beside the bars
	var FAN_AT = 392, SKILLS_AT = 462, STORY_AT = 632;   // px from the left
	var OPEN_MS = 780, CLOSE_MS = 240, STAGGER = 22;
	var ENTER_MS = 90, SWITCH_MS = 160, LEAVE_MS = 320;  // forgive a pointer that is only passing
	var STEPS = 44, TURNS = 2.1, COIL = 105;         // the coil: samples, turns, px of line in it

	var host = d3.select("#timeline"), rows = host.selectAll("div.foo"), bars = rows.select(".bar");
	var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	var lines = null, current = null, folded = null, timer = null, frame = null, fronds = [];

	function wide() { return host.node().clientWidth >= WIDE; }
	function names(d) { return Object.keys(d.skills || {}); }
	function esc(text) { return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

	/* ---- the sentences ---- */

	// The description's bullets, with the words behind each skill wrapped in <mark>
	function bullets(d) {
		var box = document.createElement("div"), skillOf = {};
		box.innerHTML = d.description;
		names(d).forEach(function (name) { skillOf[d.skills[name]] = name; });
		var phrases = Object.keys(skillOf).sort(function (a, b) { return b.length - a.length; }).map(esc);
		var find = new RegExp("(^|[^A-Za-z0-9])(" + phrases.join("|") + ")(?![A-Za-z0-9])");

		function mark(text) {
			var hit = phrases.length && find.exec(text.data);
			if (!hit) { return; }
			var word = text.splitText(hit.index + hit[1].length), rest = word.splitText(hit[2].length);
			var mark_ = document.createElement("mark");
			mark_.setAttribute("data-skill", skillOf[hit[2]]);
			word.parentNode.replaceChild(mark_, word);
			mark_.appendChild(word);
			mark(rest);
		}
		(function walk(node) {
			Array.prototype.slice.call(node.childNodes).forEach(function (child) {
				if (child.nodeType === 3) { mark(child); } else { walk(child); }
			});
		})(box);
		return Array.prototype.slice.call(box.querySelectorAll("li"));
	}

	function shows(li, name) {
		return Array.prototype.some.call(li.querySelectorAll("mark"), function (m) {
			return !name || m.getAttribute("data-skill") === name;
		});
	}

	// Build the text for a job; choose(name) then swaps in the sentences for a skill
	function tell(parent, d, room, most) {
		var story = parent.append("div").attr("class", "unfurl-story");
		story.append("h3").text(d.role);
		story.append("p").text(d.organization + " \u00b7 " + page.dates(d));
		var list = story.append("ul"), foot = story.append("div"), all = bullets(d);
		foot.append("button").attr("type", "button").attr("class", "unfurl-all")
			.text(all.length > 1 ? "See all " + all.length : "See the entry")
			.on("click", function () { page.goTo(d); });
		var also = foot.append("span").attr("class", "unfurl-also");

		// as many as fit, and never fewer than one
		function fill(wanted) {
			list.html("");
			wanted.some(function (li, i) {
				list.node().appendChild(li);
				if (i && (i >= most || story.node().offsetHeight > room)) { list.node().removeChild(li); return true; }
				return false;
			});
			d3.selectAll(list.node().querySelectorAll("mark")).style("transition-delay", function (_, i) {
				return story.classed("is-choosing") ? "0s" : 0.45 + i * 0.09 + "s";
			});
		}

		return { node: story, choose: function (name, where) {
			story.classed("is-choosing", !!name);
			var wanted = all.filter(function (li) { return shows(li, name); });
			var shown = list.node().children;
			var there = name && Array.prototype.some.call(shown, function (li) { return shows(li, name); });
			if (!there) { fill(wanted.length ? wanted : all); }
			d3.selectAll(list.node().querySelectorAll("mark")).classed("is-chosen", function () {
				return this.getAttribute("data-skill") === name;
			});
			also.text(where && where.length ? "Also as " + where.join(", ") : "");
		} };
	}

	/* ---- the neurites ---- */

	function resample(points, n) {
		var at = [0];
		for (var i = 1; i < points.length; i++) {
			at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
		}
		var j = 1, total = at[at.length - 1];
		return d3.range(n + 1).map(function (k) {
			var want = total * k / n;
			while (j < at.length - 1 && at[j] < want) { j++; }
			var t = (want - at[j - 1]) / ((at[j] - at[j - 1]) || 1);
			return [points[j - 1][0] + (points[j][0] - points[j - 1][0]) * t,
			        points[j - 1][1] + (points[j][1] - points[j - 1][1]) * t];
		});
	}

	// out of the bar, along its row, then fanning to the skill
	function route(from, to) {
		var points = [from], bend = Math.max(FAN_AT, from[0] + 8);
		for (var t = 0; t <= 1.0001; t += 1 / 16) {
			var u = 1 - t, c1 = bend + (to[0] - bend) * 0.55, c2 = bend + (to[0] - bend) * 0.4;
			points.push([
				u * u * u * bend + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * to[0],
				u * u * u * from[1] + 3 * u * u * t * from[1] + 3 * u * t * t * to[1] + t * t * t * to[1]
			]);
		}
		return resample(points, STEPS);
	}

	// The line with everything past share p still wound up at its tip
	function coil(points, p, way) {
		if (p >= 1) { return points; }
		var solid = Math.floor(p * STEPS), out = points.slice(0, solid + 1), a = points[solid], b = points[solid + 1];
		var heading = Math.atan2(b[1] - a[1], b[0] - a[0]), left = STEPS - solid;
		var part = p * STEPS - solid, at = [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
		var wound = 1 - p, step = COIL * wound / left;
		out.push(at);
		for (var i = 1; i <= left; i++) {
			// tighter and tighter towards the tip
			var turn = way * TURNS * 2 * Math.PI * Math.min(1, wound * 2.2) * Math.pow(i / left, 1.6);
			at = [at[0] + Math.cos(heading + turn) * step, at[1] + Math.sin(heading + turn) * step];
			out.push(at);
		}
		return out;
	}

	function path(points) {
		return "M" + points.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L");
	}

	function ease(t) { return 1 - Math.pow(1 - t, 3); }

	function tick(now) {
		fronds = fronds.filter(function (f) {
			var t = Math.min(1, (now - f.began) / (f.closing ? CLOSE_MS : OPEN_MS + STAGGER * f.lines.length));
			f.lines.forEach(function (l, i) {
				var p = f.closing ? l.p * (1 - t)
				                  : ease(Math.max(0, Math.min(1, ((now - f.began) - i * STAGGER) / OPEN_MS)));
				if (!f.closing) { l.p = p; }
				var points = coil(l.points, p, l.way), tip = points[points.length - 1];
				l.branch.attr("d", path(points));
				l.bulb.attr("cx", tip[0]).attr("cy", tip[1]);
				if (!f.closing && p > 0.93 && !l.out) { l.out = true; l.skill.classed("is-out", true); }
			});
			f.trunk.attr("d", path(f.stem.slice(0, 2 + Math.round((f.stem.length - 2) * (f.closing ? 1 - t : ease(t))))));
			if (t < 1) { return true; }
			if (f.closing) { f.group.remove(); }
			return false;
		});
		frame = fronds.length ? window.requestAnimationFrame(tick) : null;
	}

	function run() { if (!frame) { frame = window.requestAnimationFrame(tick); } }

	// a light running out to the skill that was picked
	function spark(frond, line) {
		if (still) { return; }
		var light = frond.group.append("path").attr("class", "unfurl-spark").attr("pathLength", 100)
			.attr("d", path(line.points)).attr("stroke-dasharray", "7 200").attr("stroke-dashoffset", 7);
		light.transition().duration(380).ease("quad-out").attr("stroke-dashoffset", -100).remove();
	}

	/* ---- beside the bars ---- */

	function elsewhere(d, name) {
		return dataset.filter(function (o) { return o !== d && o.skills && o.skills[name]; })
			.sort(function (a, b) { return d3.descending(a.startdate, b.startdate); });
	}

	function open(d) {
		if (current && current.d === d) { return; }
		close(true);
		var box = host.node().getBoundingClientRect(), height = host.node().clientHeight;
		var bar = bars.filter(function (o) { return o === d; });
		var at = bar.node().getBoundingClientRect();
		var from = [at.right - box.left + host.node().scrollLeft - 1, (at.top + at.bottom) / 2 - box.top];
		if (!lines) { lines = host.append("svg").attr("class", "unfurl-lines").attr("aria-hidden", "true"); }
		lines.attr("width", box.width).attr("height", height);

		host.classed("is-unfurled", true).classed("is-wide", true)
			.classed("is-education", d.type === "education").classed("is-other", d.type === "other");
		bars.classed("is-active", function (o) { return o === d; });

		var skills = names(d), pitch = Math.min(22, (height - 8) / skills.length);
		var top = Math.max(4, Math.min(height - 4 - pitch * skills.length, from[1] - pitch * skills.length / 2));
		var panel = host.append("div").attr("class", "unfurl-panel");
		var group = lines.append("g").style("--line", getComputedStyle(host.node()).getPropertyValue("--job"));
		var frond = { group: group, began: performance.now(), trunk: group.append("path").attr("class", "unfurl-trunk"),
		              stem: resample([from, [Math.max(FAN_AT, from[0] + 8), from[1]]], 20) };

		var story = tell(panel, d, height - 6, Infinity);
		story.node.style("left", STORY_AT + "px").style("width", box.width - STORY_AT + "px");

		function choose(line) {
			var others = line ? elsewhere(d, line.name) : [];
			lines.classed("is-choosing", !!line);
			frond.lines.forEach(function (l) {
				[l.branch, l.bulb, l.skill].forEach(function (part) { part.classed("is-chosen", l === line); });
			});
			bars.classed("is-linked", function (o) { return others.indexOf(o) !== -1; });
			story.choose(line && line.name, others.map(function (o) { return o.shorttitle || o.role; }));
			if (line) { spark(frond, line); }
		}

		frond.lines = skills.map(function (name, i) {
			var y = top + pitch * (i + 0.5), line = { name: name, p: 0, way: y < from[1] ? -1 : 1 };
			line.points = route(from, [SKILLS_AT - 10, y]);
			line.branch = group.append("path").attr("class", "unfurl-branch");
			line.bulb = group.append("circle").attr("class", "unfurl-bulb").attr("r", 3.5);
			line.skill = panel.append("button").attr("type", "button").attr("class", "unfurl-skill")
				.style("left", SKILLS_AT + "px").style("top", y - 11 + "px").text(name)
				.on("pointerenter", function () { choose(line); })
				.on("focus", function () { choose(line); });
			return line;
		});

		story.choose(null);
		var tall = story.node.node().offsetHeight;
		story.node.style("top", Math.max(2, Math.min(height - tall - 2, from[1] - 14)) + "px");
		// later swaps may be taller or shorter: keep the block inside the timeline
		var place = story.choose;
		story.choose = function (name, where) {
			place(name, where);
			var y = Math.max(2, Math.min(height - story.node.node().offsetHeight - 2, parseFloat(story.node.style("top"))));
			story.node.style("top", y + "px");
		};
		panel.node().offsetWidth;                    // start the transitions from the hidden state
		story.node.classed("is-out", true).classed("is-lit", true);

		current = { d: d, panel: panel, frond: frond };
		if (still) { frond.began -= 1e5; }
		fronds.push(frond);
		run();
	}

	function close(switching) {
		window.clearTimeout(timer);
		if (!current) { return; }
		current.panel.remove();
		current.frond.closing = true;
		current.frond.began = performance.now() - (still ? 1e5 : 0);
		if (fronds.indexOf(current.frond) === -1) { fronds.push(current.frond); }
		run();
		lines.classed("is-choosing", false);
		bars.classed("is-active", false).classed("is-linked", false);
		current = null;
		if (!switching) { host.classed("is-unfurled", false).classed("is-education", false).classed("is-other", false); }
	}

	/* ---- under the bar ---- */

	function fold(d, row) {
		var was = folded;
		if (folded) {
			var old = folded.node;
			old.classed("is-out", false);
			window.setTimeout(function () { old.remove(); }, still ? 0 : 350);
			folded = null;
			rows.attr("aria-expanded", "false");
		}
		if (was && was.d === d) { return; }
		var node = d3.select(document.createElement("div")).attr("class", "unfurl-fold");
		row.parentNode.insertBefore(node.node(), row.nextSibling);
		var inner = node.append("div").append("div");
		host.classed("is-wide", false)
			.classed("is-education", d.type === "education").classed("is-other", d.type === "other");
		var story = tell(inner, d, Infinity, 2), chips, chosen = null;
		story.choose(null);
		chips = story.node.insert("div", "ul").attr("class", "unfurl-skills");
		names(d).forEach(function (name) {
			var chip = chips.append("button").attr("type", "button").attr("class", "unfurl-skill").text(name)
				.on("click", function () {
					chosen = chosen === name ? null : name;
					chips.selectAll("button").classed("is-chosen", false);
					chip.classed("is-chosen", chosen === name);
					var others = chosen ? elsewhere(d, name) : [];
					story.choose(chosen, others.map(function (o) { return o.shorttitle || o.role; }));
				});
		});
		node.node().offsetWidth;
		node.classed("is-out", true);
		story.node.classed("is-lit", true);
		d3.select(row).attr("aria-expanded", "true");
		folded = { d: d, node: node };
	}

	/* ---- pointer, touch and keyboard ---- */

	function soon(d) {
		window.clearTimeout(timer);
		if (current && current.d === d) { return; }
		timer = window.setTimeout(function () { open(d); }, current ? SWITCH_MS : ENTER_MS);
	}

	rows.attr("tabindex", 0).attr("role", "button")
		.on("focus", function (d) { if (wide() && this.matches(":focus-visible")) { open(d); } })
		.on("keydown", function (d) {
			if (d3.event.key === "Enter" || d3.event.key === " ") {
				d3.event.preventDefault();
				if (wide()) { page.goTo(d); } else { fold(d, this); }
			}
		});
	rows.selectAll(".bar, b, span")
		.on("pointerenter", function () {
			if (wide() && d3.event.pointerType !== "touch") { soon(d3.select(this.parentNode).datum()); }
		})
		.on("pointerleave", function () {
			var d = d3.select(this.parentNode).datum();
			if (!current || current.d !== d) { window.clearTimeout(timer); }
		})
		.on("click", function () {
			var d = d3.select(this.parentNode).datum();
			if (!wide()) { fold(d, this.parentNode); }
			else if (current && current.d === d) { page.goTo(d); }
			else { open(d); }                        // a first tap shows the job, a second goes to it
		});
	host.on("pointerenter", function () { window.clearTimeout(timer); })
		.on("pointerleave", function () {
			if (d3.event.pointerType === "touch") { return; }
			window.clearTimeout(timer);
			timer = window.setTimeout(function () { close(); }, LEAVE_MS);
		})
		.on("focusout", function () {
			if (d3.event.relatedTarget && !this.contains(d3.event.relatedTarget)) { close(); }
		})
		.on("keyup", function () { if (d3.event.key === "Escape") { close(); } });
	document.addEventListener("pointerdown", function (event) {
		if (event.pointerType === "touch" && !host.node().contains(event.target)) { close(); }
	});

	var width = host.node().clientWidth;
	window.addEventListener("resize", function () {
		if (host.node().clientWidth === width) { return; }
		width = host.node().clientWidth;
		close();
		if (folded) { folded.node.remove(); folded = null; rows.attr("aria-expanded", null); }
	});
	window.addEventListener("beforeprint", function () { close(); });
}
