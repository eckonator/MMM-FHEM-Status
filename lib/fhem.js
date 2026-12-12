"use strict";

/*
 * FHEM access helpers for the node_helper (Node.js only, no dependencies).
 * Kept separate from node_helper.js so they can be tested without MagicMirror.
 */

const DEVICE_NAME = /^[A-Za-z0-9._]+$/;

/**
 * Base URL of the FHEMWEB instance, e.g. "http://192.168.178.10:8083"
 * or "http://192.168.178.10:8088/api/<key>" when a path is configured.
 * @param {{host: string, port: (number|string), https?: boolean, path?: string}} config
 * @returns {string}
 */
function buildBaseUrl(config) {
	const protocol = config.https ? "https" : "http";
	let path = String(config.path || "").trim();
	if (path && !path.startsWith("/")) {
		path = `/${path}`;
	}
	path = path.replace(/\/+$/, "");
	return `${protocol}://${config.host}:${config.port}${path}`;
}

/**
 * URL that reads all given devices with one jsonlist2 request.
 * The format (literal "NAME=", "%20", trailing comma) is what FHEMWEB and
 * restrictive proxies in front of it expect, so it is kept byte for byte.
 * @param {string} baseUrl
 * @param {string[]} deviceNames
 * @returns {string}
 */
function buildQueryUrl(baseUrl, deviceNames) {
	if (!deviceNames.length) {
		throw new Error("no devices configured");
	}
	for (const name of deviceNames) {
		if (!DEVICE_NAME.test(name)) {
			throw new Error(`invalid FHEM device name: "${name}"`);
		}
	}
	return `${baseUrl}/fhem?cmd=jsonlist2%20NAME=${deviceNames.join(",")},&XHR=1`;
}

/**
 * Hide access keys in URLs before they are written to a log.
 * @param {string} url
 * @returns {string}
 */
function maskUrl(url) {
	return String(url)
		.replace(/(\/api\/)[^/?#]+/, "$1***")
		.replace(/([?&](?:fwcsrf|token|key)=)[^&]*/gi, "$1***");
}

/**
 * Convert a jsonlist2 answer into { deviceName: { name, alias, readings } }.
 * Devices are matched by name, never by position.
 * @param {object} json parsed jsonlist2 response
 * @returns {Object<string, {name: string, alias: (string|null), readings: Object<string, {value: string, time: (string|null)}>}>}
 */
function parseResults(json) {
	if (!json || !Array.isArray(json.Results)) {
		throw new Error("unexpected answer from FHEM (no Results list)");
	}
	const devices = {};
	for (const result of json.Results) {
		if (!result || typeof result.Name !== "string") {
			continue;
		}
		const readings = {};
		for (const [reading, data] of Object.entries(result.Readings || {})) {
			if (data && typeof data === "object" && "Value" in data) {
				readings[reading] = { value: String(data.Value), time: data.Time || null };
			}
		}
		const attributes = result.Attributes || {};
		devices[result.Name] = {
			name: result.Name,
			alias: typeof attributes.alias === "string" && attributes.alias !== "" ? attributes.alias : null,
			readings
		};
	}
	return devices;
}

/**
 * Fetch the given devices from FHEM.
 * @param {string} baseUrl
 * @param {string[]} deviceNames
 * @param {number} timeoutMs
 * @returns {Promise<Object>} result of parseResults()
 */
async function fetchDevices(baseUrl, deviceNames, timeoutMs) {
	const response = await fetch(buildQueryUrl(baseUrl, deviceNames), {
		signal: AbortSignal.timeout(timeoutMs),
		headers: { Accept: "application/json" }
	});
	if (!response.ok) {
		throw new Error(`HTTP ${response.status}`);
	}
	let json;
	try {
		json = await response.json();
	} catch {
		throw new Error("answer from FHEM is not JSON (csrfToken or allowed device?)");
	}
	return parseResults(json);
}

module.exports = { buildBaseUrl, buildQueryUrl, maskUrl, parseResults, fetchDevices };
