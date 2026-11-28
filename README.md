# My AI Stack

Click together the AI tools you use, rate them, add a note, and share one link.

**Live:** https://romanzdk.github.io/my-ai-stack/

- No sign-up, no server, no database. The whole stack is compressed into the link (`#s=…`).
- Each tool has a "since" and "stopped" month, so the page shows what you use now, what you used before, and a timeline.
- Logos come from Google's favicon service, keyed by the tool's domain.
- Editing a link makes a new link; the old one stays as it was.

## Develop

Plain HTML + ES modules, no build step.

```sh
python3 -m http.server   # open http://localhost:8000
node test.mjs            # link encode/decode round-trip
```

Add a tool: one line in `tools.js`.
