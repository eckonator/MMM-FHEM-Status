/*
 * Display helpers for MMM-FHEM-Status.
 * Loaded in the browser (global FhemDisplay) and in Node.js tests (module.exports).
 */
(function (root, factory) {
	const api = factory();
	if (typeof module === "object" && module.exports) {
		module.exports = api;
	} else {
		root.FhemDisplay = api;
	}
}(typeof self !== "undefined" ? self : this, function () {
	"use strict";

	/** Defaults per device type; every value can be overridden per device. */
	const TYPES = {
		temperature: { reading: "temperature", icon: "wi wi-thermometer", suffix: "&deg; C", maxAge: 3 * 60 * 60 },
		contact: { reading: "state", icon: null, suffix: null, maxAge: 0 },
		value: { reading: "state", icon: null, suffix: null, maxAge: 0 }
	};

	/**
	 * Fill in the type defaults for one configured device.
	 * @param {object} device entry from config.devices
	 * @returns {{name: string, label: (string|null), type: string, reading: string, icon: (string|null), suffix: (string|null), maxAge: number}}
	 */
	function normalizeDevice(device) {
		const type = TYPES[device.type] ? device.type : "value";
		const defaults = TYPES[type];
		const pick = (key) => (device[key] !== undefined ? device[key] : defaults[key]);
		return {
			name: device.name,
			label: device.label || null,
			type,
			reading: pick("reading"),
			icon: pick("icon"),
			suffix: pick("suffix"),
			maxAge: Number(pick("maxAge")) || 0
		};
	}

	/**
	 * Label shown for a device: configured label, then FHEM alias, then the device name.
	 */
	function labelFor(device, fhemDevice) {
		if (device.label) {
			return device.label;
		}
		if (fhemDevice && fhemDevice.alias) {
			return fhemDevice.alias;
		}
		return device.name.replace(/_/g, " ");
	}

	/**
	 * Map a contact reading (e.g. "opened", "closed (rf error)", "tilted") to open/closed/unknown.
	 */
	function contactState(value) {
		const v = String(value || "").trim().toLowerCase();
		if (/^(open|opened|tilted)\b/.test(v)) {
			return "open";
		}
		if (/^closed\b/.test(v)) {
			return "closed";
		}
		return "unknown";
	}

	/**
	 * FHEM reading time ("YYYY-MM-DD HH:MM:SS", local time) -> Date, or null.
	 */
	function parseFhemTime(time) {
		const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String(time || ""));
		if (!m) {
			return null;
		}
		return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
	}

	/**
	 * True if the reading is older than maxAge seconds (0 = never stale).
	 */
	function isOutdated(time, maxAge, now) {
		if (!maxAge) {
			return false;
		}
		const date = parseFhemTime(time);
		return date !== null && (now - date.getTime()) > maxAge * 1000;
	}

	/**
	 * Everything getDom() needs for one device, as plain data (also used to detect changes).
	 * @param {object} device normalized device
	 * @param {object|undefined} fhemDevice parsed device from FHEM (undefined if missing)
	 * @param {number} now ms timestamp
	 */
	function buildRow(device, fhemDevice, now) {
		const reading = fhemDevice ? fhemDevice.readings[device.reading] : undefined;
		const row = {
			label: labelFor(device, fhemDevice),
			type: device.type,
			icon: device.icon,
			suffix: device.suffix,
			missing: !reading,
			value: reading ? reading.value : null,
			time: reading ? reading.time : null,
			outdated: reading ? isOutdated(reading.time, device.maxAge, now) : false,
			contact: null
		};
		if (device.type === "contact") {
			row.contact = reading ? contactState(reading.value) : "unknown";
		}
		return row;
	}

	return { TYPES, normalizeDevice, labelFor, contactState, parseFhemTime, isOutdated, buildRow };
}));
