/*
 *  The traditional resume
 *
 *  A plain two-page version for printing, opened by the link in the contact card
 *  or by adding #resume to the address. Printing the page always prints this.
 *
 *  Jobs and degrees come from static/data/timeline.json, where "paper" holds the
 *  shorter wording; papers from publications.json; the rest from resume.json.
 *  Sections are dealt onto Letter sheets, and a new sheet starts when one is full.
 */

(function () {
	"use strict";

	var HASH = "#resume", LETTER = 1056;             // px: 11in
	var FILE_NAME = "Roger Lefort Resume";           // what "save as PDF" suggests
	var month = d3.time.format("%b %Y"), year = d3.time.format("%Y");
	var body = document.body, link = document.getElementById("paper-link");
	var title = document.title, scrolled = 0, paper = null;

	function el(name, className, content) {
		var node = document.createElement(name);
		if (className) { node.className = className; }
		(content ? [].concat(content) : []).forEach(function (part) {
			node.appendChild(typeof part === "string" ? document.createTextNode(part) : part);
		});
		return node;
	}

	function anchor(href, text) {
		var a = el("a", "", text);
		a.href = href;
		return a;
	}

	function span(d, format) {
		var from = format(parseDate(d.startdate)), to = d.enddate ? format(parseDate(d.enddate)) : "Present";
		return from === to ? from : from + " \u2013 " + to;
	}

	// something in the margin, and what it belongs to
	function row(side, main) { return el("div", "paper-row", [el("div", "paper-side", side), el("div", "", main)]); }

	/* ---- what goes on it ---- */

	function blocks(timeline, resume, papers) {
		var byDate = timeline.slice().sort(function (a, b) { return d3.descending(a.startdate, b.startdate); });
		var email = document.querySelector("#contact-email a");
		var contact = (email ? [email.cloneNode(true)] : []).concat(resume.links.map(function (url) {
			return anchor("https://" + url, url);
		}));
		var head = el("header", "paper-head", [
			el("div", "", [el("h1", "", resume.name), el("p", "", resume.headline)]),
			el("address", "", contact)
		]);
		var list = [{ node: el("div", "", [head, el("p", "paper-summary", resume.summary)]) }];

		function add(section, rows) { list.push({ section: section, node: el("div", "", rows) }); }

		byDate.filter(function (d) { return d.type === "experience"; }).forEach(function (d) {
			add("Experience", row(span(d, month), [
				el("h3", "", [el("strong", "", d.role), " " + d.organization]),
				el("ul", "", d.paper.map(function (text) { return el("li", "", text); }))
			]));
		});
		add("Education", ["education", "other"].reduce(function (rows, type) {
			return rows.concat(byDate.filter(function (d) { return d.type === type; }).map(function (d) {
				return row(span(d, year), [el("strong", "", d.paper.degree), ", " + d.paper.school]);
			}));
		}, []));
		add("Skills", Object.keys(resume.skills).map(function (name) { return row(name, resume.skills[name]); }));
		add("Projects", resume.projects.map(function (p) {
			return row(el("strong", "", anchor(p.url, p.name)), p.text);
		}));
		add("Publications", resume.publications.map(function (p) {
			var found = papers.filter(function (q) { return q.id === p.id; })[0];
			var first = /^Lefort R/.test(found.authors) ? ", first author" : "";
			return row(found.year + first, [anchor(found.url, found.title.replace(/\.$/, "")), ". ", el("em", "", p.journal), "."]);
		}));
		return list;
	}

	/* ---- dealing it onto sheets ---- */

	function deal(list) {
		paper.classList.add("is-measuring");         // full width, even on a phone
		var old = paper.querySelectorAll(".paper-sheet"), sheets = [], sheet, section;
		function turn() {
			sheet = el("section", "paper-sheet");
			sheet.foot = sheet.appendChild(el("footer", ""));
			section = null;
			paper.appendChild(sheet);
			sheets.push(sheet);
		}
		function place(block) {
			var added = [];
			if (block.section && block.section !== section) { added.push(el("h2", "", block.section)); }
			added.push(block.node);
			added.forEach(function (node) { sheet.insertBefore(node, sheet.foot); });
			return added;
		}
		turn();
		list.forEach(function (block) {
			var added = place(block);
			if (sheet.offsetHeight > LETTER && sheet.children.length > added.length + 1) {
				added.forEach(function (node) { sheet.removeChild(node); });
				turn();
				place(block);
			}
			section = block.section;
		});
		sheets.forEach(function (s, i) {
			s.foot.appendChild(el("span", "", list.name));
			s.foot.appendChild(el("span", "", i + 1 + " of " + sheets.length));
		});
		Array.prototype.forEach.call(old, function (s) { paper.removeChild(s); });
		paper.classList.remove("is-measuring");
	}

	/* ---- opening and closing ---- */

	function show(event) {
		var open = location.hash === HASH;
		if (open === body.classList.contains("is-paper")) { return; }
		if (open) { scrolled = window.pageYOffset; }
		body.classList.toggle("is-paper", open);
		window.scrollTo(0, open ? 0 : scrolled);
		if (event) { (open ? paper : link).querySelector("a").focus({ preventScroll: true }); }
	}

	function build(timeline, resume, papers) {
		var back = anchor("./", "Interactive resume"), print = el("button", "", "Print or save as PDF");
		back.className = "paper-back";
		back.addEventListener("click", function (event) {
			event.preventDefault();
			history.pushState(null, "", location.pathname + location.search);
			show(event);
		});
		print.type = "button";
		print.addEventListener("click", function () { window.print(); });
		paper = el("main", "paper", el("nav", "paper-bar", [back, print]));
		body.appendChild(paper);

		var list = blocks(timeline, resume, papers);
		list.name = resume.name;
		deal(list);
		// the fallback font only loads once something is set in it
		if (document.fonts) { document.fonts.ready.then(function () { deal(list); }); }

		// no margin of the browser's own, so no address or date printed in it
		document.head.appendChild(el("style", "", "@page { margin: 0; }"));
		body.classList.add("has-paper");
		window.addEventListener("beforeprint", function () { document.title = FILE_NAME; });
		window.addEventListener("afterprint", function () { document.title = title; });
		window.addEventListener("hashchange", show);
		window.addEventListener("popstate", show);
		show();
	}

	var files = ["timeline", "resume", "publications"], loaded = {}, left = files.length;
	files.forEach(function (name) {
		d3.json("./static/data/" + name + ".json", function (error, json) {
			if (error) { return console.warn(error); }
			loaded[name] = json;
			left -= 1;
			if (!left) { build(loaded.timeline, loaded.resume, loaded.publications.publications); }
		});
	});
})();
