/*
 *  Other skills, drawn as one nerve cell
 *
 *  Everything comes from static/data/skills.json. Neuroscience skills are the
 *  dendrites, data science the cell body, ML engineering the axon and
 *  programming the terminals; "general" skills are the support cells. A skill
 *  listed in several groups is drawn once, in the first of: cell body, axon,
 *  dendrites or terminals. Clicking a group's name lists all of its skills.
 *
 *  Like the real thing, the cell adds up its inputs: touching a dendrite sends a
 *  pulse to the cell body, and a few in quick succession make it fire down the
 *  axon. Each group key must match the id of its heading in index.html, so that
 *  hovering the heading picks out its part of the cell.
 *
 *  Below WIDE px the cell runs down the page beside the text, one row per group.
 *  On paper a plain list replaces it. Keys starting with "_" are metadata.
 */

(function () {
	"use strict";

	var WIDE = 1110;                 // the drawing's own width; anything narrower gets rows
	var INPUTS_TO_FIRE = 3;
	var LEAK_MS = 2500;              // a charged cell body forgets after this long
	var PARTS = [
		{ key: "neuroscience",  name: "Neuroscience",   at: 0 },
		{ key: "datascience",   name: "Data Science",   at: 340 },
		{ key: "mlengineering", name: "ML Engineering", at: 512 },
		{ key: "programming",   name: "Programming",    at: 853 }
	];
	var SOMA = "M-66 -8C-64 -34 -44 -40 -30 -52C-14 -66 20 -62 36 -46C52 -32 58 -22 74 -8" +
	           "C80 -2 80 6 74 10C58 22 54 36 36 48C16 62 -14 62 -32 50C-46 40 -68 26 -66 -8Z";

	function reducedMotion() {
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	}

	// "scikit-learn / LightGBM / AutoGluon" -> "scikit-learn", "CI/CD (GitHub Actions)" -> "CI/CD"
	function brief(skill) { return skill.split(" / ")[0].replace(/ \(.*\)$/, ""); }

	// the dot stays with the skill before it, never at the start of a line
	function sentence(skills) { return skills.join("\u00a0\u00b7 "); }

	// n things in k runs of nearly equal length: chunks([a, b, c, d, e], 2) -> [[a, b, c], [d, e]]
	function chunks(list, k) {
		return d3.range(k).map(function (i) {
			return list.slice(Math.ceil(i * list.length / k), Math.ceil((i + 1) * list.length / k));
		}).filter(function (run) { return run.length; });
	}

	/* ---- signals ---- */

	// Run a pulse along a path, from its far end if reverse, then call done
	function pulse(path, reverse, ms, done) {
		var node = path.node(), length = node.getTotalLength();
		d3.select(node.parentNode).append("circle")
			.attr("class", "nerve-pulse").attr("r", 5.5)
			.transition().duration(ms).ease("linear")
			.attrTween("transform", function () {
				return function (t) {
					var p = node.getPointAtLength(length * (reverse ? 1 - t : t));
					return "translate(" + p.x + " " + p.y + ")";
				};
			})
			.each("end", function () {
				d3.select(this).remove();
				if (done) { done(); }
			});
	}

	function flash(selection, ms) {
		selection.classed("is-lit", true);
		window.setTimeout(function () { selection.classed("is-lit", false); }, ms || 260);
	}

	/* ---- the cell, wide ---- */

	function drawWide(host, cell) {
		var svg = host.append("svg")
			.attr("class", "nerve-cell").attr("aria-hidden", "true")
			.attr("width", WIDE).attr("height", 350).attr("viewBox", "0 0 " + WIDE + " 350");
		var cx = 408, cy = 172, axonFrom = 478, axonTo = 804;
		var wires = svg.append("g"), body = svg.append("g"), front = svg.append("g");

		function branch(d, kind, width) {
			return wires.append("path").attr("class", "nerve-branch is-" + kind)
				.attr("d", d).style("stroke-width", width + "px");
		}
		function label(x, y, text, kind, anchor) {
			return front.append("text").attr("class", "nerve-label is-" + kind)
				.attr("x", x).attr("y", y).attr("text-anchor", anchor).text(text);
		}
		function hit(x, y, width, height, enter) {
			front.append("rect").attr("class", "nerve-hit")
				.attr("x", x).attr("y", y).attr("width", width).attr("height", height)
				.on("pointerenter", enter);
		}

		/* dendrites: twigs from each skill meet at a hub, and a trunk joins the hub to the body */
		var tips = [], step = 297 / Math.max(1, cell.dendrites.length - 1), row = 0;
		var sockets = [[-34, -44], [-62, -14], [-62, 16], [-34, 44]];
		chunks(cell.dendrites, 4).forEach(function (run, i) {
			var ys = run.map(function () { return 22 + step * row++; });
			var hy = d3.mean(ys), hx = i === 0 || i === 3 ? 318 : 300;
			var ex = cx + sockets[i][0], ey = cy + sockets[i][1];
			var trunk = branch("M" + ex + " " + ey + "C" + (ex - 26) + " " + (ey + (hy - ey) * 0.4) + " " +
				(hx + 34) + " " + hy + " " + hx + " " + hy, "neuroscience", 9);
			run.forEach(function (skill, j) {
				var y = ys[j];
				var twig = branch("M" + hx + " " + hy + "C" + (hx - 24) + " " + hy + " 262 " + y + " 236 " + y,
					"neuroscience", 3.5);
				var tip = { knob: front.append("circle").attr("class", "nerve-knob is-neuroscience")
					.attr("cx", 236).attr("cy", y).attr("r", 6), twig: twig, trunk: trunk };
				label(222, y + 5, skill, "neuroscience", "end");
				hit(0, y - step / 2, 262, step, function () { stimulate(tip); });
				tips.push(tip);
			});
		});

		/* axon: one stretch of myelin for each skill */
		function wave(x) { return cy + 9 * Math.sin((x - 480) / 62); }
		wires.append("path").attr("class", "nerve-axon is-mlengineering")
			.attr("d", "M" + d3.range(axonFrom, axonTo + 1, 2).map(function (x) {
				return x + " " + wave(x).toFixed(1);
			}).join("L"));
		var pitch = (axonTo - axonFrom - 16) / Math.max(1, cell.axon.length);
		var myelin = cell.axon.map(function (skill, i) {
			var x = axonFrom + 14 + pitch * (i + 0.5), y = wave(x);
			var tilt = Math.atan(9 / 62 * Math.cos((x - 480) / 62)) * 180 / Math.PI;
			var sheath = front.append("rect").attr("class", "nerve-myelin is-mlengineering")
				.attr("x", 4 - pitch / 2).attr("y", -11).attr("width", pitch - 8).attr("height", 22).attr("rx", 10)
				.attr("transform", "translate(" + x + " " + y + ") rotate(" + tilt + ")");
			label(x, y + (i % 2 ? 36 : -22), brief(skill), "mlengineering", "middle");
			hit(x - pitch / 2, y + (i % 2 ? -14 : -38), pitch, 52, function () { fire(2, i); });
			return sheath;
		});

		/* cell body, with a level that rises as inputs arrive */
		body.append("clipPath").attr("id", "nerve-soma").append("path").attr("d", SOMA);
		var soma = body.append("g").attr("class", "nerve-soma is-datascience")
			.attr("transform", "translate(" + cx + " " + cy + ")")
			.on("pointerenter", function () { fire(1); });
		soma.append("path").attr("d", SOMA);
		var level = soma.append("g").attr("clip-path", "url(#nerve-soma)")
			.append("rect").attr("class", "nerve-level")
			.attr("x", -70).attr("width", 150).attr("y", 62).attr("height", 126);
		["Data", "Science"].forEach(function (word, i) {
			soma.append("text").attr("x", 4).attr("y", i * 20 - 3).attr("text-anchor", "middle").text(word);
		});

		/* terminals */
		var ends = [], n = cell.terminals.length, gap = 312 / Math.max(1, n - 1), y0 = wave(axonTo);
		row = 0;
		chunks(cell.terminals, 3).forEach(function (run) {
			var ys = run.map(function () { return 18 + gap * row++; }), hy = d3.mean(ys);
			var near = Math.abs(hy - y0) < 40, hx = near ? 838 : 830;
			var trunk = branch("M" + axonTo + " " + y0 + (near
				? "C" + (axonTo + 14) + " " + y0 + " " + (hx - 14) + " " + hy + " "
				: "C" + (axonTo + 20) + " " + y0 + " " + (hx - 22) + " " + (hy + (y0 - hy) * 0.35) + " ") +
				hx + " " + hy, "programming", 6);
			ends.push({ trunk: trunk, twigs: run.map(function (skill, j) {
				var y = ys[j];
				var twig = branch("M" + hx + " " + hy + "C" + (hx + 12) + " " + hy + " " + (hx + 8) + " " + y +
					" 860 " + y, "programming", 3);
				var knob = front.append("circle").attr("class", "nerve-knob is-programming")
					.attr("cx", 861).attr("cy", y).attr("r", 6);
				label(874, y + 5, skill, "programming", "start");
				hit(852, y - gap / 2, WIDE - 852, gap, function () { flash(knob); });
				return { path: twig, knob: knob };
			}) });
		});

		/* touching dendrites charges the cell body */
		var charge = 0, leak = null;

		function fill(share, ms) {
			level.transition().duration(ms).attr("y", 62 - 124 * share);
		}
		function stimulate(tip) {
			if (reducedMotion()) { return; }
			flash(tip.knob);
			pulse(tip.twig, true, 160, function () {
				pulse(tip.trunk, true, 160, function () {
					if (cell.firing) { return; }
					charge++;
					fill(Math.min(1, charge / INPUTS_TO_FIRE), 150);
					window.clearTimeout(leak);
					if (charge >= INPUTS_TO_FIRE) { fire(1); return; }
					leak = window.setTimeout(function () { charge = 0; fill(0, 900); }, LEAK_MS);
				});
			});
		}

		function fire(stage, from) { run(cell, stage, from); }

		cell.stages = [
			function (next) {
				tips.forEach(function (tip) {
					flash(tip.knob);
					pulse(tip.twig, true, 200, function () { pulse(tip.trunk, true, 200); });
				});
				window.setTimeout(next, 420);
			},
			function (next) {
				window.clearTimeout(leak);
				charge = 0;
				fill(1, 90);
				flash(soma, 300);
				window.setTimeout(function () { fill(0, 700); }, 240);
				window.setTimeout(next, 160);
			},
			function (next, from) {
				myelin.slice(from || 0).forEach(function (sheath, i) {
					window.setTimeout(function () { flash(sheath, 180); }, i * 70);
				});
				window.setTimeout(next, (myelin.length - (from || 0)) * 70);
			},
			function (next) {
				ends.forEach(function (end) {
					pulse(end.trunk, false, 200, function () {
						end.twigs.forEach(function (twig) {
							pulse(twig.path, false, 160, function () { flash(twig.knob, 420); });
						});
					});
				});
				window.setTimeout(next, 800);
			}
		];
	}

	/* ---- the cell, one row per group ---- */

	function drawRow(svg, i) {
		var paths = [], lit = svg.append("g");
		function branch(d, kind, width) {
			return lit.append("path").attr("class", "nerve-branch is-" + kind)
				.attr("d", d).style("stroke-width", width + "px");
		}
		function knob(x, y, r, kind) {
			return svg.append("circle").attr("class", "nerve-knob is-" + kind)
				.attr("cx", x).attr("cy", y).attr("r", r);
		}
		if (i === 0) {
			[[10, 22, 4], [24, 8, 4], [38, 20, 6], [52, 8, 4], [66, 22, 4]].forEach(function (t) {
				paths.push({ path: branch("M38 104C38 80 " + t[0] + " 74 " + t[0] + " " + t[1], "neuroscience", t[2]),
				             knob: knob(t[0], t[1], 5, "neuroscience") });
			});
			return function (next) {
				paths.forEach(function (p) { flash(p.knob); pulse(p.path, true, 350); });
				window.setTimeout(next, 360);
			};
		}
		if (i === 1) {
			lit.append("path").attr("class", "nerve-axon").attr("d", "M38 50V104");
			branch("M38 0V24", "neuroscience", 8);
			var soma = svg.append("g").attr("class", "nerve-soma is-datascience");
			soma.append("path").attr("d", SOMA).attr("transform", "translate(38 50) rotate(90) scale(.56)");
			return function (next) { flash(soma, 300); window.setTimeout(next, 180); };
		}
		if (i === 2) {
			lit.append("path").attr("class", "nerve-axon").attr("d", "M38 0V104");
			var myelin = d3.range(4).map(function (k) {
				return svg.append("rect").attr("class", "nerve-myelin is-mlengineering")
					.attr("x", 27).attr("y", 3 + k * 25).attr("width", 22).attr("height", 22).attr("rx", 9);
			});
			return function (next) {
				myelin.forEach(function (m, k) { window.setTimeout(function () { flash(m, 180); }, k * 90); });
				window.setTimeout(next, 360);
			};
		}
		[[8, 70, 3], [23, 86, 3], [38, 76, 4], [53, 86, 3], [68, 70, 3]].forEach(function (t) {
			paths.push({ path: branch("M38 0C38 34 " + t[0] + " 34 " + t[0] + " " + t[1], "programming", t[2]),
			             knob: knob(t[0], t[1], 6, "programming") });
		});
		return function (next) {
			paths.forEach(function (p) {
				pulse(p.path, false, 300, function () { flash(p.knob, 420); });
			});
			window.setTimeout(next, 750);
		};
	}

	function drawRows(host, cell) {
		cell.stages = [];
		PARTS.forEach(function (part, i) {
			var skills = cell.groups[part.key], first = cell.highlights[part.key] || skills.slice(0, 3);
			var open = false;
			var row = host.append("button").attr("type", "button")
				.attr("class", "nerve-row is-" + part.key).attr("aria-expanded", "false");
			var art = row.append("span").attr("class", "nerve-art").attr("aria-hidden", "true");
			cell.stages.push(drawRow(art.append("svg").attr("width", 76).attr("height", 104), i));
			art.append("span");                     // keeps the cell in one piece when the text is taller
			var words = row.append("span").attr("class", "nerve-words");
			words.append("strong").text(part.name);
			var list = words.append("span"), more = words.append("span").attr("class", "nerve-more");
			function write() {
				list.text(open ? sentence(skills) : first.map(brief).join(", "));
				more.text(open ? "Show fewer" : (skills.length - first.length) + " more");
				row.attr("aria-expanded", String(open));
			}
			row.on("click", function () { open = !open; write(); if (open) { run(cell, i); } });
			write();
		});
	}

	// Fire from one stage to the end: 0 dendrites, 1 cell body, 2 axon, 3 terminals.
	// Nothing restarts it on the way, just as a real cell needs a moment to recover.
	function run(cell, stage, from) {
		if (cell.firing || reducedMotion()) { return; }
		cell.firing = true;
		(function next(i, skip) {
			if (i >= cell.stages.length) { cell.firing = false; return; }
			cell.stages[i](function () { next(i + 1); }, skip);
		})(stage, from);
	}

	/* ---- the section ---- */

	function Skills(section, json) {
		var groups = {};
		Object.keys(json).forEach(function (key) {
			if (key.charAt(0) !== "_") { groups[key] = json[key]; }
		});
		PARTS.forEach(function (part) { groups[part.key] = groups[part.key] || []; });

		function without(list) {
			var others = d3.merge(Array.prototype.slice.call(arguments, 1));
			return list.filter(function (skill) { return others.indexOf(skill) === -1; });
		}
		var body = groups.datascience, axon = without(groups.mlengineering, body);
		var dendrites = without(groups.neuroscience, body, axon);

		var hint = section.append("p").attr("class", "nerve-hint");
		var host = section.append("div").attr("class", "nerve");
		if (groups.general) {
			var support = section.append("p").attr("class", "nerve-support");
			support.append("strong").text("Support cells");
			support.append("span").text(" " + sentence(groups.general));
		}

		/* on paper: every group in full */
		var paper = section.append("dl").attr("class", "nerve-paper");
		PARTS.concat(groups.general ? [{ key: "general", name: "General" }] : []).forEach(function (part) {
			paper.append("dt").text(part.name);
			paper.append("dd").text(sentence(groups[part.key]));
		});

		var wide = null, cell = null, show = null, selected = "datascience";

		function draw() {
			wide = host.node().getBoundingClientRect().width >= WIDE;
			host.html("").classed("is-wide", wide);
			cell = { groups: groups, highlights: json._highlights || {}, firing: false, stages: [],
			         dendrites: dendrites, axon: axon,
			         terminals: without(groups.programming, body, axon, dendrites) };
			show = null;
			if (!wide) {
				hint.text("Tap a part for its full list.");
				drawRows(host, cell);
				return;
			}
			hint.text("Brush the dendrites to make the cell fire, or pick a name for its full list.");
			var names = host.selectAll("button").data(PARTS).enter().append("button")
				.attr("type", "button")
				.attr("class", function (d) { return "nerve-name is-" + d.key; })
				.style("left", function (d) { return d.at + "px"; })
				.text(function (d) { return d.name; })
				.on("click", function (d, i) { selected = d.key; show(d.key); run(cell, i); });
			drawWide(host, cell);
			var panel = host.append("div").attr("class", "nerve-panel").attr("aria-live", "polite");
			var title = panel.append("strong"), list = panel.append("p");
			show = function (key) {
				names.attr("aria-pressed", function (d) { return String(d.key === key); });
				title.text(PARTS.filter(function (p) { return p.key === key; })[0].name);
				list.text(sentence(groups[key]));
			};
			// room for the longest list, so that choosing one never moves the page
			panel.style("min-height", d3.max(PARTS, function (part) {
				show(part.key);
				return panel.node().offsetHeight;
			}) + "px");
			show(selected);
		}

		draw();

		// hovering a card's heading above picks out that part of the cell
		PARTS.forEach(function (part) {
			d3.select("#" + part.key)
				.on("mouseover", function () {
					host.classed("is-picking", true)
						.selectAll("[class*='is-']").classed("is-picked", function () {
							return this.classList.contains("is-" + part.key);
						});
					if (show) { show(part.key); }
				})
				.on("mouseout", function () {
					host.classed("is-picking", false);
					if (show) { show(selected); }
				});
		});

		// fire once when it first scrolls into view
		if ("IntersectionObserver" in window && !reducedMotion()) {
			var seen = new IntersectionObserver(function (entries) {
				if (!entries[entries.length - 1].isIntersecting) { return; }
				seen.disconnect();
				run(cell, 0);
			}, { threshold: 0.6 });
			seen.observe(host.node());
		}

		window.addEventListener("resize", function () {
			if ((host.node().getBoundingClientRect().width >= WIDE) !== wide) { draw(); }
		});
	}

	d3.json("./static/data/skills.json", function (error, json) {
		var section = d3.select("#listofskills");
		if (error || section.empty()) { return console.warn(error); }
		new Skills(section, json);
	});
})();
