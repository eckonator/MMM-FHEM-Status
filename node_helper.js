"use strict";

/* MagicMirror²
 * Module: MMM-FHEM-Status
 *
 * Polls FHEM once per FHEM instance, no matter how many module instances
 * show devices from it, and sends the result to all of them.
 *
 * MIT Licensed.
 */

const NodeHelper = require("node_helper");
const Log = require("logger");
const fhem = require("./lib/fhem");

const REGISTER_DEBOUNCE_MS = 500;

module.exports = NodeHelper.create({
	start () {
		// base URL -> { instances: Map(id -> {devices, updateInterval, requestTimeout}), timer, busy, last, warned }
		this.sources = new Map();
	},

	stop () {
		for (const source of this.sources.values()) {
			clearTimeout(source.timer);
		}
	},

	socketNotificationReceived (notification, payload) {
		if (notification === "FHEM_REGISTER") {
			this.register(payload.id, payload.config);
		}
	},

	register (id, config) {
		const baseUrl = fhem.buildBaseUrl(config);

		// an instance only belongs to one source (relevant if its config changed)
		for (const [url, source] of this.sources) {
			if (url !== baseUrl && source.instances.delete(id) && source.instances.size === 0) {
				clearTimeout(source.timer);
				this.sources.delete(url);
			}
		}

		let source = this.sources.get(baseUrl);
		if (!source) {
			source = { baseUrl, instances: new Map(), timer: null, busy: false, last: null, warned: new Set() };
			this.sources.set(baseUrl, source);
		}
		source.instances.set(id, {
			devices: config.devices.map((device) => device.name),
			updateInterval: config.updateInterval,
			requestTimeout: config.requestTimeout
		});

		// browser reload: show the last data right away
		if (source.last) {
			this.sendSocketNotification("FHEM_DATA", { ...source.last, instances: [...source.instances.keys()] });
		}
		// several instances register at start-up: poll once for all of them
		this.schedule(source, REGISTER_DEBOUNCE_MS);
	},

	schedule (source, delay) {
		clearTimeout(source.timer);
		source.timer = setTimeout(() => this.poll(source), delay);
	},

	async poll (source) {
		if (source.busy) {
			return;
		}
		source.busy = true;

		const instances = [...source.instances.values()];
		const deviceNames = [...new Set(instances.flatMap((instance) => instance.devices))];
		const updateInterval = Math.max(10 * 1000, Math.min(...instances.map((instance) => instance.updateInterval)));
		const requestTimeout = Math.max(...instances.map((instance) => instance.requestTimeout));

		let result;
		try {
			const devices = await fhem.fetchDevices(source.baseUrl, deviceNames, requestTimeout);
			result = { ok: true, time: Date.now(), devices };
			if (source.last && !source.last.ok) {
				Log.info(`MMM-FHEM-Status: ${fhem.maskUrl(source.baseUrl)} reachable again`);
			}
			for (const name of deviceNames) {
				if (!devices[name] && !source.warned.has(name)) {
					source.warned.add(name);
					Log.warn(`MMM-FHEM-Status: device "${name}" not in FHEM answer (name, allowedDevices?)`);
				}
			}
		} catch (error) {
			const message = error.name === "TimeoutError" ? "timeout" : error.message;
			result = { ok: false, time: Date.now(), error: message };
			if (!source.last || source.last.ok) {
				Log.error(`MMM-FHEM-Status: ${fhem.maskUrl(source.baseUrl)}: ${message}`);
			}
		} finally {
			source.busy = false;
		}

		source.last = result;
		this.sendSocketNotification("FHEM_DATA", { ...result, instances: [...source.instances.keys()] });
		this.schedule(source, updateInterval);
	}
});
