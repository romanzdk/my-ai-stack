# Contributing

Thanks for helping! Small pull requests are welcome.

## Add a tool

The easiest way: [fill in the "Add a tool" form](https://github.com/romanzdk/my-ai-stack/issues/new?template=tool.yml). A bot comment shows the exact catalog line, or what to fix; it updates whenever you edit the issue. When the repo owner adds the label `approved` (nobody else's label counts), a workflow adds that line to the catalog and deploys the site. An issue closed without the label means the tool was not added.

Or by hand:

1. Add one line to [`site/tools.js`](site/tools.js), in the right category:

   ```js
   ["napkin", "Napkin AI", "napkin.ai", "productivity"],
   ```

   `[id, name, domain, category]`. The **id** is lowercase with dashes and must never change once released – existing links point to it. The **domain** is the official site; the logo is taken from it.
2. Run `npm run serve`, check that the tool and its logo show up.
3. Open a pull request.

Don't remove or rename ids. Old links would lose the tool.

## Change the code

```sh
npm install
npx playwright install chromium webkit
npm test && npm run e2e
```

- No build step and no runtime dependencies – keep it that way.
- Everything decoded from a link is untrusted. New fields go through `clean()` in [`site/stack.js`](site/stack.js) and get a unit test in [`test/stack.test.js`](test/stack.test.js).
- Render text with `textContent` (the `h()` helper does this), never `innerHTML`.
- New UI needs a browser test in [`e2e/`](e2e/); the accessibility check there must stay green.

## Report a bug or idea

Use the [issue forms](https://github.com/romanzdk/my-ai-stack/issues/new/choose). Report security problems privately – see [SECURITY.md](SECURITY.md).
