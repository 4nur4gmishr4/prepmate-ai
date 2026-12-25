const { chromium } = require("playwright");
// Screenshots and fixture data remain inside the isolated temporary directory.
const path = require("path");
const output = process.env.ROUNDCRAFT_FIXTURE_DIR;
const assert = require("node:assert/strict");
const base = "http://127.0.0.1:5173";
async function ready(url) {
  for (let i = 0; i < 60; i++) {
    try {
      let r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw Error("Local server not reachable " + url);
}
(async () => {
  await ready(base);
  await ready("http://127.0.0.1:8765/api/health");
  let browser;
  const outcomes = [];
  try {
    browser = await chromium.launch({
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
        : {}),
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
      headless: true,
    });
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(60_000);
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error("PAGE ERROR", e.message);
    });
    page.on("requestfailed", (r) =>
      console.warn("REQUEST FAILED", r.url(), r.failure()?.errorText),
    );
    page.on("response", (r) => {
      if (r.url().includes("/api/") && r.status() >= 400)
        console.warn("API ERROR", r.status(), r.url());
    });
    await page.route("**/*", (r) => {
      let u = new URL(r.request().url());
      if (
        u.hostname === "127.0.0.1" ||
        u.protocol === "data:" ||
        u.protocol === "blob:"
      )
        return r.continue();
      return r.abort();
    });
    const visit = async (path) => {
      await page.goto(base + path);
      await page.locator("h1").first().waitFor({ state: "visible" });
    };
    const consent = async () => {
      for (const e of await page.locator("input[type=checkbox]").all())
        if ((await e.isVisible()) && !(await e.isChecked())) await e.click();
    };
    const shot = async (name) => {
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({
        path: path.join(output, "roundcraft-real-" + name + ".png"),
        fullPage: true,
      });
    };
    await visit("/signup");
    await page.getByLabel("First name").fill("Synthetic");
    await page.getByLabel("Last name").fill("Candidate");
    await page
      .getByLabel("Email address")
      .fill("synthetic-" + Date.now() + "@example.test");
    await page.getByLabel("Password").fill("Example-Only123!");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/dashboard");
    await page.getByRole("heading", { level: 1 }).waitFor();
    outcomes.push("signup → workspace via real auth API");
    await shot("dashboard");
    if (!process.env.INTERVIEW_ONLY) {
      await visit("/resume");
      await consent();
      await page
        .locator("input[type=file]")
        .first()
        .setInputFiles(path.join(output, "roundcraft-synthetic-resume.docx"));
      await page
        .getByText("roundcraft-synthetic-resume.docx", { exact: false })
        .first()
        .waitFor();
      await consent();
      await page
        .getByRole("button", {
          name: /analy[sz]e resume|review resume|generate review/i,
        })
        .first()
        .click();
      await page
        .getByText("Synthetic local resume review.", { exact: false })
        .first()
        .waitFor();
      await page
        .getByRole("textbox", { name: /job description/i })
        .fill("Developer: TypeScript, Python, SQL");
      await consent();
      await page.getByRole("button", { name: /compare with job/i }).click();
      await page
        .getByText("Synthetic local role match.", { exact: false })
        .first()
        .waitFor();
      outcomes.push(
        "real DOCX parsing + AI-stubbed resume review and role comparison",
      );
      await shot("resume");
    }
    await visit("/interview/setup");
    await page.getByLabel("Company", { exact: true }).fill("Example Labs");
    await consent();
    await page
      .getByRole("button", { name: /generate practice session/i })
      .click();
    await page.waitForURL("**/interview/session");
    await page
      .getByText("Synthetic practice question 1", { exact: true })
      .waitFor();
    await shot("practice");
    for (let i = 0; i < 5; i++) {
      await page
        .getByText("Synthetic practice question " + (i + 1), { exact: true })
        .waitFor();
      if (i === 2) {
        await page.getByRole("button", { name: /skip question/i }).click();
        await page
          .getByText("Question skipped", { exact: false })
          .first()
          .waitFor();
      } else {
        await page
          .locator("textarea")
          .first()
          .fill(
            "Synthetic answer " +
              (i + 1) +
              ": verify input, preserve invariants and show useful errors.",
          );
        await consent();
        await page.getByRole("button", { name: /submit answer/i }).click();
        await page
          .getByText("Synthetic local integration feedback.", { exact: false })
          .first()
          .waitFor();
      }
      await page
        .getByRole("button", {
          name: i === 4 ? /review round/i : /next question/i,
        })
        .click();
      if (i === 0) {
        await page.reload();
        await page
          .getByText("Synthetic practice question 2", { exact: true })
          .waitFor();
      }
    }
    await consent();
    await page.getByRole("button", { name: /finish interview/i }).click();
    await page.waitForURL("**/feedback/**");
    await page
      .getByText("Synthetic local integration report.", { exact: false })
      .first()
      .waitFor();
    await shot("feedback");
    outcomes.push(
      "real DB and API: five questions, refresh recovery, one skip, finalize feedback",
    );
    await visit("/analytics");
    outcomes.push("analytics renders with real saved interview");
    await shot("analytics");
    await visit("/company-prep");
    const input = page.getByRole("textbox", { name: /company/i }).first();
    await input.fill("Example Labs");
    await consent();
    await page
      .getByRole("button", {
        name: /generate brief|generate guide|generate preparation/i,
      })
      .first()
      .click();
    await page
      .getByText("Synthetic local company guide.", { exact: false })
      .first()
      .waitFor();
    outcomes.push("company prep via real API with synthetic provider");
    if (!process.env.INTERVIEW_ONLY) {
      await visit("/resume");
      await page
        .getByText("roundcraft-synthetic-resume.docx", { exact: false })
        .first()
        .waitFor();
      await page
        .getByRole("button", { name: /delete resume|remove resume/i })
        .first()
        .click();
      const confirmation = page.getByRole("button", {
        name: /confirm deletion|confirm delete|yes, remove|delete stored resume/i,
      });
      if (await confirmation.count()) await confirmation.first().click();
      else {
        const dialog = page.getByRole("alertdialog");
        if (await dialog.count())
          await dialog.getByRole("button", { name: /delete/i }).click();
      }
      await page
        .getByText(/resume deleted/i)
        .first()
        .waitFor();
      outcomes.push("real resume deletion");
    }
    await visit("/settings");
    await page.setViewportSize({ width: 390, height: 844 });
    await shot("settings-mobile");
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      true,
    );
    outcomes.push("settings mobile renders without horizontal overflow");
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ outcomes, errors }, null, 2));
  } catch (e) {
    console.error("outcomes before failure", outcomes);
    throw e;
  } finally {
    await browser?.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
