# Icon sources

The navigation page uses existing brand assets, not hand-drawn approximations. All assets are bundled locally, so opening a new tab does not contact the icon providers.

## Brand assets

| Icons | Source | Collection license | Notes |
|---|---|---|---|
| `github`, `gemini`, `chatgpt`, `youtube`, `notion`, `claude`, `figma` | [SVG Logos](https://github.com/gilbarbara/logos) via [Iconify API](https://iconify.design/docs/api/) | [CC0 1.0](https://github.com/gilbarbara/logos/blob/main/LICENSE.txt) | Community-distributed brand assets, not official endorsement |
| `zhihu`, `bilibili`, `x`, `xiaohongshu`, `deepl` | [Simple Icons](https://github.com/simple-icons/simple-icons) via Iconify | [CC0 1.0](https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md) | — |
| `nodeseek` | [NodeSeek homepage](https://www.nodeseek.com/) (`https://www.nodeseek.com/static/image/favicon/android-chrome-512x512.png`) | — | Actual 512 × 512 favicon |
| `linux` | Google's favicon service cache for Linux.do | — | Actual 128 × 128 favicon. Direct requests to Linux.do returned HTTP 403. Resolved public cache URL is recorded in `sources.json` |

Processing and metadata:

- `linux.svg` and `nodeseek.svg` wrap the downloaded PNG bytes as embedded data URLs without redrawing.
- All other brand assets keep their upstream path geometry.
- Monochrome Simple Icons receive brand colors through the SVG root `color` attribute.
- Gemini's inline `mask-type` style is expressed as an equivalent SVG presentation attribute for the page's strict Content Security Policy.
- The page prints every logo in a single ink color with an SVG filter, while the files themselves remain unchanged.
- `sources.json` records the retrieval date, source URLs, and SHA-256 checksums of all 14 bundled brand assets.
- Brand names and trademarks remain the property of their respective owners. A collection's copyright license does not grant trademark rights.

## Interface icons

Of the 18 interface symbols embedded in `index.html`, 13 come from [Lucide](https://lucide.dev/): `sun`, `moon`, `focus`, `settings`, `arrow-right`, `arrow-up-right`, `chevron-down`, `plus`, `pencil`, `x`, `check`, `download`, and `upload`. The half-filled circle for automatic appearance and the registration mark in the favicon are drawn for this project.

- Lucide retrieval:
  - Endpoint `https://api.iconify.design/lucide.json` with the above names in the `icons` query parameter, retrieved on 2026-09-14.
  - Only symbol IDs and SVG wrappers are adapted. Path geometry is unchanged.
- Lucide licensing:
  - ISC-licensed. Some icons derive from Feather and also carry the MIT license. Both notices are preserved in `LICENSES.txt`.

The remaining 4 symbols are monochrome search engine icons used only in the constructivism style. Their fills use `currentColor` for single-color rendering, and path geometry is unchanged.

| Symbols | Source | URLs | Collection license |
|---|---|---|---|
| `engine-google`, `engine-bing` | [SVG Logos](https://github.com/gilbarbara/logos) | `https://api.iconify.design/logos/google-icon.svg`, `https://api.iconify.design/logos/bing.svg` | CC0 1.0 |
| `engine-baidu`, `engine-duckduckgo` | [Simple Icons](https://github.com/simple-icons/simple-icons) | `https://api.iconify.design/simple-icons/baidu.svg`, `https://api.iconify.design/simple-icons/duckduckgo.svg` | CC0 1.0 |
