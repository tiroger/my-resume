/*
 *  Skills
 *
 *  Renders the tag cloud in #listofskills from /skills. Each group key in
 *  skills.json must match the id of its heading in index.html -- hovering a
 *  heading then highlights that group's tags, and hovering a tag highlights
 *  every tag sharing a group with it. Keys starting with "_" are metadata.
 */

var accentColor = "#69c";
var skills = [];

function colorSkills(aclass, acolor) {
	d3.selectAll(aclass)
		.transition()
		.duration(400)
		.style("background-color", acolor);
}

function resetSkills() {
	colorSkills(".label-skill", "black");
}

function containsObject(skill, list) {
	for (var i = 0; i < list.length; i++) {
		if (list[i].skill === skill) {
			return i;
		}
	}
	return -1;
}

/* Hovering a category heading highlights that category's tags. The group names
   come from the data, so adding a group to skills.json plus a matching id in
   the markup is all it takes -- there is no hard-coded list to fall out of sync
   (which is exactly how this feature silently broke before). */
function addHoverToCategories(categories, color) {
	categories.forEach(function (group) {
		var heading = d3.select("#" + group);
		if (heading.empty()) { return; }
		heading
			.style("cursor", "default")
			.on("mouseover", function () { colorSkills(".label-" + group, color); })
			.on("mouseout", function () { resetSkills(); });
	});
}

function getClassLabel(d) {
	return "label label-skill " + d.class.map(function (c) { return "label-" + c; }).join(" ");
}

function getClassLabelWd(d) {
	return d.class.map(function (c) { return ".label-" + c; }).join(",");
}

function addSkills(groups) {
	var skillset = d3.select("#listofskills").append("h4");

	skillset
		.selectAll("span")
		.data(skills)
		.enter()
		.append("span")
		.text(function (d) { return d.skill; })
		.attr("class", function (d) { return getClassLabel(d); })
		.on("mouseover", function (d) { colorSkills(getClassLabelWd(d), accentColor); })
		.on("mouseout", function () { resetSkills(); });

	addHoverToCategories(groups, accentColor);
}

d3.json("./static/data/skills.json", function(error, json) {
	if (error) { return console.warn(error); }

	var groups = Object.keys(json).filter(function (k) { return k.charAt(0) !== "_"; });
	var myarray = [];

	groups.forEach(function (key) {
		json[key].forEach(function (d) {
			var i = containsObject(d, myarray);
			if (i === -1) {
				myarray[myarray.length] = { "skill": d, "class": [key] };
			} else {
				myarray[i].class.push(key);
			}
		});
	});

	skills = myarray;
	skills.sort(function (a, b) {
		return d3.ascending(a.skill.toLowerCase(), b.skill.toLowerCase());
	});

	addSkills(groups);
});
