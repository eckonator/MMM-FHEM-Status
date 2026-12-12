/* global Module, FhemDisplay */

/* MagicMirror²
 * Module: MMM-FHEM-Status
 *
 * Shows readings of FHEM devices (temperatures, window/door contacts, any value).
 * Based on MMM-FHEM by Benjamin Roesner (https://github.com/BenRoe/MMM-FHEM).
 *
 * MIT Licensed.
 */

Module.register("MMM-FHEM-Status", {
	defaults: {
		host: "localhost",
		port: 8083,
		https: false,
		path: "",
		updateInterval: 60 * 1000,
		requestTimeout: 10 * 1000,
		animationSpeed: 1000,
		devices: []
	},

	getStyles () {
		return ["MMM-FHEM-Status.css"];
	},

	getScripts () {
		return [this.file("lib/display.js")];
	},

	getTranslations () {
		return {
			de: "translations/de.json",
			en: "translations/en.json"
		};
	},

	start () {
		this.devices = this.config.devices.map((device) => FhemDisplay.normalizeDevice(device));
		this.fhemDevices = null;
		this.lastSuccess = null;
		this.error = null;
		this.renderedState = null;

		this.sendSocketNotification("FHEM_REGISTER", {
			id: this.identifier,
			config: {
				host: this.config.host,
				port: this.config.port,
				https: this.config.https,
				path: this.config.path,
				updateInterval: this.config.updateInterval,
				requestTimeout: this.config.requestTimeout,
				devices: this.devices.map((device) => ({ name: device.name }))
			}
		});
	},

	socketNotificationReceived (notification, payload) {
		if (notification !== "FHEM_DATA" || !payload.instances.includes(this.identifier)) {
			return;
		}
		if (payload.ok) {
			this.fhemDevices = payload.devices;
			this.lastSuccess = payload.time;
			this.error = null;
		} else {
			this.error = payload.error;
		}

		// only redraw when something visible changed (avoids a fade every minute)
		const state = JSON.stringify(this.buildView(Date.now()));
		if (state !== this.renderedState) {
			const firstRender = this.renderedState === null;
			this.renderedState = state;
			this.updateDom(firstRender ? this.config.animationSpeed : 0);
		}
	},

	/**
	 * Plain data describing what is shown.
	 */
	buildView (now) {
		const rows = this.fhemDevices
			? this.devices.map((device) => FhemDisplay.buildRow(device, this.fhemDevices[device.name], now))
			: [];
		// show the error only if it lasts longer than two missed updates
		const unreachable = this.error !== null
			&& (this.lastSuccess === null || now - this.lastSuccess > 2.5 * this.config.updateInterval);
		return { rows, unreachable, since: unreachable ? this.lastSuccess : null };
	},

	getDom () {
		const view = this.buildView(Date.now());
		const wrapper = document.createElement("div");
		wrapper.className = "flex-container small";

		if (!this.fhemDevices) {
			wrapper.appendChild(this.textElement(
				"div",
				view.unreachable ? this.translate("NOT_REACHABLE") : this.translate("LOADING"),
				"dimmed light status"
			));
			return wrapper;
		}

		for (const row of view.rows) {
			wrapper.appendChild(this.rowElement(row));
		}

		if (view.unreachable) {
			wrapper.appendChild(this.textElement(
				"div",
				this.translate("NOT_REACHABLE_SINCE", { time: this.formatTime(view.since) }),
				"dimmed xsmall status"
			));
		}
		return wrapper;
	},

	rowElement (row) {
		const item = document.createElement("div");
		item.className = "flex-item normal";

		item.appendChild(this.textElement("div", row.label, "title"));

		const value = document.createElement("div");
		value.className = "value medium bright";
		if (row.outdated) {
			value.classList.add("outdated");
		}
		value.title = row.time ? `${row.value} (${row.time})` : "";

		// in front of the value, so the values stay aligned
		if (row.outdated) {
			value.appendChild(this.iconElement("fas fa-clock outdated-icon"));
		}

		if (row.icon) {
			value.appendChild(this.iconElement(`dimmed ${row.icon}`));
		}

		if (row.missing) {
			value.appendChild(this.iconElement("dimmed fas fa-question"));
		} else if (row.type === "contact") {
			const icons = {
				open: "fa fa-unlock",
				closed: "dimmed fa fa-lock",
				unknown: "dimmed fas fa-question"
			};
			value.appendChild(this.iconElement(icons[row.contact]));
		} else {
			value.appendChild(document.createTextNode(row.value));
			if (row.suffix) {
				// suffix comes from config.js (trusted), so entities like &deg; work
				const suffix = document.createElement("span");
				suffix.innerHTML = row.suffix;
				value.appendChild(suffix);
			}
		}

		item.appendChild(value);
		return item;
	},

	iconElement (className) {
		const icon = document.createElement("i");
		icon.className = className;
		icon.setAttribute("aria-hidden", "true");
		return icon;
	},

	textElement (tag, text, className) {
		const element = document.createElement(tag);
		element.className = className;
		element.textContent = text;
		return element;
	},

	formatTime (timestamp) {
		if (!timestamp) {
			return "?";
		}
		const date = new Date(timestamp);
		const pad = (n) => String(n).padStart(2, "0");
		return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
	}
});
