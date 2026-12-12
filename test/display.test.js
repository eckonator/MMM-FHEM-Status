"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const display = require("../lib/display");

const NOW = new Date(2026, 11, 12, 20, 5, 0).getTime();

test("normalizeDevice applies type defaults and keeps overrides", () => {
	const t = display.normalizeDevice({ name: "Bad_Wandthermostat", type: "temperature", label: "Bad" });
	assert.equal(t.reading, "temperature");
	assert.equal(t.icon, "wi wi-thermometer");
	assert.equal(t.suffix, "&deg; C");
	assert.equal(t.maxAge, 10800);

	const c = display.normalizeDevice({ name: "Kueche_Fensterkontakt", type: "contact" });
	assert.equal(c.reading, "state");
	assert.equal(c.maxAge, 0);

	const o = display.normalizeDevice({ name: "X", type: "temperature", maxAge: 0, icon: null, reading: "measured-temp" });
	assert.equal(o.maxAge, 0);
	assert.equal(o.icon, null);
	assert.equal(o.reading, "measured-temp");

	assert.equal(display.normalizeDevice({ name: "Y", type: "nonsense" }).type, "value");
});

test("labelFor: label, then alias, then name", () => {
	assert.equal(display.labelFor({ name: "A_b", label: "Terrassentür" }, { alias: "x" }), "Terrassentür");
	assert.equal(display.labelFor({ name: "A_b" }, { alias: "Alias" }), "Alias");
	assert.equal(display.labelFor({ name: "Elies_Zimmer_Fensterkontakt" }, { alias: null }), "Elies Zimmer Fensterkontakt");
	assert.equal(display.labelFor({ name: "A_b" }, undefined), "A b");
});

test("contactState", () => {
	assert.equal(display.contactState("opened"), "open");
	assert.equal(display.contactState("open"), "open");
	assert.equal(display.contactState("opened (rf error)"), "open");
	assert.equal(display.contactState("tilted"), "open");
	assert.equal(display.contactState("closed"), "closed");
	assert.equal(display.contactState("closed (rf error)"), "closed");
	assert.equal(display.contactState("waiting for data"), "unknown");
	assert.equal(display.contactState(undefined), "unknown");
	assert.equal(display.contactState("openedness"), "unknown");
});

test("isOutdated", () => {
	assert.equal(display.isOutdated("2026-12-12 20:02:52", 10800, NOW), false);
	assert.equal(display.isOutdated("2023-12-26 23:23:57", 10800, NOW), true);
	assert.equal(display.isOutdated("2023-12-26 23:23:57", 0, NOW), false);
	assert.equal(display.isOutdated("garbage", 10800, NOW), false);
});

test("buildRow: temperature, outdated temperature, contact, missing device", () => {
	const temp = display.normalizeDevice({ name: "W", type: "temperature", label: "Wohnzimmer" });
	const row = display.buildRow(temp, { alias: null, readings: { temperature: { value: "21.5", time: "2026-12-12 20:02:52" } } }, NOW);
	assert.equal(row.label, "Wohnzimmer");
	assert.equal(row.value, "21.5");
	assert.equal(row.outdated, false);
	assert.equal(row.missing, false);

	const old = display.buildRow(temp, { alias: null, readings: { temperature: { value: "21.2", time: "2023-12-26 23:23:57" } } }, NOW);
	assert.equal(old.outdated, true);

	const contact = display.normalizeDevice({ name: "K", type: "contact", label: "Küchenfenster" });
	assert.equal(display.buildRow(contact, { alias: null, readings: { state: { value: "opened", time: null } } }, NOW).contact, "open");

	const missing = display.buildRow(contact, undefined, NOW);
	assert.equal(missing.missing, true);
	assert.equal(missing.contact, "unknown");
	assert.equal(missing.label, "Küchenfenster");
});
