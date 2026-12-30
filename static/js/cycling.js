/*
 *  Cycling widget
 *
 *  A wheel rolls over mountains made of riding: across is miles, up is feet
 *  climbed. This year has a mountain per month, with last year as a faint line;
 *  "All years" has a mountain per year. The wheel's spokes are the days ridden.
 *  The rider by the heading pedals along; hovering or tapping there rides again.
 *
 *  Data is static/data/cycling.json, written by fetch_cycling.py. If the file is
 *  missing the section stays empty, heading included.
 */

(function () {
	"use strict";

	var OUT = 1, IN = 2, FEET = 4;                 // columns of a day row; 0 is the day
	var EARTH_MI = 24901;                          // circumference at the equator
	var ROLL_MS = 2600;
	var STEP = 2;                                  // px between terrain samples
	var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
	              "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
	// first day of each month in a leap year, matching day_index() in fetch_cycling.py
	var MONTH_START = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];

	var format = d3.format(",.0f");

	function monthOf(day) { return d3.bisectRight(MONTH_START, day) - 1; }
	function miles(rows) { return d3.sum(rows, function (r) { return r[OUT] + r[IN]; }); }
	function feet(rows) { return d3.sum(rows, function (r) { return r[FEET]; }); }

	function reducedMotion() {
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	}

	/* ---- terrain ---- */

	// Lay mountains end to end: [{label, rows}] -> [{label, start, end, feet}]
	function lay(groups) {
		var at = 0;
		return groups.map(function (g) {
			var start = at;
			at += miles(g.rows);
			return { label: g.label, start: start, end: at, feet: feet(g.rows) };
		});
	}

	function byMonth(rows) {
		return lay(MONTHS.map(function (label, m) {
			return { label: label, rows: rows.filter(function (r) { return monthOf(r[0]) === m; }) };
		}));
	}

	// Height in px at every STEP px across the widget
	function heights(mountains, x, y, width) {
		var h = d3.range(0, width + STEP, STEP).map(function () { return 0; });
		mountains.forEach(function (m) {
			var x0 = x(m.start), x1 = Math.max(x(m.end), x0 + 3);
			if (!m.feet) { return; }
			for (var i = Math.ceil(x0 / STEP); i * STEP <= x1 && i < h.length; i++) {
				h[i] = Math.max(h[i], y(m.feet) * Math.pow(Math.sin(Math.PI * (i * STEP - x0) / (x1 - x0)), 1.5));
			}
		});
		return h;
	}

	function ridge(h, from, to, base) {
		var points = [];
		for (var i = Math.ceil(from / STEP); i * STEP <= to && i < h.length; i++) {
			points.push(i * STEP + " " + (base - h[i]).toFixed(1));
		}
		return points.length ? "M" + points.join("L") : "";
	}

	// Centre of a wheel of radius r resting on the terrain at x
	function restOn(h, x, r, base) {
		var top = Infinity;
		for (var i = Math.max(0, Math.ceil((x - r) / STEP)); i * STEP <= x + r && i < h.length; i++) {
			var dx = i * STEP - x;
			top = Math.min(top, base - h[i] - Math.sqrt(r * r - dx * dx));
		}
		return top;
	}

	/* ---- wheel ---- */

	// Spokes run clockwise from January at the top. Lengths are for a rim of 1.
	function spokes(years, r, all) {
		var paths = { out: "", "in": "" };
		var ring = 0.79 / years.length;
		years.forEach(function (rows, i) {
			rows.forEach(function (row) {
				var angle = row[0] / 366 * 2 * Math.PI, sin = Math.sin(angle), cos = Math.cos(angle);
				var from = all ? 0.19 + i * ring : 0.22;
				[["out", row[OUT]], ["in", row[IN]]].forEach(function (part) {
					if (!part[1]) { return; }
					var length = all ? Math.min(ring, ring * (0.3 + part[1] / 75))
					                 : Math.min(0.7, 0.14 + part[1] * 0.0103);
					var to = Math.min(0.93, from + length);
					paths[part[0]] += "M" + (sin * from * r).toFixed(1) + " " + (-cos * from * r).toFixed(1) +
					                  "L" + (sin * to * r).toFixed(1) + " " + (-cos * to * r).toFixed(1);
					from = to;
				});
			});
		});
		return paths;
	}

	/* ---- rider ---- */

	// A small bike and rider, standing in for the last word of the heading. Returns a function that poses
	// them for a wheel turned by so many degrees on a slope of so many degrees.
	function drawRider(heading) {
		var LEG = 8.2, CRANK = 3, hip = [16.5, 13], axle = [19.5, 25.5];
		var bike = heading.append("svg").attr("class", "cycling-rider").attr("role", "img").attr("aria-label", "bike")
			.attr("width", 44).attr("height", 34).attr("viewBox", "0 0 44 34").append("g");

		function line(kind, d) { return bike.append("path").attr("class", "is-" + kind).attr("d", d); }
		var far = line("far", "");
		var wheels = [9, 34].map(function (x) {
			var place = bike.append("g").attr("transform", "translate(" + x + " 25)");
			place.append("circle").attr("r", 7.5);
			return place.append("path").attr("class", "is-spokes").attr("d", "M0-7V7M-6.1-3.5 6.1 3.5M-6.1 3.5 6.1-3.5");
		});
		line("frame", "M9 25 17 16 19.500 25.500zM17 16H30L19.500 25.500M34 25 30 13.500h2.500M16.200 14.500 17 16M14 14.500h4.500");
		var near = line("body", "");
		line("body", "M16.500 13 24.500 6.500 26 11.500 31 13");
		bike.append("circle").attr("class", "is-head").attr("cx", 28.3).attr("cy", 3.8).attr("r", 2.7);

		// hip to knee to pedal, the knee always in front
		function leg(angle) {
			var foot = [axle[0] + CRANK * Math.cos(angle), axle[1] + CRANK * Math.sin(angle)];
			var dx = foot[0] - hip[0], dy = foot[1] - hip[1], reach = Math.sqrt(dx * dx + dy * dy);
			var bend = Math.sqrt(Math.max(0, LEG * LEG - reach * reach / 4)) / reach;
			return "M" + hip + "L" + (hip[0] + dx / 2 + dy * bend).toFixed(2) + " " +
				(hip[1] + dy / 2 - dx * bend).toFixed(2) + "L" + foot[0].toFixed(2) + " " + foot[1].toFixed(2);
		}

		return function (turn, slope) {
			var angle = turn / 2 * Math.PI / 180 + 0.4;    // two turns of the wheel to one of the pedals
			near.attr("d", leg(angle));
			far.attr("d", leg(angle + Math.PI));
			wheels.forEach(function (wheel) { wheel.attr("transform", "rotate(" + turn.toFixed(1) + ")"); });
			bike.attr("transform", "rotate(" + (-slope).toFixed(1) + " 21 32)");
		};
	}

	/* ---- widget ---- */

	function Widget(host, data) {
		var today = data.generated.split("-");
		var todayIndex = MONTH_START[today[1] - 1] + (+today[2]) - 1;
		var thisYear = +today[0], lastYear = thisYear - 1;

		function rowsOf(year) { return data.years[year] || []; }

		var firstYear = d3.min(Object.keys(data.years), Number);
		var years = d3.range(firstYear, thisYear + 1);
		var current = rowsOf(thisYear), previous = rowsOf(lastYear);
		var previousByNow = previous.filter(function (r) { return r[0] <= todayIndex; });
		var everything = d3.merge(years.map(rowsOf));

		var showAll = false, frame = null, scene = null;

		var heading = host.append("h3").attr("class", "cycling-heading").append("span").text("On the");
		var pose = drawRider(heading);
		heading.on("pointerenter", function () { if (!frame) { roll(); } });
		var head = host.append("div").attr("class", "cycling-head");
		var totals = head.append("p").attr("class", "cycling-totals");
		var toggle = head.append("div")
			.attr("class", "cycling-toggle").attr("role", "group").attr("aria-label", "Period");
		var buttons = toggle.selectAll("button")
			.data([{ label: String(thisYear), all: false }, { label: "All years", all: true }])
			.enter().append("button")
			.attr("type", "button")
			.text(function (d) { return d.label; })
			.on("click", function (d) {
				if (d.all === showAll) { return; }
				showAll = d.all;
				draw();
				roll();
			});
		var svg = host.append("svg").attr("class", "cycling-road").attr("role", "img");
		var legend = host.append("p").attr("class", "cycling-legend");

		function figure(value, unit) {
			var item = totals.append("span").attr("class", "cycling-figure");
			item.append("strong").text(format(value));
			item.append("span").text(" " + unit);
		}

		function key(kind, label) {
			var item = legend.append("span");
			item.append("i").attr("class", "cycling-key is-" + kind);
			item.append("span").text(label);
		}

		function draw() {
			var width = Math.floor(host.node().getBoundingClientRect().width);
			var small = width < 600;
			var r = small ? 28 : 38, peak = small ? 62 : 84;
			var base = peak + 2 * r + 6, pad = r + 4;

			var rows = showAll ? everything : current;
			var total = miles(rows);
			var mountains = showAll
				? lay(years.map(function (y) { return { label: String(y), rows: rowsOf(y) }; }))
				: byMonth(current);
			var before = showAll ? [] : byMonth(previous);
			var longest = showAll ? total : Math.max(total, miles(previous));

			var x = d3.scale.linear().domain([0, longest || 1]).range([pad, width - pad]);
			var y = d3.scale.linear().range([0, peak])
				.domain([0, d3.max(mountains.concat(before), function (m) { return m.feet; }) || 1]);

			var land = heights(mountains, x, y, width), end = x(total);

			/* words */
			totals.html("");
			figure(total, "miles");
			figure(feet(rows), "feet climbed");
			buttons
				.attr("aria-pressed", function (d) { return String(d.all === showAll); });
			legend.html("");
			key("out", "Outdoor");
			key("in", "Indoor");
			if (!showAll && previous.length) {
				key("before", lastYear + " on this date: " + format(miles(previousByNow)) + " mi, " +
				              format(feet(previousByNow)) + " ft");
			}

			/* picture */
			svg.html("")
				.attr("width", width).attr("height", base + 32)
				.attr("viewBox", "0 0 " + width + " " + (base + 32))
				.attr("aria-label", format(total) + " miles and " + format(feet(rows)) + " feet climbed " +
					(showAll ? "since " + firstYear + ", drawn as one mountain for each year."
					         : "in " + thisYear + ", drawn as one mountain for each month."));

			var clip = svg.append("clipPath").attr("id", "cycling-ridden")
				.append("rect").attr("y", 0).attr("height", base + 4);

			svg.append("path").attr("class", "cycling-ahead").attr("d", "M2 " + base + "H" + (width - 2));
			var line = ridge(land, 0, end, base);
			var ridden = svg.append("g").attr("clip-path", "url(#cycling-ridden)");
			ridden.append("path").attr("class", "cycling-land")
				.attr("d", line + "L" + end.toFixed(1) + " " + base + "L0 " + base + "Z");
			ridden.append("path").attr("class", "cycling-ridge").attr("d", line);
			if (before.length) {
				var stop = x(miles(previous));
				svg.append("path").attr("class", "cycling-before")
					.attr("d", ridge(heights(before, x, y, width), pad, stop, base));
			}

			/* along the road: where last year ended, or the years themselves */
			var marks = showAll
				? mountains.map(function (m) { return { x: x(m.end) }; })
				: previous.length ? [{ x: x(miles(previous)), label: lastYear + " total" }] : [];
			svg.append("path").attr("class", "cycling-ticks").attr("d", marks.map(function (m) {
				return "M" + m.x.toFixed(1) + " " + (base + 5) + "v7";
			}).join(""));

			var names = showAll
				? mountains.filter(function (m) { return x(m.end) - x(m.start) > (small ? 22 : 34); })
					.map(function (m) {
						return { x: (x(m.start) + x(m.end)) / 2, label: small ? "\u2019" + m.label.slice(2) : m.label };
					})
				: marks;
			svg.selectAll("text.cycling-year").data(names).enter().append("text")
				.attr("class", "cycling-year").attr("text-anchor", "middle")
				.attr("x", function (d) { return d.x; }).attr("y", base + 27)
				.text(function (d) { return d.label; });

			if (showAll && total > EARTH_MI) {
				var ex = x(EARTH_MI), at = Math.round(ex / STEP), clear = base - land[at] - 26;
				for (var i = Math.max(0, at - 76); i <= at + 6; i++) {
					clear = Math.min(clear, base - (land[i] || 0) - 12);
				}
				var earth = svg.append("g").attr("class", "cycling-earth");
				earth.append("path").attr("d", "M" + ex + " " + (clear + 5) + "V" + (base - land[at]));
				earth.append("circle").attr("cx", ex).attr("cy", base - land[at]).attr("r", 4.5);
				earth.append("text").attr("x", ex + 8).attr("y", clear).attr("text-anchor", "end")
					.text("Once around the Earth");
			}

			var peaks = showAll ? [] : mountains.map(function (m) {
				var mid = (x(m.start) + x(m.end)) / 2;
				return { x: mid, y: base - y(m.feet) - 8, label: m.label, fits: x(m.end) - x(m.start) > 24 };
			}).filter(function (m) { return m.fits && m.x < end - r - 14; });
			var months = svg.selectAll("text.cycling-month").data(peaks).enter().append("text")
				.attr("class", "cycling-month").attr("text-anchor", "middle")
				.attr("x", function (d) { return d.x; }).attr("y", function (d) { return d.y; })
				.text(function (d) { return d.label; });

			// hover any mountain for its own numbers
			svg.selectAll("rect.cycling-hit").data(mountains.filter(function (m) { return m.end > m.start; }))
				.enter().append("rect")
				.attr("class", "cycling-hit").attr("y", 0).attr("height", base)
				.attr("x", function (d) { return x(d.start); })
				.attr("width", function (d) { return x(d.end) - x(d.start); })
				.append("title").text(function (d) {
					return d.label + ": " + format(d.end - d.start) + " miles, " + format(d.feet) + " feet climbed";
				});

			var wheel = svg.append("g").attr("class", "cycling-wheel" + (showAll ? " is-all" : ""));
			wheel.append("circle").attr("class", "cycling-rim").attr("r", r - 2);
			if (!showAll) {
				var ahead = spokes([previous.filter(function (d) { return d[0] > todayIndex; })], r, false);
				wheel.append("path").attr("class", "cycling-spoke is-before").attr("d", ahead.out + ahead["in"]);
			}
			var lit = spokes(showAll ? years.map(rowsOf) : [current], r, showAll);
			wheel.append("path").attr("class", "cycling-spoke is-out").attr("d", lit.out);
			wheel.append("path").attr("class", "cycling-spoke is-in").attr("d", lit["in"]);
			wheel.append("circle").attr("class", "cycling-hub").attr("r", 3.5);

			scene = { width: width, start: pad, end: end, land: land, r: r, base: base,
			          clip: clip, wheel: wheel, months: months };
			place(1);
		}

		// t runs from 0, the start of the road, to 1, today
		function place(t) {
			var s = scene, at = s.start + (s.end - s.start) * (1 - Math.pow(1 - t, 3));
			var turn = (at - s.end) / s.r * 180 / Math.PI;
			s.clip.attr("width", t === 1 ? s.width : at);
			s.wheel.attr("transform", "translate(" + at.toFixed(1) + " " +
				restOn(s.land, at, s.r, s.base - 1).toFixed(1) + ") rotate(" + turn.toFixed(1) + ")");
			var i = Math.round(at / STEP), rise = (s.land[i + 4] || 0) - (s.land[i - 4] || 0);
			var slope = Math.atan(rise / (8 * STEP)) * 180 / Math.PI;
			pose(turn, slope * 0.35 * Math.min(1, (1 - t) * 6));   // level again by the time it stops
			s.months.style("opacity", function (d) { return d.x < at - s.r - 12 ? 1 : 0; });
		}

		function halt() {
			window.cancelAnimationFrame(frame);
			frame = null;
		}

		function settle() {
			halt();
			place(1);
		}

		function roll() {
			halt();
			if (reducedMotion()) { place(1); return; }
			var began = null;
			place(0);
			frame = window.requestAnimationFrame(function tick(now) {
				if (began === null) { began = now; }
				var t = Math.min(1, (now - began) / ROLL_MS);
				place(t);
				frame = t < 1 ? window.requestAnimationFrame(tick) : null;
			});
		}

		draw();

		// wait at the start of the road until someone scrolls down to it
		if ("IntersectionObserver" in window && !reducedMotion()) {
			place(0);
			var seen = new IntersectionObserver(function (entries) {
				if (!entries[entries.length - 1].isIntersecting) { return; }
				seen.disconnect();
				roll();
			}, { threshold: 0.6 });
			seen.observe(svg.node());
			window.addEventListener("beforeprint", function () { seen.disconnect(); settle(); });
		}

		// phones also fire resize when the address bar hides, which changes only the height
		window.addEventListener("resize", function () {
			if (Math.floor(host.node().getBoundingClientRect().width) === scene.width) { return; }
			halt();
			draw();
		});
	}

	d3.json("./static/data/cycling.json", function (error, data) {
		var host = d3.select("#cycling");
		if (error || host.empty()) { return; }   // the widget is optional; stay silent
		new Widget(host, data);
	});
})();
