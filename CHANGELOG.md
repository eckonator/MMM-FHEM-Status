# Changelog

## 1.0.1 (2026-12-12)

- Side regions: label and value in aligned columns (table layout), space between label and icon
- Outdated marker in front of the value so values stay aligned

## 1.0.0 (2026-12-12)

First version, rewritten from MMM-FHEM by Benjamin Roesner (and its local copy MMM-FHEM-2).

- One module for temperatures, contacts and other readings, usable several times in `config.js`
- One shared request per FHEM instance and update
- Labels, icons and units per device in `config.js`
- Devices matched by name instead of position
- Keeps polling after errors, shows a hint when FHEM is unreachable
- Marks outdated readings (`maxAge`)
- No npm dependencies (`request`/`underscore` removed), built-in `fetch`
- Values are inserted as text, not as HTML
