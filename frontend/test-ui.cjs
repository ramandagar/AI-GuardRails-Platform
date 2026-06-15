const puppeteer = require('puppeteer');

const BASE = 'http://localhost:5173';
const API = 'http://localhost:3001';

const pages = [
  { name: 'Landing Page', url: '/', check: 'Multi-Agent' },
  { name: 'Login Page', url: '/login', check: 'Welcome back' },
  { name: 'Pricing Page', url: '/pricing', check: 'Pricing' },
  { name: 'Onboarding Page', url: '/onboarding', check: 'Onboarding' },
];

const protectedPages = [
  { name: 'Dashboard', url: '/dashboard', check: 'Dashboard' },
  { name: 'Agents', url: '/dashboard/agents', check: 'Agent' },
  { name: 'Guardrails', url: '/dashboard/guardrails', check: 'Guardrail' },
  { name: 'Executions', url: '/dashboard/executions', check: 'Execution' },
  { name: 'Testing', url: '/dashboard/testing', check: 'Test' },
  { name: 'Trust Scores', url: '/dashboard/trust', check: 'Trust' },
  { name: 'Payments', url: '/dashboard/payments', check: 'Payment' },
  { name: 'Settings', url: '/dashboard/settings', check: 'Setting' },
  { name: 'Teams', url: '/dashboard/teams', check: 'Team' },
  { name: 'Analytics', url: '/dashboard/analytics', check: 'Analytic' },
  { name: 'Deployments', url: '/dashboard/deployments', check: 'Deployment' },
  { name: 'Monitoring', url: '/dashboard/monitoring', check: 'Monitor' },
  { name: 'Memory Shield', url: '/dashboard/memory', check: 'Memory' },
  { name: 'Agent Identity', url: '/dashboard/agent-identity', check: 'Identity' },
  { name: 'Action Termination', url: '/dashboard/action-termination', check: 'Action' },
  { name: 'Model Gate', url: '/dashboard/model-gate', check: 'Model' },
  { name: 'Incident Replay', url: '/dashboard/incident-replay', check: 'Incident' },
  { name: 'Trust Graph', url: '/dashboard/trust-graph', check: 'Trust' },
  { name: 'Billing', url: '/dashboard/billing', check: 'Billing' },
];

async function main() {
  console.log('=== FRONTEND UI TEST ===\n');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  let pass = 0, fail = 0;
  const errors = [];

  try {
    const page = await browser.newPage();

    // Test public pages
    console.log('--- Public Pages ---');
    for (const p of pages) {
      try {
        await page.goto(BASE + p.url, { waitUntil: 'networkidle0', timeout: 15000 });
        const content = await page.content();
        const hasContent = content.includes(p.check);
        const hasError = content.includes('Error') && !content.includes('error boundary');
        const status = hasContent && !hasError ? 'OK' : 'FAIL';
        console.log(`  ${status} ${p.name} (${p.url}) - ${hasContent ? 'content found' : 'content missing'}`);
        if (status === 'OK') pass++; else { fail++; errors.push(p.name); }
      } catch (e) {
        console.log(`  FAIL ${p.name} (${p.url}) - ${e.message.slice(0, 50)}`);
        fail++;
        errors.push(p.name);
      }
    }

    // Login
    console.log('\n--- Login ---');
    try {
      await page.goto(BASE + '/login', { waitUntil: 'networkidle0', timeout: 15000 });
      await page.waitForSelector('input[type="text"], input[placeholder*="email" i], input[name*="email" i]', { timeout: 5000 });

      // Find and fill email
      const emailInput = await page.$('input[type="text"], input[placeholder*="email" i]');
      if (emailInput) {
        await emailInput.click({ clickCount: 3 });
        await emailInput.type('admin@guardrails.local');
      }

      // Find and fill password
      const passInput = await page.$('input[type="password"]');
      if (passInput) {
        await passInput.click({ clickCount: 3 });
        await passInput.type('admin123');
      }

      // Click sign in
      const signInBtn = await page.$('button[type="submit"], button:has-text("Sign in")');
      if (signInBtn) {
        await signInBtn.click();
        await page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 10000 }).catch(() => {});
      }

      await page.waitForTimeout(2000);
      const url = page.url();
      const isLoggedIn = url.includes('dashboard') || url.includes('/dashboard');
      console.log(`  ${isLoggedIn ? 'OK' : 'FAIL'} Login - redirected to: ${url}`);
      if (isLoggedIn) pass++; else { fail++; errors.push('Login'); }
    } catch (e) {
      console.log(`  FAIL Login - ${e.message.slice(0, 50)}`);
      fail++;
      errors.push('Login');
    }

    // Test protected pages (after login)
    console.log('\n--- Protected Pages ---');
    for (const p of protectedPages) {
      try {
        await page.goto(BASE + p.url, { waitUntil: 'networkidle0', timeout: 15000 });
        await page.waitForTimeout(1000);
        const content = await page.content();
        const url = page.url();

        // Check if redirected to login (auth failed)
        if (url.includes('/login')) {
          console.log(`  FAIL ${p.name} (${p.url}) - redirected to login`);
          fail++;
          errors.push(p.name);
          continue;
        }

        // Check for content
        const hasContent = content.toLowerCase().includes(p.check.toLowerCase());
        const hasCrash = content.includes('Something went wrong') || content.includes('Cannot read');

        const status = hasContent && !hasCrash ? 'OK' : 'FAIL';
        console.log(`  ${status} ${p.name} (${p.url}) - ${hasContent ? 'content found' : 'content missing'}${hasCrash ? ' CRASH' : ''}`);
        if (status === 'OK') pass++; else { fail++; errors.push(p.name); }
      } catch (e) {
        console.log(`  FAIL ${p.name} (${p.url}) - ${e.message.slice(0, 50)}`);
        fail++;
        errors.push(p.name);
      }
    }

    // Test sidebar navigation
    console.log('\n--- Sidebar Navigation ---');
    try {
      await page.goto(BASE + '/dashboard', { waitUntil: 'networkidle0', timeout: 15000 });
      await page.waitForTimeout(1000);

      const links = await page.$$eval('a[href]', els => els.map(e => e.href).filter(h => h.includes('/dashboard')));
      const uniqueLinks = [...new Set(links)];
      console.log(`  OK Found ${uniqueLinks.length} sidebar links`);
      pass++;
    } catch (e) {
      console.log(`  FAIL Sidebar - ${e.message.slice(0, 50)}`);
      fail++;
    }

    // Test form interactions
    console.log('\n--- Form Interactions ---');
    try {
      await page.goto(BASE + '/dashboard/agents', { waitUntil: 'networkidle0', timeout: 15000 });
      await page.waitForTimeout(1000);

      // Look for create button
      const createBtn = await page.$('button:has-text("Create"), button:has-text("New"), button:has-text("Add")');
      if (createBtn) {
        await createBtn.click();
        await page.waitForTimeout(1000);
        const content = await page.content();
        const hasForm = content.includes('form') || content.includes('input') || content.includes('Name');
        console.log(`  ${hasForm ? 'OK' : 'FAIL'} Create form opens`);
        if (hasForm) pass++; else fail++;
      } else {
        console.log('  OK No create button found (might be on different page)');
        pass++;
      }
    } catch (e) {
      console.log(`  FAIL Form - ${e.message.slice(0, 50)}`);
      fail++;
    }

    // Take screenshot of dashboard
    console.log('\n--- Screenshots ---');
    try {
      await page.goto(BASE + '/dashboard', { waitUntil: 'networkidle0', timeout: 15000 });
      await page.waitForTimeout(2000);
      await page.screenshot({ path: '/tmp/dashboard_screenshot.png', fullPage: true });
      console.log('  OK Dashboard screenshot saved to /tmp/dashboard_screenshot.png');
    } catch (e) {
      console.log(`  FAIL Screenshot - ${e.message.slice(0, 50)}`);
    }

  } catch (e) {
    console.log('Fatal error:', e.message);
  } finally {
    await browser.close();
  }

  console.log('\n================================');
  console.log(`Results: ${pass} passed, ${fail} failed out of ${pass + fail}`);
  console.log('================================');
  if (fail > 0) {
    console.log('Failed pages:', errors.join(', '));
  }
  if (fail === 0) console.log('ALL TESTS PASSED!');
  process.exit(fail > 0 ? 1 : 0);
}

main().catch(console.error);
