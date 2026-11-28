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
  await noSeriousA11yIssues(page);
  await page.getByRole("button", { name: "Start my stack" }).click();
  await expect(page.getByRole("heading", { name: "Edit your stack" })).toBeVisible();
});

test("build a stack, share the link, open it elsewhere", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await page.getByLabel("Name").fill("Tester");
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

  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page).toHaveURL(/#s=[\w-]+$/);
  const url = page.url();

  const other = await context.newPage();
  await other.goto(url);
  await expect(other.getByRole("heading", { name: "Tester's AI stack" })).toBeVisible();
  await expect(other.getByText("Main coding agent")).toBeVisible();
  await expect(other.getByTitle("4/5")).toBeVisible();
  await expect(other.getByRole("heading", { name: "Used before" })).toBeVisible();
  await expect(other.getByText("<img src=x onerror=alert(1)>").first()).toBeVisible();
  await expect(other.locator("main img[src='x']")).toHaveCount(0);
  await expect(other.locator(".timeline li")).toHaveCount(4);
});

test("returning visitor can continue their last stack", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start my stack" }).click();
  await page.getByRole("button", { name: "Cursor" }).click();
  await expect(page).toHaveURL(/#s=/);
  await page.goto("/");
  await page.getByRole("link", { name: "Continue my last stack" }).click();
  await expect(page.locator(".card", { hasText: "Cursor" })).toBeVisible();
});

test("example stack renders and passes accessibility checks", async ({ page }) => {
  await page.goto("/#example");
  await expect(page.getByRole("heading", { name: "Alex's AI stack" })).toBeVisible();
  await expect(page).toHaveURL(/#s=/);
  await noSeriousA11yIssues(page);
});

test("broken link shows an error instead of crashing", async ({ page }) => {
  await page.goto("/#s=garbage");
  await expect(page.getByText("This link is broken or incomplete.")).toBeVisible();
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
  await expect(page.getByText("<b>bold</b>")).toBeVisible();
  await expect(page.getByRole("link", { name: "Evil" })).toHaveCount(0);
  await expect(page.locator(".card", { hasText: "Phish" }).locator(".domain")).toHaveText("evil.example");
  await expect(page.locator(".card")).toHaveCount(3);
  expect(await page.evaluate(() => window.pwned)).toBeUndefined();
});

test("no horizontal scroll on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/", "/#example"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
  await page.getByRole("button", { name: "Edit" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("an oversized link shows an error instead of freezing", async ({ page }) => {
  await page.goto("/");
  const url = await linkFor(page, { n: "x".repeat(3_000_000) });
  await page.goto(url);
  await expect(page.getByText("This link is broken or incomplete.")).toBeVisible();
});
