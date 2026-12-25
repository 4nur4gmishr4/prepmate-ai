import { expect } from '@playwright/test';

const now = new Date('2026-01-15T10:00:00Z').toISOString();
const user = {
  id: 'fixture-user',
  firstName: 'Practice',
  lastName: 'Candidate',
  email: 'candidate@example.invalid',
  createdAt: now,
};
function base64Json(value) { return Buffer.from(JSON.stringify(value)).toString('base64url'); }
const token = [
  base64Json({ alg: 'HS256', typ: 'JWT' }),
  base64Json({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 }),
  'not-a-real-signature',
].join('.');

const questions = [
  { id: 'fixture-q1', category: 'Technical', text: 'How would you validate a REST API request?', subPrompt: 'Explain validation and response codes.', timeLimit: 300, order: 1 },
  { id: 'fixture-q2', category: 'Technical', text: 'How does a database transaction preserve consistency?', subPrompt: 'Discuss an example.', timeLimit: 300, order: 2 },
  { id: 'fixture-q3', category: 'Behavioral', text: 'Describe how you respond to a failing test.', subPrompt: 'Explain your debugging steps.', timeLimit: 300, order: 3 },
  { id: 'fixture-q4', category: 'Technical', text: 'What makes a reliable API error response?', subPrompt: 'Discuss safe error messages.', timeLimit: 300, order: 4 },
  { id: 'fixture-q5', category: 'System Design', text: 'How would you design a task queue?', subPrompt: 'Explain retries and idempotency.', timeLimit: 300, order: 5 },
];
const feedback = {
  id: 'fixture-report', sessionId: 'fixture-session', overallScore: 82,
  overallAssessment: 'Synthetic coaching report for the automated test.',
  strengths: [{ title: 'Clear reasoning', description: 'The answer explains the essential concepts.' }],
  improvements: [{ title: 'Add concrete examples', description: 'Use one example per concept.' }],
  recommendedActions: [{ title: 'Review API validation', link: 'https://example.invalid/guide' }],
  vocalConfidenceData: [],
};
const resumeAnalysis = {
  atsScore: 72, impactScore: 75, brevityScore: 80, latexStructureScore: 80,
  overallSummary: 'Synthetic resume review: make achievements specific.',
  voiceSummary: 'Practice sample only.',
  strengths: ['Clear section headings'], weaknesses: ['Quantify one result'],
  metricsDetected: [], allLinksFound: [], projects: [], recommendedRoles: ['Software Engineer'],
  criticalFixes: ['Add measurable outcomes'],
};
const matchResult = {
  rejectionProbability: 33, matchScore: 67,
  topRejectionReasons: ['Provide evidence for the stated skill.'],
  gapReport: [{ missingSkill: 'SQL', importance: 'Medium', fixAction: 'Explain one query.' }],
  killRatioVerdict: 'Synthetic role comparison for the automated test.',
};
const companyResult = {
  company: 'Example Labs',
  description: 'Synthetic company preparation guide for the automated test.',
  corePhilosophy: [{ title: 'Reason clearly', desc: 'Explain decisions with examples.', icon: 'Brain' }],
  targetedScenarios: [{ title: 'API design', desc: 'Practice validating inputs.', category: 'Technical', time: '30 minutes' }],
};

/** API-only mock fixture, never a real network or model call. Unknown APIs cause explicit assertion failure. */
export async function installMockApi(page) {
  const state = { resume: null, session: null, finalized: false, signedIn: false, forceUnauthorized: false,
    requests: [], errors: [], answers: [], setupCalls: 0, finalizeCalls: 0 };
  const origin = 'http://127.0.0.1:4173';
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort('blockedbyclient');
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const pathname = url.pathname.slice(4), method = request.method(), path = method + ' ' + pathname;
    const body = () => request.postDataJSON();
    const json = (data, status = 200) => route.fulfill({ status, json: data });
    const consent = () => {
      if (body()?.consent !== true) state.errors.push('Missing explicit consent: ' + path);
    };
    state.requests.push(path);
    if (path === 'POST /auth/login') {
      if (body()?.email !== user.email || body()?.password !== 'FixturePassword123') {
        return json({ detail: 'Invalid email or password.' }, 401);
      }
      state.signedIn = true;
      return json({ access_token: token, token_type: 'bearer', user });
    }
    if (path === 'GET /health') return json({ status: 'healthy' });
    if (!state.signedIn || state.forceUnauthorized || request.headers().authorization !== 'Bearer ' + token) {
      if (!state.forceUnauthorized && state.signedIn) state.errors.push('Missing or incorrect auth: ' + path);
      return json({ detail: 'Not authenticated' }, 401);
    }
    if (path === 'GET /auth/me') return json(user);
    if (path === 'GET /analytics/history') return json(state.finalized ? [ {
      id: 'fixture-session', role: state.session.role, company: state.session.company,
      persona: state.session.persona, score: 82, duration: 180, status: 'completed', createdAt: now,
    }] : []);
    if (path === 'GET /analytics/readiness') return json({ readinessScore: state.finalized ? 82 : 0, trend: 0, criticalGaps: 0, avgResolutionTime: '3m' });
    if (path === 'GET /analytics/weaknesses') return json({ topics: [] });
    if (path === 'GET /resume/latest') return json(state.resume);
    if (path === 'GET /resume/skills') return json({ skills: state.resume?.skills ?? [], fileName: state.resume?.fileName ?? null });
    if (path === 'POST /resume/upload') {
      const uploaded = request.postData() || '';
      if (!uploaded.includes('practice-fixture.pdf')) state.errors.push('Missing fixture upload');
      if (!/name="consent"\r?\n\r?\ntrue(?:\r?\n|$)/.test(uploaded)) { state.errors.push('Missing multipart upload consent'); return json({ detail: 'Upload consent required' }, 422); }
      state.resume = { id: 'fixture-resume', fileName: 'practice-fixture.pdf', fileSize: '0.01 MB', fileSizeBytes: 1000,
        skills: ['TypeScript', 'Python'], uploadedAt: now, analysis: null };
      return json(state.resume);
    }
    if (path === 'POST /resume/analyze/fixture-resume') { consent(); state.resume.analysis = resumeAnalysis; return json(resumeAnalysis); }
    if (path === 'POST /resume/match/fixture-resume') { consent(); return json(matchResult); }
    if (path === 'DELETE /resume/fixture-resume') { state.resume = null; return route.fulfill({ status: 204 }); }
    if (path === 'POST /interview/setup') {
      consent(); state.setupCalls++;
      state.session = { sessionId: 'fixture-session', status: 'active', role: body().role, company: body().company,
        persona: body().persona, rigorLevel: body().rigorLevel, questions, answers: state.answers };
      return json({ sessionId: state.session.sessionId, status: 'active', questionCount: questions.length });
    }
    if (path === 'GET /interview/fixture-session/questions') return json(questions);
    if (path === 'GET /interview/fixture-session/session') return json({ ...state.session, status: state.finalized ? 'completed' : 'active' });
    if (method === 'POST' && pathname.startsWith('/interview/answer/')) {
      const id = pathname.split('/').at(-1), answer = body();
      if (!answer.skipped) consent();
      if (!questions.some(q => q.id === id)) state.errors.push('Unknown question');
      state.answers.push({ id: 'fixture-answer-' + id, questionId: id, text: answer.text, confidence: answer.skipped ? 'medium' : answer.confidence,
        duration: answer.duration, score: answer.skipped ? 0 : 82, feedback: answer.skipped ? 'Skipped. Try this question again in a future session.' : 'Synthetic answer feedback.', skipped: answer.skipped ?? false });
      return json({ status: 'submitted', score: answer.skipped ? 0 : 82, feedback: answer.skipped ? 'Skipped. Try this question again in a future session.' : 'Synthetic answer feedback.', strengths: answer.skipped ? [] : ['Clear reasoning'], improvements: answer.skipped ? [] : ['Add examples'] });
    }
    if (path === 'POST /interview/fixture-session/finalize') {
      consent(); state.finalizeCalls++; state.finalized = true; return json(feedback);
    }
    if (path === 'GET /interview/fixture-session/feedback') return state.finalized ? json(feedback) : json({ detail: 'Feedback pending' }, 409);
    if (method === 'GET' && pathname.startsWith('/interview/company/')) {
      if (url.searchParams.get('consent') !== 'true') state.errors.push('Missing company guide consent');
      return json(companyResult);
    }
    state.errors.push('Unexpected API: ' + path);
    return json({ detail: 'Unexpected mock request' }, 404);
  });
  return state;
}

export async function signIn(page, { failFirst = false } = {}) {
  await page.goto('/login');
  const email = page.locator('input[type=email]').first();
  const password = page.locator('input[type=password]').first();
  const submit = page.locator('form').getByRole('button', { name: /sign in|log in|continue/i });
  await email.fill(user.email);
  await password.fill(failFirst ? 'WrongFixturePassword' : 'FixturePassword123');
  await submit.click();
  if (failFirst) {
    await expect(page.getByText('Invalid email or password.', { exact: false })).toBeVisible();
    await password.fill('FixturePassword123');
    await submit.click();
  }
  await expect(page).toHaveURL(/\/dashboard/);
}

export async function acceptConsent(page) {
  // Explicit processing consent controls may be displayed as an inline checkbox.
  for (const box of await page.getByRole('checkbox').all()) {
    if (await box.isVisible() && await box.isEnabled() && !(await box.isChecked())) {
      // Consent can be acknowledged once and removed from the DOM.
      await box.click();
    }
  }
}

export function verifyMock(state) {
  expect(state.errors).toEqual([]);
}
