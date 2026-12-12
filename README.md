# My AI Stack

[![CI](https://github.com/romanzdk/my-ai-stack/actions/workflows/ci.yml/badge.svg)](https://github.com/romanzdk/my-ai-stack/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Live site](https://img.shields.io/badge/live-romanzdk.github.io%2Fmy--ai--stack-4f46e5)](https://romanzdk.github.io/my-ai-stack/)

Click together the AI tools you use, rate them, add a note – and share one link.

**→ [romanzdk.github.io/my-ai-stack](https://romanzdk.github.io/my-ai-stack/)** · [see an example](https://romanzdk.github.io/my-ai-stack/#example)

![An example stack: a row of tool logos per category, each with how much it is used, and a timeline](docs/screenshot.png)

## Features

- **280+ AI tools with logos** in 12 categories (plus *Other* for your own tools): assistants, coding, skills & plugins, agents, frameworks, evals, automation, models, image, video, voice, productivity. Anything missing can be added as your own tool.
- **Rating, usage and a note** per tool: tried → used a bit → used for real → daily driver. Tap a logo to see its note.
- **History.** Each tool has a *since* and *stopped* month. Dropped tools stay greyed out in their category, and a timeline shows what you started and stopped.
- **One link, no account.** Send it to anyone. Editing makes a new link; old links keep showing the stack as it was when they were made.
- Works on phones, in dark mode and with a keyboard or screen reader.

## How the link works

The whole stack is stored in the part of the URL after `#`:

```
https://romanzdk.github.io/my-ai-stack/#s=<stack>
<stack> = base64url( deflate-raw( packed stack or JSON ) )
```

Catalog tools can use three bytes each for their catalog number, rating, usage and start month. Notes, stopped months, custom tools and dates outside the packed range are stored as JSON alongside those bytes. The encoder uses the shorter of the packed and JSON versions. Existing links still open. Keep the catalog numbers in [`site/codec.js`](site/codec.js) stable by appending new IDs without moving or reusing slots.

The decoded stack uses these keys:

```json
{ "n": "Alex", "b": "Backend developer", "s": "2026-11-28",
  "t": [{ "i": "claude-code", "r": 5, "u": "d", "f": "2025-03", "m": "Main coding agent." },
        { "n": "My own tool", "d": "example.com", "c": "agents", "e": "2026-10" }] }
```

| Key | Meaning | Allowed |
|---|---|---|
| `n` | your name | text, max 60 characters |
| `b` | about you | text, max 200 |
| `s` | last update | `YYYY-MM-DD` |
| `t` | tools | list, max 300, no duplicates |
| `t[].i` | catalog tool | an id from [`site/tools.js`](site/tools.js) |
| `t[].n` / `d` / `c` | custom tool name / domain / category | max 60 / a domain / a category key, else `other` |
| `t[].r` | rating | 0–5 |
| `t[].u` | usage | `t` tried, `b` used a bit, `r` used for real, `d` daily driver |
| `t[].f` / `e` | since / stopped | `YYYY-MM`; `e` is dropped if it is before `f` |
| `t[].m` | note | text, max 500 |

A link is untrusted input, so [`site/stack.js`](site/stack.js) checks every field: anything outside these rules is dropped or cut without an error. Links over 200 kB, or that unpack to more than 1 MB, are refused.

## Privacy

- **No server, no database, no cookies.** The part after `#` is never sent to any server, so nobody but the people you share the link with can see your stack.
- **Logos** are loaded from Google's favicon service (`www.google.com/s2/favicons`) by the tool's domain. Like any image request, Google sees your IP address, your browser and which tool domains are shown – not your notes, ratings or name.
- **Visit counts** come from [GoatCounter](https://www.goatcounter.com) without cookies. It gets the page path, the referring site, the (fixed) page title, screen size and browser, plus three click events with fixed names (`start-stack`, `copy-link`, `open-example`), and sees your IP address like any server – never the `#` part with your stack.
- The page remembers your last own link in your browser (`localStorage`) so you can continue later. Nothing leaves the device.

## Develop

Plain HTML, CSS and JavaScript modules. No build step, no runtime dependencies.

```sh
npm install                          # dev tools only (Playwright, axe)
npm run serve                        # http://localhost:4173
npm test                             # unit tests (node:test)
npx playwright install chromium webkit
npm run e2e                          # browser tests: Chrome, Safari, mobile, accessibility
```

```
site/        the website, deployed as-is to GitHub Pages
  tools.js   tool catalog – add a tool here
  stack.js   checks the data from a link
  codec.js   stack ⇄ link
  app.js     the page
test/        unit tests
e2e/         browser tests
```

Every push to `main` runs the tests and then deploys `site/` to GitHub Pages.

## Contributing

Missing a tool? [Open an issue](https://github.com/romanzdk/my-ai-stack/issues/new?template=tool.yml) or send a pull request – it is one line in [`site/tools.js`](site/tools.js). See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Roman Žydyk. Tool names and logos belong to their owners and are not covered by the MIT licence; no affiliation. Category icons: [Lucide](https://lucide.dev) (ISC).
