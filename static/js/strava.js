/*
 *  Strava totals
 *
 *  Replaces the profile widget Strava broke in January 2026. Data comes from
 *  /strava, which is generated at build time by fetch_strava.py -- so no
 *  credentials reach the browser and the page does not depend on Strava being
 *  up (or on Strava keeping its embed endpoints working).
 *
 *  Renders nothing at all if strava.json has not been generated yet.
 */

function renderStrava(data) {
	var host = d3.select("#strava-stats");
	if (host.empty() || !data || data.available === false) { return; }

	var ride = data.ride || {};
	var cards = [
		{ label: "Last 4 weeks", totals: ride.recent },
		{ label: "This year", totals: ride.ytd },
		{ label: "All time", totals: ride.all_time }
	].filter(function (c) { return c.totals && c.totals.distance_mi; });

	if (!cards.length) { return; }

	host.append("h3").attr("class", "strava-heading").text("On the bike");

	var grid = host.append("div").attr("class", "strava-grid");

	cards.forEach(function (card) {
		var cell = grid.append("div").attr("class", "strava-stat");
		cell.append("span").attr("class", "strava-stat-label").text(card.label);
		cell.append("span").attr("class", "strava-stat-value")
			.text(formatNumber(card.totals.distance_mi) + " mi");
		cell.append("span").attr("class", "strava-stat-sub")
			.text(formatNumber(card.totals.elevation_ft) + " ft climbed · " +
			      card.totals.count + " rides");
	});

	host.append("p").attr("class", "strava-note")
		.html('Totals as of ' + data.generated + ' &middot; ' +
		      '<a href="' + data.profile_url + '" target="_blank" rel="noopener noreferrer">Strava profile</a>');

	animateCounts(grid, cards);
}

function formatNumber(n) {
	return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/* Count the headline distances up on load -- the one place on the page where a
   number animating actually conveys something (accumulation). Skipped entirely
   when the visitor has asked for reduced motion. */
function animateCounts(grid, cards) {
	if (window.matchMedia &&
	    window.matchMedia("(prefers-reduced-motion: reduce)").matches) { return; }

	grid.selectAll(".strava-stat-value").each(function (_, i) {
		var target = cards[i].totals.distance_mi;
		d3.select(this)
			.datum(0)
			.transition()
			.duration(900)
			.delay(i * 90)
			.tween("count", function () {
				var interpolate = d3.interpolateNumber(0, target);
				var node = this;
				return function (t) {
					node.textContent = formatNumber(interpolate(t)) + " mi";
				};
			});
	});
}

d3.json("./static/data/strava.json", function(error, data) {
	if (error) { return; }   // widget is optional; stay silent
	renderStrava(data);
});
