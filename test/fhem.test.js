"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fhem = require("../lib/fhem");

const SAMPLE = {
	Arg: "NAME=Wohnzimmer_Wandthermostat,Wohnzimmer_Tuerkontakt,",
	Results: [
		{
			Name: "Wohnzimmer_Tuerkontakt",
			Attributes: { alias: "Türkontakt im Wohnzimmer" },
			Readings: { state: { Value: "closed", Time: "2026-12-12 19:00:00" } }
		},
		{
			Name: "Wohnzimmer_Wandthermostat",
			Attributes: {},
			Readings: { temperature: { Value: "21.5", Time: "2026-12-12 20:02:52" }, state: { Value: "17.0", Time: "2026-12-12 20:00:00" } }
		}
	],
	totalResultsReturned: 2
};

test("buildBaseUrl: plain and with path", () => {
	assert.equal(fhem.buildBaseUrl({ host: "fhem", port: 8083 }), "http://fhem:8083");
	assert.equal(fhem.buildBaseUrl({ host: "fhem", port: 8088, path: "api/abc/" }), "http://fhem:8088/api/abc");
	assert.equal(fhem.buildBaseUrl({ host: "fhem", port: 443, https: true, path: "/x" }), "https://fhem:443/x");
	// old MMM-FHEM style "port: '8088/api/<key>'" keeps working
	assert.equal(fhem.buildBaseUrl({ host: "fhem", port: "8088/api/abc" }), "http://fhem:8088/api/abc");
});

test("buildQueryUrl: exact jsonlist2 format with trailing comma", () => {
	assert.equal(
		fhem.buildQueryUrl("http://fhem:8083", ["A_b", "C.d"]),
		"http://fhem:8083/fhem?cmd=jsonlist2%20NAME=A_b,C.d,&XHR=1"
	);
});

test("buildQueryUrl: rejects patterns and command injection", () => {
	assert.throws(() => fhem.buildQueryUrl("http://x", []), /no devices/);
	assert.throws(() => fhem.buildQueryUrl("http://x", ["a;set b on"]), /invalid/);
	assert.throws(() => fhem.buildQueryUrl("http://x", ["TYPE=CUL_HM"]), /invalid/);
	assert.throws(() => fhem.buildQueryUrl("http://x", [".*"]), /invalid/);
});

test("maskUrl hides api keys", () => {
	assert.equal(fhem.maskUrl("http://h:8088/api/secret123"), "http://h:8088/api/***");
	assert.equal(fhem.maskUrl("http://h:8088/api/secret123/fhem?cmd=x"), "http://h:8088/api/***/fhem?cmd=x");
	assert.equal(fhem.maskUrl("http://h:8083/fhem?cmd=x&fwcsrf=abc"), "http://h:8083/fhem?cmd=x&fwcsrf=***");
});

test("parseResults matches by name, not by position", () => {
	const devices = fhem.parseResults(SAMPLE);
	assert.deepEqual(Object.keys(devices).sort(), ["Wohnzimmer_Tuerkontakt", "Wohnzimmer_Wandthermostat"]);
	assert.equal(devices.Wohnzimmer_Wandthermostat.readings.temperature.value, "21.5");
	assert.equal(devices.Wohnzimmer_Wandthermostat.alias, null);
	assert.equal(devices.Wohnzimmer_Tuerkontakt.alias, "Türkontakt im Wohnzimmer");
	assert.equal(devices.Wohnzimmer_Tuerkontakt.readings.state.time, "2026-12-12 19:00:00");
});

test("parseResults: empty result (e.g. device not allowed) gives no devices", () => {
	assert.deepEqual(fhem.parseResults({ Arg: "x", Results: [], totalResultsReturned: 0 }), {});
});

test("parseResults: rejects unexpected answers", () => {
	assert.throws(() => fhem.parseResults(null), /no Results/);
	assert.throws(() => fhem.parseResults({ error: "x" }), /no Results/);
});

function withServer(handler, fn) {
	return new Promise((resolve, reject) => {
		const server = http.createServer(handler);
		server.listen(0, "127.0.0.1", async () => {
			const base = `http://127.0.0.1:${server.address().port}`;
			try {
				resolve(await fn(base));
			} catch (error) {
				reject(error);
			} finally {
				server.closeAllConnections();
				server.close();
			}
		});
	});
}

test("fetchDevices: success, sends the expected request", async () => {
	let seenUrl = null;
	const devices = await withServer((req, res) => {
		seenUrl = req.url;
		res.setHeader("Content-Type", "application/json");
		res.end(JSON.stringify(SAMPLE));
	}, (base) => fhem.fetchDevices(`${base}/api/key`, ["Wohnzimmer_Wandthermostat", "Wohnzimmer_Tuerkontakt"], 2000));
	assert.equal(seenUrl, "/api/key/fhem?cmd=jsonlist2%20NAME=Wohnzimmer_Wandthermostat,Wohnzimmer_Tuerkontakt,&XHR=1");
	assert.equal(devices.Wohnzimmer_Tuerkontakt.readings.state.value, "closed");
});

test("fetchDevices: HTTP error", async () => {
	await assert.rejects(
		withServer((req, res) => {
			res.statusCode = 403;
			res.end("forbidden");
		}, (base) => fhem.fetchDevices(base, ["A"], 2000)),
		/HTTP 403/
	);
});

test("fetchDevices: non-JSON answer", async () => {
	await assert.rejects(
		withServer((req, res) => res.end("<html>login</html>"), (base) => fhem.fetchDevices(base, ["A"], 2000)),
		/not JSON/
	);
});

test("fetchDevices: timeout", async () => {
	await assert.rejects(
		withServer(() => { /* never answers */ }, (base) => fhem.fetchDevices(base, ["A"], 200)),
		(error) => error.name === "TimeoutError"
	);
});
