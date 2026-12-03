import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Keep tests hermetic: no logos or analytics from the network, so logos fall back to letters.
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  page.problems = [];
  page.on("pageerror", (e) => page.problems.push(e.message));
  page.on("console", (m) => /Content Security Policy|Refused to/.test(m.text()) && page.problems.push(m.text()));
});

test.afterEach(async ({ page }) => {
  expect(page.problems).toEqual([]);
});

const linkFor = (page, stack) =>
  page.evaluate(async (s) => {
    const { encode } = await import("/codec.js");
    return "/#s=" + (await encode(s));
  }, stack);

async function noSeriousA11yIssues(page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => ["serious", "critical"].includes(v.impact)).map((v) => v.id)).toEqual([]);
}

test("landing explains the idea and starts a stack", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your AI stack, one link.");
  for (const step of ["Pick your tools", "Rate and note", "Share one link"])
    await expect(page.getByRole("heading", { name: step })).toBeVisible();
  await expect(page.locator("ol.steps")).toHaveAttribute("role", "list");
  await expect(page.getByText("For anyone who uses AI tools and wants to share them: to inspire others, get feedback on their setup and keep getting better.")).toBeVisible();
  await noSeriousA11yIssues(page);
  await expect(page.locator('a[href="#example"]')).toHaveCount(1);
  await page.getByRole("link", { name: "Alex · Example stack – backend developer · See the full stack" }).click();
  await expect(page.getByRole("heading", { name: "Alex's AI stack" })).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await expect(page.getByRole("heading", { name: "Edit your stack" })).toBeVisible();
});

test("build a stack, share the link, open it elsewhere", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Tester");
  await page.getByRole("button", { name: "Claude Code" }).click();
  await page.getByRole("searchbox", { name: "Search tools" }).fill("n8n");
  await page.getByRole("button", { name: "n8n", exact: true }).click();
  await page.getByText("Missing a tool? Add your own").click();
  await page.getByPlaceholder("Tool name").fill("<img src=x onerror=alert(1)>");
  await page.getByRole("button", { name: "Add", exact: true }).click();

  await page.getByRole("button", { name: "4 of 5" }).first().click();
  await page.getByLabel("Note").first().fill("Main coding agent");
  await page.getByLabel("Stopped").nth(1).fill("2026-10");
  await page.keyboard.press("Tab");
  await noSeriousA11yIssues(page);

  await page.getByRole("button", { name: "Back to stack" }).click();
  await expect(page).toHaveURL(/#s=[\w-]+$/);
  const url = page.url();

  const other = await context.newPage();
  await other.goto(url);
  await expect(other.getByRole("heading", { name: "Tester's AI stack" })).toBeVisible();
  await other.getByRole("button", { name: /^Claude Code/ }).click();
  await expect(other.getByRole("dialog").getByText("Main coding agent")).toBeVisible();
  await expect(other.getByRole("dialog").getByTitle("4/5")).toBeVisible();
  await other.keyboard.press("Escape");
  await expect(other.locator(".tile.gone")).toHaveCount(1);
  await expect(other.getByText("<img src=x onerror=alert(1)>").first()).toBeVisible();
  await expect(other.locator("main img[src='x']")).toHaveCount(0);
  await expect(other.locator(".timeline li")).toHaveCount(1);
});

test("returning visitor can continue their last stack", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await page.getByRole("button", { name: "Cursor" }).click();
  await expect(page).toHaveURL(/#s=/);
  await page.goto("/");
  await page.getByRole("link", { name: "Continue my last stack" }).click();
  await expect(page.locator(".tile", { hasText: "Cursor" })).toBeVisible();
});

test("example stack renders and passes accessibility checks", async ({ page }) => {
  await page.goto("/#example");
  await expect(page.getByRole("heading", { name: "Alex's AI stack" })).toBeVisible();
  await expect(page).toHaveURL(/#s=/);
  await noSeriousA11yIssues(page);
});

test("broken link shows an error instead of crashing", async ({ page }) => {
  await page.goto("/#s=garbage");
  await expect(page.getByRole("alert")).toContainText("Ask the sender for the full link");
});

test("hostile link content is ignored or shown as text", async ({ page }) => {
  await page.goto("/");
  const url = await linkFor(page, {
    n: "<script>window.pwned=1</script>",
    t: [
      { i: "constructor" },
      null,
      { n: "Evil", d: "javascript:alert(1)", c: "toString", r: 999, f: "<b>", m: "<b>bold</b>" },
      { i: "cursor", u: "__proto__" },
      { n: "Phish", d: "evil.example" },
    ],
  });
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("<script>");
  await expect(page.locator(".tile")).toHaveCount(3);
  await page.getByRole("button", { name: /^Evil/ }).click();
  await expect(page.getByRole("dialog").getByText("<b>bold</b>")).toBeVisible();
  await expect(page.getByRole("link", { name: "Evil" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".tile", { hasText: "Phish" }).locator(".domain")).toHaveText("evil.example");
  await page.getByRole("button", { name: /^Phish/ }).click();
  await expect(page.getByRole("dialog").locator(".domain")).toHaveText("evil.example");
  expect(await page.evaluate(() => window.pwned)).toBeUndefined();
});

test("no horizontal scroll on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/", "/#example"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
  await page.getByRole("button", { name: "Edit" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("an oversized link shows an error instead of freezing", async ({ page }) => {
  await page.goto("/");
  const url = await linkFor(page, { n: "x".repeat(3_000_000) });
  await page.goto(url);
  await expect(page.getByRole("alert")).toHaveText("This link is too large to open.");
});

test("keyboard focus stays on the control you used", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  const pick = page.getByRole("button", { name: "Cursor", exact: true });
  await pick.focus();
  await page.keyboard.press("Enter");
  await expect(pick).toBeFocused();
  await expect(pick).toHaveAttribute("aria-pressed", "true");
  const star = page.getByRole("button", { name: "3 of 5" });
  await star.focus();
  await page.keyboard.press("Enter");
  await expect(star).toBeFocused();
  await expect(star).toHaveAttribute("aria-pressed", "true");
});

test("typed month like 03/2025 is kept, nonsense is flagged", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await page.getByRole("button", { name: "Cursor" }).click();
  const since = page.getByLabel("Since");
  await since.evaluate((el) => { el.type = "text"; });
  await since.fill("03/2025");
  await since.press("Tab");
  await page.getByRole("button", { name: "Back to stack" }).click();
  await page.getByRole("button", { name: /^Cursor/ }).click();
  await expect(page.getByRole("dialog")).toContainText("since Mar 2025");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Edit" }).click();
  const stopped = page.getByLabel("Stopped");
  await stopped.evaluate((el) => { el.type = "text"; });
  await stopped.fill("soon");
  await stopped.press("Tab");
  await expect(stopped).toHaveAttribute("aria-invalid", "true");
});

test("dark mode passes accessibility checks", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/#example");
  await expect(page.getByRole("heading", { name: "Alex's AI stack" })).toBeVisible();
  await noSeriousA11yIssues(page);
  await page.getByRole("button", { name: /^Claude Code/ }).click();
  await noSeriousA11yIssues(page);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Edit" }).click();
  await noSeriousA11yIssues(page);
});

test("logo fallbacks keep their size under the CSP (Safari too)", async ({ page }) => {
  await page.goto("/#example");
  const size = async (sel) => {
    const el = page.locator(sel).first();
    await expect(el).toBeVisible();
    return Math.round((await el.boundingBox()).width);
  };
  expect(await size(".timeline .logo.letter")).toBe(18);
  await page.getByRole("button", { name: "Edit" }).click();
  expect(await size(".pick .logo.letter")).toBe(20);
});

test("long unbroken names do not push the page sideways on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const url = await linkFor(page, { n: "N".repeat(60), b: "B".repeat(200), t: [{ n: "T".repeat(60), m: "M".repeat(500) }] });
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("custom tool: website without https is accepted, blank name is not", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
  await page.getByText("Missing a tool? Add your own").click();
  await page.getByLabel("Tool name").fill("   ");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator(".edit-row")).toHaveCount(0);
  await expect(page.getByLabel("Tool name")).toBeFocused();
  await page.getByLabel("Tool name").fill("My Tool");
  await page.getByLabel("Website (optional)").fill("example.com");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Back to stack" }).click();
  await page.getByRole("button", { name: /^My Tool/ }).click();
  await expect(page.getByRole("dialog").locator(".domain")).toHaveText("example.com");
});

test("viewing and copying someone's link keeps your own last stack", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await page.getByRole("button", { name: "Cursor", exact: true }).click();
  await expect(page).toHaveURL(/#s=/);
  const own = new URL(page.url()).hash;
  await page.goto("/#example");
  await page.getByRole("button", { name: "Copy share link" }).click();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Continue my last stack" })).toHaveAttribute("href", new RegExp(own.slice(1)));
});

test("damaged links: trailing punctuation still works, the rest says broken", async ({ page }) => {
  await page.goto("/");
  const good = await linkFor(page, { n: "Ok", t: [{ i: "cursor" }] });
  await page.goto(good + ").");
  await expect(page.getByRole("heading", { name: "Ok's AI stack" })).toBeVisible();
  for (const bad of ["/#s=", "/#s=!!!", await linkFor(page, [1, 2])]) {
    await page.goto("/");
    await page.goto(bad);
    await expect(page.getByRole("alert")).toContainText("This link is broken or incomplete.");
  }
});

test("Stopped typed as text and then Back to stack works on the first click", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await page.getByRole("button", { name: "Cursor", exact: true }).click();
  const stopped = page.getByLabel("Stopped");
  await stopped.evaluate((el) => { el.type = "text"; });
  await stopped.fill("2026-10");
  await page.getByRole("button", { name: "Back to stack" }).click();
  await expect(page.locator(".tile.gone", { hasText: "Cursor" })).toBeVisible();
});

test("search keeps the same input while typing and announces matches", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  const search = page.getByRole("searchbox", { name: "Search tools" });
  await search.evaluate((el) => { window.searchEl = el; });
  await search.pressSequentially("zzz");
  expect(await search.evaluate((el) => el === window.searchEl)).toBe(true);
  await expect(page.locator("#picker [role=status]").first()).toHaveText("No tools match – add your own below.");
});

test("custom form: bad website and duplicate name are explained, form stays open", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await page.getByText("Missing a tool? Add your own").click();
  await page.getByLabel("Tool name").fill("Mine");
  await page.getByLabel("Website (optional)").fill("foo bar");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Use a domain like example.com.")).toBeVisible();
  await expect(page.locator(".edit-row")).toHaveCount(0);
  await page.getByLabel("Website (optional)").fill("mine.dev");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator(".edit-row")).toHaveCount(1);
  await expect(page.getByLabel("Tool name")).toBeFocused();
  await page.getByLabel("Tool name").fill("Mine");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Mine is already in your stack.")).toBeVisible();
  await expect(page.locator(".edit-row")).toHaveCount(1);
});

test("own tool: name and website can be changed after adding", async ({ page }) => {
  await page.goto("/");
  await page.goto(await linkFor(page, { t: [{ n: "Mine", d: "mine.dev" }, { n: "Other" }, { i: "cursor" }] }));
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByLabel("Cursor: Name")).toHaveCount(0);
  await noSeriousA11yIssues(page);
  const name = page.getByLabel("Mine: Name");
  await name.fill("Other");
  await name.press("Tab");
  await expect(page.getByText("Other is already in your stack.")).toBeVisible();
  await name.fill("   ");
  await name.press("Tab");
  await expect(page.getByText("Enter a name.")).toBeVisible();
  await name.fill("Renamed");
  await name.press("Tab");
  await expect(page.getByLabel("Renamed: Website")).toBeFocused();
  await page.getByLabel("Renamed: Website").fill("foo bar");
  await page.getByLabel("Renamed: Website").press("Tab");
  await expect(page.getByText("Use a domain like example.com.")).toBeVisible();
  await page.getByLabel("Renamed: Website").fill("https://renamed.io/x");
  await page.getByLabel("Renamed: Website").press("Tab");
  await expect(page.getByLabel("Renamed: how much")).toBeFocused();
  await page.getByRole("button", { name: "Back to stack" }).click();
  await page.getByRole("button", { name: /^Renamed/ }).click();
  await expect(page.getByRole("dialog").locator(".domain")).toHaveText("renamed.io");
  await expect.poll(() => page.evaluate(async () => (await (await import("/codec.js")).decode(location.hash.slice(3))).t[0]))
    .toMatchObject({ n: "Renamed", d: "renamed.io" });
});

test("stopped before since is refused with a message", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await page.getByRole("button", { name: "Cursor", exact: true }).click();
  await page.getByLabel("Since").fill("2026-05");
  await page.getByLabel("Since").press("Tab");
  await page.getByLabel("Stopped").fill("2025-01");
  await page.getByLabel("Stopped").press("Tab");
  await expect(page.getByText("Stopped must be after Since.")).toBeVisible();
  await expect(page.getByLabel("Stopped")).toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Back to stack" }).click();
  await expect(page.locator(".tile.gone")).toHaveCount(0);
});

test("removing a tool moves focus to the next row", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await page.getByRole("button", { name: "Cursor", exact: true }).click();
  await page.getByRole("button", { name: "n8n", exact: true }).click();
  await page.getByRole("button", { name: "Remove Cursor" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Remove n8n" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: /2\. Rate and comment/ })).toBeFocused();
});

test("a foreign value in local storage is not offered as your stack", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("my-ai-stack:own", "https://evil.example/#s=abc"));
  await page.reload();
  await expect(page.getByRole("link", { name: "Continue my last stack" })).toHaveCount(0);
});

test("category wall: real categories with icons, most used first, dropped stays in its category", async ({ page }) => {
  await page.goto("/");
  const url = await linkFor(page, { n: "Wall", t: [
    { i: "codex", u: "t" },
    { i: "cursor", u: "d", f: "2024-01", e: "2025-01" },
    { i: "claude-code", u: "d", m: "Main agent" },
    { i: "n8n", u: "r" },
    { i: "midjourney", e: "2025-01" },
  ] });
  await page.goto(url);
  const bands = page.locator(".band");
  await expect(bands.locator("h2")).toHaveText([/^Coding/, /^Automation/, /^Image/]);
  await expect(bands.locator(".band-label svg")).toHaveCount(3);
  await expect(bands.first().locator(".count")).toHaveText("2 in use");
  await expect(page.getByRole("heading", { name: "Image", exact: true })).toBeVisible();
  const coding = bands.first().locator(".tile");
  await expect(coding).toHaveText([/Claude Code.*Daily driver/, /OpenAI Codex.*Tried/, /Cursor.*Dropped/]);
  await expect(coding.nth(2)).toHaveClass(/gone/);
  await expect(page.getByRole("button", { name: "Claude Code Daily driver", exact: true })).toHaveAccessibleDescription("Has a note");
  await expect(page.getByText("3 tools in use · 2 dropped")).toBeVisible();
  await expect(page.locator(".timeline li")).toHaveCount(3);
  await expect(page.getByRole("heading", { name: "Coding 2 in use" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Cursor/ })).toHaveAttribute("aria-haspopup", "dialog");
  await page.getByRole("button", { name: /^Cursor/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Dropped (was daily driver) · Jan 2024 – Jan 2025");
});

test("tile opens a dialog with the details; Esc closes it and focus returns", async ({ page }) => {
  await page.goto("/#example");
  const tile = page.getByRole("button", { name: /^Claude Code/ });
  await tile.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Claude Code" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Main coding agent.");
  await expect(dialog).toContainText("Coding");
  await expect(dialog).toContainText("Daily driver · since Mar 2025");
  await expect(dialog.getByRole("link", { name: "Claude Code" })).toHaveAttribute("rel", "noopener noreferrer nofollow");
  await noSeriousA11yIssues(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(tile).toBeFocused();
});

test("a long note fits in the dialog on a short landscape phone", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 300 });
  await page.goto("/");
  await page.goto(await linkFor(page, { t: [{ i: "cursor", m: "word ".repeat(100) }] }));
  await page.getByRole("button", { name: /^Cursor/ }).click();
  const box = await page.getByRole("dialog").boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(300);
});

test("stars, chips and remove are big enough to tap (44 px)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await page.getByRole("button", { name: "Cursor", exact: true }).click();
  for (const el of [page.getByRole("button", { name: "1 of 5" }), page.getByRole("button", { name: "Remove Cursor" }), page.locator(".chip").first()]) {
    const box = await el.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  const long = "A very long custom tool name that wraps";
  await page.getByText("Missing a tool? Add your own").click();
  await page.getByRole("textbox", { name: "Tool name" }).fill(long);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  for (const name of ["Cursor", long]) {
    for (const width of [320, 360, 412, 540]) {
      await page.setViewportSize({ width, height: 740 });
      const rating = page.getByRole("group", { name: `${name}: rating` });
      const first = await rating.getByRole("button", { name: "1 of 5" }).boundingBox();
      const last = await rating.getByRole("button", { name: "5 of 5" }).boundingBox();
      const remove = await page.getByRole("button", { name: `Remove ${name}` }).boundingBox();
      expect(last.y, `stars on one line at ${width} px`).toBeCloseTo(first.y, 0);
      expect(remove.x + remove.width, `✕ inside the screen at ${width} px`).toBeLessThanOrEqual(width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
});

test("on a phone, skip to rating jumps past the tool list; on desktop it is hidden", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await expect(page.getByRole("button", { name: "Skip to rating" })).toHaveCount(0);
  await page.getByRole("button", { name: "Cursor", exact: true }).click();
  await page.getByRole("button", { name: "Skip to rating" }).click();
  const rate = page.getByRole("heading", { name: /^2\. Rate and comment/ });
  await expect(rate).toBeFocused();
  await expect(rate).toBeInViewport();
  const toolbar = await page.locator(".toolbar").boundingBox();
  expect((await rate.boundingBox()).y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
  await expect(page).toHaveURL(/#s=[\w-]+$/);
  await page.setViewportSize({ width: 1024, height: 740 });
  await expect(page.getByRole("button", { name: "Skip to rating" })).toBeHidden();
});

test("unknown pages show a 404 with a way back", async ({ page }) => {
  // On GitHub Pages the site lives under /my-ai-stack/, and 404.html is served at any depth.
  await page.route(/127\.0\.0\.1:4173\/my-ai-stack\//, (route) => route.continue({ url: route.request().url().replace("/my-ai-stack/", "/") }));
  await page.goto("/404.html");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  expect(await page.evaluate(() => getComputedStyle(document.body).margin)).toBe("0px");
  await noSeriousA11yIssues(page);
  await page.getByRole("link", { name: "Go to My AI Stack" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your AI stack, one link.");
});

test("edit page has the site header and a way back to the stack", async ({ page }) => {
  await page.goto("/#example");
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("heading", { name: "Edit your stack" })).toBeVisible();
  await page.getByRole("button", { name: "Back to stack" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alex's AI stack");
  await page.getByRole("link", { name: "My AI Stack" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your AI stack, one link.");
});

test("analytics events carry only fixed names, never the stack", async ({ page }) => {
  await page.addInitScript(() => { window.sent = []; window.goatcounter = { count: (v) => window.sent.push(v) }; });
  await page.goto("/#example");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Alex");
  const sent = await page.evaluate(() => window.sent);
  expect(sent.map((v) => v.path)).toEqual(["open-example"]);
  expect(JSON.stringify(sent)).not.toContain("Alex");
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  expect(await page.evaluate(() => window.sent.map((v) => v.path))).toEqual(["start-stack"]);
});

test("opening someone else's stack link is counted, your own link is not", async ({ context, page }) => {
  await context.addInitScript(() => { window.sent = []; window.goatcounter = { count: (v) => window.sent.push(v) }; });
  await page.goto("/#example");
  await expect(page).toHaveURL(/#s=/);
  const link = page.url();
  const visitor = await context.newPage();
  await visitor.goto(link);
  await expect(visitor.getByRole("heading", { level: 1 })).toContainText("Alex");
  expect(await visitor.evaluate(() => window.sent.map((v) => v.path))).toEqual(["open-shared"]);
  await visitor.evaluate((own) => localStorage.setItem("my-ai-stack:own", own), new URL(link).pathname + new URL(link).hash);
  const owner = await context.newPage();
  await owner.goto(link);
  await expect(owner.getByRole("heading", { level: 1 })).toContainText("Alex");
  expect(await owner.evaluate(() => window.sent)).toEqual([]);
});

test("footer has contact, trademark note and privacy details", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "romanzdk@gmail.com" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toContainText("not affiliated");
  await page.getByText("Privacy", { exact: true }).click();
  await expect(page.getByRole("link", { name: "ÚOOÚ" })).toBeVisible();
});
