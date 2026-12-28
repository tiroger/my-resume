// Fraction of the container reserved for the hanging label text on the left.
// This must be used by BOTH first paint and resize(); they used to disagree
// (0.67 vs 0.25), so the timeline visibly jumped on the first window resize.
var MARGIN_RATIO = 0.67;

// ms between each bar in the load animation
var BAR_STAGGER = 110;

function containerWidth() {
	return parseInt(d3.select("#timeline").style("width"));
}

function trackWidth() {
	return containerWidth() * (1 - MARGIN_RATIO);
}

var margin = containerWidth() * MARGIN_RATIO;
var width = trackWidth();
var dataset, x, bar;

// Dates MUST be parsed as local, never with new Date("YYYY-MM-DD").
// That form is parsed as UTC midnight, so anywhere west of Greenwich it lands on
// the previous day -- and d3.time.format renders in local time. Four of seven
// entries were showing the wrong month because of this ("2021-01-01" printed as
// December 2020), and the year-band highlight was off by one for the same reason.
function parseDate(value) {
	if (!value) { return new Date(); }              // "" means ongoing -> today
	var p = String(value).split("-");
	return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1);
}

function parseYear(year) {
	return new Date(year, 0, 1);
}

// true calendar overlap between two entries
function overlaps(a, b) {
	return parseDate(a.enddate) >= parseDate(b.startdate) &&
	       parseDate(a.startdate) <= parseDate(b.enddate);
}

function getWidth(t) {
    return x(parseDate(t.enddate)) - x(parseDate(t.startdate))
}

function getMargin(t) {
    return x(parseDate(t.startdate))
}

function getStyle(t) {
    return "width: " + getWidth(t) + "px; margin-left: " + getMargin(t) + "px;"
}

function getDate(t) {

 	if (parseInt(d3.select("#timeline").style("width")) >= 1000) {
 		var format_month = d3.time.format("%B")
	 	var format_year = d3.time.format("%Y")
 	} else {
		var format_month = d3.time.format("%b")
	 	var format_year = d3.time.format("'%y")

 	}

	var startmonth = format_month(parseDate(t.startdate))
 	var endmonth = format_month(parseDate(t.enddate))
	var startyear = format_year(parseDate(t.startdate))
 	var endyear = format_year(parseDate(t.enddate))


 	if (t.enddate == "") {
 		endmonth = "Present"
 		endyear = ""
 	}

 	if (startmonth == endmonth && startyear == endyear)  {
		return startmonth + " " + startyear + "&nbsp;"
	} else if ( startyear ==  endyear ) {
		return startmonth + " - " + endmonth + " " + startyear + "&nbsp;"
	} else {
		return startmonth + " " + startyear + " - " + endmonth + " " + endyear + "&nbsp;"
	}


}

function getTitle(t) {

	if (parseInt(d3.select("#timeline").style("width")) >= 1000 || t.shorttitle == null) {
		return t.title
	}
 	return t.shorttitle
}

function scrollTween(offset) {
  return function() {
    var i = d3.interpolateNumber(window.pageYOffset || document.documentElement.scrollTop, offset);
    return function(t) { scrollTo(0, i(t)); };
  };
}


// Honour the OS "reduce motion" setting: every duration below goes through this.
var REDUCED_MOTION = window.matchMedia &&
                     window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function dur(ms) {
	return REDUCED_MOTION ? 0 : ms;
}

// Clicking a bar scrolls to the matching CV entry. The old inline version was
// copy-pasted into three handlers and derived the offset from
// document.body.getClientRects()[0], which depends on body margins; page offset
// is what we actually want. It also landed you somewhere with no confirmation,
// so the entry now flashes briefly when you arrive.
function scrollToEntry(d) {
	var target = d3.select("h3#target_" + dataset.indexOf(d));
	if (target.empty()) { return; }

	var node = target.node();
	var top = node.getBoundingClientRect().top + (window.pageYOffset || 0) - 20;

	d3.transition()
		.duration(dur(500))
		.tween("scroll", scrollTween(top))
		.each("end", function() { flashEntry(node.parentNode); });
}

// Done with a class rather than a d3 colour transition: d3 v3 may parse an
// rgba() string as a colour and interpolate only the rgb channels, dropping the
// alpha -- which would leave the highlight on instead of fading it out. CSS
// owns the fade; .is-flash sets the colour with transition:none, and removing
// it on the next frame lets the stylesheet ease back to transparent.
function flashEntry(entry) {
	if (!entry || REDUCED_MOTION || !entry.classList) { return; }
	entry.classList.add("is-flash");
	window.requestAnimationFrame(function() {
		window.requestAnimationFrame(function() {
			entry.classList.remove("is-flash");
		});
	});
}

function resize() {
    // Phones fire resize when the address bar hides or shows during a scroll.
    // Only the height changes then, so there is nothing to redraw.
    if (trackWidth() === width) { return; }

    margin = containerWidth() * MARGIN_RATIO
    width = trackWidth()

    x.range([0, width])

    bar.selectAll("div")
    	.transition()
		.ease("bounce")
		.duration(dur(500))
		.delay(function(d,i) { return dur(i*100) })
		.style("width", function(t) { return getWidth(t) + "px"} )
		.style("margin-left", function(t) { return getMargin(t) + "px"} )

    d3.selectAll("#timeline div.tick")
        .style("margin-left", function(y) { return x(parseYear(y)) + "px"; })

    d3.select("#present").style("margin-left", x(new Date())  + "px" )
}

function key_func(d) {
	return (d.title + d.startdate);
}

function draw() {

	// The domain must span to the latest END date (or today for an ongoing role).
	// Building it from start dates alone put "today" outside the scale, so the
	// #present marker and the ongoing bar were extrapolated past the track and
	// drifted further every year.
	var minDate = d3.min(dataset, function(t) { return parseDate(t.startdate) });
	var maxDate = d3.max(dataset, function(t) { return parseDate(t.enddate) });
	if (maxDate < new Date()) { maxDate = new Date(); }

	x = d3.time.scale()
		.range([0, width])
		.domain([minDate, maxDate]);

	var minyear = d3.min(dataset, function(d) { return parseDate(d.startdate).getFullYear() })
	var maxyear = d3.max(dataset, function(d) { return parseDate(d.enddate).getFullYear() })
	var years = d3.range(minyear, maxyear + 1)

	// Faint gridline every 5 years so a bar's position means something without
	// having to hover it.
	d3.select("#timeline")
		.selectAll("div.tick")
		.data(years.filter(function(y) { return y % 5 === 0; }))
		.enter()
		.append("div")
		.attr("class", "tick")
		.style("margin-left", function(y) { return x(parseYear(y)) + "px"; })
		.append("span")
		.text(function(y) { return y; })

	var present = d3.select("#timeline")
		.append("div")
		.attr("id","present")
		.html("&nbsp;")

	present
		.transition()
		.duration(dur(2000))
		.style("margin-left", x(new Date())  + "px")



	var g = d3.select("#timeline")
		.selectAll("div.foo")
		.data(dataset, key_func)

	bar = g
		.enter()
		.append("div")
		.attr("class", "foo")

	bar.append("div")

		.on("click", scrollToEntry)


		.on("mouseout", function(d) {
			d3.select("#timeline")
				.selectAll("div.foo")
				.data(dataset, key_func)
				.transition()
				.duration(dur(500))
				.style("opacity",1)

			d3.select("#timeline .year")
				.transition()
				.duration(dur(500))
				.style("width", 0)
				.style("margin-left", 0)
				.style("opacity",0)
		})

		.on("mouseover", function(d) {

			var startyear = parseDate(d.startdate).getFullYear();
			var endyear = parseDate(d.enddate).getFullYear();

			var filteredyears = years.filter(function(y) {
				return (y <= endyear) && (y >= startyear);
			});

			d3.select("#timeline")
				.selectAll("div.year")
				.remove()

			var yeardiv2 = d3.select("#timeline")
				.append("div")
				.attr("class","year")

			if (filteredyears.length) {
				var bandLeft = x(parseYear(filteredyears[0]));
				var bandWidth = x(parseYear(filteredyears[filteredyears.length-1] + 1)) - bandLeft;

				// start collapsed at the hovered bar and widen out to the span,
				// rather than snapping in at full width
				yeardiv2
					.style("margin-left", getMargin(d) + "px")
					.style("width", "0px")
					.style("background-color", "#eee")
					.html("&nbsp;")
					.transition()
					.duration(dur(380))
					.ease("cubic-out")
					.style("margin-left", bandLeft + "px")
					.style("width", bandWidth + "px")
			}

			// Highlight everything that genuinely ran at the same time as the
			// hovered entry. This used to test whether an entry's START year fell
			// inside the hovered band, which dimmed concurrent roles that had
			// begun earlier -- hovering the 2019 certificate dimmed the
			// Principal Investigator role it was taken during.
			d3.select("#timeline")
				.selectAll("div.foo")
				.data(dataset.filter(function(o) { return overlaps(o, d); }), key_func)
				.transition()
				.duration(dur(500))
				.style("opacity", 1)

			d3.select("#timeline")
				.selectAll("div.foo")
				.data(dataset.filter(function(o) { return !overlaps(o, d); }), key_func)
				.transition()
				.duration(dur(500))
				.style("opacity", .2)

		})

		.attr("class", function(t) { return "bar " + t.type })
		// Final position straight away, zero width, then grow. The bars used to
		// animate margin-left from 0 as well, so they slid in from the left edge
		// while growing; and the stagger was 1000*Math.random(), which fired them
		// in a random order. dataset is sorted by startdate, so staggering on the
		// index reveals the career left to right as it actually happened.
		.style("margin-left", function(t) { return getMargin(t) + "px" })
		.style("min-width", "0px")
		.style("width", "0px")
		.transition()
		.ease("cubic-out")
		.duration(dur(650))
		.delay(function(d, i) { return dur(BAR_STAGGER * i) })
		.style("width", function(t) { return getWidth(t) + "px" })
		.each("end", function() { d3.select(this).style("min-width", null); })


	bar.append("b").html(function(t) { return(getDate(t)) } )

		.style("opacity", 0)
		.each(function(d, i) {
			d3.select(this).transition().delay(dur(BAR_STAGGER * i + 180))
				.duration(dur(400)).style("opacity", 1);
		})

		.on("click", scrollToEntry);

	bar.append("span").html(function(t) {  return(getTitle(t)) })

		.style("opacity", 0)
		.each(function(d, i) {
			d3.select(this).transition().delay(dur(BAR_STAGGER * i + 260))
				.duration(dur(400)).style("opacity", 1);
		})

		.on("click", scrollToEntry);

	bar.style("padding-left",function(t) { return getMargin(t) + "px";} )
		.style("text-indent", function(t) { return "-" + getMargin(t) + "px"} )

	// Render one CV section. Experience, Education and Continuing Education
	// differ only in their container and which `type` they select, so they
	// share one implementation.
	//
	// NOTE: there used to be a fourth block filtering `d.type == "job"`. No entry
	// in timeline.json uses that type, so it rendered nothing -- and the real
	// #experience pass below only worked because that empty selection had
	// appended no divs for it to collide with.

	// role/organization are explicit fields; fall back to splitting the older
	// "Role | Organization" title so the renderer still works on legacy data.
	function splitTitle(t) {
		if (t.role || t.organization) {
			return { role: t.role || "", org: t.organization || "" };
		}
		var parts = (t.title || "").split("|");
		return { role: parts[0].trim(), org: parts.slice(1).join("|").trim() };
	}

	// getDate() pads with &nbsp; for the timeline bars; not wanted as text here
	function entryDate(t) {
		return getDate(t).replace(/&nbsp;/g, " ").trim();
	}

	function renderSection(selector, type) {
		var entries = dataset
			.filter(function(d) { return d.type == type })
			.sort(function(a, b) { return d3.descending(a.startdate, b.startdate) });

		var section = d3.select(selector)
			.selectAll("div.cv-entry")
			.data(entries)
			.enter()
			.append("div")
			.attr("class", "cv-entry");

		// marker sits on the vertical rail drawn by .cv-entry's left border
		section.append("span")
			.attr("class", "cv-marker")
			.attr("aria-hidden", "true")
			.append("span")
			.attr("class", function(d) { return "glyphicon glyphicon-" + d.glyph });

		section.append("p")
			.attr("class", "cv-dates")
			.text(function(t) { return entryDate(t) });

		// keeps the h3#target_N hook the timeline bars scroll to
		section.append("h3")
			.attr("class", "cv-role")
			.attr("id", function(d) { return "target_" + dataset.indexOf(d) })
			.text(function(t) { return splitTitle(t).role });

		section.append("p")
			.attr("class", "cv-org")
			.text(function(t) { return splitTitle(t).org });

		section.append("div")
			.attr("class", "description")
			.html(function(t) { return t.description });
	}

	renderSection("#experience", "experience");
	renderSection("#education", "education");
	renderSection("#other", "other");
}


d3.json("./static/data/timeline.json", function(error, json) {
	if (error) return console.warn(error);
	json.sort(function(a,b) { return( d3.ascending(a.startdate,b.startdate) ) })

	dataset = json
	draw();
	d3.select(window).on("resize", resize)

});
