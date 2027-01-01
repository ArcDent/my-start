# Icon sources

The navigation page uses existing brand assets, not hand-drawn approximations. All assets are bundled locally; opening a new tab does not contact the icon providers.

## Brand assets

- `github`, `gemini`, `chatgpt`, `youtube`, `notion`, `claude`, `figma`: [SVG Logos](https://github.com/gilbarbara/logos), retrieved through the [Iconify API](https://iconify.design/docs/api/). The collection is published under [CC0 1.0](https://github.com/gilbarbara/logos/blob/main/LICENSE.txt). These are community-distributed brand assets, not a claim of official endorsement.
- `zhihu`, `bilibili`, `x`, `xiaohongshu`, `deepl`: [Simple Icons](https://github.com/simple-icons/simple-icons), retrieved through Iconify. Collection license: [CC0 1.0](https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md).
- `nodeseek`: the actual 512 × 512 favicon advertised by [NodeSeek's homepage](https://www.nodeseek.com/), from `https://www.nodeseek.com/static/image/favicon/android-chrome-512x512.png`.
- `linux`: the actual 128 × 128 Linux.do favicon cached by Google's favicon service. Direct requests to Linux.do returned HTTP 403. The resolved public cache URL is recorded in `sources.json`.

`linux.svg` and `nodeseek.svg` are containers for the downloaded PNG bytes, embedded as data URLs without redrawing. All other brand assets retain their upstream path geometry. Monochrome Simple Icons receive brand colors through the SVG root `color` attribute. Gemini's inline `mask-type` style is expressed as an equivalent SVG presentation attribute for the page's strict Content Security Policy. The page prints every logo in a single ink color with an SVG filter; the files themselves are unchanged.

`sources.json` records the retrieval date, source URLs and SHA-256 checksums of all 14 bundled brand assets. Brand names and trademarks remain the property of their respective owners; a collection's copyright license does not grant trademark rights.

## Interface icons

Of the 18 interface symbols embedded in `index.html`, 13 come from [Lucide](https://lucide.dev/): `sun`, `moon`, `focus`, `settings`, `arrow-right`, `arrow-up-right`, `chevron-down`, `plus`, `pencil`, `x`, `check`, `download`, and `upload`. The half-filled circle for automatic appearance and the registration mark in the favicon are drawn for this project.

Lucide source endpoint: `https://api.iconify.design/lucide.json` with the above names in the `icons` query parameter. Retrieved on 2026-09-14. Only symbol IDs and SVG wrappers are adapted; path geometry is unchanged.

Lucide is ISC-licensed; some icons derive from Feather and also carry the MIT license. Both notices are preserved in `LICENSES.txt`.

The remaining 4 symbols are monochrome search engine icons used only in the constructivism style: `engine-google`, `engine-bing`, `engine-baidu`, and `engine-duckduckgo`.

- `engine-google` and `engine-bing`: [SVG Logos](https://github.com/gilbarbara/logos), from `https://api.iconify.design/logos/google-icon.svg` and `https://api.iconify.design/logos/bing.svg`. Collection license: CC0 1.0.
- `engine-baidu` and `engine-duckduckgo`: [Simple Icons](https://github.com/simple-icons/simple-icons), from `https://api.iconify.design/simple-icons/baidu.svg` and `https://api.iconify.design/simple-icons/duckduckgo.svg`. Collection license: CC0 1.0.

Their fills are adapted to a single color using `currentColor`; path geometry is unchanged.
