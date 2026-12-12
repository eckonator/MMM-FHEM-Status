# MMM-FHEM-Status

A [MagicMirror²](https://github.com/MagicMirrorOrg/MagicMirror/) module that shows readings of [FHEM](https://fhem.de/) devices: temperatures, window and door contacts, or any other reading.

**Based on [MMM-FHEM](https://github.com/BenRoe/MMM-FHEM) by Benjamin Roesner** (no longer maintained). This is a rewrite that replaces the original module and its copies:

- one module for all kinds of devices; add it several times to `config.js` (e.g. "Temperatures" and "Windows and doors")
- all instances that use the same FHEM share **one request** per update
- display names, icons and units are set in `config.js`, nothing is hard-coded
- readings are matched by device name, so a missing device cannot shift the other values
- keeps polling after errors and shows a hint if FHEM is not reachable for a while
- marks readings that have not been updated for a long time (e.g. a thermostat with an empty battery)
- no dependencies (uses the `fetch` built into Node.js)

## Installation

```bash
cd ~/MagicMirror/modules
git clone https://github.com/eckonator/MMM-FHEM-Status
```

There is nothing to install with `npm`.

## Update

```bash
cd ~/MagicMirror/modules/MMM-FHEM-Status
git pull
```

## Configuration

```js
{
    module: "MMM-FHEM-Status",
    position: "top_right",
    header: "Temperaturen im Haus",
    config: {
        host: "192.168.178.10",
        port: 8083,
        devices: [
            { name: "Wohnzimmer_Wandthermostat", type: "temperature", label: "Wohnzimmer" },
            { name: "Buero_Wandthermostat", type: "temperature", label: "Büro" }
        ]
    }
},
{
    module: "MMM-FHEM-Status",
    position: "top_right",
    header: "Fenster und Türen",
    config: {
        host: "192.168.178.10",
        port: 8083,
        devices: [
            { name: "Wohnzimmer_Tuerkontakt", type: "contact", label: "Terrassentür" },
            { name: "Kueche_Fensterkontakt", type: "contact", label: "Küchenfenster" },
            { name: "Flur_Haustuerkontakt", type: "contact", label: "Haustür" }
        ]
    }
}
```

### Module options

| Option | Default | Description |
|---|---|---|
| `host` | `"localhost"` | Host name or IP address of FHEM. |
| `port` | `8083` | Port of the FHEMWEB instance. |
| `https` | `false` | Use HTTPS. |
| `path` | `""` | Optional path in front of `/fhem`, e.g. for a reverse proxy: `"/api/<key>"` results in `http://host:port/api/<key>/fhem?...`. |
| `updateInterval` | `60000` | Update interval in milliseconds (minimum 10 seconds). If several instances use the same FHEM, the shortest interval is used for all of them. |
| `requestTimeout` | `10000` | Timeout of a request in milliseconds. |
| `animationSpeed` | `1000` | Fade-in when the data is shown for the first time. Later updates are drawn without animation and only if something changed. |
| `devices` | `[]` | List of devices, see below. |

### Device options

| Option | Default | Description |
|---|---|---|
| `name` | (required) | FHEM device name (exact name, no devspec). |
| `type` | `"value"` | `"temperature"`, `"contact"` or `"value"`. Sets the defaults below. |
| `label` | FHEM `alias`, else the name | Text shown above the value. |
| `reading` | `temperature` / `state` / `state` | Reading to show. |
| `icon` | `wi wi-thermometer` / none / none | CSS classes of an icon in front of the value (Font Awesome or Weather Icons). `null` = no icon. |
| `suffix` | `&deg; C` / none / none | Text after the value, HTML entities are allowed. |
| `maxAge` | `10800` (3 h) / `0` / `0` | Readings older than this many seconds are shown dimmed with a clock icon. `0` = off. Contacts only send on changes, so it is off for them. |

Contacts show an open lock for `open`, `opened` and `tilted` and a dimmed closed lock for `closed` (a suffix like `(rf error)` is ignored). Any other value, or a device that is missing in the answer from FHEM, is shown as a question mark.

## FHEM side

The module sends one read-only request per update:

```
GET /fhem?cmd=jsonlist2%20NAME=<device1>,<device2>,...,&XHR=1
```

For a dedicated, restricted FHEMWEB instance:

```
define WEBmirror FHEMWEB 8084 global
attr WEBmirror csrfToken none
define allowed_WEBmirror allowed
attr allowed_WEBmirror validFor WEBmirror
attr allowed_WEBmirror allowedCommands jsonlist2
attr allowed_WEBmirror allowedDevices Wohnzimmer_Wandthermostat,Wohnzimmer_Tuerkontakt
```

If FHEM answers with an empty list, the device is usually missing in `allowedDevices`. The MagicMirror log (`pm2 logs MagicMirror`) then names the missing devices.

## Migrating from MMM-FHEM

| MMM-FHEM | MMM-FHEM-Status |
|---|---|
| `deviceName: "X"` | `name: "X"` |
| `deviceReadings: [{ name: "temperature", icon: "...", suffix: "..." }]` | `type: "temperature"` (or `reading`, `icon`, `suffix`) |
| `port: "8088/api/<key>"` | `port: 8088, path: "/api/<key>"` (the old form still works) |
| names changed in the JavaScript code | `label` per device |

Only one reading per device is shown. For two readings, add the device twice with different `reading` values.

## License

MIT, see [LICENSE](LICENSE). Original work © 2016 Benjamin Roesner.
