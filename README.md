# Translate Lite

English | [简体中文](./README.zh-CN.md)

A lightweight [Raycast](https://www.raycast.com/) extension for translating selected text, translating typed input, and translating text recognized from a screenshot. It queries three free public translation endpoints in parallel and needs no API key.

## Attribution

Translate Lite is a trimmed-down derivative of [**Raycast-Easydict**](https://github.com/tisfeng/Raycast-Easydict) by [tisfeng](https://github.com/tisfeng), which is released under the MIT License.

The original project is a full dictionary and translation extension with many engines, language options, and lookup features. This repository keeps the core translate/OCR flow and reduces it to three free, key-less engines (Google, Bing, Youdao) with a minimal UI. All credit for the original design and implementation belongs to the Raycast-Easydict authors and contributors. See [License](#license) for details.

## Features

- **Translate selected text**: run the command and the frontmost application's selected text is picked up automatically.
- **Translate typed text**: type or paste text into the search bar; it translates after a short debounce.
- **Three engines in parallel**: Google, Bing, and Youdao are queried at the same time, and each result appears as soon as its engine settles.
- **Preferred engine**: choose which engine's result should be ranked first; the rest are listed below as fallbacks.
- **Automatic direction**: Chinese-heavy text translates to English; anything else translates to Chinese. No separate language-detection request is made.
- **Long text support**: text is split by line, then by punctuation or spaces when a single line is too long for an engine's per-request limit.
- **OCR Translate**: select a screen region, recognize its text with the bundled macOS Vision helper, and translate it in one step.
- **Copy or paste results**: copy a translation to the clipboard or paste it directly into the frontmost app.
- **Failure visibility**: errors are shown per engine, with a combined message if all three fail.

## Commands

### Translate (`view`)

Translates the text passed as the optional argument, the currently selected text, or text typed in the search bar.

Results are sorted with the preferred engine first (when one is configured), then by response time. Each row shows the engine, its status, elapsed time, and a `优先` (preferred) or `最快` (fastest) tag where applicable.

| Action | Description |
| --- | --- |
| Copy Translation | Copy the translated text to the clipboard |
| Paste Translation | Paste the translated text into the frontmost app |
| Retranslate | Run the request again (`⌘ R`) |
| Settings | Open the extension preferences |

### OCR Translate (`no-view`)

Closes the main window, runs the bundled `assets/recognizeText` helper to capture a screen region and recognize its text, then opens the Translate command with the recognized text. If no text is recognized, a HUD message reports the failure.

> The OCR helper is a macOS-only universal binary that wraps Apple's Vision framework.

## Preferences

| Preference | Default | Description |
| --- | --- | --- |
| Preferred Engine | Auto | Which engine's result should be listed first. `Auto` ranks the fastest successful result first. Options: Auto, Google, Bing, Youdao |

All three engines still run regardless of this setting; the preference only affects ordering.

## How it works

- **Direction detection**: if CJK characters make up more than 30% of the letters in the input, the target is English; otherwise the target is Simplified Chinese.
- **Engines**:

  | Engine | Endpoint | Chunk size |
  | --- | --- | --- |
  | Google | `translate.googleapis.com` | 1200 characters |
  | Bing | `edge.microsoft.com/translate/translatetext` | 8000 characters |
  | Youdao | `aidemo.youdao.com/trans` | 800 characters |

- **Chunking**: text is split on line boundaries; a single overlong line is cut at the nearest punctuation mark or space in the second half of the window, and the original separators are restored when joining the parts.
- **Networking**: requests time out after 15 seconds with no retries. On macOS, the system proxy is read with `scutil --proxy` and applied through an undici `ProxyAgent`; Google hosts try the proxy first, other hosts try a direct connection first, and the transport falls back to the other path on connection errors (HTTP errors are not retried).
- **Cancellation**: typing again aborts the previous in-flight requests.

## Development

Requires Raycast and Node.js.

```bash
npm install
npm run dev        # Run in Raycast development mode (ray develop)
npm run build      # Build the extension
npm run lint       # Lint with Raycast's ESLint config
npm run fix-lint   # Lint and auto-fix
```

## Project structure

```
package.json              Extension manifest: commands, arguments, preferences
assets/
  icon.png                Extension icon
  recognizeText           macOS Vision OCR helper (universal binary)
src/
  translate.tsx           Translate command UI and actions
  ocr.tsx                 OCR command: capture, recognize, then launch Translate
  lib/
    engine.ts             Direction detection, engine requests, chunking, parallel translation
    http.ts               HTTP client with macOS system proxy support and fallback
    ocr.ts                Invokes the bundled recognizeText helper
```

## Notes

- The three engines use unofficial public web endpoints, so they may change, rate-limit, or become unavailable without notice.
- No API keys, accounts, or telemetry are involved.
- The extension targets Simplified Chinese and English translation only.

## License

[MIT](./LICENSE)

This project is based on [Raycast-Easydict](https://github.com/tisfeng/Raycast-Easydict), Copyright (c) 2022 Tisfeng, also licensed under the MIT License. The original license notice is retained in [LICENSE](./LICENSE).
