/*
 *  Other skills, drawn as one nerve cell
 *
 *  Everything comes from static/data/skills.json. Neuroscience skills are the
 *  dendrites, data science the cell body, ML engineering the axon and
 *  programming the terminals; "general" skills are the support cells. A skill
 *  listed in several groups is drawn once, in the first of: cell body, axon,
 *  dendrites or terminals. Choosing a group lists all of its skills.
 *
 *  Like the real thing, the cell adds up its inputs. Dendrites reach for the
 *  pointer; touching one sends a signal to the cell body, and a few in quick
 *  succession (or one click) make it fire down the axon to the terminals. Each
 *  group key must match the id of its heading in index.html, so that hovering
 *  the heading picks out its part of the cell. Caffeine makes neurons fire more,
 *  so hovering or tapping "Making Coffee" sets off a quick burst.
 *
 *  Below WIDE px the cell runs down the page beside the text, one row per group.
 *  On paper a plain list replaces it. Keys starting with "_" are metadata.
 */

(function () {
	"use strict";

	var WIDE = 1110;                 // the drawing's own width; anything narrower gets rows
	var INPUTS_TO_FIRE = 3;
	var COFFEE = /coffee/i, SPIKES = 4, SPIKE_MS = 330;   // the skill that sets off a burst, and the burst
	var LEAK_MS = 2500;              // a charged cell body forgets after this long
	var REACH = 110, LEAN = 11;      // px: how near the pointer must be, and how far a tip bends
	var PARTS = [
		{ key: "neuroscience",  name: "Neuroscience",   at: 0 },
		{ key: "datascience",   name: "Data Science",   at: 362 },
		{ key: "mlengineering", name: "ML Engineering", at: 560 },
		{ key: "programming",   name: "Programming",    at: 853 }
	];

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

	/* ---- shapes ---- */

	// Points along a cubic curve
	function curve(a, b, c, d) {
		return d3.range(0, 1.0001, 1 / 24).map(function (t) {
			var u = 1 - t, p = u * u * u, q = 3 * u * u * t, r = 3 * u * t * t, s = t * t * t;
			return [p * a[0] + q * b[0] + r * c[0] + s * d[0], p * a[1] + q * b[1] + r * c[1] + s * d[1]];
		});
	}

	// Unit direction of travel at point i
	function heading(points, i) {
		var a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
		var dx = b[0] - a[0], dy = b[1] - a[1], length = Math.sqrt(dx * dx + dy * dy) || 1;
		return [dx / length, dy / length];
	}

	function trace(points) {
		return "M" + points.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L");
	}

	// Width at each point, from thick at the root to thin at the tip; a higher
	// power keeps the flare closer to the root
	function taper(points, root, tip, power) {
		return points.map(function (p, i) {
			return tip + (root - tip) * Math.pow(1 - i / (points.length - 1), power);
		});
	}

	// Outline of a limb with those widths
	function outline(points, widths) {
		var left = [], right = [];
		points.forEach(function (p, i) {
			var h = heading(points, i), w = widths[i] / 2;
			left.push([p[0] - h[1] * w, p[1] + h[0] * w]);
			right.unshift([p[0] + h[1] * w, p[1] - h[0] * w]);
		});
		return trace(left.concat(right)) + "Z";
	}

	// Light catching the upper side of a limb
	function shine(points, widths) {
		return outline(points.map(function (p, i) {
			return [p[0] - widths[i] * 0.1, p[1] - widths[i] * 0.2];
		}), widths.map(function (w) { return w * 0.28; }));
	}

	// Short spines on alternate sides, as real dendrites have
	function spines(points, widths, places) {
		return places.map(function (i, n) {
			var h = heading(points, i), side = n % 2 ? 1 : -1, from = widths[i] / 2 - 1, to = from + 3.6;
			var p = points[i];
			return "M" + (p[0] - h[1] * side * from).toFixed(1) + " " + (p[1] + h[0] * side * from).toFixed(1) +
			       "L" + (p[0] - h[1] * side * to).toFixed(1) + " " + (p[1] + h[0] * side * to).toFixed(1);
		}).join("");
	}

	// A limb that can be reshaped: call .shape(points, widths) again to move it
	function limb(layer, spineAt) {
		var skin = layer.append("path").attr("class", "nerve-skin");
		var nubs = spineAt ? layer.append("path").attr("class", "nerve-spines") : null;
		var light = layer.append("path").attr("class", "nerve-shine");
		return { shape: function (points, widths) {
			skin.attr("d", outline(points, widths));
			light.attr("d", shine(points, widths));
			if (nubs) { nubs.attr("d", spines(points, widths, spineAt)); }
			this.points = points;
			this.widths = widths;
		} };
	}

	// One colour flowing into the next along the whole cell
	function membrane(svg, id, from, to, stops) {
		var gradient = svg.append("defs").append("linearGradient")
			.attr("id", id).attr("gradientUnits", "userSpaceOnUse")
			.attr("x1", from[0]).attr("y1", from[1]).attr("x2", to[0]).attr("y2", to[1]);
		stops.forEach(function (stop) {
			gradient.append("stop").attr("offset", stop[0]).attr("class", "nerve-stop is-" + stop[1]);
		});
	}

	function radial(svg, id, stops) {
		var gradient = svg.append("defs").append("radialGradient")
			.attr("id", id).attr("cx", ".36").attr("cy", ".3").attr("r", ".8");
		stops.forEach(function (stop) {
			gradient.append("stop").attr("offset", stop[0]).attr("stop-color", stop[1]).attr("stop-opacity", stop[2]);
		});
	}

	// The cell body: nucleus, shading, and a glow that grows with its charge
	function drawSoma(layer, x, y, scale, turn) {
		var place = layer.append("g")
			.attr("transform", "translate(" + x + " " + y + ") rotate(" + turn + ") scale(" + scale + ")");
		var body = "M-50 -6C-52 -30 -36 -46 -12 -50C14 -54 38 -44 50 -22C56 -10 56 8 50 20" +
		           "C40 42 16 52 -8 49C-34 46 -48 26 -50 -6Z";
		place.append("path").attr("class", "nerve-backing").attr("d", body);   // hides the limbs' roots when dimmed
		var soma = place.append("g").attr("class", "nerve-soma is-datascience").append("g");
		soma.append("path").attr("class", "nerve-skin").attr("d", body);
		soma.append("path").attr("d", body).attr("fill", "url(#nerve-round)");
		var glow = soma.append("circle").attr("class", "nerve-charge").attr("r", 46).attr("fill", "url(#nerve-spark)");
		soma.append("circle").attr("class", "nerve-nucleus").attr("cx", 2).attr("cy", 0).attr("r", 19);
		soma.append("circle").attr("cx", 2).attr("cy", 0).attr("r", 19).attr("fill", "url(#nerve-round)");
		soma.append("circle").attr("class", "nerve-nucleolus").attr("cx", 7).attr("cy", 4).attr("r", 5.5);
		return { charge: function (share, ms) {
			glow.transition().duration(ms).style("opacity", share);
			soma.transition().duration(ms).attr("transform", "scale(" + (1 + 0.07 * share) + ")");
		} };
	}

	// One stretch of myelin, centred on 0,0
	function drawSheath(layer, length, thick, x, y, tilt) {
		var sheath = layer.append("g").attr("class", "nerve-sheath is-mlengineering")
			.attr("transform", "translate(" + x + " " + y + ") rotate(" + tilt + ")");
		["nerve-myelin", "nerve-gloss", "nerve-glow"].forEach(function (name) {
			sheath.append("rect").attr("class", name)
				.attr("x", -length / 2).attr("y", -thick / 2).attr("width", length).attr("height", thick)
				.attr("rx", Math.min(length, thick) * 0.46);
		});
		return sheath;
	}

	function drawBulb(layer, x, y, r, kind) {
		var bulb = layer.append("g").attr("class", "nerve-bulb is-" + kind)
			.attr("transform", "translate(" + x + " " + y + ")");
		bulb.append("circle").attr("class", "nerve-skin").attr("r", r);
		bulb.append("circle").attr("r", r).attr("fill", "url(#nerve-round)");
		bulb.append("circle").attr("class", "nerve-glow").attr("r", r + 1);
		return bulb;
	}

	function shading(svg) {
		radial(svg, "nerve-round", [[0, "#fff", 0.5], [0.45, "#fff", 0.06], [1, "#00131d", 0.3]]);
		radial(svg, "nerve-spark", [[0, "#fff3c4", 1], [0.5, "#ffd34d", 0.75], [1, "#ffb300", 0]]);
		svg.select("#nerve-spark").attr("cx", ".5").attr("cy", ".5").attr("r", ".5");
	}

	/* ---- signals ---- */

	// Light running along a route of points. route() is asked again on every
	// frame, so that the light stays on a limb that is moving.
	function signal(layer, route, ms, done) {
		var comet = layer.append("g").attr("class", "nerve-signal");
		var halo = comet.append("path").attr("class", "nerve-halo"), core = comet.append("path");
		var d = trace(route()), length = core.attr("d", d).node().getTotalLength(), tail = Math.min(34, length * 0.5);
		comet.selectAll("path").style("stroke-dasharray", tail + "px " + (length + tail * 2) + "px");
		comet.transition().duration(ms).ease("linear")
			.tween("run", function () {
				return function (t) {
					var d = trace(route()), offset = tail - (length + tail) * t;
					halo.attr("d", d).style("stroke-dashoffset", offset + "px");
					core.attr("d", d).style("stroke-dashoffset", offset + "px");
				};
			})
			.each("end", function () {
				comet.remove();
				if (done) { done(); }
			});
	}

	// Transmitter leaving a terminal
	function release(layer, x, y, down) {
		d3.range(6).forEach(function (i) {
			var angle = (i - 2.5) * 0.5 + (down ? Math.PI / 2 : 0), far = 13 + (i * 7) % 9;
			layer.append("circle").attr("class", "nerve-transmitter").attr("r", 1.8).attr("cx", x).attr("cy", y)
				.transition().duration(500 + (i * 90) % 240).ease("cubic-out")
				.attr("cx", x + Math.cos(angle) * far).attr("cy", y + Math.sin(angle) * far)
				.style("opacity", 0).remove();
		});
	}

	function flash(selection, ms) {
		selection.classed("is-lit", true);
		window.setTimeout(function () { selection.classed("is-lit", false); }, ms || 260);
	}

	// Fire from one stage to the end: 0 dendrites, 1 cell body, 2 axon, 3 terminals.
	// Nothing restarts it on the way, just as a real cell needs a moment to recover,
	// unless there is coffee.
	function run(cell, stage, from) {
		if (cell.firing || reducedMotion()) { return; }
		cell.firing = true;
		var turn = cell.turn = (cell.turn || 0) + 1;
		(function next(i, skip) {
			if (cell.turn !== turn) { return; }        // redrawn since
			if (i >= cell.stages.length) { cell.firing = false; return; }
			cell.stages[i](function () { next(i + 1); }, skip);
		})(stage, from);
	}

	function caffeinate(cell) {
		if (reducedMotion()) { return; }
		cell.firing = true;
		var turn = cell.turn = (cell.turn || 0) + 1;
		d3.range(SPIKES).forEach(function (n) {
			window.setTimeout(function () {
				if (cell.turn !== turn) { return; }
				if (cell.twitch) { cell.twitch(); }
				(function next(i) {
					if (cell.turn !== turn) { return; }
					if (i < cell.stages.length) { cell.stages[i](function () { next(i + 1); }); }
					else if (n === SPIKES - 1) { cell.firing = false; }
				})(n ? 1 : 0);                     // the dendrites only start it off
			}, n ? 350 + n * SPIKE_MS : 0);
		});
	}

	/* ---- the cell, wide ---- */

	function drawWide(host, cell, choose) {
		var svg = host.append("svg")
			.attr("class", "nerve-cell").attr("aria-hidden", "true")
			.attr("width", WIDE).attr("height", 350).attr("viewBox", "0 0 " + WIDE + " 350");
		var cx = 408, cy = 172, axonFrom = 440, axonTo = 790;
		membrane(svg, "nerve-membrane", [236, 0], [860, 0], [[0, "neuroscience"], [0.1, "neuroscience"],
			[0.22, "datascience"], [0.38, "datascience"], [0.88, "programming"], [1, "programming"]]);
		shading(svg);
		// signals run over the limbs but under the cell body, bulbs and myelin
		var limbs = svg.append("g"), lights = svg.append("g"), front = svg.append("g"), top = svg.append("g");

		function label(x, y, text, kind, anchor) {
			return front.append("text").attr("class", "nerve-label is-" + kind)
				.attr("x", x).attr("y", y).attr("text-anchor", anchor).text(text);
		}
		function hit(x, y, width, height, text, enter, click) {
			top.append("rect").attr("class", "nerve-hit")
				.attr("x", x).attr("y", y).attr("width", width).attr("height", height)
				.on("pointerenter", function () { text.classed("is-near", true); if (enter) { enter(); } })
				.on("pointerleave", function () { text.classed("is-near", false); })
				.on("click", click);
		}

		/* A tree of limbs from a root at height cy: in each run the tip farthest
		   from it gets the main limb, and the others leave that one by one, the
		   nearest first. A run on both sides of the root is the other way round,
		   so that no branch has to double back. path() is a main limb's curve. */
		function tree(kind, skills, count, place, path, roots, bend) {
			var tips = [], n = 0;
			chunks(skills, count).forEach(function (run, g) {
				var members = run.map(function (skill) { return place(skill, n++); });
				var astride = members[0].y < cy && members[members.length - 1].y > cy;
				var order = members.slice().sort(function (a, b) {
					return (Math.abs(a.y - cy) - Math.abs(b.y - cy)) * (astride ? -1 : 1);
				});
				var lead = order[order.length - 1];
				var group = limbs.append("g").attr("class", "is-" + kind);
				members.forEach(function (tip) {
					tip.sway = [0, 0];
					tip.speed = [0, 0];
					tip.leaves = Math.round(7 + 10 * order.indexOf(tip) / members.length);
					tip.limb = limb(group, kind === "neuroscience" ? (tip === lead ? [8, 11, 14, 17, 20] : [8, 12, 16, 20]) : null);
					tip.route = function () {
						return tip === lead ? lead.limb.points
							: lead.limb.points.slice(0, tip.leaves).concat(tip.limb.points);
					};
				});
				function shape() {
					var at = function (tip) { return [tip.x + tip.sway[0], tip.y + tip.sway[1]]; };
					var points = path(g, at(lead));
					lead.limb.shape(points, taper(points, roots[0], roots[1], roots[2]));
					members.forEach(function (tip) {
						if (tip !== lead) {
							var from = points[tip.leaves], h = heading(points, tip.leaves), end = at(tip);
							var branch = curve(from, [from[0] + h[0] * 20, from[1] + h[1] * 20], [end[0] + bend, end[1]], end);
							tip.limb.shape(branch, taper(branch, lead.limb.widths[tip.leaves] * 0.9, roots[1], 1.2));
						}
						tip.bulb.attr("transform", "translate(" + at(tip) + ")");
						tip.label.attr("transform", "translate(" + tip.sway[0] * 0.6 + " " + tip.sway[1] * 0.6 + ")");
					});
				}
				members.forEach(function (tip) { tip.shape = shape; tips.push(tip); });
				shape();
			});
			return tips;
		}

		/* dendrites, their tips on an arc around the cell body */
		var step = 297 / Math.max(1, cell.dendrites.length - 1);
		var angles = [-128, -163, 163, 128].map(function (a) { return a * Math.PI / 180; });
		var tips = tree("neuroscience", cell.dendrites, 4, function (skill, i) {
			var y = 22 + step * i, x = 236 + 34 * Math.pow((y - cy) / 150, 2);
			return { x: x, y: y, bulb: drawBulb(front, x, y, 5, "neuroscience"),
			         label: label(x - 13, y + 5, skill, "neuroscience", "end") };
		}, function (g, end) {
			var dx = Math.cos(angles[g]), dy = Math.sin(angles[g]);
			return curve([cx + dx * 34, cy + dy * 34], [cx + dx * 92, cy + dy * 92], [end[0] + 52, end[1]], end);
		}, [30, 3, 2.4], 34);
		tips.forEach(function (tip) {
			hit(0, tip.y - step / 2, tip.x + 26, step, tip.label,
				function () { stimulate(tip, 1); },
				function () { choose("neuroscience"); stimulate(tip, INPUTS_TO_FIRE); });
		});

		/* axon: one stretch of myelin for each skill */
		function wave(x) { return cy + 13 * Math.sin((x - 452) / 52) * Math.min(1, (x - axonFrom) / 60); }
		var line = d3.range(axonFrom, axonTo + 1, 5).map(function (x) { return [x, wave(x)]; });
		var axon = limb(limbs.append("g").attr("class", "is-mlengineering"));
		axon.shape(line, taper(line, 58, 6, 9));
		var first = axonFrom + 60, pitch = (axonTo - 4 - first) / Math.max(1, cell.axon.length);
		var myelin = cell.axon.map(function (skill, i) {
			var x = first + pitch * (i + 0.5), y = wave(x);
			var tilt = Math.atan2(wave(x + 4) - wave(x - 4), 8) * 180 / Math.PI;
			var sheath = drawSheath(front, pitch - 5, 19, x, y, tilt);
			var text = label(x, y + (i % 2 ? 33 : -20), brief(skill), "mlengineering", "middle");
			text.append("title").text(skill);
			hit(x - pitch / 2, y + (i % 2 ? -14 : -38), pitch, 52, text,
				function () { run(cell, 2, i); }, function () { choose("mlengineering"); });
			return sheath;
		});

		/* cell body */
		var soma = drawSoma(front, cx, cy, 1, 0);
		top.append("circle").attr("class", "nerve-hit").attr("cx", cx).attr("cy", cy).attr("r", 50)
			.on("pointerenter", function () { run(cell, 1); })
			.on("click", function () { choose("datascience"); run(cell, 1); });

		/* terminals */
		var n = cell.terminals.length, gap = 312 / Math.max(1, n - 1), end = [axonTo - 2, wave(axonTo - 2)];
		var ends = tree("programming", cell.terminals, 3, function (skill, i) {
			var y = 18 + gap * i, x = 861 - 16 * Math.pow((y - cy) / 156, 2);
			return { x: x, y: y, bulb: drawBulb(front, x, y, 6, "programming"),
			         label: label(x + 13, y + 5, skill, "programming", "start") };
		}, function (g, tip) {
			return curve(end, [end[0] + 26, end[1]], [tip[0] - 44, tip[1]], tip);
		}, [8, 2.6, 1], -24);
		function arrive(tip) {
			flash(tip.bulb, 420);
			flash(tip.label, 600);
			release(lights, tip.x, tip.y);
		}
		ends.forEach(function (tip) {
			hit(tip.x - 22, tip.y - gap / 2, WIDE - tip.x + 22, gap, tip.label,
				function () { if (!reducedMotion()) { arrive(tip); } },
				function () { choose("programming"); });
		});

		/* tips bend towards the pointer and spring back */
		var pointer = null, swaying = false;
		function sway() {
			var moving = false, dirty = [];
			tips.concat(ends).forEach(function (tip) {
				var want = [0, 0];
				if (pointer) {
					var dx = pointer[0] - tip.x, dy = pointer[1] - tip.y, far = Math.sqrt(dx * dx + dy * dy);
					var pull = Math.max(0, 1 - far / REACH) * LEAN / Math.max(far, LEAN);
					want = [dx * pull, dy * pull];
				}
				var busy = false;
				[0, 1].forEach(function (k) {
					tip.speed[k] = (tip.speed[k] + (want[k] - tip.sway[k]) * 0.09) * 0.8;
					tip.sway[k] += tip.speed[k];
					busy = busy || Math.abs(tip.speed[k]) > 0.02 || Math.abs(want[k] - tip.sway[k]) > 0.05;
				});
				if (busy) {
					moving = true;
					if (dirty.indexOf(tip.shape) === -1) { dirty.push(tip.shape); }
				}
			});
			dirty.forEach(function (shape) { shape(); });
			swaying = moving;
			if (moving && document.contains(svg.node())) { window.requestAnimationFrame(sway); }
		}
		function follow(to) {
			pointer = to;
			if (!swaying && !reducedMotion()) { swaying = true; window.requestAnimationFrame(sway); }
		}
		svg.on("pointermove", function () { follow(d3.mouse(this)); })
			.on("pointerleave", function () { follow(null); });
		cell.twitch = function () {
			tips.concat(ends).forEach(function (tip) {
				tip.speed[0] += (Math.random() - 0.5) * 5;
				tip.speed[1] += (Math.random() - 0.5) * 5;
			});
			follow(pointer);
		};

		/* inputs charge the cell body until it fires */
		var charge = 0, leak = null;

		function inward(tip) { return function () { return tip.route().slice().reverse(); }; }
		function stimulate(tip, strength) {
			if (reducedMotion()) { return; }
			flash(tip.bulb);
			signal(lights, inward(tip), 380, function () {
				if (cell.firing) { return; }
				charge += strength;
				soma.charge(Math.min(1, charge / INPUTS_TO_FIRE), 150);
				window.clearTimeout(leak);
				if (charge >= INPUTS_TO_FIRE) { run(cell, 1); return; }
				leak = window.setTimeout(function () { charge = 0; soma.charge(0, 900); }, LEAK_MS);
			});
		}

		cell.stages = [
			function (next) {
				tips.forEach(function (tip, i) {
					window.setTimeout(function () { flash(tip.bulb); signal(lights, inward(tip), 420); }, (i * 5 % 7) * 30);
				});
				window.setTimeout(next, 520);
			},
			function (next) {
				window.clearTimeout(leak);
				charge = 0;
				soma.charge(1, 110);
				window.setTimeout(function () { soma.charge(0, 800); }, 260);
				window.setTimeout(next, 170);
			},
			function (next, from) {
				var start = from || 0, each = 75, left = myelin.length - start;
				var route = line.filter(function (p) { return p[0] >= first + pitch * start - (start ? 0 : 20); });
				signal(lights, function () { return route; }, left * each + 120);
				myelin.slice(start).forEach(function (sheath, i) {
					window.setTimeout(function () { flash(sheath, 170); }, i * each);
				});
				window.setTimeout(next, left * each);
			},
			function (next) {
				ends.forEach(function (tip) {
					signal(lights, tip.route, 380, function () { arrive(tip); });
				});
				window.setTimeout(next, 900);
			}
		];
	}

	/* ---- the cell, running down beside one row per group ---- */

	function drawTall(svg, tops, height) {
		var x = 40, somaAt = tops[1] + 46, axonEnd = tops[3] + 8, stages = [];
		svg.html("").attr("width", 80).attr("height", height);
		membrane(svg, "nerve-membrane", [0, tops[0]], [0, tops[3] + 40], [[0, "neuroscience"],
			[Math.max(0, (tops[1] - 14 - tops[0]) / (tops[3] + 40 - tops[0])), "neuroscience"],
			[(somaAt - 20 - tops[0]) / (tops[3] + 40 - tops[0]), "datascience"],
			[(tops[2] - tops[0]) / (tops[3] + 40 - tops[0]), "datascience"], [1, "programming"]]);
		shading(svg);
		var limbs = svg.append("g"), lights = svg.append("g"), front = svg.append("g");

		function grow(kind, from, reach, spots, roots, spineAt, r) {
			return spots.map(function (spot) {
				var end = [spot[0], spot[1]];
				var points = curve(from, [x, from[1] + reach], [end[0], end[1] - (end[1] - from[1]) * 0.45], end);
				var l = limb(limbs.append("g").attr("class", "is-" + kind), spineAt);
				l.shape(points, taper(points, roots[0], roots[1], roots[2]));
				return { points: points, x: end[0], y: end[1], bulb: drawBulb(front, end[0], end[1], r, kind) };
			});
		}

		var fork = tops[0] + 92, stem = [[x, somaAt - 24], [x, fork]];
		var trunk = curve(stem[0], [x + 2, (somaAt + fork) / 2 - 8], [x - 2, fork + 6], stem[1]);
		limb(limbs.append("g").attr("class", "is-neuroscience")).shape(trunk, taper(trunk, 26, 8, 3));
		var tips = grow("neuroscience", [x, fork + 5], -39, [[9, 24], [23, 9], [39, 18], [56, 8], [71, 24]].map(function (p) {
			return [p[0], p[1] + tops[0]];
		}), [8, 2.6, 1.2], [9, 14, 19], 4.5);

		var line = d3.range(0, 1.0001, 1 / 40).map(function (t) {
			var y = somaAt + 22 + (axonEnd - somaAt - 22) * t;
			return [x + 3 * Math.sin((y - somaAt) / 34), y];
		});
		limb(limbs.append("g").attr("class", "is-mlengineering")).shape(line, taper(line, 34, 5, 9));
		var from = tops[2] + 2, count = Math.max(1, Math.round((axonEnd - 4 - from) / 27)), pitch = (axonEnd - 4 - from) / count;
		var myelin = d3.range(count).map(function (i) {
			var y = from + pitch * (i + 0.5);
			return drawSheath(front, pitch - 4, 17, x + 3 * Math.sin((y - somaAt) / 34), y,
				90 - Math.atan(3 / 34 * Math.cos((y - somaAt) / 34)) * 180 / Math.PI);
		});
		var soma = drawSoma(front, x, somaAt, 0.66, 90);
		var ends = grow("programming", [line[line.length - 1][0], axonEnd - 5], 39, [[8, 66], [23, 84], [39, 73], [55, 85], [71, 66]].map(function (p) {
			return [p[0], p[1] + tops[3]];
		}), [6, 2.4, 1], null, 5.5);

		stages.push(function (next) {
			tips.forEach(function (tip) {
				flash(tip.bulb);
				signal(lights, function () { return trunk.concat(tip.points).reverse(); }, 420);
			});
			window.setTimeout(next, 420);
		}, function (next) {
			soma.charge(1, 110);
			window.setTimeout(function () { soma.charge(0, 800); }, 260);
			window.setTimeout(next, 170);
		}, function (next) {
			var ms = Math.max(420, Math.min(900, count * 75));
			signal(lights, function () { return line; }, ms);
			myelin.forEach(function (sheath, i) {
				window.setTimeout(function () { flash(sheath, 170); }, ms * (0.35 + 0.6 * i / count));
			});
			window.setTimeout(next, ms * 0.95);
		}, function (next) {
			ends.forEach(function (tip) {
				signal(lights, function () { return tip.points; }, 340, function () {
					flash(tip.bulb, 420);
					release(lights, tip.x, tip.y, true);
				});
			});
			window.setTimeout(next, 900);
		});
		return stages;
	}

	function drawRows(host, cell) {
		var svg = host.append("svg").attr("class", "nerve-cell").attr("aria-hidden", "true");
		var rows = [], drawn = null;

		function redraw() {
			var box = host.node().getBoundingClientRect(), top = box.top, size = box.width + " " + box.height;
			if (size === drawn) { return; }
			drawn = size;
			cell.firing = false;
			cell.turn = (cell.turn || 0) + 1;
			cell.stages = drawTall(svg, rows.map(function (row) {
				return row.node().getBoundingClientRect().top - top;
			}), box.height);
		}

		PARTS.forEach(function (part, i) {
			var skills = cell.groups[part.key], first = cell.highlights[part.key] || skills.slice(0, 3);
			var open = false;
			var row = host.append("button").attr("type", "button")
				.attr("class", "nerve-row is-" + part.key).attr("aria-expanded", "false");
			row.append("strong").text(part.name);
			var list = row.append("span"), more = row.append("span").attr("class", "nerve-more");
			function write() {
				list.text(open ? sentence(skills) : first.map(brief).join(", "));
				more.text(open ? "Show fewer" : (skills.length - first.length) + " more");
				row.attr("aria-expanded", String(open));
			}
			row.on("click", function () {
				open = !open;
				write();
				redraw();
				if (open) { run(cell, i); }
			});
			write();
			rows.push(row);
		});
		redraw();
		return redraw;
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

		var host = section.append("div").attr("class", "nerve");
		if (groups.general) {
			var support = section.append("p").attr("class", "nerve-support");
			support.append("strong").text("Support cells");
			var list = support.append("span");
			sentence(groups.general.map(function (skill) { return "\n" + skill + "\n"; }))
				.split("\n").forEach(function (text, i) {
					if (i % 2 && COFFEE.test(text)) { brew(list, text); }
					else { list.node().appendChild(document.createTextNode(i ? text : " ")); }
				});
		}

		/* on paper: every group in full */
		var paper = section.append("dl").attr("class", "nerve-paper");
		PARTS.concat(groups.general ? [{ key: "general", name: "General" }] : []).forEach(function (part) {
			paper.append("dt").text(part.name);
			paper.append("dd").text(sentence(groups[part.key]));
		});

		function brew(line, text) {
			var coffee = line.append("span").attr("class", "nerve-coffee").text(text), cooling = null;
			var cup = coffee.append("svg").attr("class", "nerve-cup").attr("aria-hidden", "true")
				.attr("width", 20).attr("height", 21).attr("viewBox", "0 0 20 21");
			cup.append("path").attr("d", "M3 11h11v4a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM14 12h1.500a2 2 0 0 1 0 4H14");
			[5.5, 8.5, 11.5].forEach(function (x) {
				cup.append("path").attr("class", "nerve-steam").attr("d", "M" + x + " 9c-2-2 2-3 0-5s1-2 0-3");
			});
			coffee.on("pointerenter", function () {
				if (cooling) { return; }
				coffee.classed("is-hot", true);
				caffeinate(cell);
				cooling = window.setTimeout(function () { cooling = null; coffee.classed("is-hot", false); }, 2800);
			});
		}

		var wide = null, cell = null, show = null, redraw = null, selected = "datascience";

		function choose(key) {
			selected = key;
			show(key);
		}

		function draw() {
			wide = host.node().getBoundingClientRect().width >= WIDE;
			host.html("").classed("is-wide", wide);
			cell = { groups: groups, highlights: json._highlights || {}, firing: false, stages: [],
			         dendrites: dendrites, axon: axon,
			         terminals: without(groups.programming, body, axon, dendrites) };
			show = redraw = null;
			if (!wide) {
				redraw = drawRows(host, cell);
				return;
			}
			var names = host.selectAll("button").data(PARTS).enter().append("button")
				.attr("type", "button")
				.attr("class", function (d) { return "nerve-name is-" + d.key; })
				.style("left", function (d) { return d.at + "px"; })
				.text(function (d) { return d.name; })
				.on("click", function (d, i) { choose(d.key); run(cell, i); });
			drawWide(host, cell, choose);
			var panel = host.append("div").attr("class", "nerve-panel").attr("aria-live", "polite");
			var title = panel.append("strong"), list = panel.append("p");
			show = function (key) {
				names.attr("aria-pressed", function (d) { return String(d.key === key); });
				title.style("color", "var(--" + key + ")")
					.text(PARTS.filter(function (p) { return p.key === key; })[0].name);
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

		// rows also change height as their text wraps or a font arrives
		function refit() {
			var width = host.node().getBoundingClientRect().width;
			if (!width) { return; }                    // hidden while printing
			if ((width >= WIDE) !== wide) { draw(); } else if (redraw) { redraw(); }
		}
		if ("ResizeObserver" in window) { new ResizeObserver(refit).observe(host.node()); }
		else { window.addEventListener("resize", refit); }
	}

	d3.json("./static/data/skills.json", function (error, json) {
		var section = d3.select("#listofskills");
		if (error || section.empty()) { return console.warn(error); }
		new Skills(section, json);
	});
})();
