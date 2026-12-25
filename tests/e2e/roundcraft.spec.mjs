import { test, expect } from '@playwright/test';
import { installMockApi, signIn, acceptConsent, verifyMock } from './mock-api.mjs';
import fs from 'node:fs/promises';

const output = 'tests/e2e/artifacts';
const answerText = 'Validate input at the API boundary, report useful errors, and use transactions where state must remain consistent.';

async function screenshot(page, name) {
  await fs.mkdir(output, { recursive: true });
  await page.screenshot({ path: output + '/mock-' + name + '.png', fullPage: true, animations: 'disabled' });
}

test('landing renders at desktop and mobile without horizontal overflow', async ({ page }) => {
  const state = await installMockApi(page);
  await page.goto('/');
  await expect(page.getByText('Roundcraft', { exact: false }).first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await screenshot(page, 'landing-desktop');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await screenshot(page, 'landing-mobile');
  verifyMock(state);
});

test('protected route redirects, failed login is visible, valid login works, 401 clears session', async ({ page }) => {
  const state = await installMockApi(page);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login/);
  await signIn(page, { failFirst: true });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await screenshot(page, 'dashboard');
  state.forceUnauthorized = true;
  // Force a data fetch after invalidating the synthetic session.
  await page.goto('/analytics');
  await expect(page).toHaveURL(/\/login/);
  verifyMock(state);
});

test('resume upload, consent-gated review and real deletion contract', async ({ page }) => {
  const state = await installMockApi(page);
  await signIn(page);
  await page.goto('/resume');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await acceptConsent(page);
  await expect(page.locator('input[type=file]').first()).toBeEnabled();
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'practice-fixture.pdf', mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n% Synthetic browser-test fixture only\n%%EOF'),
  });
  await expect(page.getByText('practice-fixture.pdf', { exact: false }).first()).toBeVisible();
  await acceptConsent(page);
  await page.getByRole('button', { name: /analy[sz]e resume|review resume|generate review/i }).first().click();
  await expect(page.getByText('Synthetic resume review: make achievements specific.', { exact: false }).first()).toBeVisible();
  await page.getByRole('textbox', { name: /job description/i }).fill('Software Engineer: TypeScript, Python and SQL.');
  await acceptConsent(page);
  await page.getByRole('button', { name: /compare with job|compare resume|match/i }).first().click();
  await expect(page.getByText('Synthetic role comparison for the automated test.', { exact: false }).first()).toBeVisible();
  await screenshot(page, 'resume-review');
  const deleteButton = page.getByRole('button', { name: /delete resume|remove resume|delete|remove/i }).first();
  page.on('dialog', dialog => dialog.accept());
  await deleteButton.click();
  const confirm = page.getByRole('button', { name: /confirm deletion|yes, remove|delete resume/i });
  if (await confirm.count() && await confirm.first().isVisible()) await confirm.first().click();
  await expect.poll(() => state.resume).toBe(null);
  verifyMock(state);
});

test('five-question interview finalizes exactly once and displays saved feedback', async ({ page }) => {
  test.setTimeout(180_000);
  const state = await installMockApi(page);
  await signIn(page);
  await page.goto('/interview/setup');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('textbox', { name: 'Company', exact: true }).fill('Example Labs');
  await acceptConsent(page);
  await page.getByRole('button', { name: /generate practice session|start (practice|session|interview)|begin (practice|session|interview)/i }).first().click();
  await expect(page.getByText('How would you validate a REST API request?', { exact: false }).first()).toBeVisible();
  await screenshot(page, 'interview');
  await checkViewportWidths(page);
  for (let i = 0; i < 5; i++) {
    if (i === 2) {
      await page.getByRole('button', { name: /skip question/i }).click();
      await expect(page.getByText('Question skipped', { exact: false }).first()).toBeVisible();
    } else {
      await page.locator('textarea').first().fill(answerText + ' Example ' + (i + 1) + '.');
      await acceptConsent(page);
      await page.getByRole('button', { name: /submit (answer|response)|evaluate answer|submit/i }).first().click();
      await expect(page.getByText('Synthetic answer feedback.', { exact: false }).first()).toBeVisible();
    }
    const next = i === 4
      ? page.getByRole('button', { name: /review round|complete|view (results|report|feedback)|finalize/i }).first()
      : page.getByRole('button', { name: /next (question|answer)|continue/i }).first();
    await next.click();
    if (i === 0) {
      await page.reload();
      await expect(page.getByText('How does a database transaction preserve consistency?', { exact: false }).first()).toBeVisible();
    }
  }
  await acceptConsent(page);
  await page.getByRole('button', { name: /finish interview/i }).click();
  await expect(page.getByText('Synthetic coaching report for the automated test.', { exact: false }).first()).toBeVisible();
  await screenshot(page, 'session-feedback');
  const downloadReady = page.waitForEvent('download');
  await page.getByRole('button', { name: /export report/i }).click();
  const download = await downloadReady;
  expect(download.suggestedFilename()).toBe('roundcraft-session-review.txt');
  const reportText = await fs.readFile(await download.path(), 'utf8');
  expect(reportText).toContain('Synthetic coaching report');
  expect(reportText).toContain('not hiring predictions');
  await checkViewportWidths(page);
  const completedFeedbackUrl = page.url();
  await page.reload();
  await expect(page.getByText('Synthetic coaching report for the automated test.', { exact: false }).first()).toBeVisible();
  expect(page.url()).toBe(completedFeedbackUrl);
  expect(state.setupCalls).toBe(1);
  expect(state.answers).toHaveLength(5);
  expect(state.answers[2].skipped).toBe(true);
  expect(state.answers[2].score).toBe(0);
  expect(state.finalizeCalls).toBe(1);
  verifyMock(state);
});


test('company preparation requires consent and shows generated guide', async ({ page }) => {
  const state = await installMockApi(page);
  await signIn(page);
  await page.goto('/company-prep');
  const company = page.getByRole('textbox', { name: /company/i }).first();
  await company.fill('Example Labs');
  await acceptConsent(page);
  await page.getByRole('button', { name: /generate brief|generate guide|generate preparation/i }).first().click();
  await expect(page.getByText('Synthetic company preparation guide for the automated test.', { exact: false }).first()).toBeVisible();
  await screenshot(page, 'company-prep');
  verifyMock(state);
});


const widths = [1440, 390, 320];
async function checkViewportWidths(page) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    // Layout is synchronous after viewport change; allow one rendering frame.
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const actual = await page.evaluate(() => ({
      viewport: innerWidth, document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }));
    expect(actual.document, 'horizontal document overflow at ' + width + 'px').toBeLessThanOrEqual(actual.viewport + 1);
    expect(actual.body, 'horizontal body overflow at ' + width + 'px').toBeLessThanOrEqual(actual.viewport + 1);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

const publicPaths = ['/', '/login', '/signup', '/forgot', '/terms', '/privacy', '/cookie-policy',
  '/system-design', '/behavioral', '/blog', '/help', '/contact', '/careers', '/about', '/not-a-roundcraft-route'];
const workspacePaths = ['/dashboard', '/resume', '/interview/setup', '/analytics', '/settings', '/company-prep'];

test('all public, auth and static routes are responsive at 1440, 390 and 320px', async ({ page }) => {
  test.setTimeout(180_000);
  const state = await installMockApi(page);
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  for (const route of publicPaths) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 }).first(), route).toBeVisible();
    await checkViewportWidths(page);
    await screenshot(page, 'route-' + (route.slice(1).replaceAll('/', '-') || 'home'));
  }
  expect(errors).toEqual([]);
  verifyMock(state);
});

test('all workspace navigation routes render at 1440, 390 and 320px', async ({ page }) => {
  test.setTimeout(180_000);
  const state = await installMockApi(page);
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await signIn(page);
  for (const route of workspacePaths) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 }).first(), route).toBeVisible();
    await checkViewportWidths(page);
    await screenshot(page, 'route-' + (route.slice(1).replaceAll('/', '-') || 'home'));
  }
  expect(errors).toEqual([]);
  verifyMock(state);
});

test('keyboard focus is visible and theme persists through reload', async ({ page }) => {
  const state = await installMockApi(page);
  await page.goto('/');
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => {
    const element = document.activeElement;
    return { visible: !!element?.matches(':focus-visible'), tag: element?.tagName, outline: element ? getComputedStyle(element).outlineStyle : '' };
  });
  expect(focused.visible).toBe(true);
  expect(focused.tag).toMatch(/A|BUTTON|INPUT/);
  expect(focused.outline).not.toBe('none');
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await screenshot(page, 'landing-dark');
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  verifyMock(state);
});
