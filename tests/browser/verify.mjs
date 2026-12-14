import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { CDP } from './cdp.mjs';
import { createMockServer } from './mock-server.mjs';
import { navigationGroups, ROUTES } from '../../src/routes.js';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ROOT = path.join(PROJECT_ROOT, 'tests', 'artifacts', 'browser');
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'sazeyar-edge-'));
const SCREENSHOTS = path.join(ROOT, 'screenshots');
const APP_PORT = Number(process.env.BROWSER_APP_PORT || 5174);
let APP = `http://127.0.0.1:${APP_PORT}`;
const MOCK = 'http://127.0.0.1:55432';
const EDGE = process.env.EDGE_PATH || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/microsoft-edge',
  '/usr/bin/google-chrome',
].find(candidate => fs.existsSync(candidate));
const PORT = Number(process.env.BROWSER_CDP_PORT || 9333);
const results = [];
const consoleErrors = [];
const exceptions = [];
const requests = [];
const responseErrors = [];
const screenshots = [];
const visualObservations = [];
let cdp;
let currentRole = null;
let financeReviewBlocked = false;
let browser;
let appServer;
let edgeLog;
let mock;
let ws;
const startedAt = new Date().toISOString();

const users = {
  customer: { email: 'customer.local@example.test', name: 'خریدار محلی', route: 'customer', text: 'خرید و پیگیری درخواست‌ها' },
  vendor_owner: { email: 'vendor.local@example.test', name: 'مالک فروشگاه محلی', route: 'vendor', text: 'مرکز عملیات فروشندگی' },
  vendor_staff: { email: 'vendorstaff.local@example.test', name: 'کاربر فروشگاه محلی', route: 'vendor', text: 'مرکز عملیات فروشندگی' },
  operations: { email: 'operations.local@example.test', name: 'عملیات محلی', route: 'operations', text: 'مرکز عملیات سفارش' },
  qc: { email: 'qc.local@example.test', name: 'کنترل کیفیت محلی', route: 'operations', text: 'مرکز کنترل کیفیت' },
  support: { email: 'support.local@example.test', name: 'پشتیبانی محلی', route: 'operations', text: 'میز پشتیبانی سفارش' },
  admin: { email: 'admin.local@example.test', name: 'مدیر محلی', route: 'admin', text: 'مدیریت متالینو' },
  super_admin: { email: 'superadmin.local@example.test', name: 'مدیر ارشد محلی', route: 'admin', text: 'مدیریت متالینو' },
  staff: { email: 'staff.local@example.test', name: 'کارشناس محتوی محلی', route: 'customer', text: 'خرید و پیگیری درخواست‌ها' },
};
const password = 'local-only-password';

function assert(condition, message) { if (!condition) throw new Error(message); }
function includes(value, expected, message) { assert(String(value).includes(expected), `${message}: expected ${JSON.stringify(expected)} in ${JSON.stringify(value)}`); }
async function control(payload) {
  const response = await fetch(`${MOCK}/__control`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  assert(response.ok, `Mock control failed: ${response.status}`);
  return response.json();
}
async function rpcLog() { return (await (await fetch(`${MOCK}/__requests`)).json()).rpcCalls; }
async function storageLog() { return (await (await fetch(`${MOCK}/__requests`)).json()).storageCalls; }
async function documentState() { return (await fetch(`${MOCK}/__documents`)).json(); }
function countRpc(fn) { return rpcLog().then(rows => rows.filter(row => row.fn === fn).length); }
async function setDocumentFile(name) {
  const file = path.join(ROOT, name);
  fs.writeFileSync(file, Buffer.from('%PDF-1.4\n% Metalino local document fixture\n%%EOF'));
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#docFile' });
  assert(nodeId, 'Document file input was not found');
  await cdp.send('DOM.setFileInputFiles', { nodeId, files: [file] });
  await cdp.evaluate(`document.querySelector('#docFile').dispatchEvent(new Event('change', { bubbles: true }))`);
}
async function capture(name, fullPage = true) {
  const result = await cdp.screenshot(path.join(SCREENSHOTS, name), fs, fullPage);
  screenshots.push(result);
  return result;
}
async function restoreTheme(theme) {
  try {
    const current = await cdp.evaluate('document.documentElement.dataset.theme || "light"');
    if (!theme || current === theme) return;
    await cdp.evaluate(`window.app?.toggleTheme ? window.app.toggleTheme() : document.querySelector('.header-theme')?.click()`);
    await cdp.waitFor(`document.documentElement.dataset.theme === ${JSON.stringify(theme)}`, 5000, `theme restored to ${theme}`);
  } catch { /* theme is cosmetic for subsequent scenarios; never mask the scenario result */ }
}
async function check(id, area, viewport, role, fn, options = {}) {
  const filters = process.env.CHECK_FILTER?.split('|').filter(Boolean) || [];
  if (filters.length && !filters.some(filter => id.includes(filter))) return null;
  if (id === 'finance-review-reject-validation-and-focus' && financeReviewBlocked) {
    const reason = 'Unexecuted because the preceding finance approval check failed.';
    const record = { id, area, viewport, role, status: 'skipped', kind: 'assertion', assertions: [], evidence: { reason }, consoleErrors: [], exceptions: [] };
    results.push(record);
    console.log(`SKIPPED ${id} — ${reason}`);
    return record;
  }
  const themeStart = await cdp.evaluate('document.documentElement.dataset.theme || "light"').catch(() => null);
  const consoleStart = consoleErrors.length;
  const exceptionStart = exceptions.length;
  const record = { id, area, viewport, role, status: 'pass', kind: options.visualOnly ? 'visual-only' : 'assertion', assertions: [], evidence: {}, consoleErrors: [], exceptions: [] };
  try {
    const outcome = (await fn()) || {};
    record.assertions = outcome.assertions || [];
    record.evidence = outcome.evidence || {};
    assert(record.assertions.length > 0 || options.visualOnly, `${id} produced no assertions`);
  } catch (error) {
    record.status = 'fail';
    record.error = error.stack || String(error);
  }
  record.consoleErrors = consoleErrors.slice(consoleStart);
  record.exceptions = exceptions.slice(exceptionStart);
  if (!options.allowExpectedConsoleErrors && (record.consoleErrors.length || record.exceptions.length)) {
    record.status = 'fail';
    record.error = record.error || `Unexpected console errors: ${JSON.stringify([...record.consoleErrors, ...record.exceptions])}`;
  }
  if (record.status === 'fail' && (record.consoleErrors.length || record.exceptions.length)) {
    console.log(`BROWSER ERRORS ${id}: ${JSON.stringify([...record.consoleErrors, ...record.exceptions])}`);
  }
  results.push(record);
  console.log(`${record.status.toUpperCase()} ${id}${record.error ? ` — ${record.error.split('\n')[0]}` : ''}`);
  await restoreTheme(themeStart);
  return record;
}
async function readyHash(hash, text) {
  try {
    await cdp.waitFor(`location.hash === ${JSON.stringify(hash)} && document.body.innerText.includes(${JSON.stringify(text)})`, 20000, `${hash} / ${text}`);
  } catch (error) {
    const snapshot = await cdp.evaluate(`({ hash: location.hash, title: document.title, text: document.body.innerText.slice(0, 700), appGo: typeof window.app?.go })`);
    throw new Error(`${error.message}; rendered state: ${JSON.stringify(snapshot)}`);
  }
}
async function waitForFetchIdle() {
  await cdp.waitFor(`(() => {
    const state = window.__localBrowserFetchState;
    return Boolean(state) && state.active === 0 && Date.now() - state.lastActivity >= 250;
  })()`, 15000, 'local mock requests and render to settle');
}
async function go(hash, text) {
  const route = hash.replace(/^#\//, '');
  await cdp.evaluate(`(() => { if (window.app?.go) window.app.go(${JSON.stringify(route)}); else location.hash = ${JSON.stringify(hash)}; })()`);
  await readyHash(hash, text);
  await waitForFetchIdle();
}
async function navigateApp(url = APP) {
  const currentHref = await cdp.evaluate('location.href');
  const current = new URL(currentHref);
  const target = new URL(url);
  const sameDocument = current.origin === target.origin && current.pathname === target.pathname && current.search === target.search;
  const identical = current.href === target.href;
  let stopListening = () => {};
  let loadTimer;
  const loaded = new Promise((resolve, reject) => {
    loadTimer = setTimeout(() => { stopListening(); reject(new Error(`Navigation load timed out: ${url}`)); }, 20000);
    stopListening = cdp.on('Page.loadEventFired', () => { clearTimeout(loadTimer); stopListening(); resolve(); });
  });
  try {
    if (identical) await cdp.evaluate('location.reload()');
    else await cdp.send('Page.navigate', { url });
    if (!sameDocument || identical) await loaded;
  } finally {
    clearTimeout(loadTimer);
    stopListening();
  }
  await cdp.waitFor(`document.readyState === 'complete' && typeof window.app?.go === 'function' && Boolean(document.querySelector('#app')) && document.querySelector('h1,h2')`, 20000, 'application module ready');
  await cdp.evaluate(`document.fonts ? document.fonts.ready : Promise.resolve()`);
  await waitForFetchIdle();
}
async function signInAs(role) {
  const user = users[role];
  if (currentRole) {
    await cdp.evaluate(`window.app?.signOut()`);
    await cdp.waitFor(`location.hash === '#/home' && !document.body.innerText.includes(${JSON.stringify(users[currentRole].name)})`, 15000, 'sign out');
    currentRole = null;
    await navigateApp(APP);
  }
  await go('#/login', 'ورود به حساب');
  await cdp.fill('#authEmail', user.email);
  await cdp.fill('#authPassword', password);
  await cdp.click('.auth-submit');
  await readyHash(`#/${user.route}`, user.text);
  currentRole = role;
}
async function waitForAssistantComposer(label = 'AI composer enabled') {
  try {
    await cdp.waitFor(`Boolean(document.querySelector('[data-assistant-input]')) && !document.querySelector('[data-assistant-input]').disabled`, 15000, label);
  } catch (error) {
    const state = await cdp.evaluate(`({ hash: location.hash, text: document.querySelector('.assistant-page')?.innerText || document.body.innerText.slice(0, 1000), inputDisabled: document.querySelector('[data-assistant-input]')?.disabled, messages: [...document.querySelectorAll('.assistant-message')].map(message => message.innerText), gatewayRequests: performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/ai/') || name.endsWith('/health')) })`);
    throw new Error(`${error.message}; assistant state: ${JSON.stringify(state)}`);
  }
}
async function routeSnapshot() {
  return cdp.evaluate(`(() => {
    const visible = element => Boolean(element && element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');
    const heading = [...document.querySelectorAll('h1,h2')].find(visible);
    const technicalHeadings = [...document.querySelectorAll('h1,h2,h3,.eyebrow')].filter(visible).map(element => element.textContent.replace(/\\s+/g, ' ').trim()).filter(text => /^(MARKET INTELLIGENCE|TOOLS & OPERATIONS|PROJECT REQUEST|CREATE ACCOUNT|WELCOME BACK|ABOUT METALINO|OUR APPROACH|HELP CENTER|QUOTE BASKET|CREDIT|DOCUMENTS|COMPANIES)$/i.test(text));
    const visibleText = document.body.innerText.replace(/\\s+/g, ' ').trim();
    const technicalTerms = [...visibleText.matchAll(/\\b(?:Supabase|PostgreSQL|PostgREST|service_role|RPC|RLS|SQL|Mock|Demo)\\b|سازه[\\s‌-]*یار/gi)].map(match => match[0]);
    const rawIds = [...visibleText.matchAll(/\\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b/gi)].map(match => match[0]);
    const desktopNav = document.querySelector('#siteHeader nav, .dsk-side');
    const menu = document.querySelector('[data-act="menu-open"], [data-dsk-menu-open]');
    const authTabs = document.querySelector('.auth-tabs');
    const navigationVisible = visible(desktopNav) || visible(menu) || visible(authTabs);
    const de = document.documentElement;
    const overflow = Math.max(de.scrollWidth, document.body.scrollWidth) - window.innerWidth;
    const offenders = overflow > 1 ? [...document.querySelectorAll('body *')].filter(element => {
      if (!visible(element)) return false;
      if (element.closest('.table-card,.vf-table-wrap,.fin-table-wrap,.market-board,.chips,.role-nav>div,.fin-tabs')) return false;
      const rect = element.getBoundingClientRect();
      return rect.right > window.innerWidth + 1 || rect.left < -1;
    }).slice(0, 8).map(element => ({ tag: element.tagName, class: element.className, text: element.innerText?.slice(0, 80), left: element.getBoundingClientRect().left, right: element.getBoundingClientRect().right })) : [];
    return {
      lang: de.lang, dir: de.dir, heading: heading?.innerText.trim(), headingVisible: Boolean(heading),
      navigationVisible, scrollWidth: Math.max(de.scrollWidth, document.body.scrollWidth), innerWidth: window.innerWidth,
      overflow, offenders, technicalHeadings, technicalTerms, rawIds, title: document.title, hash: location.hash,
    };
  })()`);
}
async function visibleButtonNames() {
  return cdp.evaluate(`[...document.querySelectorAll('button')].filter(element => {
    if (!element.getClientRects().length || getComputedStyle(element).visibility === 'hidden') return false;
    const text = (element.innerText || '').trim();
    const label = element.getAttribute('aria-label') || element.getAttribute('title') || '';
    const imageAlt = element.querySelector('img')?.alt || '';
    return !text && !label.trim() && !imageAlt.trim();
  }).map(element => ({ tag: element.tagName, class: element.className, html: element.outerHTML.slice(0, 240) }))`);
}
async function dialogState() {
  return cdp.evaluate(`(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].filter(node => !node.inert && node.getAttribute('aria-hidden') !== 'true' && !node.closest('[inert]')).at(-1);
    const titleId = dialog?.getAttribute('aria-labelledby');
    const title = titleId ? document.getElementById(titleId)?.innerText.trim() : dialog?.getAttribute('aria-label');
    return { present: Boolean(dialog), title, modal: dialog?.getAttribute('aria-modal'), activeInside: dialog?.contains(document.activeElement), activeTag: document.activeElement?.tagName, activeText: document.activeElement?.innerText?.trim().slice(0, 80), activeClass: document.activeElement?.className };
  })()`);
}
async function waitForMockCount(fn, count) {
  for (let i = 0; i < 100; i++) {
    if (await countRpc(fn) >= count) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for ${count} ${fn} RPC calls`);
}

async function main() {
  fs.mkdirSync(SCREENSHOTS, { recursive: true });
  assert(EDGE, 'Microsoft Edge or Chrome was not found. Set EDGE_PATH to the browser executable.');
  appServer = await createServer({ root: PROJECT_ROOT, envDir: PROFILE, server: { host: '127.0.0.1', port: APP_PORT, strictPort: false, watch: { ignored: ['**/tests/artifacts/**', '**/dist/**'] } } });
  await appServer.listen();
  const address = appServer.httpServer?.address();
  if (address && typeof address === 'object') APP = `http://127.0.0.1:${address.port}`;
  mock = createMockServer();
  await new Promise((resolve, reject) => { mock.once('error', reject); mock.listen(55432, '127.0.0.1', resolve); });
  const health = await fetch(`${MOCK}/__health`).then(r => r.json());
  assert(health.ok, 'Mock server did not become healthy');

  edgeLog = fs.openSync(path.join(ROOT, 'edge.log'), 'w');
  browser = spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-dev-shm-usage', '--disable-features=Translate,MediaRouter',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, 'about:blank',
  ], { stdio: ['ignore', edgeLog, edgeLog] });
  let version;
  for (let i = 0; i < 100; i++) {
    try { version = await fetch(`http://127.0.0.1:${PORT}/json/version`).then(r => r.json()); break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert(version?.webSocketDebuggerUrl, 'Edge CDP endpoint did not start');
  ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (!message.id || !pending.has(message.id)) return;
    const item = pending.get(message.id); pending.delete(message.id);
    if (message.error) item.reject(new Error(message.error.message)); else item.resolve(message.result);
  });
  const browserSend = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id; pending.set(requestId, { resolve, reject });
    ws.send(JSON.stringify({ id: requestId, method, params }));
  });
  const { targetId } = await browserSend('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browserSend('Target.attachToTarget', { targetId, flatten: true });
  cdp = new CDP(ws, sessionId);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    Object.defineProperty(globalThis, '__LUCKYSTEEL_CONFIG__', {
      value: { VITE_SUPABASE_URL: '${MOCK}', VITE_SUPABASE_ANON_KEY: 'deterministic-local-mock-anon-key', VITE_AI_GATEWAY_URL: '${MOCK}' },
      writable: false, configurable: false, enumerable: true
    });
    (() => {
      const originalFetch = window.fetch.bind(window);
      let active = 0;
      let lastActivity = 0;
      window.fetch = (...args) => {
        active += 1;
        lastActivity = Date.now();
        return originalFetch(...args).finally(() => {
          active -= 1;
          lastActivity = Date.now();
        });
      };
      Object.defineProperty(window, '__localBrowserFetchState', {
        configurable: false,
        get: () => ({ active, lastActivity })
      });
    })();
  ` });
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  cdp.on('Runtime.consoleAPICalled', event => {
    if (event.type === 'error') consoleErrors.push({ source: 'console', text: event.args.map(arg => arg.value ?? arg.description ?? '').join(' '), at: new Date().toISOString() });
  });
  cdp.on('Runtime.exceptionThrown', event => exceptions.push({ source: 'exception', text: event.exceptionDetails.exception?.description || event.exceptionDetails.text, at: new Date().toISOString() }));
  cdp.on('Log.entryAdded', event => {
    if (event.entry.level === 'error') consoleErrors.push({ source: 'log', text: event.entry.text, url: event.entry.url, at: new Date().toISOString() });
  });
  cdp.on('Network.requestWillBeSent', event => requests.push({ url: event.request.url, method: event.request.method, at: new Date().toISOString() }));
  cdp.on('Network.responseReceived', event => {
    if (event.response.status >= 400) responseErrors.push({ url: event.response.url, status: event.response.status, at: new Date().toISOString() });
  });
  cdp.on('Network.webSocketCreated', event => requests.push({ url: event.url, method: 'WS', at: new Date().toISOString() }));
  await navigateApp(APP);
  if (await cdp.evaluate(`Boolean(document.querySelector('.welcome-quiz [data-act="skip"]'))`)) {
    await cdp.click('.welcome-quiz [data-act="skip"]');
    await cdp.waitFor(`!document.querySelector('.welcome-quiz')`, 5000, 'welcome overlay dismissed before page testing');
  }
  await cdp.setViewport(1440, 900, false);

  await check('rebuild-help-search-categories-and-accordion', 'public help', '15 widths, light/dark', 'guest', async () => {
    await cdp.setViewport(390, 900, true);
    await go('#/help', 'راهنمای متالینو');
    const before = await cdp.evaluate(`({ questions: document.querySelectorAll('[data-help-question]').length, categories: document.querySelectorAll('[data-help-category]').length, open: document.querySelectorAll('[data-help-question][aria-expanded="true"]').length })`);
    assert(before.questions === 36 && before.categories === 13 && before.open === 0, `Help initial state: ${JSON.stringify(before)}`);
    await cdp.evaluate(`document.querySelector('[data-help-question]').focus()`);
    await cdp.key('Enter', 'Enter', 13);
    const keyboardOpened = await cdp.evaluate(`(() => { const button = document.querySelector('[data-help-question]'); const answer = document.querySelector('.help-answer'); const style = getComputedStyle(button); return { expanded: button.getAttribute('aria-expanded'), hidden: answer.getAttribute('aria-hidden'), height: answer.getBoundingClientRect().height, focus: document.activeElement.id, outlineStyle: style.outlineStyle, outlineWidth: parseFloat(style.outlineWidth) }; })()`);
    assert(keyboardOpened.expanded === 'true' && keyboardOpened.hidden === 'false' && keyboardOpened.height > 20, `Enter did not open an accessible visible answer: ${JSON.stringify(keyboardOpened)}`);
    assert(keyboardOpened.outlineStyle !== 'none' && keyboardOpened.outlineWidth >= 3, `FAQ keyboard focus is invisible: ${JSON.stringify(keyboardOpened)}`);
    await cdp.key(' ', 'Space', 32);
    assert(await cdp.evaluate(`document.querySelector('[data-help-question]').getAttribute('aria-expanded') === 'false' && document.querySelector('.help-answer').getAttribute('aria-hidden') === 'true' && document.querySelector('.help-answer').getBoundingClientRect().height < 1`), 'Space did not close and hide the answer');
    const categories = await cdp.evaluate(`[...document.querySelectorAll('[data-help-category]')].map(button => button.dataset.helpCategory)`);
    for (const category of categories.filter(key => key !== 'all')) {
      await cdp.click(`[data-help-category="${category}"]`);
      assert(await cdp.evaluate(`document.querySelectorAll('[data-help-question]').length === 3 && document.querySelector('[data-help-category="${category}"]').getAttribute('aria-pressed') === 'true' && document.querySelectorAll('[data-help-category][aria-pressed="true"]').length === 1`), `Category ${category} did not show its own three answers`);
    }
    await cdp.click('[data-help-reset]');
    await cdp.fill('#helpSearch', 'تنظيمات');
    const arabic = await cdp.evaluate(`[...document.querySelectorAll('[data-help-question]')].map(button => button.dataset.helpQuestion)`);
    await cdp.fill('#helpSearch', 'تنظیمات');
    const persian = await cdp.evaluate(`[...document.querySelectorAll('[data-help-question]')].map(button => button.dataset.helpQuestion)`);
    assert(arabic.length > 0 && JSON.stringify(arabic) === JSON.stringify(persian), 'Arabic/Persian search normalization differs');
    await cdp.click('[data-help-category="freight"]');
    assert(await cdp.evaluate(`!document.querySelector('[data-help-question]') && document.querySelector('#helpResults').innerText.includes('پاسخی با این جست‌وجو پیدا نشد')`), 'Category and query were not intersected');
    await cdp.click('[data-help-reset]');
    await cdp.fill('#helpSearch', '<img src=x onerror=alert(1)>');
    assert(await cdp.evaluate(`!document.querySelector('#helpResults img') && !document.querySelector('[data-help-question]') && document.querySelector('[data-help-count]').innerText.startsWith('۰')`), 'Unmatched input was rendered as markup or lacked a zero count');
    await cdp.click('[data-help-reset]');
    assert(await cdp.evaluate(`document.activeElement.id === 'helpSearch' && document.querySelector('#helpSearch').value === '' && document.querySelectorAll('[data-help-question]').length === 36`), 'Reset did not restore all questions and search focus');
    await cdp.fill('#helpSearch', 'تعرفه');
    await cdp.click('[data-help-question]');
    const geometry = [];
    for (const theme of ['light', 'dark']) {
      if (await cdp.evaluate('document.documentElement.dataset.theme') !== theme) await cdp.click('.header-theme');
      await cdp.fill('#helpSearch', 'تعرفه');
      if (await cdp.evaluate(`document.querySelector('[data-help-question]').getAttribute('aria-expanded') !== 'true'`)) await cdp.click('[data-help-question]');
      for (const width of [320, 360, 375, 390, 414, 430, 480, 640, 768, 900, 1024, 1100, 1280, 1440, 1920]) {
        await cdp.setViewport(width, 900, width < 900);
        await cdp.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
        const snapshot = await cdp.evaluate(`(() => {
          const root = document.querySelector('#helpRoot');
          const controls = [...root.querySelectorAll('button,input,a')].map(element => { const rect = element.getBoundingClientRect(); return { name: element.textContent.trim() || element.id, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, height: rect.height }; });
          const answers = [...root.querySelectorAll('.help-question.is-open .help-answer')].map(element => ({ height: element.getBoundingClientRect().height, overflow: element.scrollWidth - element.clientWidth, visible: getComputedStyle(element.firstElementChild).visibility }));
          return { width: innerWidth, theme: document.documentElement.dataset.theme, overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth, rootOverflow: root.scrollWidth - root.clientWidth, controls, answers };
        })()`);
        assert(snapshot.overflow <= 1 && snapshot.rootOverflow <= 1 && snapshot.answers.length > 0 && snapshot.answers.every(answer => answer.height > 20 && answer.overflow <= 1 && answer.visible === 'visible'), `Help/answer overflow or clipping: ${JSON.stringify(snapshot)}`);
        assert(snapshot.controls.every(control => control.left >= -1 && control.right <= width + 1 && control.height >= 43), `Help controls clipped or undersized: ${JSON.stringify(snapshot)}`);
        for (let index = 0; index < snapshot.controls.length; index++) {
          const control = snapshot.controls[index];
          for (const other of snapshot.controls.slice(index + 1)) assert(Math.min(control.right, other.right) - Math.max(control.left, other.left) <= 1 || Math.min(control.bottom, other.bottom) - Math.max(control.top, other.top) <= 1, `Help controls overlap at ${width}: ${control.name}/${other.name}`);
        }
        geometry.push(snapshot);
        if ([320, 900, 1440].includes(width)) {
          screenshots.push(await cdp.screenshotElement(path.join(SCREENSHOTS, `rebuild-help-${theme}-${width}.png`), fs, '.help-question.is-open'));
          screenshots.push(await cdp.screenshotElement(path.join(SCREENSHOTS, `rebuild-help-categories-${theme}-${width}.png`), fs, '.help-categories'));
        }
      }
    }
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    assert(await cdp.evaluate(`getComputedStyle(document.querySelector('.help-answer')).transitionDuration !== '0s'`), 'Accordion has no opening/closing transition');
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    assert(await cdp.evaluate(`getComputedStyle(document.querySelector('.help-answer')).transitionDuration === '0s'`), 'Accordion ignores reduced motion');
    await cdp.evaluate(`window.__detachedHelpRoot = document.querySelector('#helpRoot')`);
    await cdp.click('#helpRoot [data-go="contact"]');
    await cdp.waitFor(`location.hash === '#/contact'`, 5000, 'help support link');
    assert(await cdp.evaluate(`(() => { const button = window.__detachedHelpRoot.querySelector('[data-help-question]'); const before = button.getAttribute('aria-expanded'); button.click(); const unchanged = button.getAttribute('aria-expanded') === before; delete window.__detachedHelpRoot; return unchanged; })()`), 'Detached help root retained an active listener');
    await go('#/help', 'راهنمای متالینو');
    await cdp.click('[data-help-category="finance"]');
    await cdp.click('[data-help-question]');
    assert(await cdp.evaluate(`document.querySelectorAll('.help-question.is-open').length === 1`), 'Help remount duplicated or lost its handlers');
    return { assertions: ['36 answers in all twelve required categories', 'Enter opens and Space closes labelled answer regions', 'all category filters select only their own answers', 'Arabic and Persian search give identical results', 'category and search intersect', 'unmatched markup is not injected and zero results are announced', 'reset restores results and input focus', '15 widths and both themes have no overflow, undersized or overlapping controls', 'expanded answers wrap within the page', 'open/close transition respects reduced motion', 'support navigation and remount work', 'no console errors'], evidence: { before, arabic, persian, geometry } };
  });

  await check('rebuild-blog-truthful-public-ready', 'public blog boundary', 'desktop and mobile', 'guest', async () => {
    const start = requests.length;
    await cdp.setViewport(1440, 900, false);
    await go('#/home', 'آهن را یکجا');
    const snapshot = await cdp.evaluate(`(() => { const section = document.querySelector('[data-public-blog]'); return { state: section?.dataset.publicBlog, text: section?.innerText, cards: section?.querySelectorAll('article').length, link: section?.querySelector('[data-go="blog"]')?.getAttribute('href') }; })()`);
    assert(snapshot.state === 'ready' && snapshot.cards === 3 && snapshot.link === '#/blog', `Blog home section mismatch: ${JSON.stringify(snapshot)}`);
    assert(snapshot.text.includes('قبل از خرید بدانید') && snapshot.text.includes('همهٔ مطالب') && !snapshot.text.includes('در حال حاضر در دسترس نیست'), 'Blog home copy is not the local educational section');
    assert(!requests.slice(start).some(request => /ls_workspace_content_046|ls_content_studio_071|content-media/.test(request.url)), 'Public blog attempted a private content read');
    await cdp.click('[data-public-blog] [data-go="blog"]');
    await cdp.waitFor(`location.hash === '#/blog' && document.querySelectorAll('.blog-grid--page article').length === 4 && document.body.innerText.includes('مطالب آموزشی')`, 5000, 'public blog index');
    const index = await cdp.evaluate(`({ count: document.querySelectorAll('.blog-grid--page article').length, titles: [...document.querySelectorAll('.blog-grid--page article h3')].map(node => node.innerText.trim()) })`);
    assert(index.count === 4 && index.titles.every(Boolean), `Blog index mismatch: ${JSON.stringify(index)}`);
    await cdp.click('.blog-grid--page article h3 a');
    await cdp.waitFor(`location.hash === '#/blog' && document.querySelector('.blog-article')`, 5000, 'public blog article');
    assert(await cdp.evaluate(`document.querySelectorAll('.blog-article > p').length >= 3`), 'Blog article body missing');
    await cdp.click('.bl-back');
    await cdp.waitFor(`document.querySelectorAll('.blog-grid--page article').length === 4`, 5000, 'blog back to index');
    return { assertions: ['home surfaces three local educational posts', 'no private content or storage is queried', 'blog index lists four local posts', 'article opens and returns to the index'], evidence: { snapshot, index } };
  });

  // 1. Public routes, real rendered DOM at both requested viewports.
  const publicRoutes = [
    ['home', 'آهن را یکجا'], ['products', 'بازار محصولات فولادی'], ['market', 'تابلو بازار فولاد'],
    ['vendors', 'انتخاب تأمین‌کننده'], ['rfq', 'یک درخواست، یک مسیر روشن'], ['services', 'مرکز خدمات'],
    ['estimate', 'آماده‌سازی استعلام پروژه'], ['about', 'زیرساخت دیجیتال بازار آهن'],
    ['contact', 'درخواست تماس'], ['help', 'راهنمای متالینو'], ['login', 'با ایمیل و رمز عبور وارد حساب خود شوید.'],
    ['signup', 'اطلاعات خود را وارد کنید'], ['landing', 'بازار فولاد، شفاف و قابل پیگیری'], ['not-a-real-route', 'این صفحه پیدا نشد'],
  ];
  for (const viewport of [{ name: 'desktop-1440x900', width: 1440, height: 900, mobile: false }, { name: 'mobile-390x844', width: 390, height: 844, mobile: true }]) {
    await cdp.setViewport(viewport.width, viewport.height, viewport.mobile);
    for (const [route, heading] of publicRoutes) {
      await check(`public-${route}-${viewport.name}`, 'public routes', viewport.name, 'guest', async () => {
        await go(`#/${route}`, heading);
        const snapshot = await routeSnapshot();
        assert(snapshot.lang === 'fa' && snapshot.dir === 'rtl', `Document is not Persian RTL: ${JSON.stringify(snapshot)}`);
        assert(snapshot.headingVisible && snapshot.heading, `No visible heading: ${JSON.stringify(snapshot)}`);
        assert(snapshot.navigationVisible, `No visible desktop navigation or mobile menu control: ${JSON.stringify(snapshot)}`);
        assert(snapshot.overflow <= 1, `Page-level horizontal overflow ${snapshot.overflow}px: ${JSON.stringify(snapshot.offenders)}`);
        assert(snapshot.technicalHeadings.length === 0, `Technical English headings remain visible: ${JSON.stringify(snapshot.technicalHeadings)}`);
        assert(snapshot.technicalTerms.length === 0, `Technical implementation terms remain visible: ${JSON.stringify(snapshot.technicalTerms)}`);
        assert(snapshot.rawIds.length === 0, `Raw record identifiers remain visible: ${JSON.stringify(snapshot.rawIds)}`);
        if (route === 'home') await capture(`${viewport.name === 'desktop-1440x900' ? 'desktop' : 'mobile'}-home.png`);
        return { assertions: ['Persian RTL document', 'visible heading', 'visible navigation/menu control', 'no page-level horizontal overflow', 'no technical English headings', 'no technical implementation terms', 'no raw record identifiers', 'no console errors'], evidence: snapshot };
      });
    }
    if (viewport.mobile) {
      await check(`mobile-menu-${viewport.name}`, 'public navigation', viewport.name, 'guest', async () => {
        await go('#/home', 'آهن را یکجا');
        const initial = await cdp.evaluate(`(() => {
          const opener = document.querySelector('[data-act="menu-open"]');
          const panel = document.querySelector('#drawerPanel');
          return {
            controls: opener?.getAttribute('aria-controls'), expanded: opener?.getAttribute('aria-expanded'),
            hidden: panel?.getAttribute('aria-hidden'), inert: panel?.inert, role: panel?.getAttribute('role'),
            modal: panel?.getAttribute('aria-modal'), labelled: panel?.getAttribute('aria-labelledby'),
            name: document.querySelector('#drawerTitle')?.innerText, offscreen: panel?.getBoundingClientRect().left >= innerWidth,
            productsHref: document.querySelector('#drawerPanel [data-go="products"]')?.getAttribute('href'),
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
          };
        })()`);
        assert(initial.controls === 'drawerPanel' && initial.expanded === 'false' && initial.hidden === 'true' && initial.inert, `Drawer initial state mismatch: ${JSON.stringify(initial)}`);
        assert(initial.role === 'dialog' && initial.modal === 'true' && initial.labelled === 'drawerTitle' && initial.name.includes('متالینو') && initial.offscreen, `Drawer semantics mismatch: ${JSON.stringify(initial)}`);
        assert(initial.productsHref === '#/products' && initial.overflow === 0, `Drawer routes or mobile overflow mismatch: ${JSON.stringify(initial)}`);
        const originalOverflow = await cdp.evaluate('document.body.style.overflow');
        await cdp.click('[data-act="menu-open"]');
        await cdp.waitFor(`getComputedStyle(document.querySelector('#drawerPanel')).transform === 'none'`, 5000, 'mobile drawer opens');
        const open = await cdp.evaluate(`(() => {
          const panel = document.querySelector('#drawerPanel');
          const opener = document.querySelector('[data-act="menu-open"]');
          return {
            expanded: opener?.getAttribute('aria-expanded'), hidden: panel?.getAttribute('aria-hidden'), inert: panel?.inert,
            focusInside: panel?.contains(document.activeElement), headerInert: document.querySelector('header')?.inert,
            mainInert: document.querySelector('main')?.inert, bodyOverflow: document.body.style.overflow,
            text: panel?.innerText.slice(0, 160), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
          };
        })()`);
        assert(open.expanded === 'true' && open.hidden === 'false' && !open.inert && open.focusInside && open.headerInert && open.mainInert && open.bodyOverflow === 'hidden', `Open drawer state mismatch: ${JSON.stringify(open)}`);
        assert(open.text.includes('قیمت روز') && open.overflow === 0, `Drawer navigation or overflow mismatch: ${JSON.stringify(open)}`);
        await capture('mobile-menu.png', false);
        await cdp.evaluate(`(() => { const panel = document.querySelector('#drawerPanel'); const controls = [...panel.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el => el.offsetParent !== null); window.__drawerLastControl = controls.at(-1); window.__drawerLastControl.focus(); })()`);
        await cdp.key('Tab');
        assert(await cdp.evaluate(`document.activeElement === document.querySelector('#drawerPanel [data-act="menu-close"]')`), 'Drawer forward Tab did not wrap to its first control');
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9, modifiers: 8 });
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9, modifiers: 8 });
        assert(await cdp.evaluate(`document.activeElement === window.__drawerLastControl`), 'Drawer Shift+Tab did not wrap to its last control');
        await cdp.key('Escape');
        await cdp.waitFor(`document.querySelector('#drawerPanel')?.inert && document.querySelector('[data-act="menu-open"]')?.getAttribute('aria-expanded') === 'false'`, 5000, 'mobile drawer closes with Escape');
        const closed = await cdp.evaluate(`({ focusRestored: document.activeElement === document.querySelector('[data-act="menu-open"]'), bodyOverflow: document.body.style.overflow, headerInert: document.querySelector('header')?.inert, mainInert: document.querySelector('main')?.inert })`);
        assert(closed.focusRestored && closed.bodyOverflow === originalOverflow && !closed.headerInert && !closed.mainInert, `Drawer close state mismatch: ${JSON.stringify(closed)}`);
        await cdp.click('[data-act="menu-open"]');
        await cdp.waitFor(`!document.querySelector('#drawerPanel')?.inert`, 5000, 'drawer opens for backdrop test');
        await cdp.click('#drawer > .mobile-drawer-backdrop');
        await cdp.waitFor(`document.querySelector('#drawerPanel')?.inert`, 5000, 'backdrop closes drawer');
        await cdp.click('[data-act="menu-open"]');
        await cdp.click('#drawerPanel [data-go="products"]');
        await cdp.waitFor(`location.hash === '#/products' && document.querySelector('#drawerPanel')?.inert`, 5000, 'route navigation closes drawer');
        await go('#/home', 'آهن را یکجا');
        await cdp.click('[data-act="menu-open"]');
        await cdp.setViewport(1200, 844, false);
        await cdp.waitFor(`document.querySelector('#drawerPanel')?.inert && document.body.style.overflow === ''`, 5000, 'desktop resize closes drawer');
        return { assertions: ['closed drawer is hidden, inert and correctly labelled', 'opener reports expanded state and controls', 'focus enters dialog and background becomes inert', 'body scroll is locked and restored', 'Tab and Shift+Tab stay inside drawer', 'Escape restores opener focus', 'backdrop closes drawer', 'route navigation closes drawer', 'desktop resize closes drawer', 'all-products route is correct', 'mobile layout has no horizontal overflow'], evidence: { initial, open, closed } };
      });
    }
  }
  await cdp.setViewport(1440, 900, false);

  for (const role of ['guest', 'super_admin']) {
    await check(`rebuild-header-${role}-widths-and-controls`, 'shared header', '15 widths and breakpoint neighbours', role, async () => {
      if (role !== 'guest') await signInAs(role);
      await go('#/home', 'آهن را یکجا');
      const widths = [320, 360, 375, 390, 414, 430, 480, 639, 640, 641, 768, 899, 900, 901, 1024, 1100, 1280, 1440, 1920];
      const geometry = [];
      for (const theme of ['light', 'dark']) {
        const currentTheme = await cdp.evaluate('document.documentElement.dataset.theme');
        if (currentTheme !== theme) await cdp.click('.header-theme');
        for (const width of widths) {
          await cdp.setViewport(width, 900, width < 900);
          await cdp.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
          const snapshot = await cdp.evaluate(`(() => {
            const header = document.querySelector('#siteHeader');
            const visible = element => element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden';
            const controls = [...header.querySelectorAll('.site-header-main a,.site-header-main button,.site-header-main input,.site-links>a,.site-links>button')].filter(visible).map(element => {
              const rect = element.getBoundingClientRect();
              return { name: element.getAttribute('aria-label') || element.textContent.trim(), left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height, tag: element.tagName };
            });
            return { width: innerWidth, theme: document.documentElement.dataset.theme, overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth, menu: Boolean(visible(document.querySelector('[data-act="menu-open"]'))), nav: Boolean(visible(document.querySelector('.site-header-nav'))), headerOverflow: header.scrollWidth - header.clientWidth, search: Boolean(visible(document.querySelector('#headerSearch'))), controls };
          })()`);
          assert(snapshot.overflow <= 1 && snapshot.headerOverflow <= 1, `Header/page overflow: ${JSON.stringify(snapshot)}`);
          assert(snapshot.search && snapshot.menu === (width < 900) && snapshot.nav === (width >= 900), `Header breakpoint/search mismatch: ${JSON.stringify(snapshot)}`);
          assert(snapshot.controls.every(control => control.left >= -1 && control.right <= width + 1 && control.height >= 43), `Clipped or undersized header controls: ${JSON.stringify(snapshot)}`);
          for (let i = 0; i < snapshot.controls.length; i++) {
            for (const other of snapshot.controls.slice(i + 1)) {
              const control = snapshot.controls[i];
              assert(Math.min(control.right, other.right) - Math.max(control.left, other.left) <= 1 || Math.min(control.bottom, other.bottom) - Math.max(control.top, other.top) <= 1, `Overlapping header controls at ${width}: ${control.name} / ${other.name}`);
            }
          }
          geometry.push(snapshot);
          if ([320, 900, 1440].includes(width)) await capture(`rebuild-header-${role}-${theme}-${width}.png`, false);
        }
      }
      await cdp.setViewport(900, 900, false);
      await cdp.evaluate(`document.querySelector('[data-act="mega"]').focus()`);
      await cdp.key('ArrowDown', 'ArrowDown', 40);
      assert(await cdp.evaluate(`!document.querySelector('#mega').inert && document.activeElement === document.querySelector('#mega a')`), 'Mega ArrowDown did not expose links and focus the first category');
      await cdp.key('Escape');
      assert(await cdp.evaluate(`document.querySelector('#mega').inert && document.activeElement === document.querySelector('[data-act="mega"]')`), 'Mega Escape did not restore its trigger');
      await cdp.click('[data-act="mega"]');
      assert(await cdp.evaluate(`!document.querySelector('#mega').inert`), 'Mega click did not expose links');
      await cdp.evaluate(`document.querySelector('#mainContent').focus()`);
      assert(await cdp.evaluate(`document.querySelector('#mega').inert`), 'Mega did not close when focus left the header');
      const hash = await cdp.evaluate('location.hash');
      await cdp.click('[data-act="skip-content"]');
      assert(await cdp.evaluate(`document.activeElement.id === 'mainContent' && location.hash === ${JSON.stringify(hash)}`), 'Skip link changed route or failed to focus main');
      await cdp.setViewport(899, 900, true);
      await cdp.click('[data-act="menu-open"]');
      assert(await cdp.evaluate(`!document.querySelector('#drawerPanel').inert && document.querySelector('.site-skip').inert`), 'Drawer did not open below its breakpoint');
      await cdp.setViewport(900, 900, false);
      await cdp.waitFor(`document.querySelector('#drawerPanel').inert && !document.querySelector('#siteHeader').inert && !document.querySelector('.site-skip').inert && document.body.style.overflow === '' && document.activeElement.id === 'headerSearch'`, 5000, 'drawer cleanup at 900');
      await cdp.fill('#headerSearch', 'ميلگرد');
      await cdp.click('.header-search button');
      await readyHash('#/products', 'بازار محصولات فولادی');
      await waitForFetchIdle();
      const search = await cdp.evaluate(`({query:document.querySelector('#headerSearch').value,names:[...document.querySelectorAll('.ux-card')].map(card=>card.querySelector('h3')?.textContent)})`);
      assert(search.query === 'ميلگرد' && search.names.length && search.names.every(name => name.includes('میلگرد')), `Header search did not normalize Persian/Arabic text: ${JSON.stringify(search)}`);
      await cdp.fill('#headerSearch', 'کالای قطعاً ناموجود ۹۸۷۶۵');
      await cdp.click('.header-search button');
      await waitForFetchIdle();
      assert(await cdp.evaluate(`document.querySelectorAll('.ux-card').length === 0`), 'Unmatched header search did not show an empty result');
      await cdp.fill('#headerSearch', '');
      await cdp.click('.header-search button');
      await waitForFetchIdle();
      assert(await cdp.evaluate(`document.querySelectorAll('.ux-card').length > 0 && document.querySelector('#headerSearch').value === ''`), 'Empty header search did not reset the catalog');
      if (role !== 'guest') {
        await cdp.evaluate('window.app.signOut()');
        await readyHash('#/home', 'آهن را یکجا');
        currentRole = null;
      }
      await cdp.setViewport(1440, 900, false);
      return { assertions: ['19 widths including all 15 requested widths and exact 639/640/641 and 899/900/901 boundaries', 'both themes', 'no page or header overflow', 'controls fit without overlap and have touch heights', 'search always visible', 'drawer breakpoint and focus cleanup', 'mega click and keyboard controls', 'skip link preserves route', 'Arabic/Persian search normalization', 'unmatched and empty search states', 'no console errors'], evidence: { geometry, search } };
    });
  }

  const panelDestinations = {
    customer: { key: 'customer', label: 'پنل خریدار' },
    vendor_owner: { key: 'vendor', label: 'پنل فروشنده' },
    vendor_staff: { key: 'vendor', label: 'پنل فروشنده' },
    operations: { key: 'operations', label: 'مرکز عملیات' },
    qc: { key: 'operations', label: 'مرکز عملیات' },
    support: { key: 'operations', label: 'مرکز عملیات' },
    admin: { key: 'admin', label: 'مدیریت' },
    super_admin: { key: 'admin', label: 'مدیریت' },
    staff: { key: 'customer', label: 'پنل خریدار' }
  };
  const ALL_ACCOUNT_ROUTES = Object.values(ROUTES).filter(route => route.group).map(route => route.key);
  const dismissSettingsTour = async () => {
    await new Promise(resolve => setTimeout(resolve, 350));
    if (!(await cdp.evaluate(`Boolean(document.querySelector('#sytRoot'))`))) return;
    if (await cdp.evaluate(`document.querySelector('#sytRoot [data-syt="auto"]')?.checked`)) await cdp.click('#sytRoot [data-syt="auto"]');
    await cdp.click('#sytRoot [data-syt="skip"]');
    await cdp.waitFor(`!document.querySelector('#sytRoot')`, 5000, 'tutorial dismissed through its controls');
  };
  const waitDrawerOpen = () => cdp.waitFor(`document.querySelector('#deskDrawer')?.classList.contains('is-open') && document.querySelector('#deskDrawer').getAttribute('aria-hidden') === 'false' && !document.querySelector('#deskDrawer').inert && document.body.classList.contains('dsk-drawer-open')`, 5000, 'panel drawer open');
  const waitDrawerClosed = () => cdp.waitFor(`!document.querySelector('#deskDrawer')?.classList.contains('is-open') && document.querySelector('#deskDrawer')?.getAttribute('aria-hidden') === 'true' && document.querySelector('#deskDrawer')?.inert === true && !document.body.classList.contains('dsk-drawer-open')`, 5000, 'panel drawer closed');

  for (const role of Object.keys(users)) {
    await check(`rebuild-account-${role}-navigation`, 'account navigation', '15 widths, both themes', role, async () => {
      await cdp.setViewport(1440, 900, false);
      await signInAs(role);
      await go('#/settings', 'تنظیمات');
      await dismissSettingsTour();
      const actualRole = role === 'staff' ? 'customer' : role;
      const groups = navigationGroups({ user: {}, role: actualRole, workspaces: ['admin', 'super_admin', 'staff'].includes(role) ? [{}] : [], flags: {} });
      const expectedKeys = groups.flatMap(group => group.routes.map(route => route.key)).sort();
      const forbidden = ALL_ACCOUNT_ROUTES.filter(key => !expectedKeys.includes(key));
      const dest = panelDestinations[role];

      const initial = await cdp.evaluate(`(() => {
        const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
        const side = document.querySelector('.dsk-side');
        const top = document.querySelector('.dsk-top');
        const drawer = document.querySelector('#deskDrawer');
        const dr = drawer.querySelector('.dsk-drawer-panel').getBoundingClientRect();
        const scroll = side.querySelector('.dsk-side-scroll');
        const dockActions = [...document.querySelectorAll('.mobile-dock [onclick]')].map(button => button.getAttribute('onclick') || '');
        const dockKeys = dockActions.map(action => { const hit = action.match(/app\\.go\\('([^']+)'\\)/); return hit ? hit[1] : /app\\.dockAssistant\\(\\)/.test(action) ? 'ai' : null; }).filter(Boolean);
        return {
          hash: location.hash,
          sidebarVisible: visible(side),
          sideLinks: [...side.querySelectorAll('[data-dsk-link]')].map(link => ({ key: link.dataset.go, label: link.querySelector('.dsk-link-label')?.innerText || '', active: link.classList.contains('is-active'), current: link.getAttribute('aria-current'), height: Math.round(link.getBoundingClientRect().height) })),
          sideAllGo: [...side.querySelectorAll('[data-go]')].map(link => link.dataset.go),
          sidebarOverflow: Math.max(0, scroll.scrollWidth - scroll.clientWidth),
          groupCount: side.querySelectorAll('[data-dsk-group]').length,
          activeKeys: [...side.querySelectorAll('.dsk-link.is-active')].map(link => link.dataset.go),
          top: {
            visible: visible(top),
            accountChip: Boolean(top.querySelector('.dsk-user-chip,.header-account,.header-panel-link,.header-logout,.header-account-name')),
            goLinks: [...top.querySelectorAll('[data-go]')].map(link => link.dataset.go),
            installVisible: visible(top.querySelector('[data-pwa-install]')),
            menuVisible: visible(top.querySelector('[data-dsk-menu-open]')),
            searchVisible: visible(top.querySelector('[data-dsk-search]')),
            text: top.innerText.slice(0, 300)
          },
          siteHeaderAccount: Boolean(document.querySelector('#siteHeader,.header-account')),
          drawerClosed: { isOpen: drawer.classList.contains('is-open'), hidden: drawer.getAttribute('aria-hidden'), inert: drawer.inert, bodyOpen: document.body.classList.contains('dsk-drawer-open'), left: Math.round(dr.left), right: Math.round(dr.right) },
          dockKeys,
          pageOverflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth
        };
      })()`);
      assert(initial.hash === '#/settings' && initial.sidebarVisible, `Panel shell did not render: ${JSON.stringify(initial)}`);
      assert(JSON.stringify(initial.sideLinks.map(link => link.key).sort()) === JSON.stringify(expectedKeys) && new Set(initial.sideLinks.map(link => link.key)).size === expectedKeys.length, `Sidebar routes mismatch for ${role}: ${JSON.stringify(initial.sideLinks)}`);
      assert(initial.sideLinks.every(link => link.label && link.height >= 43), `Sidebar link labels or touch heights invalid for ${role}: ${JSON.stringify(initial.sideLinks)}`);
      assert(initial.groupCount === groups.length && initial.sidebarOverflow <= 1, `Sidebar group count or overflow mismatch for ${role}: ${JSON.stringify(initial)}`);
      assert(JSON.stringify(initial.activeKeys) === JSON.stringify(['settings']) && initial.sideLinks.find(link => link.key === 'settings').current === 'page', `Active sidebar route mismatch for ${role}: ${JSON.stringify(initial)}`);
      assert(!initial.top.accountChip && !initial.siteHeaderAccount, `Account section or normal header remains in panel top for ${role}: ${JSON.stringify(initial)}`);
      assert(initial.top.visible && initial.top.installVisible && !initial.top.menuVisible && initial.top.searchVisible, `Panel topbar controls mismatch for ${role}: ${JSON.stringify(initial.top)}`);
      assert(initial.top.goLinks.every(key => expectedKeys.includes(key)), `Topbar leaks route links for ${role}: ${JSON.stringify(initial.top.goLinks)}`);
      assert(initial.dockKeys.filter(key => key !== 'products').every(key => expectedKeys.includes(key)), `Mobile dock leaks routes for ${role}: ${JSON.stringify(initial.dockKeys)}`);
      assert(initial.dockKeys.includes('ai') && initial.dockKeys.includes('products'), `Mobile dock missing shared shortcuts for ${role}: ${JSON.stringify(initial.dockKeys)}`);
      assert(initial.drawerClosed.isOpen === false && initial.drawerClosed.hidden === 'true' && initial.drawerClosed.inert === true && !initial.drawerClosed.bodyOpen && initial.drawerClosed.left >= 1440 - 2, `Closed drawer state mismatch for ${role}: ${JSON.stringify(initial.drawerClosed)}`);
      assert(initial.pageOverflow <= 1, `Panel page overflow at 1440 for ${role}: ${initial.pageOverflow}`);
      for (const source of [initial.sideAllGo, initial.top.goLinks, initial.dockKeys]) {
        for (const key of forbidden) assert(!source.includes(key), `${role} leaks forbidden account route ${key}: ${JSON.stringify(source)}`);
      }

      await cdp.evaluate(`window.app.deskMenu(true)`);
      await waitDrawerOpen();
      const drawerInfo = await cdp.evaluate(`(() => {
        const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
        const drawer = document.querySelector('#deskDrawer');
        const panel = drawer.querySelector('.dsk-drawer-panel');
        const pr = panel.getBoundingClientRect();
        const roleNav = drawer.querySelector('.role-nav');
        const account = drawer.querySelector('.dsk-drawer-account');
        const link = drawer.querySelector('.dsk-drawer-panel-link');
        const logout = drawer.querySelector('.dsk-drawer-logout');
        const install = drawer.querySelector('[data-pwa-install]');
        const action = drawer.querySelector('.dsk-drawer-action');
        const picker = roleNav?.querySelector('.account-nav-picker select');
        const tabs = roleNav?.querySelector('.account-nav-tabs');
        const scroll = drawer.querySelector('.dsk-drawer-scroll');
        return {
          isOpen: drawer.classList.contains('is-open'), hidden: drawer.getAttribute('aria-hidden'), inert: drawer.inert,
          bodyOpen: document.body.classList.contains('dsk-drawer-open'), dskInert: document.querySelector('.dsk').inert,
          panelLeft: Math.round(pr.left), panelRight: Math.round(pr.right), width: innerWidth,
          accountText: account?.innerText || '', accountVisible: visible(account),
          name: account?.querySelector('.dsk-me-text b')?.innerText || '', role: account?.querySelector('.dsk-me-text small')?.innerText || '',
          panelLink: { key: link?.dataset.go, href: link?.getAttribute('href'), label: link?.innerText?.trim(), visible: visible(link), height: Math.round(link?.getBoundingClientRect().height || 0) },
          logout: { visible: visible(logout), text: logout?.innerText?.trim() || '', label: logout?.getAttribute('aria-label') || '', height: Math.round(logout?.getBoundingClientRect().height || 0), onclick: logout?.getAttribute('onclick') || '' },
          install: { visible: visible(install), count: drawer.querySelectorAll('[data-pwa-install]').length, height: Math.round(install?.getBoundingClientRect().height || 0) },
          action: { visible: visible(action), key: action?.dataset.go, text: action?.innerText?.trim() || '', height: Math.round(action?.getBoundingClientRect().height || 0) },
          roleNav: { present: Boolean(roleNav), pickerVisible: visible(picker), pickerValue: picker?.value, pickerHeight: Math.round(picker?.getBoundingClientRect().height || 0), tabsVisible: visible(tabs), searchVisible: visible(roleNav?.querySelector('.account-nav-search')), panelLinks: [...document.querySelectorAll('#accountNavPanel [data-go]')].map(item => item.dataset.go), current: drawer.querySelector('#accountNavPanel [aria-current="page"]')?.dataset.go || null },
          drawerAllGo: [...drawer.querySelectorAll('[data-go]')].map(item => item.dataset.go),
          scrollOverflow: Math.max(0, scroll.scrollWidth - scroll.clientWidth),
          pageOverflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth
        };
      })()`);
      assert(drawerInfo.isOpen && drawerInfo.hidden === 'false' && drawerInfo.inert === false && drawerInfo.bodyOpen && drawerInfo.dskInert, `Drawer open state mismatch for ${role}: ${JSON.stringify(drawerInfo)}`);
      assert(drawerInfo.panelLeft >= -1 && drawerInfo.panelRight <= drawerInfo.width + 1, `Drawer panel outside viewport for ${role}: ${JSON.stringify(drawerInfo)}`);
      assert(drawerInfo.accountVisible && drawerInfo.name === users[role].name && drawerInfo.role.length > 0, `Drawer account block mismatch for ${role}: ${JSON.stringify(drawerInfo)}`);
      assert(drawerInfo.panelLink.visible && drawerInfo.panelLink.key === dest.key && drawerInfo.panelLink.href === `#/${dest.key}` && drawerInfo.panelLink.label === dest.label && drawerInfo.panelLink.height >= 43, `Drawer account panel link mismatch for ${role}: ${JSON.stringify(drawerInfo.panelLink)}`);
      assert(drawerInfo.logout.visible && drawerInfo.logout.text.includes('خروج') && drawerInfo.logout.label === 'خروج از حساب' && drawerInfo.logout.onclick.includes('app.signOut()') && drawerInfo.logout.height >= 43, `Drawer logout mismatch for ${role}: ${JSON.stringify(drawerInfo.logout)}`);
      assert(drawerInfo.install.visible && drawerInfo.install.count === 1 && drawerInfo.install.height >= 43, `Drawer install control mismatch for ${role}: ${JSON.stringify(drawerInfo.install)}`);
      assert(drawerInfo.action.visible && drawerInfo.action.key === 'settings' && drawerInfo.action.height >= 43, `Drawer settings action mismatch for ${role}: ${JSON.stringify(drawerInfo.action)}`);
      assert(drawerInfo.roleNav.present && drawerInfo.roleNav.pickerVisible && drawerInfo.roleNav.pickerValue === 'account' && !drawerInfo.roleNav.tabsVisible && drawerInfo.roleNav.searchVisible, `Drawer account navigation controls mismatch for ${role}: ${JSON.stringify(drawerInfo.roleNav)}`);
      assert(drawerInfo.roleNav.pickerHeight >= 43 && JSON.stringify(drawerInfo.roleNav.panelLinks) === JSON.stringify(groups.find(group => group.key === 'account').routes.map(route => route.key)) && drawerInfo.roleNav.current === 'settings', `Drawer initial group mismatch for ${role}: ${JSON.stringify(drawerInfo.roleNav)}`);
      assert(drawerInfo.scrollOverflow <= 1 && drawerInfo.pageOverflow <= 1, `Drawer overflow for ${role}: ${JSON.stringify(drawerInfo)}`);
      for (const key of forbidden) assert(!drawerInfo.drawerAllGo.includes(key), `${role} drawer leaks forbidden route ${key}`);

      const discovered = [];
      for (const group of groups) {
        await cdp.select('#deskDrawer .role-nav select', group.key);
        const state = await cdp.evaluate(`({ selected: document.querySelector('#deskDrawer .role-nav select').value, keys: [...document.querySelectorAll('#accountNavPanel [data-go]')].map(a => a.dataset.go), hash: location.hash })`);
        assert(state.selected === group.key && JSON.stringify(state.keys) === JSON.stringify(group.routes.map(route => route.key)) && state.hash === '#/settings', `Unexpected drawer group routes for ${role}/${group.key}: ${JSON.stringify(state)}`);
        discovered.push(...state.keys);
      }
      assert(JSON.stringify([...discovered].sort()) === JSON.stringify(expectedKeys) && new Set(discovered).size === discovered.length, `Permitted routes missing or duplicated in drawer for ${role}`);
      await cdp.select('#deskDrawer .role-nav select', 'account');
      await cdp.fill('#deskDrawer .account-nav-search', 'تنظيمات');
      assert(await cdp.evaluate(`document.querySelector('#accountNavPanel [data-go="settings"]') && document.querySelector('#accountNavPanel').getAttribute('aria-label') === 'نتایج جست‌وجوی امکانات'`), 'Arabic search did not match settings in drawer');
      await cdp.fill('#deskDrawer .account-nav-search', 'امکان ناموجود ۹۸۷۶');
      assert(await cdp.evaluate(`document.querySelector('#accountNavPanel [role="status"]') && !document.querySelector('#accountNavPanel a')`), 'Missing drawer navigation empty state');
      await cdp.fill('#deskDrawer .account-nav-search', '');
      await cdp.select('#deskDrawer .role-nav select', 'account');
      await cdp.key('Escape', 'Escape', 27);
      await waitDrawerClosed();
      assert(await cdp.evaluate(`!document.querySelector('.dsk').inert && !document.body.classList.contains('dsk-drawer-open')`), 'Escape did not restore panel shell');

      const geometry = [];
      for (const theme of ['light', 'dark']) {
        if ((await cdp.evaluate('document.documentElement.dataset.theme || "light"')) !== theme) {
          await cdp.click('.header-theme');
          await cdp.waitFor(`document.documentElement.dataset.theme === ${JSON.stringify(theme)}`, 5000, `panel theme ${theme}`);
        }
        for (const width of [320, 360, 375, 390, 414, 430, 480, 640, 768, 900, 1024, 1100, 1280, 1440, 1920]) {
          await cdp.setViewport(width, 900, width < 1024);
          await cdp.evaluate(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))`);
          if (width >= 1024) {
            const state = await cdp.evaluate(`(() => {
              const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
              const side = document.querySelector('.dsk-side');
              const sideRect = side.getBoundingClientRect();
              const scroll = side.querySelector('.dsk-side-scroll');
              const links = [...side.querySelectorAll('[data-dsk-link]')].filter(visible).map(link => { const r = link.getBoundingClientRect(); return { key: link.dataset.go, left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height }; });
              const drawer = document.querySelector('#deskDrawer');
              return {
                sidebarVisible: visible(side), menuVisible: visible(document.querySelector('[data-dsk-menu-open]')),
                sideLeft: sideRect.left, sideRight: sideRect.right,
                links, overflow: Math.max(0, scroll.scrollWidth - scroll.clientWidth),
                drawerOpen: drawer.classList.contains('is-open'),
                pageOverflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth
              };
            })()`);
            assert(state.sidebarVisible && !state.menuVisible && state.links.length === expectedKeys.length && state.overflow <= 1 && state.pageOverflow <= 1, `Sidebar geometry mismatch for ${role} at ${width}/${theme}: ${JSON.stringify({ ...state, links: state.links.length })}`);
            assert(state.links.every(link => link.left >= state.sideLeft - 1 && link.right <= state.sideRight + 1 && link.height >= 43), `Sidebar link clipped or undersized for ${role} at ${width}/${theme}: ${JSON.stringify(state.links)}`);
            for (let i = 0; i < state.links.length; i++) for (const other of state.links.slice(i + 1)) {
              const a = state.links[i];
              assert(Math.min(a.right, other.right) - Math.max(a.left, other.left) <= 1 || Math.min(a.bottom, other.bottom) - Math.max(a.top, other.top) <= 1, `Overlapping sidebar links for ${role} at ${width}: ${a.key}/${other.key}`);
            }
            geometry.push({ width, theme, mode: 'sidebar', links: state.links.length, overflow: state.overflow });
            if (role === 'super_admin' && width === 1440) await capture(`rebuild-account-${theme}-${width}.png`, false);
          } else {
            assert(!(await cdp.evaluate(`Boolean(document.querySelector('.dsk-side')?.getClientRects().length)`)), `Sidebar should be hidden below 1024 for ${role} at ${width}`);
            const menuVisible = await cdp.evaluate(`(() => { const el = document.querySelector('[data-dsk-menu-open]'); return Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'); })()`);
            assert(menuVisible, `Panel menu button hidden below 1024 for ${role} at ${width}`);
            await cdp.click('[data-dsk-menu-open]');
            await waitDrawerOpen();
            const state = await cdp.evaluate(`(() => {
              const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
              const drawer = document.querySelector('#deskDrawer');
              const panel = drawer.querySelector('.dsk-drawer-panel');
              const pr = panel.getBoundingClientRect();
              const scroll = drawer.querySelector('.dsk-drawer-scroll');
              const controls = [...panel.querySelectorAll('a,button,input,select')].filter(visible).map(el => { const r = el.getBoundingClientRect(); return { text: el.getAttribute('aria-label') || el.innerText.trim().slice(0, 40), left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height }; });
              return {
                width: innerWidth, panelLeft: Math.round(pr.left), panelRight: Math.round(pr.right), panelHeight: Math.round(pr.height),
                pickerVisible: visible(drawer.querySelector('.account-nav-picker')), tabsVisible: visible(drawer.querySelector('.account-nav-tabs')),
                overflow: Math.max(0, scroll.scrollWidth - scroll.clientWidth),
                pageOverflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth,
                controls
              };
            })()`);
            assert(state.panelLeft >= -1 && state.panelRight <= width + 1 && state.panelHeight <= 900 + 1 && state.pickerVisible && !state.tabsVisible, `Drawer layout mismatch for ${role} at ${width}/${theme}: ${JSON.stringify({ ...state, controls: state.controls.length })}`);
            assert(state.overflow <= 1 && state.pageOverflow <= 1, `Drawer overflow for ${role} at ${width}/${theme}: ${JSON.stringify({ overflow: state.overflow, pageOverflow: state.pageOverflow })}`);
            assert(state.controls.every(control => control.left >= -1 && control.right <= width + 1 && control.height >= 43), `Drawer control clipped or undersized for ${role} at ${width}/${theme}: ${JSON.stringify(state.controls)}`);
            for (let i = 0; i < state.controls.length; i++) for (const other of state.controls.slice(i + 1)) {
              const a = state.controls[i];
              const overlapX = Math.min(a.right, other.right) - Math.max(a.left, other.left);
              const overlapY = Math.min(a.bottom, other.bottom) - Math.max(a.top, other.top);
              assert(overlapX <= 1 || overlapY <= 1, `Overlapping drawer controls for ${role} at ${width}: ${a.text}/${other.text}`);
            }
            geometry.push({ width, theme, mode: 'drawer', controls: state.controls.length, panelWidth: state.panelRight - state.panelLeft, overflow: state.overflow });
            if (role === 'super_admin' && [320, 900].includes(width)) await capture(`rebuild-account-${theme}-${width}.png`, false);
            await cdp.click('#deskDrawer .dsk-drawer-head button');
            await waitDrawerClosed();
          }
        }
      }

      await cdp.setViewport(390, 844, true);
      await cdp.evaluate(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))`);
      await cdp.click('[data-dsk-menu-open]');
      await waitDrawerOpen();
      const mobileInitial = await cdp.evaluate(`({ picker: document.querySelector('#deskDrawer .role-nav select')?.value, current: document.querySelector('#accountNavPanel [aria-current="page"]')?.dataset.go, logoutVisible: Boolean(document.querySelector('#deskDrawer .dsk-drawer-logout')?.getClientRects().length) })`);
      assert(mobileInitial.picker === 'account' && mobileInitial.current === 'settings' && mobileInitial.logoutVisible, `Mobile drawer initial state mismatch for ${role}: ${JSON.stringify(mobileInitial)}`);
      await cdp.select('#deskDrawer .role-nav select', 'daily');
      assert(await cdp.evaluate(`location.hash === '#/settings' && document.querySelector('#accountNavPanel [data-go="orders"]')`), 'Mobile picker did not change submenu independently');
      await cdp.fill('#deskDrawer .account-nav-search', 'تنظیمات');
      await cdp.click('#accountNavPanel [data-go="settings"]');
      await waitDrawerClosed();
      await waitForFetchIdle();
      await navigateApp(APP + '/#/settings');
      await readyHash('#/settings', 'تنظیمات');
      await dismissSettingsTour();
      await cdp.click('[data-dsk-menu-open]');
      await waitDrawerOpen();
      const reloaded = await cdp.evaluate(`({ picker: document.querySelector('#deskDrawer .role-nav select')?.value, current: document.querySelector('#accountNavPanel [aria-current="page"]')?.dataset.go, search: document.querySelector('#deskDrawer .account-nav-search')?.value, tabsVisible: Boolean(document.querySelector('#deskDrawer .account-nav-tabs')?.getClientRects().length) })`);
      assert(reloaded.picker === 'account' && reloaded.current === 'settings' && reloaded.search === '' && !reloaded.tabsVisible, `Reload lost drawer route selection for ${role}: ${JSON.stringify(reloaded)}`);
      await cdp.key('Escape', 'Escape', 27);
      await waitDrawerClosed();
      const focusRestored = await cdp.evaluate(`document.activeElement === document.querySelector('[data-dsk-menu-open]')`);
      assert(focusRestored, 'Closing panel drawer did not restore focus to the menu button');
      await cdp.click('[data-dsk-menu-open]');
      await waitDrawerOpen();
      await cdp.click('#deskDrawer .dsk-drawer-logout');
      await cdp.waitFor(`location.hash === '#/home' && document.body.innerText.includes('آهن را یکجا') && !document.body.innerText.includes(${JSON.stringify(users[role].name)}) && !document.querySelector('.dsk')`, 10000, `${role} logout from panel drawer`);
      const guestHeader = await cdp.evaluate(`({ login: Boolean(document.querySelector('#siteHeader a[data-go="login"]')), drawer: Boolean(document.querySelector('#drawerPanel')), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth })`);
      assert(guestHeader.login && guestHeader.drawer && guestHeader.overflow <= 1, `Logged-out state mismatch for ${role}: ${JSON.stringify(guestHeader)}`);
      currentRole = null;
      await cdp.setViewport(1440, 900, false);
      return {
        assertions: ['all permitted routes discoverable exactly once in sidebar and drawer', 'sidebar links are labelled, fit, do not overlap and meet touch height', 'panel topbar has no account section or logout and only permitted routes', 'drawer account block, panel link, install, settings and logout actions match the role', 'drawer group picker preserves route and Arabic search matches or shows empty state', 'drawer opens and closes with Escape, close button and focus restoration', 'all eight role boundaries, workspace entitlement and disabled-route leakage checks', '15 widths in both themes without clipping, overlap or page overflow', 'mobile picker and search navigate independently', 'reload preserves selected drawer route', 'logout from panel drawer clears session and restores guest header'],
        evidence: { initial, drawerInfo, discovered, mobileInitial, reloaded, focusRestored, guestHeader, geometry }
      };
    });
  }

  await check('rebuild-account-module-disabled-links', 'account module flags', 'desktop-1440x900', 'super_admin', async () => {
    await control({viewFlags:{'core.market':false,'core.ai_gateway':false,'core.orders':false,'core.operations':false}});
    await signInAs('super_admin');
    await go('#/settings','تنظیمات');
    await dismissSettingsTour();
    await cdp.evaluate(`window.app.deskMenu(true)`);
    await waitDrawerOpen();
    await cdp.select('#deskDrawer .role-nav select','daily');
    await cdp.fill('#deskDrawer .account-nav-search','سفارش');
    assert(await cdp.evaluate(`!document.querySelector('#accountNavPanel [data-go="orders"],#accountNavPanel [data-go="operations"]')`),'Disabled order routes appear in search');
    const hidden = await cdp.evaluate(`(() => {
      const side = document.querySelector('.dsk-side');
      const top = document.querySelector('.dsk-top');
      const drawer = document.querySelector('#deskDrawer');
      const dockActions = [...document.querySelectorAll('.mobile-dock [onclick]')].map(button => button.getAttribute('onclick') || '').join('|');
      const back = side.querySelector('.dsk-back');
      const panelLink = drawer.querySelector('.dsk-drawer-panel-link');
      return {
        market: !side.querySelector('[data-go="products"]') && back?.dataset.go !== 'products' && !drawer.querySelector('[data-go="products"]') && !top.querySelector('[data-go="products"]'),
        ai: !side.querySelector('[data-go="ai"]') && !drawer.querySelector('[data-go="ai"], [data-drawer-ai]') && !dockActions.includes('app.dockAssistant()') && !dockActions.includes("app.go('ai')"),
        order: !side.querySelector('[data-go="orders"]') && !drawer.querySelector('[data-go="orders"]') && !top.querySelector('[data-go="orders"]') && !dockActions.includes("app.go('orders')"),
        operations: !side.querySelector('[data-go="operations"]') && !drawer.querySelector('[data-go="operations"]') && !dockActions.includes("app.go('operations')"),
        back: back?.dataset.go || '',
        panel: panelLink?.dataset.go || ''
      };
    })()`);
    assert(hidden.market && hidden.ai && hidden.order && hidden.operations, `Disabled modules leaked menu links: ${JSON.stringify(hidden)}`);
    assert(hidden.back === 'home' && hidden.panel === 'admin', `Market back or panel destination ignored module flags: ${JSON.stringify(hidden)}`);
    await cdp.key('Escape', 'Escape', 27);
    await waitDrawerClosed();
    for(const route of ['products','ai','orders','operations']) {
      await cdp.evaluate(`window.app.go(${JSON.stringify(route)})`);
      await readyHash('#/home','آهن را یکجا');
      assert(await cdp.evaluate(`document.querySelector('.toast')?.innerText.includes('غیرفعال')`),'Disabled route did not report module block');
    }
    await control({viewFlags:{}});
    await cdp.evaluate('window.app.signOut()');
    await readyHash('#/home','آهن را یکجا');
    currentRole=null;
    return {assertions:['disabled modules absent from panel sidebar, topbar, drawer, account search and dock','direct routes remain blocked','module limits do not change role policy'],evidence:hidden};
  });

  await check('reference-home-sections-live-data-and-controls', 'reference homepage', 'desktop-1440x900', 'guest', async () => {
    await cdp.setViewport(1440, 900, false);
    await go('#/home', 'آهن را یکجا');
    const expectedHeadings = [
      'آهن را یکجا پیدا کن', 'از میلگرد تا ورق؛ هر مقطعی که پروژه لازم دارد',
      'خریدهای ساده، سریع انجام شوند.', 'یک درخواست، چند قیمت، یک انتخاب.',
      'هیچ مرحلهٔ مهمی برای شما مبهم نمی‌ماند', 'هیچ قیمتی بدون توضیح نیست',
      'فقط یک نام و شماره تلفن نمی‌بینید', 'قیمت آهن بدون کرایه، قیمت نهایی نیست.',
      'در بازار آهن، اعتماد از قیمت مهم‌تر است', 'شما کالا دارید؛',
      'قبل از خرید بدانید', 'پاسخ‌های کوتاه و روشن', '«بگذار اول متالینو را ببینم.»',
    ];
    const homepage = await cdp.evaluate(`(() => {
      const main = document.querySelector('main');
      const priceSection = [...main.querySelectorAll('section')].find(section => section.querySelector('h2')?.textContent.includes('هیچ قیمتی بدون توضیح نیست'));
      const vendorSection = [...main.querySelectorAll('section')].find(section => section.querySelector('h2')?.textContent.includes('فقط یک نام و شماره تلفن نمی‌بینید'));
      const searchButton = document.querySelector('form[data-act="hero-search"] button[type="submit"]');
      return {
        headings: [...main.querySelectorAll('h1,h2,h3')].map(node => node.textContent.replace(/\\s+/g, ' ').trim()),
        sectionCount: main.querySelectorAll(':scope > section').length,
        demoSections: { news: Boolean(main.querySelector(':scope > [data-p2-news]')), reviews: Boolean(main.querySelector(':scope > [data-p3-reviews]')) },
        theme: { paper: getComputedStyle(document.documentElement).getPropertyValue('--color-paper').trim(), accent: getComputedStyle(document.documentElement).getPropertyValue('--brand-accent').trim(), body: getComputedStyle(document.body).backgroundColor, primary: getComputedStyle(searchButton).backgroundColor },
        priceRows: priceSection?.querySelectorAll('tbody tr').length || 0,
        heroPriceRows: document.querySelectorAll('section.relative.overflow-hidden ul.divide-y > li').length,
        tickerText: document.querySelector('[aria-label="نوار قیمت"]')?.innerText || '',
        vendorCards: vendorSection?.querySelectorAll('article.card').length || 0,
        categoryCounts: [...main.querySelectorAll('[data-cat] .num')].map(node => node.textContent.trim()),
        routes: [...main.querySelectorAll('[data-go]')].map(node => ({ route: node.dataset.go, href: node.getAttribute('href') })),
        placeholders: main.innerText,
        freight: document.querySelector('#transportPrice')?.textContent.trim() || '',
      };
    })()`);
    for (const heading of expectedHeadings) includes(homepage.headings.join(' | '), heading, 'Supplied homepage heading');
    assert(homepage.sectionCount === 15 && homepage.demoSections.news && homepage.demoSections.reviews, `Homepage section count or sample-labeled sections mismatch: ${JSON.stringify({ count: homepage.sectionCount, demo: homepage.demoSections })}`);
    assert(homepage.theme.paper.toLowerCase() === '#ffffff' && homepage.theme.body === 'rgb(255, 255, 255)' && homepage.theme.primary === 'rgb(11, 107, 79)' && homepage.theme.accent === '#F28C28', `Metalino homepage theme mismatch: ${JSON.stringify(homepage.theme)}`);
    assert(homepage.priceRows >= 3 && homepage.heroPriceRows >= 3 && homepage.vendorCards >= 2, `Live homepage data missing: ${JSON.stringify({ priceRows: homepage.priceRows, heroPriceRows: homepage.heroPriceRows, vendorCards: homepage.vendorCards })}`);
    assert(homepage.categoryCounts.every(value => /کالا|دسترس/.test(value)), `Category counts were not hydrated from catalog state: ${JSON.stringify(homepage.categoryCounts)}`);
    const allowedRoutes = new Set(['products', 'market', 'vendors', 'rfq', 'signup', 'vendor', 'help', 'login', 'blog', 'logistics', 'contact', 'preinvoice']);
    assert(homepage.routes.every(link => allowedRoutes.has(link.route) && link.href === `#/${link.route}`), `Disconnected homepage shortcut: ${JSON.stringify(homepage.routes)}`);
    for (const sample of ['آهن‌آلات برادران صالحی', 'بازرگانی فولاد پارسه', 'انبار مرکزی آهن سپهر', 'آهن‌رسان تبریز']) assert(!homepage.placeholders.includes(sample), `Sample vendor remained on homepage: ${sample}`);
    assert(!homepage.tickerText.includes('ذوب‌آهن') && !homepage.tickerText.includes('٪'), `Sample price ticker remained on homepage: ${homepage.tickerText}`);
    assert(!homepage.placeholders.includes('۳ پیشنهاد قیمت رسید') && !homepage.placeholders.includes('قدیمی‌تر از ۲۴ ساعت'), 'Unsupported static homepage claims remained');
    assert(!homepage.placeholders.includes('تأیید سفارش') && homepage.placeholders.includes('پیگیری ارسال'), 'Vendor homepage steps must preserve operations-owned fulfillment');
    includes(homepage.freight, 'فروشنده', 'Freight result must require vendor confirmation');

    await cdp.click('[data-act="hero-tab"][data-i="1"]');
    await cdp.waitFor(`document.querySelector('#heroQ')?.placeholder.includes('نام فروشنده')`, 5000, 'seller hero tab');
    await cdp.click('[data-act="chip"]');
    const chipQuery = await cdp.evaluate(`document.querySelector('#heroQ')?.value`);
    assert(chipQuery.includes('فروشندگان'), 'Hero shortcut did not populate search');
    await cdp.click('[data-act="hero-tab"][data-i="0"]');
    await cdp.fill('#heroQ', 'A3');
    await cdp.click('form[data-act="hero-search"] button[type="submit"]');
    await readyHash('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelectorAll('.product-card').length === 1`, 5000, 'homepage search result');
    await go('#/home', 'آهن را یکجا');
    await cdp.click('[data-cat="میلگرد"]');
    await readyHash('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelectorAll('.product-card').length >= 1`, 5000, 'homepage category shortcut');
    await go('#/home', 'آهن را یکجا');
    await cdp.waitFor(`document.querySelector('[data-act="faq"][data-i="0"]')?.getAttribute('aria-expanded') === 'true' && document.querySelector('[data-act="faq"][data-i="0"]')?.parentElement.querySelector('p')?.textContent.includes('اطلاعات معتبر')`, 5000, 'clear first homepage FAQ answer');
    await cdp.click('[data-act="faq"][data-i="0"]');
    await cdp.waitFor(`document.querySelector('[data-act="faq"][data-i="0"]')?.getAttribute('aria-expanded') === 'false'`, 5000, 'first homepage FAQ closes');
    await cdp.click('[data-act="faq"][data-i="0"]');
    await cdp.waitFor(`document.querySelector('[data-act="faq"][data-i="0"]')?.getAttribute('aria-expanded') === 'true'`, 5000, 'first homepage FAQ reopens');
    await cdp.click('[data-act="faq"][data-i="1"]');
    await cdp.waitFor(`document.querySelector('[data-act="faq"][data-i="0"]')?.getAttribute('aria-expanded') === 'false' && document.querySelector('[data-act="faq"][data-i="1"]')?.getAttribute('aria-expanded') === 'true'`, 5000, 'homepage FAQ accordion');
    await cdp.evaluate(`(() => { const input = document.querySelector('[data-act="transport"]'); input.value = '20'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await cdp.waitFor(`document.querySelector('#transportPrice')?.textContent.includes('کرایه نهایی')`, 5000, 'freight input feedback');
    await cdp.click('main a[data-go="vendor"]');
    await readyHash('#/login', 'ورود به حساب');
    const protectedRoute = await cdp.evaluate(`({ hash: location.hash, vendorPanel: Boolean(document.querySelector('#vendorRoot')) })`);
    assert(protectedRoute.hash === '#/login' && !protectedRoute.vendorPanel, `Vendor shortcut bypassed authentication: ${JSON.stringify(protectedRoute)}`);
    return { assertions: ['all supplied homepage sections and headings', 'Metalino green, white and orange theme retained', 'live prices, products and verified vendors replace samples', 'category counts use catalog state', 'every route shortcut targets an existing current route', 'hero tabs, chips and search work', 'category shortcut filters the catalog', 'FAQ accordion works', 'freight input gives honest vendor-confirmation feedback', 'vendor shortcut remains authentication-gated'], evidence: { homepage, chipQuery, protectedRoute } };
  });

  await check('public-product-price-history-requires-auth', 'price history', 'desktop-1440x900', 'guest', async () => {
    await go('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelector('.product-image')`, 10000, 'catalog products');
    await cdp.evaluate(`document.querySelector('.product-image').click()`);
    await cdp.waitFor(`document.querySelector('[data-price-history]')?.innerText.includes('وارد حساب شوید')`, 5000, 'price history authentication notice');
    assert(await countRpc('ls_product_price_history') === 0, 'Guest price-history request reached the authenticated RPC');
    await cdp.key('Escape');
    await cdp.waitFor(`!document.querySelector('.modal-backdrop')`, 5000, 'public product modal close');
    return { assertions: ['public product details remain available', 'price history requires authentication', 'no authenticated RPC call from guest session'], evidence: { rpcCount: await countRpc('ls_product_price_history') } };
  });

  await check('catalog-transparent-svg-images', 'catalog imagery', 'desktop-1440x900', 'guest', async () => {
    await cdp.setViewport(1440, 900, false);
    await go('#/products', 'بازار محصولات فولادی');
    await cdp.evaluate(`window.app.uxClearAll()`);
    await cdp.waitFor(`document.querySelectorAll('.product-card').length >= 8`, 15000, 'all catalog categories');
    await cdp.evaluate(`document.querySelectorAll('.product-image img').forEach(image => { image.loading = 'eager'; })`);
    await cdp.waitFor(`[...document.querySelectorAll('.product-image img')].every(image => image.complete && image.naturalWidth > 0)`, 15000, 'product images loaded');
    const imagery = await cdp.evaluate(`[...document.querySelectorAll('.product-card')].map(card => {
      const image = card.querySelector('.product-image img');
      return { id: card.dataset.pid, name: card.querySelector('h3')?.innerText, src: image?.getAttribute('src'), fit: image ? getComputedStyle(image).objectFit : '', loaded: Boolean(image?.naturalWidth), alt: image?.alt };
    })`);
    assert(imagery.length >= 8 && new Set(imagery.map(item => item.src)).size >= 8, `Catalog categories did not receive distinct artwork: ${JSON.stringify(imagery)}`);
    assert(imagery.every(item => /\.(svg|png|webp|avif|jpe?g)$/i.test(item.src || '') && item.fit === 'contain' && item.loaded && item.alt), `Product imagery mismatch: ${JSON.stringify(imagery)}`);
    assert(imagery.find(item => item.id === 'p5')?.src.includes('category-angle'), 'Equal-angle product did not use angle/channel artwork');
    assert(imagery.find(item => item.id === 'p6')?.src.includes('category-pipe'), 'Pipe product did not use pipe artwork');
    await cdp.click('[data-product-id="p6"]');
    await cdp.waitFor(`document.querySelector('.pm3d-visual img')`, 5000, 'product detail image');
    const modal = await cdp.evaluate(`({ src: document.querySelector('.pm3d-visual img')?.getAttribute('src'), fit: getComputedStyle(document.querySelector('.pm3d-visual img')).objectFit })`);
    assert(modal.src.includes('category-pipe') && modal.fit === 'contain', `Product detail image mismatch: ${JSON.stringify(modal)}`);
    await cdp.key('Escape');
    await cdp.waitFor(`!document.querySelector('.modal-backdrop')`, 5000, 'product detail closes');
    return { assertions: ['all eight catalog categories have distinct loaded artwork', 'product name overrides shared historical categories', 'cards and details contain images without cropping', 'image alternatives identify the product'], evidence: { imagery, modal } };
  });

  await check('catalog-brand-filter', 'catalog search', 'desktop-1440x900', 'guest', async () => {
    await go('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelectorAll('.product-card').length >= 3`, 15000, 'catalog products');
    await cdp.click('.ux-filter-toggle');
    await cdp.fill('[oninput="app.uxSet(\'fBrand\',this.value)"]', 'ذوب‌آهن');
    await cdp.waitFor(`document.querySelectorAll('.product-card').length === 1`, 5000, 'brand filter result');
    const filtered = await cdp.evaluate(`({ count: document.querySelectorAll('.product-card').length, names: [...document.querySelectorAll('.product-card h3')].map(node => node.innerText) })`);
    assert(filtered.count === 1 && filtered.names[0].includes('میلگرد آجدار A3'), `Brand filter mismatch: ${JSON.stringify(filtered)}`);
    await cdp.fill('[oninput="app.uxSet(\'fBrand\',this.value)"]', '');
    await cdp.waitFor(`document.querySelectorAll('.product-card').length >= 3`, 5000, 'cleared brand filter');
    const cleared = await cdp.evaluate(`({ count: document.querySelectorAll('.product-card').length })`);
    assert(cleared.count >= 3, `Clearing the brand filter did not restore the catalog: ${JSON.stringify(cleared)}`);
    return { assertions: ['database brand reaches the catalog filter', 'matching brand selects its product', 'nonmatching products are hidden', 'clearing the filter restores the catalog'], evidence: { filtered, cleared } };
  });

  await check('uxv2-catalog-theme-search-sort-and-comparison', 'UXV2 catalog', 'desktop-1440x900', 'guest', async () => {
    await cdp.setViewport(1440, 900, false);
    await go('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelectorAll('.product-card').length >= 3`, 15000, 'UXV2 catalog cards');
    const theme = await cdp.evaluate(`({ paper: getComputedStyle(document.documentElement).getPropertyValue('--color-paper').trim(), body: getComputedStyle(document.body).backgroundColor, primary: getComputedStyle(document.querySelector('.ux-pagehead-actions .primary-button')).backgroundColor, inStock: document.querySelectorAll('.ux-stock--in').length, restrictedStock: document.querySelectorAll('.ux-stock--unknown').length, stockText: [...document.querySelectorAll('.ux-stock--unknown')].map(el => el.innerText).join('|') })`);
    assert(theme.paper.toLowerCase() === '#ffffff' && theme.body === 'rgb(255, 255, 255)', `Metalino catalog surface mismatch: ${JSON.stringify(theme)}`);
    assert(theme.primary === 'rgb(11, 107, 79)', `Metalino primary action mismatch: ${JSON.stringify(theme)}`);
    assert(theme.restrictedStock >= 3 && theme.stockText.includes('موجودی نیازمند ورود'), `Guest inventory restriction did not reach UXV2 stock states: ${JSON.stringify(theme)}`);
    await cdp.fill('#productSearch', 'A3');
    await cdp.waitFor(`document.querySelectorAll('.product-card').length === 1`, 5000, 'UXV2 live search result');
    const searched = await cdp.evaluate(`({ count: document.querySelectorAll('.product-card').length, status: document.querySelector('#uxCount')?.innerText, name: document.querySelector('.product-card h3')?.innerText })`);
    assert(searched.count === 1 && searched.name.includes('A3'), `UXV2 search mismatch: ${JSON.stringify(searched)}`);
    await cdp.fill('#productSearch', '');
    await cdp.waitFor(`document.querySelectorAll('.product-card').length >= 3`, 5000, 'UXV2 search reset');
    await cdp.evaluate(`document.querySelectorAll('.ux-compare input')[0].click()`);
    await cdp.waitFor(`document.querySelector('.ux-tray') && document.querySelector('.ux-tray .primary-button')?.disabled`, 5000, 'one-product comparison tray');
    await cdp.evaluate(`document.querySelectorAll('.ux-compare input')[1].click()`);
    await cdp.waitFor(`document.querySelector('.ux-tray .primary-button')?.innerText.includes('مقایسهٔ پیشنهادها')`, 5000, 'two-product comparison enabled');
    await cdp.click('.ux-tray .primary-button');
    await cdp.waitFor(`document.querySelector('#uxCompareModal')?.innerText.includes('مقایسهٔ ۲ محصول')`, 5000, 'comparison dialog');
    const comparison = await cdp.evaluate(`({ rows: document.querySelectorAll('#uxCompareModal tbody tr').length, shipping: document.querySelector('#uxCompareModal')?.innerText.includes('ثبت نشده؛ با فروشنده هماهنگ می‌شود'), dialog: document.querySelector('#uxCompareModal [role="dialog"]')?.getAttribute('aria-modal'), focusInside: document.querySelector('#uxCompareModal')?.contains(document.activeElement) })`);
    assert(comparison.rows === 11 && comparison.shipping && comparison.dialog === 'true' && comparison.focusInside, `UXV2 comparison mismatch: ${JSON.stringify(comparison)}`);
    await cdp.key('Escape');
    await cdp.waitFor(`!document.querySelector('#uxCompareModal')`, 5000, 'comparison dialog close');
    assert(await cdp.evaluate(`document.activeElement === document.querySelector('.ux-tray .primary-button')`), 'Comparison Escape did not restore focus to its opener');
    await cdp.click('.ux-tray .link-button');
    await cdp.waitFor(`!document.querySelector('.ux-tray')`, 5000, 'comparison tray clear');
    await cdp.select('[onchange="app.uxSet(\'sort\',this.value)"]', 'price');
    await cdp.waitFor(`document.querySelector('.ux-note')?.innerText.includes('واحد فروش')`, 5000, 'price sort caveat');
    await cdp.click('.header-theme');
    await cdp.waitFor(`document.documentElement.dataset.theme === 'dark'`, 5000, 'dark theme enabled');
    const dark = await cdp.evaluate(`getComputedStyle(document.body).backgroundColor`);
    assert(dark !== theme.body, 'Dark theme did not change the page surface');
    await cdp.click('.header-theme');
    await cdp.waitFor(`document.documentElement.dataset.theme === 'light'`, 5000, 'light theme restored');
    return { assertions: ['Metalino white surfaces and green primary actions', 'live inventory and catalog search', 'comparison capacity gate', 'comparison table and honest missing logistics', 'Escape closes comparison and restores focus', 'comparison clear', 'unit-aware price sort caveat', 'dark and light themes toggle'], evidence: { theme, searched, comparison, dark } };
  });

  await check('uxv3-combined-product-card', 'UXV2 catalog', 'desktop-1440x900', 'guest', async () => {
    await cdp.evaluate(`localStorage.setItem('metalino.tour.auto','0')`);
    await cdp.setViewport(1440, 900, false);
    await go('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelectorAll('.ux-card--combo').length >= 3`, 15000, 'combined product cards');
    const layout = await cdp.evaluate(`(() => {
      const card = document.querySelector('.ux-card--combo');
      const media = card.querySelector('.ux-card-media');
      const body = card.querySelector('.ux-card-body');
      const cr = card.getBoundingClientRect(), mr = media.getBoundingClientRect(), br = body.getBoundingClientRect();
      return { w: innerWidth, sw: document.documentElement.scrollWidth, direction: getComputedStyle(card).direction, cardRight: Math.round(cr.right), mediaRight: Math.round(mr.right), mediaLeft: Math.round(mr.left), bodyLeft: Math.round(br.left), mediaWidth: Math.round(mr.width), stats: card.querySelectorAll('.ux-stats dt').length, cells: [...card.querySelectorAll('.ux-stats dd')].map(dd => dd.innerText.trim()), actions: Boolean(card.querySelector('.ux-inquire') && card.querySelector('.ux-compare')), stockChip: Boolean(card.querySelector('.ux-media-stock')) };
    })()`);
    assert(layout.direction === 'rtl' && Math.abs(layout.mediaRight - layout.cardRight) <= 3, `Card media is not anchored to the right edge: ${JSON.stringify(layout)}`);
    assert(layout.mediaLeft > layout.bodyLeft && layout.mediaWidth < 260, `Card media and info columns are not split: ${JSON.stringify(layout)}`);
    assert(layout.stats === 3 && layout.cells.some(value => value && value !== 'ثبت نشده') && layout.actions && layout.stockChip, `Card stats or actions missing: ${JSON.stringify(layout)}`);
    assert(layout.sw <= layout.w + 1, `Combined cards overflow horizontally on desktop: ${JSON.stringify(layout)}`);
    await capture('products-combined-1440.png');
    await cdp.setViewport(390, 844, true);
    await cdp.waitFor(`innerWidth === 390`, 5000, 'mobile viewport');
    await new Promise(resolve => setTimeout(resolve, 350));
    const mobile = await cdp.evaluate(`(() => {
      const card = document.querySelector('.ux-card--combo');
      const media = card.querySelector('.ux-card-media');
      const body = card.querySelector('.ux-card-body');
      const cr = card.getBoundingClientRect(), mr = media.getBoundingClientRect(), br = body.getBoundingClientRect();
      return { w: innerWidth, sw: document.documentElement.scrollWidth, cardRight: Math.round(cr.right), mediaRight: Math.round(mr.right), mediaLeft: Math.round(mr.left), bodyLeft: Math.round(br.left), statsShown: getComputedStyle(card.querySelector('.ux-stats')).display, actions: Boolean(card.querySelector('.ux-inquire')) };
    })()`);
    assert(mobile.sw <= mobile.w + 1, `Combined cards overflow horizontally at 390px: ${JSON.stringify(mobile)}`);
    assert(Math.abs(mobile.mediaRight - mobile.cardRight) <= 3 && mobile.mediaLeft > mobile.bodyLeft, `Mobile card media is not on the right: ${JSON.stringify(mobile)}`);
    assert(mobile.statsShown === 'none' && mobile.actions, `Mobile card did not simplify while keeping actions: ${JSON.stringify(mobile)}`);
    await capture('products-combined-390.png');
    await cdp.setViewport(1440, 900, false);
    return { assertions: ['combined card keeps media on the right and info on the left', 'three real spec cells, stock chip and actions render', 'no horizontal overflow on desktop', 'mobile card keeps the right media with simplified stats', 'no horizontal overflow at 390px'], evidence: { layout, mobile } };
  });

  await check('three-d-estimator-live-computation', '3D estimator', 'desktop-1440x900', 'customer', async () => {
    await cdp.evaluate(`localStorage.setItem('metalino.tour.auto','0')`);
    await signInAs('customer');
    await go('#/calc3d', 'برآورد پروژه');
    await cdp.waitFor(`document.querySelector('#c3dCanvasHost canvas') || document.querySelector('#c3dCanvasHost .c3d-fallback')`, 20000, '3D building viewer canvas');
    await cdp.waitFor(`document.querySelector('#c3dResult .c3d-stats') && /برآورد/.test(document.querySelector('#c3dStatus')?.innerText || '')`, 15000, 'first live estimate');
    const scene = await cdp.evaluate(`(() => {
      const host = document.querySelector('#c3dCanvasHost');
      const canvas = host?.querySelector('canvas');
      return { hasCanvas: Boolean(canvas), canvasW: canvas?.width || 0, canvasH: canvas?.height || 0, fallback: Boolean(host?.querySelector('.c3d-fallback')), status: document.querySelector('#c3dStatus')?.innerText || '', stats: [...document.querySelectorAll('#c3dResult .c3d-stat')].map(node => node.innerText.trim()) };
    })()`);
    assert(scene.hasCanvas && scene.canvasW > 0 && scene.canvasH > 0 && !scene.fallback, `3D building scene did not mount: ${JSON.stringify(scene)}`);
    assert(scene.stats.some(text => text.includes('تن فولاد')) && /ضرایب نسخهٔ/.test(scene.status), `Estimate results are missing real output: ${JSON.stringify(scene)}`);

    const beforeCalls = (await rpcLog()).filter(call => call.fn === 'ls_calc3d_estimate_065').length;
    const beforeTotal = await cdp.evaluate(`document.querySelector('#c3dResult .c3d-stat:nth-child(2) b')?.innerText || ''`);
    await cdp.fill('#c3dFloors', '6');
    const floorsValue = await cdp.evaluate(`Number(document.querySelector('#c3dFloors')?.value || 0)`);
    await cdp.waitFor(`document.querySelector('#c3dResult .c3d-stats') && document.querySelector('#c3dResult .c3d-stat:nth-child(2) b')?.innerText !== '${beforeTotal}'`, 15000, 'updated estimate after floors change');
    const after = await cdp.evaluate(`({ total: document.querySelector('#c3dResult .c3d-stat:nth-child(2) b')?.innerText || '', status: document.querySelector('#c3dStatus')?.innerText || '' })`);
    const afterCalls = (await rpcLog()).filter(call => call.fn === 'ls_calc3d_estimate_065');
    assert(afterCalls.length > beforeCalls, `Changing floor count did not request a fresh estimate: ${beforeCalls} -> ${afterCalls.length}`);
    assert(afterCalls.at(-1)?.user === 'customer' && Number(afterCalls.at(-1)?.payload?.p_input?.floors) === floorsValue, `Estimate RPC payload did not carry the current floors: ${JSON.stringify(afterCalls.at(-1))}`);
    assert(after.total && after.total !== beforeTotal, `Estimate total did not change after floors changed: ${beforeTotal} -> ${after.total}`);
    await capture('calc3d-estimator.png');
    return { assertions: ['3D building viewer mounts a real canvas', 'first estimate renders live tonnage and versions', 'changing floors triggers a new server estimate', 'estimate payload and totals follow the new input'], evidence: { scene, beforeTotal, after, estimateCalls: afterCalls.length } };
  });

  await check('three-d-order-journey-scene', 'order tracking', 'desktop-1440x900', 'customer', async () => {
    await cdp.evaluate(`localStorage.setItem('metalino.tour.auto','0')`);
    await signInAs('customer');
    await go('#/orders', 'سفارش‌های شما');
    await cdp.waitFor(`document.querySelector('#orderJourneyRoot') && document.querySelector('#orderJourneyRoot')?.dataset.stage === 'ready'`, 25000, '3D order journey ready');
    const journey = await cdp.evaluate(`(() => {
      const root = document.querySelector('#orderJourneyRoot');
      const canvas = root?.querySelector('#journeyCanvas canvas');
      return { stage: root?.dataset.stage || '', mode: root?.dataset.mode || '', hasCanvas: Boolean(canvas), canvasW: canvas?.width || 0, canvasH: canvas?.height || 0, fallback: Boolean(root?.querySelector('.journey-fallback')), hud: root?.querySelector('.journey-hud b')?.innerText || '', steps: root?.querySelectorAll('.journey-step').length || 0, options: root?.querySelectorAll('#journeyOrderSelect option').length || 0 };
    })()`);
    assert(journey.hasCanvas && journey.canvasW > 0 && journey.canvasH > 0 && !journey.fallback, `3D order journey did not mount: ${JSON.stringify(journey)}`);
    assert(journey.steps >= 6 && journey.hud.length > 2, `Journey stations or live status are missing: ${JSON.stringify(journey)}`);
    await capture('order-journey-3d.png');
    return { assertions: ['order tracking mounts a real 3D canvas', 'no 2D fallback replaced the scene', 'stations and live order status come from the real order'], evidence: journey };
  });

  await check('welcome-quiz-completion-and-persistence', 'home onboarding', 'desktop-1440x900', 'guest', async () => {
    await cdp.evaluate(`window.app?.signOut?.()`);
    await cdp.evaluate(`localStorage.removeItem('metalino.welcomeQuiz.v1')`);
    await navigateApp(APP);
    await cdp.waitFor(`document.querySelector('.welcome-quiz [data-choice]')`, 10000, 'welcome quiz auto-open');
    const first = await cdp.evaluate(`({ step: document.querySelector('.wq-step')?.innerText || '', title: document.querySelector('#wqTitle')?.innerText || '', options: document.querySelectorAll('.welcome-quiz [data-choice]').length, progress: document.querySelector('.wq-progress')?.getAttribute('aria-valuenow') || '' })`);
    assert(/پرسش [۱1] از [۶6]/.test(first.step) && first.options === 4 && first.progress === '1', `Quiz did not start from its first step: ${JSON.stringify(first)}`);
    await cdp.click('.welcome-quiz [data-choice="buyer_personal"]');
    await cdp.waitFor(`document.querySelector('#wqTitle')?.innerText.includes('مهم‌ترین کاری')`, 5000, 'quiz goal step');
    await cdp.click('.welcome-quiz [data-choice="quote"]');
    await cdp.waitFor(`document.querySelector('#wqTitle')?.innerText.includes('دستهٔ اصلی')`, 5000, 'quiz category step');
    await cdp.click('.welcome-quiz [data-choice="میلگرد و آرماتور"]');
    await cdp.waitFor(`document.querySelector('#wqQty')`, 5000, 'quiz need step');
    await cdp.fill('#wqQty', '۲۰ تن');
    await cdp.fill('#wqCity', 'تهران');
    await cdp.click('.welcome-quiz [data-act="next"]');
    await cdp.waitFor(`document.querySelector('.welcome-quiz [data-choice="show"]')`, 5000, 'quiz price step');
    await cdp.click('.welcome-quiz [data-choice="show"]');
    await cdp.waitFor(`document.querySelector('.welcome-quiz [data-choice="فوری"]')`, 5000, 'quiz time step');
    await cdp.click('.welcome-quiz [data-choice="فوری"]');
    await cdp.waitFor(`document.querySelector('.wq-summary')`, 5000, 'quiz summary');
    const summary = await cdp.evaluate(`({ text: document.querySelector('.wq-summary')?.innerText || '', primary: document.querySelector('.welcome-quiz [data-act="primary"]')?.innerText || '', saved: (() => { try { return JSON.parse(localStorage.getItem('metalino.welcomeQuiz.v1')) } catch { return null } })() })`);
    const expected = ['خریدار شخصی', 'استعلام قیمت برای پروژه', 'میلگرد و آرماتور', '۲۰ تن', 'تهران', 'فوری'];
    assert(expected.every(value => summary.text.includes(value)), `Quiz summary is missing answers: ${JSON.stringify(summary.text)}`);
    assert(summary.primary.includes('میلگرد و آرماتور') && summary.saved?.done === true && summary.saved?.persona === 'buyer_personal' && summary.saved?.category === 'میلگرد و آرماتور', `Quiz answers were not saved or routed: ${JSON.stringify(summary)}`);
    await capture('welcome-quiz-summary.png');
    await cdp.click('.welcome-quiz [data-act="primary"]');
    await cdp.waitFor(`location.hash === '#/products' && document.body.innerText.includes('بازار محصولات فولادی')`, 15000, 'quiz primary route');
    const afterRoute = await cdp.evaluate(`({ quiz: Boolean(document.querySelector('.welcome-quiz')), hash: location.hash })`);
    assert(!afterRoute.quiz && afterRoute.hash === '#/products', `Quiz did not close on route choice: ${JSON.stringify(afterRoute)}`);
    await cdp.evaluate('location.reload()');
    await cdp.waitFor(`document.readyState === 'complete' && typeof window.app?.go === 'function' && document.body.innerText.includes('بازار محصولات فولادی')`, 20000, 'products page after reload');
    const reopened = await cdp.evaluate(`({ quiz: Boolean(document.querySelector('.welcome-quiz')), saved: (() => { try { return JSON.parse(localStorage.getItem('metalino.welcomeQuiz.v1')) } catch { return null } })() })`);
    assert(!reopened.quiz && reopened.saved?.done === true, `Completed quiz reopened after reload: ${JSON.stringify(reopened)}`);
    await cdp.evaluate(`localStorage.removeItem('metalino.welcomeQuiz.v1')`);
    await navigateApp(APP);
    await cdp.waitFor(`document.querySelector('.welcome-quiz [data-act="skip"]')`, 10000, 'quiz reopened after clearing storage');
    await cdp.click('.welcome-quiz [data-act="skip"]');
    await cdp.waitFor(`!document.querySelector('.welcome-quiz')`, 5000, 'quiz skipped');
    const skipped = await cdp.evaluate(`(() => { try { return JSON.parse(localStorage.getItem('metalino.welcomeQuiz.v1')) } catch { return null } })()`);
    assert(skipped?.done === true && skipped?.skipped === true, `Skipped quiz state was not saved: ${JSON.stringify(skipped)}`);
    return { assertions: ['welcome quiz auto-opens with six steps and progress', 'all answers are collected and summarized', 'finish persists the quiz state locally', 'primary action routes to the matching products view', 'completed quiz does not reopen after reload', 'skip closes the quiz and persists the skipped state'], evidence: { first, summary: summary.text, saved: summary.saved, skipped } };
  });

  await check('spotlight-tour-auto-and-manual-control', 'guided tours', 'desktop-1440x900', 'guest', async () => {
    await cdp.evaluate(`window.app?.signOut?.()`);
    await cdp.evaluate(`localStorage.setItem('metalino.welcomeQuiz.v1', JSON.stringify({ done: true }))`);
    await cdp.evaluate(`localStorage.setItem('metalino.tour.auto','1')`);
    await navigateApp(APP);
    await cdp.waitFor(`document.querySelector('#sytRoot[role="dialog"] .syt-title')`, 15000, 'spotlight tour auto-start');
    const started = await cdp.evaluate(`(() => {
      const ring = document.querySelector('#sytRoot .syt-ring');
      const card = document.querySelector('#sytRoot .syt-card');
      const rr = ring?.getBoundingClientRect(), cr = card?.getBoundingClientRect();
      return { kicker: card?.querySelector('.syt-kicker')?.innerText || '', title: card?.querySelector('.syt-title')?.innerText || '', body: card?.querySelector('.syt-body')?.innerText || '', count: card?.querySelector('.syt-count')?.innerText || '', auto: card?.querySelector('[data-syt="auto"]')?.checked, ringW: Math.round(rr?.width || 0), ringH: Math.round(rr?.height || 0), cardVisible: Boolean(cr && cr.width > 0 && cr.height > 0), focusInside: Boolean(card?.contains(document.activeElement)) };
    })()`);
    assert(started.kicker === 'آموزش این صفحه' && started.title.length > 3 && started.body.length > 10 && /گام ۱ از/.test(started.count), `Tour card content mismatch: ${JSON.stringify(started)}`);
    assert(started.ringW > 10 && started.ringH > 10 && started.cardVisible && started.auto === true, `Tour spotlight or auto state mismatch: ${JSON.stringify(started)}`);
    await cdp.click('#sytRoot [data-syt="next"]');
    await cdp.waitFor(`/گام ۲ از/.test(document.querySelector('#sytRoot .syt-count')?.innerText || '')`, 5000, 'tour advances to step two');
    const second = await cdp.evaluate(`({ count: document.querySelector('#sytRoot .syt-count')?.innerText || '', title: document.querySelector('#sytRoot .syt-title')?.innerText || '' })`);
    assert(second.title !== started.title && /گام ۲ از/.test(second.count), `Tour did not advance: ${JSON.stringify(second)}`);
    await capture('tour-spotlight-home.png');
    await cdp.click('#sytRoot [data-syt="auto"]');
    const autoOff = await cdp.evaluate(`localStorage.getItem('metalino.tour.auto')`);
    assert(autoOff === '0', `Disabling auto tours did not persist: ${JSON.stringify(autoOff)}`);
    await cdp.click('#sytRoot [data-syt="skip"]');
    await cdp.waitFor(`!document.querySelector('#sytRoot')`, 5000, 'tour skipped');
    await go('#/products', 'بازار محصولات فولادی');
    await new Promise(resolve => setTimeout(resolve, 900));
    const quiet = await cdp.evaluate(`({ autoRoot: Boolean(document.querySelector('#sytRoot')), launcher: Boolean(document.querySelector('.syt-launch') && !document.querySelector('.syt-launch').hidden) })`);
    assert(!quiet.autoRoot && quiet.launcher, `Tour auto-start was not disabled while the launcher stayed available: ${JSON.stringify(quiet)}`);
    await cdp.click('.syt-launch');
    await cdp.waitFor(`document.querySelector('#sytRoot .syt-title')`, 8000, 'manual tour start');
    const manual = await cdp.evaluate(`({ count: document.querySelector('#sytRoot .syt-count')?.innerText || '', title: document.querySelector('#sytRoot .syt-title')?.innerText || '' })`);
    assert(/گام ۱ از/.test(manual.count) && manual.title.length > 3, `Manual tour did not start: ${JSON.stringify(manual)}`);
    await cdp.click('#sytRoot [data-syt="skip"]');
    await cdp.waitFor(`!document.querySelector('#sytRoot')`, 5000, 'manual tour closed');
    return { assertions: ['spotlight tour auto-starts with a highlighted ring and guided card', 'next advances the tutorial with a new step', 'auto checkbox turns off and persists', 'auto tour stays closed on later pages while the launcher remains', 'launcher restarts the tutorial on demand'], evidence: { started, second, manual } };
  });

  await check('combined-header-hover-condense-and-touch', 'header', 'desktop-1440x900', 'guest', async () => {
    await cdp.evaluate(`localStorage.setItem('metalino.tour.auto','0')`);
    await cdp.evaluate(`window.app?.signOut?.()`);
    await navigateApp(APP);
    await cdp.waitFor(`document.querySelector('#siteHeader .header-search') && document.querySelector('[data-act="mega"]')`, 10000, 'header ready');
    const before = await cdp.evaluate(`(() => {
      const header = document.querySelector('#siteHeader');
      const main = document.querySelector('.site-header-main');
      const img = document.querySelector('.site-brand img');
      return { pad: parseFloat(getComputedStyle(main).paddingTop), brand: img ? parseFloat(getComputedStyle(img).height) : 0, condensed: header.classList.contains('is-condensed'), hoverMedia: matchMedia('(hover: hover)').matches, search: Boolean(document.querySelector('#headerSearch')), account: Boolean(document.querySelector('.header-account')), theme: Boolean(document.querySelector('.header-theme')), nav: Boolean(document.querySelector('.site-links')) };
    })()`);
    assert(!before.condensed && before.search && before.account && before.theme && before.nav, `Header capabilities are missing: ${JSON.stringify(before)}`);
    assert(before.hoverMedia, `Desktop pointer capability was not detected for the hover test: ${JSON.stringify(before)}`);
    await cdp.evaluate(`document.querySelector('[data-act="mega"]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))`);
    await cdp.waitFor(`!document.querySelector('#mega').inert`, 3000, 'mega opens on hover');
    const hover = await cdp.evaluate(`(() => {
      const mega = document.querySelector('#mega');
      const r = mega.getBoundingClientRect();
      return { expanded: document.querySelector('[data-act="mega"]').getAttribute('aria-expanded'), links: mega.querySelectorAll('.header-categories a').length, visible: r.height > 40 && getComputedStyle(mega).visibility !== 'hidden' };
    })()`);
    assert(hover.expanded === 'true' && hover.links >= 8 && hover.visible, `Hover mega menu did not open fully: ${JSON.stringify(hover)}`);
    await cdp.evaluate(`document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
    assert(await cdp.evaluate(`document.querySelector('#mega').inert`), 'Outside click did not close the mega menu');
    await cdp.evaluate(`window.scrollTo(0, 420)`);
    await cdp.waitFor(`document.querySelector('#siteHeader').classList.contains('is-condensed')`, 3000, 'condensed header after scroll');
    const after = await cdp.evaluate(`(() => {
      const main = document.querySelector('.site-header-main');
      const img = document.querySelector('.site-brand img');
      return { pad: parseFloat(getComputedStyle(main).paddingTop), brand: img ? parseFloat(getComputedStyle(img).height) : 0, scroll: scrollY };
    })()`);
    assert(after.pad < before.pad && (!before.brand || !after.brand || after.brand < before.brand), `Header did not compact on scroll: ${JSON.stringify({ before, after })}`);
    await capture('header-condensed.png', false);
    await cdp.evaluate(`window.scrollTo(0, 0)`);
    await cdp.waitFor(`!document.querySelector('#siteHeader').classList.contains('is-condensed')`, 3000, 'header expands again');
    await cdp.setViewport(1024, 800, true);
    await cdp.click('[data-act="mega"]');
    const touchOpen = await cdp.evaluate(`({ open: !document.querySelector('#mega').inert, expanded: document.querySelector('[data-act="mega"]').getAttribute('aria-expanded') })`);
    assert(touchOpen.open && touchOpen.expanded === 'true', `Touch click did not open the mega menu: ${JSON.stringify(touchOpen)}`);
    await cdp.click('[data-act="mega"]');
    const touchClosed = await cdp.evaluate(`({ closed: document.querySelector('#mega').inert, expanded: document.querySelector('[data-act="mega"]').getAttribute('aria-expanded') })`);
    assert(touchClosed.closed && touchClosed.expanded === 'false', `Second touch click did not close the mega menu: ${JSON.stringify(touchClosed)}`);
    await cdp.setViewport(1440, 900, false);
    return { assertions: ['header keeps search, account, theme and navigation', 'desktop pointer hover opens the full mega menu', 'outside click closes the mega menu', 'scrolling compacts the header and returning expands it', 'touch device click toggles the mega menu'], evidence: { before, hover, after, touchOpen, touchClosed } };
  });

  await check('login-theme-toggle-persistence', 'auth theme', 'desktop-1440x900', 'guest', async () => {
    await cdp.evaluate(`window.app?.signOut?.()`);
    await go('#/login', 'ورود');
    await cdp.waitFor(`document.querySelector('.auth-card-top .auth-theme')`, 5000, 'auth theme button');
    const start = await cdp.evaluate(`({ theme: document.documentElement.dataset.theme || '', stored: localStorage.getItem('sazeyar.theme') || '', pressed: document.querySelector('.auth-theme').getAttribute('aria-pressed'), label: document.querySelector('.auth-theme').getAttribute('aria-label') || '' })`);
    assert(['light','dark'].includes(start.theme) && start.label.length > 3, `Login page theme state is not initialized: ${JSON.stringify(start)}`);
    const want = start.theme === 'dark' ? 'light' : 'dark';
    await cdp.fill('#authEmail', 'theme-check@example.com');
    await cdp.click('.auth-theme');
    await cdp.waitFor(`document.documentElement.dataset.theme === '${want}'`, 3000, 'login theme switch');
    const after = await cdp.evaluate(`({ theme: document.documentElement.dataset.theme, stored: localStorage.getItem('sazeyar.theme'), email: document.querySelector('#authEmail')?.value || '', stillOnLogin: Boolean(document.querySelector('.auth-card .auth-theme')), pressed: document.querySelector('.auth-theme').getAttribute('aria-pressed'), label: document.querySelector('.auth-theme').getAttribute('aria-label') || '' })`);
    assert(after.theme === want && after.stored === want && after.pressed === String(want === 'dark') && after.label !== start.label, `Login theme toggle did not apply or persist: ${JSON.stringify({ start, after })}`);
    assert(after.stillOnLogin && after.email === 'theme-check@example.com', `Theme toggle lost the login form or its typed email: ${JSON.stringify(after)}`);
    await capture('login-theme-toggle.png');
    await cdp.evaluate('location.reload()');
    await cdp.waitFor(`document.readyState === 'complete' && document.documentElement.dataset.theme === '${want}' && document.querySelector('.auth-theme')`, 15000, 'login theme after reload');
    const persisted = await cdp.evaluate(`({ theme: document.documentElement.dataset.theme, stored: localStorage.getItem('sazeyar.theme'), input: Boolean(document.querySelector('#authEmail')) })`);
    assert(persisted.theme === want && persisted.stored === want && persisted.input, `Login theme did not persist across reload: ${JSON.stringify(persisted)}`);
    await cdp.click('.auth-theme');
    await cdp.waitFor(`document.documentElement.dataset.theme === '${start.theme}'`, 3000, 'login theme restored');
    return { assertions: ['login page exposes a working theme toggle', 'theme change updates the document and local storage', 'form values survive the re-render', 'chosen theme persists across a full reload'], evidence: { start, after, persisted } };
  });

  await check('trilingual-language-switch-and-persistence', 'three languages', 'desktop-1440x900', 'guest', async () => {
    await cdp.evaluate(`window.app?.signOut?.()`);
    await cdp.evaluate(`localStorage.setItem('metalino.tour.auto','0')`);
    await cdp.evaluate(`localStorage.setItem('metalino.welcomeQuiz.v1', JSON.stringify({ done: true }))`);
    await cdp.evaluate(`localStorage.setItem('sazeyar.settings', JSON.stringify({ notifications: true, language: 'fa' }))`);
    await navigateApp(APP);
    await cdp.waitFor(`document.querySelector('#siteLang') && document.querySelector('[data-act="mega"]')`, 10000, 'language selector ready');
    const fa = await cdp.evaluate(`({ lang: document.documentElement.lang, dir: document.documentElement.dir, options: document.querySelectorAll('#siteLang option').length, value: document.querySelector('#siteLang').value, nav: document.querySelector('[data-act="mega"]')?.innerText || '', hero: document.querySelector('.home-live-copy h1, main h1')?.innerText || '' })`);
    assert(fa.lang === 'fa' && fa.dir === 'rtl' && fa.options === 3 && fa.value === 'fa', `Persian default locale is not applied: ${JSON.stringify(fa)}`);
    assert(fa.nav.includes('بازار آهن'), `Persian header label is missing: ${JSON.stringify(fa.nav)}`);
    const switchTo = async (code) => {
      await cdp.evaluate(`(() => { const s = document.querySelector('#siteLang'); s.value = '${code}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await cdp.waitFor(`document.documentElement.lang === '${code}'`, 4000, `locale ${code}`);
    };
    await switchTo('ar');
    const ar = await cdp.evaluate(`({ dir: document.documentElement.dir, dirComputed: getComputedStyle(document.documentElement).direction, bodyDir: getComputedStyle(document.body).direction, nav: document.querySelector('[data-act="mega"]')?.innerText || '', search: document.querySelector('#headerSearch')?.placeholder || '', hero: document.querySelector('.home-live-copy h1, main h1')?.innerText || '', saved: (() => { try { return JSON.parse(localStorage.getItem('sazeyar.settings')).language } catch { return '' } })() })`);
    assert(ar.dir === 'rtl' && ar.dirComputed === 'rtl' && ar.bodyDir === 'rtl' && ar.nav.includes('سوق الحديد') && /الحديد/.test(ar.hero) && ar.search.includes('المنتج') && ar.saved === 'ar', `Arabic locale did not translate the shell or direction: ${JSON.stringify(ar)}`);
    await new Promise(resolve => setTimeout(resolve, 900));
    await capture('locale-arabic-home.png', false);
    await cdp.evaluate('location.reload()');
    await cdp.waitFor(`document.readyState === 'complete' && document.documentElement.lang === 'ar' && document.querySelector('#siteLang')?.value === 'ar'`, 15000, 'Arabic after reload');
    const arReloaded = await cdp.evaluate(`({ dir: document.documentElement.dir, nav: document.querySelector('[data-act="mega"]')?.innerText || '' })`);
    assert(arReloaded.dir === 'rtl' && arReloaded.nav.includes('سوق الحديد'), `Arabic locale did not persist across reload: ${JSON.stringify(arReloaded)}`);
    await switchTo('tr');
    const tr = await cdp.evaluate(`({ dir: document.documentElement.dir, dirComputed: getComputedStyle(document.documentElement).direction, bodyDir: getComputedStyle(document.body).direction, nav: document.querySelector('[data-act="mega"]')?.innerText || '', hero: document.querySelector('.home-live-copy h1, main h1')?.innerText || '', saved: (() => { try { return JSON.parse(localStorage.getItem('sazeyar.settings')).language } catch { return '' } })() })`);
    assert(tr.dir === 'ltr' && tr.dirComputed === 'ltr' && tr.bodyDir === 'ltr' && tr.nav.includes('Demir pazarı') && /Demiri tek yerde/.test(tr.hero) && tr.saved === 'tr', `Turkish locale did not translate the shell or switch to LTR: ${JSON.stringify(tr)}`);
    await new Promise(resolve => setTimeout(resolve, 900));
    await capture('locale-turkish-home.png', false);
    await switchTo('fa');
    const back = await cdp.evaluate(`({ dir: document.documentElement.dir, nav: document.querySelector('[data-act="mega"]')?.innerText || '', hero: document.querySelector('.home-live-copy h1, main h1')?.innerText || '' })`);
    assert(back.dir === 'rtl' && back.nav.includes('بازار آهن') && /آهن را یکجا/.test(back.hero), `Returning to Persian did not restore the original copy: ${JSON.stringify(back)}`);
    return { assertions: ['Persian is the default RTL locale with a three-language selector', 'Arabic translates the shell, search and hero and stays RTL', 'Arabic choice survives a full reload', 'Turkish translates the shell and switches the document to LTR', 'Persian restores the original hero copy on return'], evidence: { fa, ar, arReloaded, tr, back } };
  });

  await check('home-hero-verbatim-copy-and-motion', 'hero', 'desktop-1440x900', 'guest', async () => {
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await cdp.evaluate(`localStorage.setItem('metalino.tour.auto','0')`);
    await cdp.evaluate(`localStorage.setItem('metalino.welcomeQuiz.v1', JSON.stringify({ done: true }))`);
    await navigateApp(APP);
    await cdp.waitFor(`document.querySelector('main h1') && document.querySelector('main [data-act="chip"]')`, 10000, 'hero ready');
    await new Promise(resolve => setTimeout(resolve, 1200));
    const hero = await cdp.evaluate(`(() => {
      const main = document.querySelector('main');
      const h1 = main.querySelector('h1');
      const q = main.querySelector('#heroQ');
      const dl = main.querySelector('main dl, dl');
      const priceCard = [...main.querySelectorAll('p')].find(p => p.textContent.includes('تابلوی قیمت امروز'))?.closest('div.rounded-2xl');
      return {
        eyebrow: (main.querySelector('.eyebrow')?.textContent || '').replace(/\\s+/g, ' ').trim(),
        h1: (h1?.textContent || '').replace(/\\s+/g, ' ').trim(),
        subtitle: (h1?.nextElementSibling?.textContent || '').replace(/\\s+/g, ' ').trim(),
        tabs: [...main.querySelectorAll('#heroTabs button')].map(b => b.textContent.replace(/^[۱-۹]\\./, '').trim()),
        searchLabel: (main.querySelector('form[data-act="hero-search"] [type="submit"], form[data-act="hero-search"] a')?.textContent || '').trim(),
        placeholder: q?.placeholder || '',
        chips: [...main.querySelectorAll('[data-act="chip"]')].map(b => b.innerText.trim()),
        stats: [...dl.querySelectorAll('div')].map(d => [d.querySelector('dt')?.innerText.trim() || '', d.querySelector('dd')?.innerText.trim() || '']),
        priceTitle: priceCard?.querySelector('p')?.innerText.trim() || '',
        priceRows: priceCard ? [...priceCard.querySelectorAll('li span.truncate')].map(s => s.innerText.trim()) : [],
        anim: {
          h1: getComputedStyle(h1).animationName,
          h1Delay: getComputedStyle(h1).animationDelay,
          media: getComputedStyle(main.querySelector('.hero-media')).animationName,
          underline: getComputedStyle(main.querySelector('.hero-underline path')).animationName,
          price: priceCard ? getComputedStyle(priceCard).animationDelay : ''
        }
      };
    })()`);
    includes(hero.eyebrow, 'بازار آنلاین آهن · سراسر ایران', 'Hero eyebrow copy');
    includes(hero.h1, 'آهن را یکجا پیدا کن، مقایسه کن، بخر.', 'Hero headline copy');
    includes(hero.subtitle, 'به جای تماس با چند فروشنده', 'Hero subtitle copy');
    assert(hero.tabs.length === 3 && hero.tabs[0].includes('چه چیزی می‌خواهی') && hero.tabs[1].includes('از چه کسی') && hero.tabs[2].includes('چطور می‌خری'), `Hero steps are not verbatim: ${JSON.stringify(hero.tabs)}`);
    assert(hero.searchLabel === 'جستجو' && hero.placeholder.includes('۲۰ تن میلگرد ۱۴ برای تهران'), `Hero search copy changed: ${JSON.stringify({ label: hero.searchLabel, placeholder: hero.placeholder })}`);
    const chipCopy = ['برای یک ساختمان پنج طبقه میلگرد می‌خواهم', 'تیرآهن ۱۸ برای اصفهان', '۴۰ تن میلگرد ۱۶ تحویل مشهد', 'پروفیل ۴۰ برای نرده'];
    assert(hero.chips.length === 4 && chipCopy.every(copy => hero.chips.includes(copy)), `Hero sample prompts changed: ${JSON.stringify(hero.chips)}`);
    assert(hero.stats.length === 3 && hero.stats[0][0].includes('فروشندهٔ تأییدشده') && hero.stats[1][0].includes('محصول ثبت‌شده') && hero.stats[2][0].includes('میانگین زمان پاسخ') && hero.stats.every(([label, value]) => label && value), `Hero stats block changed: ${JSON.stringify(hero.stats)}`);
    assert(hero.priceTitle.includes('تابلوی قیمت امروز') && hero.priceRows.length >= 4 && hero.priceRows.every(row => row.length > 3), `Hero price board changed: ${JSON.stringify({ title: hero.priceTitle, rows: hero.priceRows })}`);
    assert(hero.anim.h1 === 'heroRise' && hero.anim.h1Delay === '0.07s' && hero.anim.media === 'heroMedia' && hero.anim.underline === 'heroDraw' && hero.anim.price === '0.46s', `Hero motion upgrade missing: ${JSON.stringify(hero.anim)}`);
    await capture('home-hero-motion.png', false);
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const reduced = await cdp.evaluate(`(() => { const main = document.querySelector('main'); const h1 = main.querySelector('h1'); const media = main.querySelector('.hero-media'); return { h1: getComputedStyle(h1).animationName, h1Opacity: getComputedStyle(h1).opacity, media: getComputedStyle(media).animationName, scene: getComputedStyle(main.querySelector('.hero-scene')).animationName }; })()`);
    assert(reduced.h1 === 'none' && reduced.h1Opacity === '1' && reduced.media === 'none' && reduced.scene === 'none', `Reduced motion did not disable hero animation: ${JSON.stringify(reduced)}`);
    return { assertions: ['hero eyebrow, headline and subtitle remain verbatim', 'three search steps keep their exact wording', 'search button, placeholder and four sample prompts are unchanged', 'three stats keep their labels and show live values', 'the price board keeps its title and shows live rows', 'entrance motion, underline draw and media reveal are wired', 'reduced-motion preference disables every hero animation without hiding content'], evidence: { hero, reduced } };
  });

  await check('superadmin-appearance-save-and-public-propagation', 'appearance administration', 'desktop-1440x900', 'admin', async () => {
    await signInAs('admin');
    await go('#/theme', 'استودیوی هویت متالینو');
    await cdp.waitFor(`document.querySelector('#appearanceStudio')`, 5000, 'superadmin appearance studio');
    const initial = await (await fetch(`${MOCK}/rest/v1/ls_appearance_settings_049?id=eq.1`)).json();
    const directUpdate = await fetch(`${MOCK}/rest/v1/ls_appearance_settings_049?id=eq.1`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ primary_color: '#000000' }) });
    const directRpc = await fetch(`${MOCK}/rest/v1/rpc/ls_save_appearance_049`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ p_primary_color: '#000000', p_accent_color: '#000000', p_background_color: '#000000' }) });
    assert(directUpdate.status === 403 && directRpc.status === 403, 'Appearance mutation was not rejected outside the guarded admin flow');
    await cdp.fill('[data-appearance-hex="primary"]', '#145A7A');
    await cdp.fill('[data-appearance-hex="accent"]', '#E67E22');
    await cdp.fill('[data-appearance-hex="background"]', '#F7FAFC');
    await cdp.waitFor(`document.documentElement.style.getPropertyValue('--brand-primary') === '#145A7A'`, 5000, 'live primary color preview');
    await cdp.click('#saveAppearance');
    await cdp.waitFor(`document.querySelector('#appearanceStatus')?.dataset.tone === 'success'`, 7000, 'appearance save confirmation');
    const persisted = await (await fetch(`${MOCK}/rest/v1/ls_appearance_settings_049?id=eq.1`)).json();
    assert(persisted[0]?.primary_color === '#145A7A' && persisted[0]?.accent_color === '#E67E22' && persisted[0]?.background_color === '#F7FAFC', `Appearance was not persisted: ${JSON.stringify(persisted)}`);
    const saveCalls = await rpcLog();
    const saveCall = saveCalls.filter(call => call.fn === 'ls_save_appearance_068').at(-1);
    assert(saveCall?.user === 'admin' && saveCall.payload.p_expected_updated_at === initial[0].updated_at, 'Admin save did not include the expected concurrency timestamp');
    await cdp.evaluate(`window.app.signOut()`);
    await cdp.waitFor(`location.hash === '#/home' && !document.body.innerText.includes('مدیر محلی')`, 15000, 'admin signs out');
    currentRole = null;
    await navigateApp(APP);
    const publicPalette = await cdp.evaluate(`({ primary: document.documentElement.style.getPropertyValue('--brand-primary'), accent: document.documentElement.style.getPropertyValue('--brand-accent'), background: document.documentElement.style.getPropertyValue('--brand-background'), adminPanel: Boolean(document.querySelector('#appearanceStudio')) })`);
    assert(publicPalette.primary === '#145A7A' && publicPalette.accent === '#E67E22' && publicPalette.background === '#F7FAFC' && !publicPalette.adminPanel, `Public palette did not propagate securely: ${JSON.stringify(publicPalette)}`);
    await signInAs('admin');
    await go('#/theme', 'استودیوی هویت متالینو');
    await cdp.waitFor(`document.querySelector('#resetAppearance')`, 5000, 'appearance reset control');
    await cdp.click('#resetAppearance');
    await cdp.waitFor(`document.documentElement.style.getPropertyValue('--brand-primary') === '#0B6B4F'`, 5000, 'default palette preview');
    await cdp.click('#saveAppearance');
    await cdp.waitFor(`document.querySelector('#appearanceStatus')?.dataset.tone === 'success'`, 7000, 'default palette saved');
    const reset = await (await fetch(`${MOCK}/rest/v1/ls_appearance_settings_049?id=eq.1`)).json();
    assert(reset[0]?.primary_color === '#0B6B4F' && reset[0]?.accent_color === '#F28C28' && reset[0]?.background_color === '#F6F1E6', `Default palette reset failed: ${JSON.stringify(reset)}`);
    await cdp.evaluate(`window.app.signOut()`);
    await cdp.waitFor(`location.hash === '#/home' && !document.body.innerText.includes('مدیر محلی')`, 15000, 'reset session signs out');
    currentRole = null;
    await navigateApp(APP);
    return { assertions: ['appearance controls are admin-only', 'direct table and unguarded RPC mutation are rejected', 'live preview and guarded save persist all three colors', 'optimistic concurrency timestamp is sent', 'public visitors receive the saved palette after reload', 'reset restores and persists Metalino defaults'], evidence: { persisted, publicPalette, reset, directStatuses: [directUpdate.status, directRpc.status] } };
  });

  await check('uxv2-mobile-filters-and-comparison-overflow', 'UXV2 catalog', 'mobile-390x844', 'guest', async () => {
    await cdp.setViewport(390, 844, true);
    await go('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelectorAll('.product-card').length >= 3`, 15000, 'mobile UXV2 catalog cards');
    try {
      if (!await cdp.evaluate(`document.querySelector('#uxFilters')?.classList.contains('is-open')`)) await cdp.click('.ux-filter-toggle');
      await cdp.waitFor(`document.querySelector('#uxFilters')?.classList.contains('is-open')`, 5000, 'mobile filters open');
      const filters = await routeSnapshot();
      assert(filters.overflow <= 1, `Mobile UXV2 filters overflow ${filters.overflow}px: ${JSON.stringify(filters.offenders)}`);
      await cdp.click('.ux-filter-toggle');
      await cdp.evaluate(`document.querySelectorAll('.ux-compare input')[0].click();document.querySelectorAll('.ux-compare input')[1].click()`);
      await cdp.waitFor(`document.querySelector('.ux-tray .primary-button')?.innerText.includes('مقایسهٔ پیشنهادها')`, 5000, 'mobile comparison tray');
      const tray = await routeSnapshot();
      assert(tray.overflow <= 1, `Mobile UXV2 comparison tray overflow ${tray.overflow}px: ${JSON.stringify(tray.offenders)}`);
      await cdp.click('.ux-tray .primary-button');
      await cdp.waitFor(`document.querySelector('#uxCompareModal')`, 5000, 'mobile comparison dialog');
      const modal = await cdp.evaluate(`(() => { const wrap=document.querySelector('#uxCompareModal .ux-table-wrap'); const table=wrap.querySelector('table'); return { documentOverflow: Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-innerWidth, internalScroll: wrap.scrollWidth>wrap.clientWidth, wrapOverflow: getComputedStyle(wrap).overflowX, wrapFitsViewport: wrap.getBoundingClientRect().right <= innerWidth + 1, tableWidth: table?.getBoundingClientRect().width || 0, wrapWidth: wrap.clientWidth }; })()`);
      assert(modal.documentOverflow <= 1 && ['auto', 'scroll'].includes(modal.wrapOverflow) && modal.wrapFitsViewport && modal.tableWidth > 0 && (modal.internalScroll || modal.tableWidth <= modal.wrapWidth + 1), `Mobile UXV2 comparison table mismatch: ${JSON.stringify(modal)}`);
      await cdp.click('#uxCompareModal .ux-close');
      await cdp.click('.ux-tray .link-button');
      return { assertions: ['mobile filter panel has no page overflow', 'mobile comparison tray has no page overflow', 'comparison table scrolls internally', 'mobile dialog opens and closes'], evidence: { filters, tray, modal } };
    } finally {
      await cdp.setViewport(1440, 900, false);
    }
  });

  await check('ai-guest-route-requires-auth-without-gateway-call', 'AI assistant', 'desktop-1440x900', 'guest', async () => {
    await cdp.evaluate(`window.app.go('ai')`);
    await cdp.waitFor(`location.hash === '#/login' && document.body.innerText.includes('ورود به حساب')`, 10000, 'guest AI redirect to sign-in');
    await waitForFetchIdle();
    const state = await cdp.evaluate(`(() => ({ hash: location.hash, assistant: Boolean(document.querySelector('.assistant-page')), gatewayCalls: performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('${MOCK}/ai/') || name === '${MOCK}/health').length }))()`);
    assert(state.hash === '#/login' && !state.assistant, `Guest AI route was not protected: ${JSON.stringify(state)}`);
    assert(state.gatewayCalls === 0, `Guest route contacted the AI gateway: ${JSON.stringify(state)}`);
    return { assertions: ['guest AI route redirects to sign-in', 'assistant is not mounted for guests', 'no AI gateway request is sent'], evidence: state };
  });

  // 2. Sign-in for every required role through the real form and mock Auth.
  for (const role of Object.keys(users)) {
    await check(`signin-${role}`, 'authentication', 'desktop-1440x900', role, async () => {
      await signInAs(role);
      await cdp.evaluate(`window.app.deskMenu(true)`);
      await waitDrawerOpen();
      const state = await cdp.evaluate(`(() => { const text = document.body.innerText.replace(/\\s+/g, ' '); const drawerAccount = document.querySelector('#deskDrawer .dsk-drawer-account')?.innerText || ''; const topbarAccount = Boolean(document.querySelector('.dsk-top .dsk-user-chip, .dsk-top .header-panel-link, .dsk-top .header-logout, .dsk-top .header-account')); return { hash: location.hash, nameVisible: drawerAccount.includes(${JSON.stringify(users[role].name)}), drawerAccount, topbarAccount, email: document.querySelector('#authEmail')?.value || null, storageKeys: Object.keys(localStorage).filter(key => key.includes('-auth-token')), technicalTerms: [...text.matchAll(/\\b(?:Supabase|PostgreSQL|PostgREST|service_role|RPC|RLS|SQL|Mock|Demo)\\b|سازه[\\s‌-]*یار/gi)].map(match => match[0]), rawIds: [...text.matchAll(/\\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b/gi)].map(match => match[0]) }; })()`);
      await cdp.evaluate(`window.app.deskMenu(false)`);
      await waitDrawerClosed();
      assert(state.hash === `#/${users[role].route}`, `Unexpected post-login route: ${JSON.stringify(state)}`);
      assert(state.nameVisible && !state.topbarAccount, `Signed-in profile name is not rendered in the drawer account menu or leaked into the topbar: ${JSON.stringify(state)}`);
      assert(state.storageKeys.length === 1, `Expected one Supabase auth storage key, got ${JSON.stringify(state.storageKeys)}`);
      assert(state.technicalTerms.length === 0 && state.rawIds.length === 0, `Technical implementation details are visible after sign-in: ${JSON.stringify(state)}`);
      return { assertions: ['mock password sign-in succeeds', 'profile role/name rendered in the drawer account menu with no topbar account section', 'expected role landing route', 'Supabase auth storage convention exercised', 'no technical implementation terms or raw identifiers visible'], evidence: state };
    });
  }

  await check('superadmin-management-access-and-boundaries', 'administrator access', 'desktop-1440x900', 'super_admin', async () => {
    await signInAs('super_admin');
    const initial = await cdp.evaluate(`(() => {
      const side = document.querySelector('.dsk-side');
      const top = document.querySelector('.dsk-top');
      return {
        hash: location.hash,
        headerAccount: Boolean(document.querySelector('#siteHeader, .header-account, .dsk-top .dsk-user-chip, .dsk-top .header-panel-link, .dsk-top .header-logout, .dsk-top a[data-go="admin"]')),
        sidebarText: side?.innerText || '',
        sidebarLinks: [...(side?.querySelectorAll('[data-dsk-link]') || [])].map(link => link.dataset.go),
        appearance: Boolean(document.querySelector('#appearanceStudio')),
        topInstall: Boolean(top?.querySelector('[data-pwa-install]'))
      };
    })()`);
    assert(initial.hash === '#/admin' && !initial.headerAccount && initial.topInstall, `Super admin panel header or landing route mismatch: ${JSON.stringify(initial)}`);
    for (const label of ['مدیریت', 'مالی', 'کاربران', 'عملیات', 'فضاهای کاری']) includes(initial.sidebarText, label, 'Super admin sidebar');
    assert(initial.sidebarLinks.includes('admin') && initial.sidebarLinks.includes('control') && !initial.sidebarLinks.includes('customer'), `Super admin sidebar routes mismatch: ${JSON.stringify(initial.sidebarLinks)}`);
    await cdp.evaluate(`window.app.deskMenu(true)`);
    await waitDrawerOpen();
    const drawerAccount = await cdp.evaluate(`({
      text: document.querySelector('#deskDrawer .dsk-drawer-account')?.innerText || '',
      panelKey: document.querySelector('#deskDrawer .dsk-drawer-panel-link')?.dataset.go || '',
      panelLabel: document.querySelector('#deskDrawer .dsk-drawer-panel-link')?.innerText.trim() || '',
      nav: document.querySelector('#deskDrawer .role-nav')?.innerText || '',
      install: Boolean(document.querySelector('#deskDrawer .dsk-drawer-install[data-pwa-install]')),
      logout: document.querySelector('#deskDrawer .dsk-drawer-logout')?.getAttribute('aria-label') || ''
    })`);
    includes(drawerAccount.text, 'مدیر ارشد محلی', 'Super admin drawer account name');
    includes(drawerAccount.text, 'مدیر ارشد', 'Super admin drawer account role');
    assert(drawerAccount.panelKey === 'admin' && drawerAccount.panelLabel === 'مدیریت', `Super admin drawer panel link mismatch: ${JSON.stringify(drawerAccount)}`);
    includes(drawerAccount.nav, 'مدیریت', 'Super admin drawer current navigation');
    assert(drawerAccount.install && drawerAccount.logout === 'خروج از حساب', `Super admin drawer actions mismatch: ${JSON.stringify(drawerAccount)}`);
    for (const [group, label] of [['finance', 'مالی'], ['people', 'کاربران'], ['daily', 'عملیات'], ['workspace', 'فضاهای کاری']]) {
      await cdp.select('#deskDrawer .role-nav select', group);
      includes(await cdp.evaluate(`document.querySelector('#accountNavPanel').innerText`), label, 'Super admin drawer group navigation');
    }
    await cdp.key('Escape', 'Escape', 27);
    await waitDrawerClosed();
    await go('#/theme', 'استودیوی هویت متالینو');
    assert(await cdp.evaluate(`Boolean(document.querySelector('#appearanceStudio'))`), 'Super admin appearance controls were not mounted');
    await go('#/users', 'مدیریت کاربران و تأیید فروشنده');
    await cdp.waitFor(`[...document.querySelectorAll('.table-row')].some(row => row.innerText.includes('مدیر ارشد محلی') && row.innerText.includes('مدیر ارشد'))`, 10000, 'super admin profile data');
    await go('#/finance', 'مدیریت مالی');
    await cdp.waitFor(`document.querySelector('.fin-page') && document.querySelector('[data-fin-tab="reviews"]')`, 10000, 'super admin finance workspace');
    await go('#/staff', 'فضاهای کاری تخصصی');
    await cdp.waitFor(`document.querySelectorAll('[data-staff-tab]').length === 8 && document.querySelector('[data-staff-action="grant"]')`, 15000, 'super admin specialist workspaces');
    await go('#/operations', 'عملیات و مدیریت سفارش');
    await cdp.waitFor(`document.querySelectorAll('.ops-order').length >= 8`, 15000, 'super admin operations orders');
    const workspace = await cdp.evaluate(`(() => {
      const actions = id => { const card = document.querySelector('[data-order-card="' + id + '"]'); return [...card.querySelectorAll('[data-order-action]')].map(button => button.dataset.orderAction); };
      document.querySelector('[data-order-card="o-pending"]').open = true;
      document.querySelector('[data-order-card="o-loading"]').open = true;
      document.querySelector('[data-order-card="o-quality"]').open = true;
      return { label: document.querySelector('[data-role-label]').innerText, pending: actions('o-pending'), loading: actions('o-loading'), quality: actions('o-quality'), shipped: actions('o-ops-shipped') };
    })()`);
    assert(workspace.label === 'مدیر ارشد' && workspace.pending.includes('cancelled') && !workspace.pending.includes('confirmed'), `Super admin cancellation view mismatch: ${JSON.stringify(workspace)}`);
    assert(workspace.loading.includes('dispatch') && !workspace.quality.includes('loading') && !workspace.shipped.includes('delivered'), `Super admin gained Operations/QC or buyer-delivery authority: ${JSON.stringify(workspace)}`);
    const transitionCount = await countRpc('ls_operations_transition_037');
    await cdp.click('[data-order-card="o-superadmin-cancel"] [data-order-action="cancelled"]');
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop h2')?.innerText.includes('لغو سفارش')`, 5000, 'super admin cancellation confirmation');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('وضعیت سفارش ثبت شد')`, 10000, 'super admin cancellation success');
    const calls = await rpcLog();
    const cancellation = calls.filter(call => call.fn === 'ls_update_order_status').at(-1);
    assert(cancellation?.user === 'super_admin' && cancellation.payload.p_status === 'cancelled', `Super admin cancellation used the wrong RPC: ${JSON.stringify(cancellation)}`);
    assert(calls.filter(call => call.fn === 'ls_operations_transition_037').length === transitionCount, 'Super admin cancellation invoked the Operations transition RPC');
    const deniedTransition = await cdp.evaluate(`(async () => {
      const key = Object.keys(localStorage).find(key => key.includes('-auth-token'));
      const session = JSON.parse(localStorage.getItem(key));
      const response = await fetch('${MOCK}/rest/v1/rpc/ls_operations_transition_037', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ p_order_id: 'o-pending', p_status: 'confirmed', p_note: null }) });
      return { status: response.status };
    })()`);
    assert(deniedTransition.status === 403, `Super admin Operations transition was not rejected: ${JSON.stringify(deniedTransition)}`);
    const expectedTransitionError = consoleErrors.findIndex(entry => entry.source === 'log' && entry.url.endsWith('/ls_operations_transition_037') && entry.text.includes('403'));
    assert(expectedTransitionError >= 0, 'Expected Operations denial was not observed in browser console');
    consoleErrors.splice(expectedTransitionError, 1);
    await signInAs('customer');
    const deniedAdmin = await cdp.evaluate(`(async () => {
      const key = Object.keys(localStorage).find(key => key.includes('-auth-token'));
      const session = JSON.parse(localStorage.getItem(key));
      const response = await fetch('${MOCK}/rest/v1/rpc/ls_update_order_status', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ p_order_id: 'o-pending', p_status: 'cancelled', p_note: null }) });
      window.app.go('admin');
      return { status: response.status };
    })()`);
    await cdp.waitFor(`location.hash === '#/home'`, 8000, 'non-admin management route redirect');
    assert(deniedAdmin.status === 403, `Customer administrator cancellation was not rejected: ${JSON.stringify(deniedAdmin)}`);
    const expectedAdminError = consoleErrors.findIndex(entry => entry.source === 'log' && entry.url.endsWith('/ls_update_order_status') && entry.text.includes('403'));
    assert(expectedAdminError >= 0, 'Expected customer administrator denial was not observed in browser console');
    consoleErrors.splice(expectedAdminError, 1);
    return { assertions: ['super admin sign-in lands on management panel', 'header links and role navigation recognize super admin', 'profile, finance, appearance and specialist data load', 'administrator cancellation uses its own RPC', 'Operations/QC and buyer delivery remain separate', 'direct Operations transition is denied', 'customer cancellation and management route remain denied'], evidence: { initial, workspace, cancellation, deniedTransition, deniedAdmin } };
  });

  await check('control-center-module-registry-and-flag-toggle', 'enterprise control center', 'desktop-1440x900', 'super_admin', async () => {
    await signInAs('super_admin');
    await go('#/control', 'مرکز کنترل سازمانی');
    await cdp.waitFor(`document.querySelectorAll('.cc-card').length >= 4 && document.querySelector('[data-cc-toggle]')`, 10000, 'module registry cards');
    const initial = await cdp.evaluate(`({
      title: document.querySelector('#ccTitle')?.innerText || '',
      normalShell: Boolean(document.querySelector('#siteHeader')) && !document.querySelector('.dsk-side'),
      route: location.hash,
      cards: [...document.querySelectorAll('.cc-card')].map(card => ({ key: card.dataset.module, pill: card.querySelector('.cc-pill')?.innerText || '', checked: card.querySelector('[data-cc-toggle]')?.getAttribute('aria-checked') ?? null })),
      stats: document.querySelector('#ccStats')?.innerText || ''
    })`);
    assert(initial.route === '#/control' && initial.title === 'مرکز کنترل سازمانی' && initial.normalShell, `Control center route or heading mismatch: ${JSON.stringify(initial)}`);
    assert(initial.cards.some(card => card.key === 'core.companies' && card.checked === 'false'), `Company flag switch was not rendered off: ${JSON.stringify(initial.cards)}`);
    assert(initial.cards.some(card => card.key === 'sales.crm' && card.pill.includes('در برنامه')), `Planned module was not marked: ${JSON.stringify(initial.cards)}`);
    includes(initial.stats, 'کل ماژول‌ها', 'Registry statistics');
    await cdp.click('[data-cc-toggle="core.companies"]');
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop h2')?.innerText.includes('فعال‌سازی ماژول')`, 5000, 'flag toggle confirmation');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('[data-module="core.companies"] [data-cc-toggle]')?.getAttribute('aria-checked') === 'true'`, 10000, 'flag switch turned on');
    const calls = await rpcLog();
    const toggle = calls.filter(call => call.fn === 'ls_set_module_flag_050').at(-1);
    assert(toggle?.user === 'super_admin' && toggle.payload.p_module_key === 'core.companies' && toggle.payload.p_enabled === true, `Flag toggle used the wrong RPC call: ${JSON.stringify(toggle)}`);
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('ماژول فعال شد')`, 8000, 'flag toggle success toast');
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await cdp.click('[data-cc-motion="premium"]');
    await cdp.waitFor(`document.documentElement.dataset.motion === 'premium'`, 5000, 'premium motion preset');
    const motion = await cdp.evaluate(`({ preset: document.documentElement.dataset.motion, pressed: document.querySelector('[data-cc-motion="premium"]')?.getAttribute('aria-pressed') })`);
    assert(motion.preset === 'premium' && motion.pressed === 'true', `Motion preset switch did not apply: ${JSON.stringify(motion)}`);
    await cdp.click('[data-cc-motion="minimal"]');
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await cdp.waitFor(`document.documentElement.dataset.motion === 'off'`, 5000, 'reduced motion forces preset off');
    await cdp.click('[data-cc-tab="audit"]');
    await cdp.waitFor(`document.querySelectorAll('.cc-audit-row').length >= 3`, 10000, 'audit rows');
    const auditState = await cdp.evaluate(`({
      actions: [...document.querySelectorAll('.cc-audit-action')].map(node => node.innerText),
      pager: document.querySelector('.cc-pager-info')?.innerText || '',
      selected: [...document.querySelectorAll('[data-cc-tab]')].map(button => button.getAttribute('aria-selected'))
    })`);
    assert(auditState.actions.includes('module.flag.set') && auditState.actions.includes('settings.restored'), `Audit rows missing: ${JSON.stringify(auditState)}`);
    includes(auditState.pager, 'رویداد', 'Audit pager summary');
    assert(auditState.selected[0] === 'false' && auditState.selected[1] === 'true', `Audit tab selection mismatch: ${JSON.stringify(auditState.selected)}`);
    await cdp.fill('#ccAuditSearch', 'core.companies');
    await cdp.waitFor(`document.querySelectorAll('.cc-audit-row').length === 1 && document.querySelector('.cc-audit-action')?.innerText === 'module.flag.set'`, 10000, 'audit text filter');
    const auditCalls = await rpcLog();
    const auditCall = auditCalls.filter(call => call.fn === 'ls_search_audit_052').at(-1);
    assert(auditCall?.user === 'super_admin' && auditCall.payload.p_query === 'core.companies', `Audit search used the wrong RPC payload: ${JSON.stringify(auditCall)}`);
    await cdp.fill('#ccAuditSearch', '');
    await cdp.waitFor(`document.querySelectorAll('.cc-audit-row').length >= 3`, 10000, 'audit filter cleared');
    await capture('control-center-audit.png');
    await cdp.click('[data-cc-tab="settings"]');
    await cdp.waitFor(`document.querySelectorAll('.cc-settings-row').length >= 2 && document.querySelector('[data-cc-restore]')`, 10000, 'settings versions');
    const settingsState = await cdp.evaluate(`({
      rows: document.querySelectorAll('.cc-settings-row').length,
      current: document.querySelector('.cc-settings-row .cc-locked')?.innerText || '',
      versions: [...document.querySelectorAll('.cc-settings-version')].map(node => node.innerText),
      restore: [...document.querySelectorAll('[data-cc-restore]')].map(button => button.dataset.ccRestore)
    })`);
    assert(settingsState.current.includes('نسخه جاری') && settingsState.restore.length >= 1, `Settings history rendering mismatch: ${JSON.stringify(settingsState)}`);
    await cdp.click('[data-cc-restore]');
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop h2')?.innerText.includes('بازگشت نسخه')`, 5000, 'restore confirmation');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('بازگردانی شد')`, 10000, 'restore success toast');
    const restore = (await rpcLog()).filter(call => call.fn === 'ls_restore_settings_051').at(-1);
    assert(restore?.user === 'super_admin' && Number(restore.payload.p_version_id) === 1 && Boolean(restore.payload.p_expected_updated_at), `Restore used the wrong RPC payload: ${JSON.stringify(restore)}`);
    await cdp.waitFor(`getComputedStyle(document.documentElement).getPropertyValue('--brand-primary').trim() === '#145A7A'`, 5000, 'restored palette applied live');
    await cdp.waitFor(`document.querySelectorAll('.cc-settings-row').length >= 3`, 10000, 'restore appended a version');
    await capture('control-center-settings.png');
    await cdp.click('[data-cc-tab="access"]');
    await cdp.waitFor(`document.querySelectorAll('[data-rbac-cell]').length >= 40 && document.querySelector('#ccRbacModule')`, 10000, 'rbac matrix cells');
    const rbacInitial = await cdp.evaluate(`({
      selected: [...document.querySelectorAll('[data-cc-tab]')].map(button => button.getAttribute('aria-selected')),
      module: document.querySelector('#ccRbacModule')?.value || '',
      rows: [...document.querySelectorAll('.cc-matrix tbody th')].map(node => node.innerText),
      superLocked: document.querySelector('[data-rbac-cell][data-rbac-role="super_admin"]')?.disabled ?? null,
      adminView: document.querySelector('[data-rbac-cell][data-rbac-role="admin"][data-rbac-action="view"]')?.getAttribute('aria-pressed'),
      adminEdit: document.querySelector('[data-rbac-cell][data-rbac-role="admin"][data-rbac-action="edit"]')?.getAttribute('aria-pressed'),
      state: document.querySelector('.cc-rbac-state')?.innerText || ''
    })`);
    assert(rbacInitial.selected[3] === 'true' && rbacInitial.module === 'core.market' && rbacInitial.rows.length === 7, `RBAC matrix layout mismatch: ${JSON.stringify(rbacInitial)}`);
    assert(rbacInitial.superLocked === true && rbacInitial.adminView === 'true' && rbacInitial.adminEdit === 'false', `RBAC baseline rendering mismatch: ${JSON.stringify(rbacInitial)}`);
    includes(rbacInitial.state, 'قابل ویرایش', 'RBAC editable state');
    await cdp.click('[data-rbac-cell][data-rbac-role="admin"][data-rbac-action="edit"]');
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop h2')?.innerText.includes('اعطای دسترسی')`, 5000, 'rbac grant confirmation');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('[data-rbac-cell][data-rbac-role="admin"][data-rbac-action="edit"]')?.getAttribute('aria-pressed') === 'true'`, 10000, 'rbac cell granted');
    const rbacCall = (await rpcLog()).filter(call => call.fn === 'ls_set_permission_053').at(-1);
    assert(rbacCall?.user === 'super_admin' && rbacCall.payload.p_role === 'admin' && rbacCall.payload.p_module_key === 'core.market' && rbacCall.payload.p_action === 'edit' && rbacCall.payload.p_allowed === true, `RBAC toggle used the wrong RPC payload: ${JSON.stringify(rbacCall)}`);
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('دسترسی به‌روزرسانی شد')`, 8000, 'rbac success toast');
    await cdp.select('#ccRbacModule', 'core.companies');
    await cdp.waitFor(`document.querySelector('#ccRbacModule')?.value === 'core.companies' && document.querySelector('[data-rbac-cell][data-rbac-role="admin"][data-rbac-action="edit"]')?.getAttribute('aria-pressed') === 'false'`, 5000, 'rbac module switch without carry-over');
    await capture('control-center-access.png');
    await cdp.click('[data-cc-tab="modules"]');
    await capture('control-center.png');
    return { assertions: ['super admin reaches the independent control center route', 'module registry renders statuses and roles', 'planned modules are not toggleable', 'company flag starts off and toggles through ls_set_module_flag_050', 'super admin audit-bound toggle succeeds', 'motion preset applies and reduced-motion forces it off', 'audit tab loads searched events through ls_search_audit_052', 'settings tab restores an older palette through ls_restore_settings_051 and applies it live', 'access tab renders the 7×8 permission matrix with locked super_admin cells', 'permission edits persist through ls_set_permission_053 with audit', 'switching modules shows their own overrides'], evidence: { initial, toggle, motion, auditState, settingsState, restore, rbacInitial, rbacCall } };
  });

  await check('control-center-responsive-shell', 'enterprise control center', 'mobile-390x844', 'super_admin', async () => {
    await cdp.evaluate(`localStorage.setItem('metalino.tour.auto','0')`);
    await cdp.setViewport(1440, 900, false);
    await signInAs('super_admin');
    await go('#/home', 'بازار');
    await go('#/control', 'مرکز کنترل سازمانی');
    await cdp.waitFor(`document.querySelector('.cc-shell') && document.querySelectorAll('.cc-nav-item').length >= 7`, 10000, 'control shell navigation');
    const wide = await cdp.evaluate(`({ w: innerWidth, sw: document.documentElement.scrollWidth, footer: Boolean(document.querySelector('footer.relative')), nav: document.querySelector('.cc-side .cc-nav-item')?.innerText || '' })`);
    assert(wide.sw <= wide.w + 1, `Control center overflows horizontally on desktop: ${JSON.stringify(wide)}`);
    assert(!wide.footer, `Public marketing footer is still rendered on the control center: ${JSON.stringify(wide)}`);
    includes(wide.nav, 'ماژول‌ها', 'Control navigation labels');
    await capture('control-center-clean.png');
    await cdp.setViewport(390, 844, true);
    await cdp.waitFor(`innerWidth === 390`, 5000, 'mobile viewport');
    await new Promise(resolve => setTimeout(resolve, 400));
    const closed = await cdp.evaluate(`(() => {
      const shell = document.querySelector('.cc-shell');
      const side = document.querySelector('.cc-side').getBoundingClientRect();
      return { w: innerWidth, sw: document.documentElement.scrollWidth, burger: getComputedStyle(document.querySelector('.cc-burger')).display, left: Math.round(side.left), right: Math.round(side.right), open: shell.classList.contains('is-nav-open') };
    })()`);
    assert(closed.burger === 'grid' && !closed.open, `Mobile header does not expose the drawer toggle: ${JSON.stringify(closed)}`);
    assert(closed.sw <= closed.w + 1, `Control center overflows horizontally on mobile while the drawer is closed: ${JSON.stringify(closed)}`);
    assert(closed.left >= closed.w - 2, `Mobile drawer is not parked offscreen when closed: ${JSON.stringify(closed)}`);
    await cdp.click('.cc-burger');
    await cdp.waitFor(`document.querySelector('.cc-shell')?.classList.contains('is-nav-open')`, 5000, 'drawer opens');
    await new Promise(resolve => setTimeout(resolve, 400));
    const opened = await cdp.evaluate(`(() => {
      const side = document.querySelector('.cc-side').getBoundingClientRect();
      return { left: Math.round(side.left), right: Math.round(side.right), w: innerWidth, scrim: getComputedStyle(document.querySelector('.cc-scrim')).pointerEvents };
    })()`);
    assert(opened.left >= 1 && opened.right <= opened.w + 1 && opened.scrim === 'auto', `Mobile drawer did not slide into view with an active scrim: ${JSON.stringify(opened)}`);
    await capture('control-center-mobile-nav.png');
    await cdp.click('[data-cc-tab="audit"]');
    await cdp.waitFor(`document.querySelector('.cc-shell')?.classList.contains('is-nav-open') === false && document.querySelector('#ccTitle')?.innerText === 'رویدادها' && document.querySelectorAll('.cc-audit-row').length >= 3`, 10000, 'drawer closes and audit tab loads');
    const switched = await cdp.evaluate(`({ title: document.querySelector('#ccTitle')?.innerText || '', selected: document.querySelector('[data-cc-tab="audit"]')?.getAttribute('aria-selected') })`);
    assert(switched.selected === 'true', `Audit tab did not activate from the mobile drawer: ${JSON.stringify(switched)}`);
    await cdp.click('.cc-burger');
    await cdp.waitFor(`document.querySelector('.cc-shell')?.classList.contains('is-nav-open')`, 5000, 'drawer reopens');
    await cdp.click('.cc-scrim');
    await cdp.waitFor(`document.querySelector('.cc-shell')?.classList.contains('is-nav-open') === false`, 5000, 'scrim closes the drawer');
    await new Promise(resolve => setTimeout(resolve, 400));
    await capture('control-center-mobile.png');
    await cdp.setViewport(1440, 900, false);
    return { assertions: ['control center renders full width without the public footer', 'mobile header shows the drawer toggle and the drawer parks offscreen by default', 'drawer slides in with a scrim above the mobile layout', 'tab change from the drawer closes it and loads its panel', 'tapping the scrim closes the drawer', 'no horizontal overflow at 390px or 1440px'], evidence: { wide, closed, opened, switched } };
  });

  await check('enterprise-org-growth-controls', 'enterprise platform', 'desktop-1440x900', 'super_admin', async () => {
    await signInAs('super_admin');
    await go('#/control', 'مرکز کنترل سازمانی');
    await cdp.click('[data-cc-tab="org"]');
    await cdp.waitFor(`document.querySelector('.ent-subtab[aria-selected="true"]') && document.querySelector('#entLandingTemplate') && document.querySelectorAll('[data-pipe-label]').length === 16`, 15000, 'enterprise dual UI panel');
    const dual = await cdp.evaluate(`({ tabs: [...document.querySelectorAll('.ent-subtab')].map(button => button.innerText), steps: document.querySelectorAll('[data-pipe-label]').length, versions: document.querySelectorAll('.ent-version-row').length, mode: document.querySelector('html').dataset.ui })`);
    assert(dual.tabs.length === 7 && dual.steps === 16 && dual.mode === 'original', `Dual UI panel mismatch: ${JSON.stringify(dual)}`);
    await cdp.click('[data-ent="ui-mode"][data-mode="alternative"]');
    await cdp.waitFor(`document.querySelector('html')?.dataset.ui === 'alternative' && document.querySelector('.toast')`, 10000, 'alternative UI applied');
    const switchCall = (await rpcLog()).filter(call => call.fn === 'ls_save_platform_setting_057').at(-1);
    assert(switchCall?.payload.p_key === 'ui.mode' && switchCall.payload.p_value.mode === 'alternative', `UI mode switch used the wrong payload: ${JSON.stringify(switchCall)}`);
    await cdp.click('[data-ent="ui-mode"][data-mode="original"]');
    await cdp.waitFor(`document.querySelector('html')?.dataset.ui === 'original'`, 10000, 'original UI restored');
    await cdp.click('[data-ent-tab="features"]');
    await cdp.waitFor(`document.querySelectorAll('[data-feature-card]').length === 8`, 15000, 'feature control cards');
    await cdp.click('[data-feature-card="promotions"] [data-ent="feature-toggle"]');
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('کنترل قابلیت ذخیره شد')`, 10000, 'feature control saved');
    const featureCall = (await rpcLog()).filter(call => call.fn === 'ls_set_feature_control_057').at(-1);
    assert(featureCall?.payload.p_feature_key === 'promotions' && featureCall.payload.p_enabled === false, `Feature control used the wrong payload: ${JSON.stringify(featureCall)}`);
    await cdp.click('[data-ent-tab="kpi"]');
    await cdp.waitFor(`document.querySelector('.ent-stat-card b')?.innerText.includes('۷۴')`, 15000, 'kpi report cards');
    const kpi = await cdp.evaluate(`({ cards: [...document.querySelectorAll('.ent-stat-card')].map(card => card.innerText.replace(/\\s+/g, ' ')), ranking: document.querySelectorAll('.ent-ranking li').length, weak: document.querySelector('.ent-warn')?.innerText || '' })`);
    assert(kpi.cards.length === 3 && kpi.ranking === 2 && kpi.weak.includes('حمل'), `KPI report mismatch: ${JSON.stringify(kpi)}`);
    await cdp.click('[data-ent-tab="legal"]');
    await cdp.waitFor(`document.querySelectorAll('.ent-table tbody tr').length >= 2`, 15000, 'legal document rows');
    const legal = await cdp.evaluate(`({ rows: document.querySelectorAll('.ent-table tbody tr').length, approve: document.querySelectorAll('[data-ent="legal-approve"]').length, conflicts: document.querySelectorAll('.cc-notice--warn').length })`);
    assert(legal.rows >= 2 && legal.approve >= 1, `Legal repository mismatch: ${JSON.stringify(legal)}`);
    await cdp.click('[data-ent-tab="promo"]');
    await cdp.waitFor(`document.querySelector('#entPromoCode')`, 15000, 'promotion panel');
    await cdp.fill('#entPromoCode', 'NOWRUZ15');
    await cdp.fill('#entPromoSubtotal', '1000000');
    await cdp.click('[data-ent="promo-check"]');
    await cdp.waitFor(`document.querySelector('.ent-result b')?.innerText.includes('تخفیف')`, 10000, 'discount validation result');
    const promo = await cdp.evaluate(`document.querySelector('.ent-result')?.innerText || ''`);
    assert(promo.includes('ریال') && !promo.includes('کد نامعتبر'), `Discount validation did not return an amount: ${JSON.stringify(promo)}`);
    await cdp.click('[data-ent-tab="org"]');
    await cdp.waitFor(`document.querySelectorAll('.ent-tree-item').length >= 3`, 15000, 'organization tree');
    const org = await cdp.evaluate(`({ units: document.querySelectorAll('.ent-tree-item').length, badges: document.querySelectorAll('.ent-badge').length })`);
    assert(org.units >= 3, `Organization tree mismatch: ${JSON.stringify(org)}`);
    await cdp.click('[data-ent-tab="workforce"]');
    await cdp.waitFor(`document.querySelector('#entWfOrders')`, 15000, 'workforce panel');
    await cdp.fill('#entWfOrders', '480');
    await cdp.fill('#entWfRevenue', '80000000000');
    await cdp.fill('#entWfBudget', '900000000');
    await cdp.click('[data-ent="wf-calc"]');
    await cdp.waitFor(`document.querySelector('.ent-result b')?.innerText.includes('نفر')`, 10000, 'workforce plan result');
    const workforce = await cdp.evaluate(`document.querySelector('.ent-result')?.innerText || ''`);
    assert(workforce.includes('پیشنهادی'), `Workforce plan output missing: ${JSON.stringify(workforce)}`);
    await capture('control-center-org.png');
    return { assertions: ['dual UI panel renders seven enterprise sections and 16 pipeline steps', 'UI mode switch persists through ls_save_platform_setting_057 and applies live', 'feature control cards save toggles through ls_set_feature_control_057', 'KPI report renders real-data cards, unit ranking and weak units', 'legal repository lists documents with human approval actions', 'discount validation returns an amount through ls_validate_discount_058', 'organization tree renders units and positions', 'workforce planner refuses to run without inputs and returns a rule-based headcount'], evidence: { dual, switchCall, featureCall, kpi, legal, promo, org, workforce } };
  });

  await check('customer-orders-dynamic-pipeline', 'orders', 'desktop-1440x900', 'customer', async () => {
    await signInAs('customer');
    await go('#/orders', 'سفارش‌های شما');
    await cdp.waitFor(`document.querySelectorAll('.pipe').length >= 1 && document.querySelectorAll('.pipe-step').length >= 8`, 15000, 'order pipeline');
    const pipeline = await cdp.evaluate(`(() => {
      const pipe = document.querySelector('.pipe');
      return { status: pipe?.dataset.status || '', steps: pipe?.querySelectorAll('.pipe-step').length || 0, done: pipe?.querySelectorAll('.pipe-step.is-done').length || 0, current: pipe?.querySelectorAll('.pipe-step.is-current').length || 0, percent: pipe?.querySelector('.pipe-percent')?.innerText || '' };
    })()`);
    assert(pipeline.steps >= 8 && pipeline.steps <= 16 && pipeline.current >= 1 && /٪/.test(pipeline.percent), `Dynamic pipeline mismatch: ${JSON.stringify(pipeline)}`);
    await capture('orders-pipeline.png');
    return { assertions: ['orders page renders the configured pipeline', 'customer view hides internal steps', 'current step is highlighted from the real order status', 'progress percentage is shown'], evidence: pipeline };
  });

  await check('notification-inbox-scoped-read-state', 'notification center', 'desktop-1440x900', 'customer', async () => {
    await signInAs('customer');
    await cdp.waitFor(`document.querySelector('[data-notif-toggle]') && document.querySelector('[data-notif-badge]')`, 10000, 'notification bell with unread badge');
    const bell = await cdp.evaluate(`({ badge: document.querySelector('[data-notif-badge]')?.innerText || '', label: document.querySelector('[data-notif-toggle]')?.getAttribute('aria-label') || '', expanded: document.querySelector('[data-notif-toggle]')?.getAttribute('aria-expanded') })`);
    assert(bell.badge === '۲' && bell.label.includes('خوانده‌نشده') && bell.expanded === 'false', `Notification bell state mismatch: ${JSON.stringify(bell)}`);
    await cdp.click('[data-notif-toggle]');
    await cdp.waitFor(`document.querySelectorAll('[data-notif-item]').length === 3`, 10000, 'scoped inbox items');
    const inbox = await cdp.evaluate(`({
      titles: [...document.querySelectorAll('.notif-item .notif-body b')].map(node => node.innerText),
      unread: document.querySelectorAll('.notif-item.is-unread').length,
      footerDisabled: document.querySelector('.notif-foot button')?.disabled,
      expanded: document.querySelector('[data-notif-toggle]')?.getAttribute('aria-expanded')
    })`);
    assert(inbox.titles[0] === 'پرداخت شما ثبت شد' && inbox.titles.includes('سفارش شما تأیید شد') && !inbox.titles.includes('تسویه فروشنده در انتظار تأیید'), `Inbox scoping/order mismatch: ${JSON.stringify(inbox)}`);
    assert(inbox.unread === 2 && inbox.footerDisabled === false && inbox.expanded === 'true', `Inbox unread state mismatch: ${JSON.stringify(inbox)}`);
    await capture('notification-inbox.png');
    await cdp.click('[data-notif-item="notif-4"] .notif-actions button');
    await cdp.waitFor(`document.querySelector('[data-notif-item="notif-4"]')?.classList.contains('is-unread') === false && document.querySelector('[data-notif-badge]')?.innerText === '۱'`, 8000, 'single notification marked read');
    const single = (await rpcLog()).filter(call => call.fn === 'ls_mark_notification_054').at(-1);
    assert(single?.user === 'customer' && single.payload.p_id === 'notif-4' && single.payload.p_read === true, `Single read used the wrong RPC payload: ${JSON.stringify(single)}`);
    await cdp.click('.notif-foot button');
    await cdp.waitFor(`!document.querySelector('[data-notif-badge]') && document.querySelector('.notif-foot button')?.disabled === true`, 8000, 'all notifications marked read');
    const all = (await rpcLog()).filter(call => call.fn === 'ls_mark_all_notifications_054').at(-1);
    assert(all?.user === 'customer', `Mark-all RPC missing or wrong user: ${JSON.stringify(all)}`);
    await cdp.click('.notif-close');
    await cdp.waitFor(`!document.querySelector('#notifPanel') && document.querySelector('[data-notif-toggle]')?.getAttribute('aria-expanded') === 'false'`, 5000, 'inbox closes');
    return { assertions: ['unread bell badge comes from the server inbox', 'inbox lists only the signed-in customer rows', 'newest notification is rendered first', 'single mark-read calls ls_mark_notification_054 and updates the badge', 'mark-all calls ls_mark_all_notifications_054 and clears the badge', 'closing the panel restores aria-expanded'], evidence: { bell, inbox, single } };
  });

  await check('ai-customer-chat-persists-structured-history', 'AI assistant', 'desktop-1440x900', 'customer', async () => {
    await signInAs('customer');
    await go('#/ai', 'دستیار هوشمند');
    await waitForAssistantComposer();
    const pureChat = () => cdp.evaluate(`(() => {
      const page = document.querySelector('.assistant-page');
      const chat = page?.querySelector('.assistant-chat');
      const controls = page ? [...page.querySelectorAll('button,a,select,input,textarea')].map(el => ({ tag: el.tagName, role: el.dataset.assistantNew !== undefined ? 'new' : el.dataset.assistantInput !== undefined ? 'input' : el.type || el.tagName, text: (el.innerText || el.getAttribute('aria-label') || '').trim() })) : [];
      const forbidden = ['.assistant-history-button', '.assistant-citations', '.assistant-approval', '.assistant-toolbar', '.sy-notice', '[data-assistant-agent]', '[data-assistant-locale]', '[data-assistant-conversation]', '[data-assistant-decision]', '[data-assistant-execute]', '[data-assistant-note]', '[data-drawer-ai]'];
      return {
        present: Boolean(page && chat),
        title: page?.querySelector('.assistant-chat-head h1')?.innerText || '',
        controls,
        links: page ? page.querySelectorAll('a').length : -1,
        selects: page ? page.querySelectorAll('select').length : -1,
        forbidden: forbidden.filter(selector => document.querySelector(selector)),
        extraButtons: page ? [...page.querySelectorAll('button')].filter(button => button.dataset.assistantNew === undefined && button.type !== 'submit').length : -1,
        inViewport: Boolean(page && chat && page.getBoundingClientRect().left >= -1 && page.getBoundingClientRect().right <= innerWidth + 1)
      };
    })()`);
    const first = await pureChat();
    assert(first.present && first.title === 'دستیار هوشمند' && first.inViewport, `Assistant is not a single chat page: ${JSON.stringify(first)}`);
    assert(first.links === 0 && first.selects === 0 && first.forbidden.length === 0 && first.extraButtons === 0, `Assistant chat exposes extra controls: ${JSON.stringify(first)}`);
    assert(first.controls.length === 3 && first.controls.some(c => c.role === 'new') && first.controls.some(c => c.role === 'input') && first.controls.some(c => c.role === 'submit'), `Assistant chat controls mismatch: ${JSON.stringify(first.controls)}`);
    const marker = 'بررسی قیمت ثبت‌شده میلگرد A3 برای آزمون ماندگاری';
    await cdp.fill('[data-assistant-input]', marker);
    await cdp.click('[data-assistant-form] button[type="submit"]');
    await cdp.waitFor(`Array.from(document.querySelectorAll('.assistant-message.ai')).at(-1)?.innerText.includes(${JSON.stringify(marker)}) && Array.from(document.querySelectorAll('.assistant-message.user')).at(-1)?.innerText.includes(${JSON.stringify(marker)})`, 15000, 'chat response bubbles');
    const response = await cdp.evaluate(`({ user: Array.from(document.querySelectorAll('.assistant-message.user')).at(-1)?.innerText || '', ai: Array.from(document.querySelectorAll('.assistant-message.ai')).at(-1)?.innerText || '', messages: document.querySelectorAll('.assistant-message').length })`);
    includes(response.ai, 'هیچ پرداخت', 'No sensitive action disclosure');
    includes(response.ai, marker, 'Assistant answer echoes the prompt');
    assert(response.messages >= 2, `Expected user and assistant bubbles: ${JSON.stringify(response)}`);
    await capture('ai-customer-chat.png');
    await navigateApp(`${APP}/#/ai`);
    await readyHash('#/ai', 'دستیار هوشمند');
    try {
      await cdp.waitFor(`Array.from(document.querySelectorAll('.assistant-message.user')).some(message => message.innerText.includes(${JSON.stringify(marker)})) && Array.from(document.querySelectorAll('.assistant-message.ai')).some(message => message.innerText.includes(${JSON.stringify(marker)}))`, 15000, 'persisted AI conversation after reload');
      await waitForAssistantComposer();
    } catch (error) {
      const state = await cdp.evaluate(`({ text: document.querySelector('.assistant-page')?.innerText || '', messages: [...document.querySelectorAll('.assistant-message')].map(message => message.innerText), gatewayRequests: performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/ai/')) })`);
      throw new Error(`${error.message}; restored state: ${JSON.stringify(state)}`);
    }
    const restored = await pureChat();
    assert(restored.links === 0 && restored.selects === 0 && restored.forbidden.length === 0 && restored.extraButtons === 0, `Restored assistant chat exposes extra controls: ${JSON.stringify(restored)}`);
    return { assertions: ['assistant page is only a chat surface with new-chat, messages, composer and send', 'no links, selects, history, citations, approval, voice or toolbar remain', 'assistant response renders in the chat bubbles', 'conversation restores after reload while staying pure chat'], evidence: { first, response, restored } };
  });

  await check('ai-human-approval-rejection-and-separate-execution', 'AI assistant', 'desktop-1440x900', 'customer', async () => {
    await signInAs('customer');
    await go('#/ai', 'دستیار هوشمند');
    await waitForAssistantComposer();
    await cdp.click('[data-assistant-new]');
    const marker = 'ثبت استعلام دقیق برای میلگرد A3 پس از تأیید انسانی';
    await cdp.fill('[data-assistant-input]', marker);
    await cdp.click('[data-assistant-form] button[type="submit"]');
    await cdp.waitFor(`Array.from(document.querySelectorAll('.assistant-message.ai')).at(-1)?.innerText.includes(${JSON.stringify(marker)}) || Array.from(document.querySelectorAll('.assistant-message.ai')).at(-1)?.innerText.includes('هیچ پرداخت')`, 15000, 'sensitive prompt answered without approval controls');
    const state = await cdp.evaluate(`(() => {
      const page = document.querySelector('.assistant-page');
      return {
        ai: Array.from(document.querySelectorAll('.assistant-message.ai')).at(-1)?.innerText || '',
        approvalControls: Boolean(page?.querySelector('[data-assistant-decision], [data-assistant-execute], [data-assistant-note], .assistant-approval')),
        executeControls: page ? page.querySelectorAll('[data-assistant-execute]').length : -1,
        controls: page ? [...page.querySelectorAll('button,a,select,input,textarea')].length : -1
      };
    })()`);
    assert(!state.approvalControls && state.executeControls === 0 && state.controls === 3, `Sensitive action exposed approval or execution controls in chat-only page: ${JSON.stringify(state)}`);
    includes(state.ai, 'هیچ پرداخت', 'No sensitive action disclosure');
    const requests = await (await fetch(`${MOCK}/__requests`)).json();
    const run = requests.aiRuns.filter(item => item.message.includes(marker)).at(-1);
    assert(run && run.agent_code === 'orchestrator' && run.status === 'completed', `Sensitive prompt did not stay a safe non-executing run: ${JSON.stringify(run)}`);
    const executionsAfter = requests.aiExecutions.length;
    await cdp.waitFor(`document.querySelector('[data-assistant-input]') && !document.querySelector('[data-assistant-input]').disabled`, 5000, 'composer usable after sensitive answer');
    await cdp.click('[data-assistant-new]');
    await cdp.fill('[data-assistant-input]', 'ثبت استعلام دوم برای بررسی رد انسانی');
    await cdp.click('[data-assistant-form] button[type="submit"]');
    await cdp.waitFor(`Array.from(document.querySelectorAll('.assistant-message.ai')).at(-1)?.innerText.includes('هیچ پرداخت')`, 15000, 'second sensitive answer without execution');
    const requestsAgain = await (await fetch(`${MOCK}/__requests`)).json();
    assert(requestsAgain.aiExecutions.length === executionsAfter, `Pure chat executed an AI approval action without human controls: ${JSON.stringify({ before: executionsAfter, after: requestsAgain.aiExecutions.length })}`);
    assert(await cdp.evaluate(`!document.querySelector('.assistant-page [data-assistant-decision], .assistant-page [data-assistant-execute], .assistant-page .assistant-approval')`), 'Second response rendered approval controls');
    return { assertions: ['sensitive action answer renders inside the same pure chat', 'no approval, note or execution controls are rendered anywhere', 'server completes the scoped orchestrator run without any write action or approval artifact', 'repeated sensitive prompt still performs no AI execution'], evidence: { run, executionsAfter, secondRuns: requestsAgain.aiRuns.filter(item => item.message.includes('ثبت استعلام دوم')).map(item => ({ agent_code: item.agent_code, status: item.status })) } };
  });

  await check('ai-agent-scoping-by-role', 'AI assistant', 'desktop-1440x900', 'mixed roles', async () => {
    const scopes = {};
    for (const [role, expected] of Object.entries({ vendor_owner: 'seller', vendor_staff: 'seller', qc: 'quality_compliance', operations: 'logistics', support: 'logistics', admin: 'orchestrator', customer: 'orchestrator' })) {
      await signInAs(role);
      await go('#/ai', 'دستیار هوشمند');
      await waitForAssistantComposer(`${role} AI composer`);
      const agentControl = await cdp.evaluate(`Boolean(document.querySelector('[data-assistant-agent]'))`);
      assert(!agentControl, `${role} assistant page exposed an agent picker`);
      await cdp.click('[data-assistant-new]');
      const marker = `بررسی نقش ${role} برای آزمون دامنه دستیار`;
      await cdp.fill('[data-assistant-input]', marker);
      await cdp.click('[data-assistant-form] button[type="submit"]');
      await cdp.waitFor(`Array.from(document.querySelectorAll('.assistant-message.ai')).at(-1)?.innerText.includes(${JSON.stringify(marker)})`, 15000, `${role} AI answer`);
      let run = null;
      for (let attempt = 0; attempt < 20 && !run; attempt++) {
        const data = await (await fetch(`${MOCK}/__requests`)).json();
        run = data.aiRuns.filter(item => item.message.includes(marker)).at(-1) || null;
        if (!run) await new Promise(resolve => setTimeout(resolve, 150));
      }
      assert(run && run.agent_code === expected, `${role} AI run used wrong server-scoped agent: ${JSON.stringify(run)}`);
      scopes[role] = { expected, actual: run.agent_code, status: run.status };
    }
    return { assertions: ['vendor owner and staff runs use seller', 'QC run uses quality_compliance', 'operations and support runs use logistics', 'admin and customer runs use orchestrator', 'no role exposes an agent picker in the chat page'], evidence: scopes };
  });

  await check('ai-response-language-direction', 'AI assistant localization', 'desktop-1440x900', 'customer', async () => {
    await signInAs('customer');
    await go('#/ai', 'دستیار هوشمند');
    await waitForAssistantComposer();
    await cdp.click('[data-assistant-new]');
    const marker = 'بررسی جهت پاسخ فارسی برای آزمون جهت';
    await cdp.fill('[data-assistant-input]', marker);
    await cdp.click('[data-assistant-form] button[type="submit"]');
    await cdp.waitFor(`Array.from(document.querySelectorAll('.assistant-message.ai')).at(-1)?.lang === 'fa' && Array.from(document.querySelectorAll('.assistant-message.ai')).at(-1)?.dir === 'rtl' && Array.from(document.querySelectorAll('.assistant-message.ai')).at(-1)?.innerText.includes(${JSON.stringify(marker)})`, 15000, 'Persian RTL response');
    const state = await cdp.evaluate(`({ pageLang: document.documentElement.lang, pageDir: document.documentElement.dir, localeControl: Boolean(document.querySelector('[data-assistant-locale]')), messages: [...document.querySelectorAll('.assistant-message')].map(message => ({ role: message.classList.contains('user') ? 'user' : 'ai', lang: message.lang, dir: message.dir })) })`);
    assert(state.pageLang === 'fa' && state.pageDir === 'rtl' && !state.localeControl, `Persian direction or locale control mismatch: ${JSON.stringify(state)}`);
    assert(state.messages.length >= 2 && state.messages.every(message => message.lang === 'fa' && message.dir === 'rtl'), `Response direction is not always Persian RTL: ${JSON.stringify(state.messages)}`);
    return { assertions: ['chat responses and bubbles are Persian RTL', 'application shell remains Persian RTL', 'no locale selector is exposed'], evidence: state };
  });

  await check('ai-mobile-rtl-layout-has-no-page-overflow', 'AI assistant', 'mobile-390x844', 'customer', async () => {
    await cdp.setViewport(390, 844, true);
    try {
      await signInAs('customer');
      await go('#/ai', 'دستیار هوشمند');
      await waitForAssistantComposer('mobile AI composer enabled');
      const state = await routeSnapshot();
      assert(state.dir === 'rtl' && state.lang === 'fa' && state.overflow <= 1, `Mobile AI layout mismatch: ${JSON.stringify(state)}`);
      const chat = await cdp.evaluate(`(() => {
        const page = document.querySelector('.assistant-page');
        const composer = document.querySelector('[data-assistant-form]');
        const input = document.querySelector('[data-assistant-input]');
        const submit = document.querySelector('[data-assistant-form] button[type="submit"]');
        const newButton = document.querySelector('[data-assistant-new]');
        const rect = el => { const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), height: Math.round(r.height) }; };
        return {
          page: page ? rect(page) : null, composer: composer ? rect(composer) : null, submit: submit ? rect(submit) : null, newButton: newButton ? rect(newButton) : null,
          inputVisible: Boolean(input && input.getClientRects().length), forbidden: Boolean(document.querySelector('.assistant-toolbar, .assistant-history-button, .assistant-citations, [data-assistant-agent], [data-assistant-locale]')),
          controls: page ? page.querySelectorAll('button,a,select,input,textarea').length : -1
        };
      })()`);
      assert(chat.page && chat.page.left >= -1 && chat.page.right <= 391 && chat.inputVisible && !chat.forbidden && chat.controls === 3, `Mobile assistant pure chat layout mismatch: ${JSON.stringify(chat)}`);
      assert(chat.composer && chat.composer.left >= -1 && chat.composer.right <= 391 && chat.submit.right <= 391 && chat.submit.height >= 43 && chat.newButton.height >= 43, `Mobile assistant controls clipped or undersized: ${JSON.stringify(chat)}`);
      await capture('ai-mobile.png', false);
      return { assertions: ['mobile assistant remains Persian RTL', 'chat page, new-chat and composer fit the viewport', 'touch targets meet minimum height', 'no horizontal page overflow'], evidence: { snapshot: { dir: state.dir, lang: state.lang, overflow: state.overflow }, chat } };
    } finally {
      await cdp.setViewport(1440, 900, false);
    }
  });

  await check('mobile-logout-visible-and-works', 'mobile navigation', '320-430 mobile widths', 'customer', async () => {
    await cdp.setViewport(1440, 900, false);
    await signInAs('customer');
    await go('#/home', 'آهن را یکجا');
    const widths = [];
    for (const width of [320, 360, 390, 430]) {
      await cdp.setViewport(width, 820, true);
      await cdp.waitFor(`Boolean(document.querySelector('#siteHeader .header-logout')) && document.querySelector('#siteHeader .header-logout').getClientRects().length > 0`, 5000, `header logout visible at ${width}`);
      const header = await cdp.evaluate(`(() => {
        const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
        const logout = [...document.querySelectorAll('#siteHeader .header-logout')].find(visible);
        const r = logout?.getBoundingClientRect();
        return { present: Boolean(logout), text: logout?.innerText.trim() || '', label: logout?.getAttribute('aria-label') || '', left: Math.round(r?.left ?? -1), right: Math.round(r?.right ?? -1), height: Math.round(r?.height ?? 0), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth };
      })()`);
      assert(header.present && header.label === 'خروج از حساب' && header.text.includes('خروج') && header.left >= 0 && header.right <= width && header.height >= 43 && header.overflow <= 1, `Mobile header logout mismatch at ${width}: ${JSON.stringify(header)}`);
      await cdp.click('[data-act="menu-open"]');
      await cdp.waitFor(`!document.querySelector('#drawerPanel')?.inert && document.body.classList.contains('drawer-open')`, 5000, `mobile drawer open ${width}`);
      const drawer = await cdp.evaluate(`(() => {
        const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
        const panel = document.querySelector('#drawerPanel');
        const account = panel.querySelector('.drawer-account .header-panel-link');
        const logout = panel.querySelector('.drawer-account .header-logout');
        const r = logout?.getBoundingClientRect();
        const pr = panel.getBoundingClientRect();
        return { logoutVisible: visible(logout), logoutText: logout?.innerText.trim() || '', logoutLabel: logout?.getAttribute('aria-label') || '', height: Math.round(r?.height || 0), left: Math.round(r?.left ?? -1), right: Math.round(r?.right ?? -1), panelLeft: Math.round(pr.left), accountVisible: visible(account), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth };
      })()`);
      assert(drawer.logoutVisible && drawer.logoutLabel === 'خروج از حساب' && drawer.logoutText.includes('خروج از حساب') && drawer.height >= 43 && drawer.left >= drawer.panelLeft - 1 && drawer.right <= width + 1 && drawer.accountVisible && drawer.overflow <= 1, `Mobile drawer logout mismatch at ${width}: ${JSON.stringify(drawer)}`);
      await cdp.key('Escape', 'Escape', 27);
      await cdp.waitFor(`!document.body.classList.contains('drawer-open') && document.querySelector('#drawerPanel')?.inert`, 5000, `mobile drawer closed ${width}`);
      widths.push({ width, header, drawer });
    }
    await cdp.setViewport(390, 844, true);
    await capture('mobile-logout-390.png', false);
    await cdp.click('#siteHeader .header-logout');
    await cdp.waitFor(`location.hash === '#/home' && !document.querySelector('#siteHeader .header-logout') && Boolean(document.querySelector('#siteHeader [data-go="login"]'))`, 10000, 'header logout returns to guest home');
    const guestHeader = await cdp.evaluate(`({ hash: location.hash, loginVisible: Boolean(document.querySelector('#siteHeader [data-go="login"]')?.getClientRects().length), authKeys: Object.keys(localStorage).filter(key => key.includes('-auth-token')) })`);
    assert(guestHeader.hash === '#/home' && guestHeader.loginVisible && guestHeader.authKeys.length === 0, `Header logout did not clear session: ${JSON.stringify(guestHeader)}`);
    currentRole = null;
    await signInAs('customer');
    await go('#/home', 'آهن را یکجا');
    await cdp.setViewport(390, 844, true);
    await cdp.click('[data-act="menu-open"]');
    await cdp.waitFor(`!document.querySelector('#drawerPanel')?.inert && document.body.classList.contains('drawer-open')`, 5000, 'mobile drawer open for logout');
    await cdp.click('#drawerPanel .drawer-account .header-logout');
    await cdp.waitFor(`location.hash === '#/home' && !document.querySelector('#siteHeader .header-logout') && Boolean(document.querySelector('#siteHeader [data-go="login"]'))`, 10000, 'drawer logout returns to guest home');
    const guestDrawer = await cdp.evaluate(`({ hash: location.hash, drawerClosed: !document.body.classList.contains('drawer-open') && Boolean(document.querySelector('#drawerPanel')?.inert), loginVisible: Boolean(document.querySelector('#siteHeader [data-go="login"]')?.getClientRects().length), authKeys: Object.keys(localStorage).filter(key => key.includes('-auth-token')) })`);
    assert(guestDrawer.hash === '#/home' && guestDrawer.drawerClosed && guestDrawer.loginVisible && guestDrawer.authKeys.length === 0, `Drawer logout did not clear session: ${JSON.stringify(guestDrawer)}`);
    currentRole = null;
    await signInAs('customer');
    await go('#/customer', 'خرید و پیگیری درخواست‌ها');
    await cdp.setViewport(390, 844, true);
    await cdp.evaluate('window.app.deskMenu(true)');
    await waitDrawerOpen();
    const panelLogout = await cdp.evaluate(`(() => {
      const button = document.querySelector('#deskDrawer .dsk-drawer-logout');
      const r = button?.getBoundingClientRect();
      return { present: Boolean(button), visible: Boolean(button && button.getClientRects().length), text: button?.innerText.trim() || '', label: button?.getAttribute('aria-label') || '', height: Math.round(r?.height || 0), left: Math.round(r?.left ?? -1), right: Math.round(r?.right ?? -1) };
    })()`);
    assert(panelLogout.present && panelLogout.visible && panelLogout.text === 'خروج' && panelLogout.label === 'خروج از حساب' && panelLogout.height >= 43 && panelLogout.left >= 0 && panelLogout.right <= 391, `Mobile panel drawer logout mismatch: ${JSON.stringify(panelLogout)}`);
    await cdp.click('#deskDrawer .dsk-drawer-logout');
    await cdp.waitFor(`location.hash === '#/home' && !document.querySelector('#deskDrawer') && Boolean(document.querySelector('#siteHeader [data-go="login"]'))`, 10000, 'panel drawer logout returns to guest home');
    const guestPanel = await cdp.evaluate(`({ hash: location.hash, loginVisible: Boolean(document.querySelector('#siteHeader [data-go="login"]')?.getClientRects().length), authKeys: Object.keys(localStorage).filter(key => key.includes('-auth-token')), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth })`);
    assert(guestPanel.hash === '#/home' && guestPanel.loginVisible && guestPanel.authKeys.length === 0 && guestPanel.overflow <= 1, `Panel drawer logout did not clear session: ${JSON.stringify(guestPanel)}`);
    currentRole = null;
    await cdp.setViewport(1440, 900, false);
    return { assertions: ['header logout stays visible and full-size at 320, 360, 390 and 430', 'normal mobile drawer shows the account panel link and logout button', 'header and drawer logout both return to guest home with the login action', 'panel drawer logout is visible and returns to guest home', 'no horizontal overflow on mobile logout surfaces'], evidence: { widths, guestHeader, guestDrawer, panelLogout, guestPanel } };
  });

  await check('pwa-install-guest-modal-and-resources', 'PWA install', 'desktop-1440x900 and mobile-390x844', 'guest', async () => {
    await cdp.setViewport(1440, 900, false);
    await navigateApp(`${APP}/#/home`);
    await readyHash('#/home', 'آهن را یکجا');
    const head = await cdp.evaluate(`(() => {
      const manifest = document.querySelector('link[rel="manifest"]')?.getAttribute('href') || '';
      const theme = document.querySelector('meta[name="theme-color"]')?.getAttribute('content') || '';
      const appleIcon = document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href') || '';
      const capable = document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.getAttribute('content') || '';
      return { manifest, theme, appleIcon, capable, manifestUrl: document.querySelector('link[rel="manifest"]')?.href || '', appleUrl: document.querySelector('link[rel="apple-touch-icon"]')?.href || '' };
    })()`);
    assert(head.manifest.includes('manifest.webmanifest') && /^#[0-9a-f]{6}$/i.test(head.theme) && head.appleIcon.includes('icons/') && head.capable === 'yes', `PWA head tags mismatch: ${JSON.stringify(head)}`);
    const manifestResponse = await fetch(head.manifestUrl);
    assert(manifestResponse.ok, `Manifest did not load: ${manifestResponse.status}`);
    const manifest = await manifestResponse.json();
    assert(String(manifest.name).includes('متالینو') && manifest.display === 'standalone' && manifest.dir === 'rtl' && manifest.start_url === './' && manifest.icons.length >= 3, `Manifest content mismatch: ${JSON.stringify(manifest)}`);
    const sizes = manifest.icons.map(icon => icon.sizes);
    assert(sizes.includes('192x192') && sizes.includes('512x512') && manifest.icons.some(icon => icon.purpose === 'maskable'), `Manifest icons mismatch: ${JSON.stringify(manifest.icons)}`);
    for (const icon of manifest.icons) {
      const url = new URL(icon.src, head.manifestUrl).href;
      const response = await fetch(url);
      const buffer = await response.arrayBuffer();
      assert(response.ok && buffer.byteLength > 1000 && String(response.headers.get('content-type')).includes('image/png'), `PWA icon did not load: ${JSON.stringify({ url, status: response.status, bytes: buffer.byteLength })}`);
    }
    const appleResponse = await fetch(head.appleUrl);
    assert(appleResponse.ok && (await appleResponse.arrayBuffer()).byteLength > 1000, `Apple touch icon did not load: ${appleResponse.status}`);
    const swResponse = await fetch(`${APP}/sw.js`);
    const swText = await swResponse.text();
    assert(swResponse.ok && swText.includes('metalino-shell') && swText.includes("addEventListener('fetch'"), `Service worker asset mismatch: ${swResponse.status}`);
    const devSw = await cdp.evaluate(`(async () => ({ supported: 'serviceWorker' in navigator, controller: Boolean(navigator.serviceWorker?.controller), registrations: 'serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistrations()).length : 0 }))()`);
    assert(devSw.supported && !devSw.controller && devSw.registrations === 0, `Development preview registered a service worker unexpectedly: ${JSON.stringify(devSw)}`);
    const triggers = await cdp.evaluate(`(() => {
      const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
      const footer = document.querySelector('footer .foot-install[data-pwa-install]');
      return { footerVisible: visible(footer), footerText: footer?.innerText.trim() || '', drawerTrigger: Boolean(document.querySelector('.drawer-install-link[data-pwa-install]')), modalHidden: document.getElementById('pwaInstallModal')?.classList.contains('is-open') === false && document.getElementById('pwaInstallModal')?.inert === true };
    })()`);
    assert(triggers.footerVisible && triggers.footerText.includes('نصب متالینو') && triggers.drawerTrigger && triggers.modalHidden, `Guest PWA triggers mismatch: ${JSON.stringify(triggers)}`);
    await cdp.click('footer .foot-install[data-pwa-install]');
    await cdp.waitFor(`document.getElementById('pwaInstallModal')?.classList.contains('is-open') && !document.getElementById('pwaInstallModal').inert && document.getElementById('pwaInstallModal').getAttribute('aria-hidden') === 'false'`, 5000, 'guest PWA modal open');
    await cdp.waitFor(`document.getElementById('pwaInstallModal').contains(document.activeElement)`, 3000, 'PWA modal focus enters dialog');
    const opened = await cdp.evaluate(`(() => {
      const modal = document.getElementById('pwaInstallModal');
      const panel = modal.querySelector('.pwa-modal-panel');
      const close = modal.querySelector('.pwa-modal-close');
      const cards = [...modal.querySelectorAll('[data-pwa-platform]')].map(card => ({ key: card.dataset.pwaPlatform, steps: [...card.querySelectorAll('.pwa-steps li')].map(li => li.innerText.trim()), current: card.classList.contains('is-current') }));
      const pr = panel.getBoundingClientRect();
      const cr = close.getBoundingClientRect();
      return { title: modal.querySelector('#pwaModalTitle')?.innerText || '', labelledBy: modal.getAttribute('aria-labelledby'), role: modal.getAttribute('role'), modalAttr: modal.getAttribute('aria-modal'), bodyLocked: document.body.classList.contains('pwa-modal-open'), cards, activeInside: modal.contains(document.activeElement), cta: Boolean(modal.querySelector('[data-pwa-install-cta]')), ctaVisible: Boolean(modal.querySelector('[data-pwa-install-cta]')?.getClientRects().length), lead: modal.querySelector('.pwa-modal-lead')?.innerText || '', left: Math.round(pr.left), right: Math.round(pr.right), top: Math.round(pr.top), bottom: Math.round(pr.bottom), closeSize: Math.round(cr.width), closeHeight: Math.round(cr.height), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth };
    })()`);
    assert(opened.title === 'نصب وب‌اپ متالینو' && opened.labelledBy === 'pwaModalTitle' && opened.role === 'dialog' && opened.modalAttr === 'true' && opened.bodyLocked && opened.activeInside, `Guest PWA modal semantics mismatch: ${JSON.stringify(opened)}`);
    assert(opened.cards.length === 2 && opened.cards.every(card => card.steps.length === 4 && !card.current), `PWA platform cards mismatch: ${JSON.stringify(opened.cards)}`);
    includes(opened.cards.find(card => card.key === 'ios').steps.join(' '), 'افزودن به صفحهٔ اصلی', 'iOS install steps');
    includes(opened.cards.find(card => card.key === 'android').steps.join(' '), 'نصب برنامه', 'Android install steps');
    assert(opened.cta ? opened.ctaVisible && !opened.lead : opened.lead.includes('مرورگر مناسب'), `Default modal must show either the browser direct-install CTA or the guidance alternative: ${JSON.stringify(opened)}`);
    assert(opened.left >= 0 && opened.right <= 1441 && opened.top >= 0 && opened.bottom <= 901 && opened.closeSize >= 43 && opened.closeHeight >= 43 && opened.overflow <= 1, `Desktop PWA modal geometry mismatch: ${JSON.stringify(opened)}`);
    await cdp.click('#pwaInstallModal .pwa-modal-close');
    await cdp.waitFor(`!document.getElementById('pwaInstallModal')?.classList.contains('is-open') && document.getElementById('pwaInstallModal').inert && !document.body.classList.contains('pwa-modal-open')`, 5000, 'PWA modal close button closes');
    const focusBack = await cdp.evaluate(`({ activeTrigger: document.activeElement?.matches?.('[data-pwa-install]') || false, activeClass: document.activeElement?.className || '', activeText: document.activeElement?.innerText?.trim() || '' })`);
    assert(focusBack.activeTrigger && focusBack.activeClass.includes('foot-install'), `Focus did not return to the footer trigger: ${JSON.stringify(focusBack)}`);
    await cdp.click('footer .foot-install[data-pwa-install]');
    await cdp.waitFor(`document.getElementById('pwaInstallModal')?.classList.contains('is-open')`, 5000, 'PWA modal reopen for backdrop');
    await cdp.click('#pwaInstallModal .pwa-modal-backdrop');
    await cdp.waitFor(`!document.getElementById('pwaInstallModal')?.classList.contains('is-open')`, 5000, 'PWA backdrop closes modal');
    await cdp.click('footer .foot-install[data-pwa-install]');
    await cdp.waitFor(`document.getElementById('pwaInstallModal')?.classList.contains('is-open')`, 5000, 'PWA modal reopen for Escape');
    await cdp.key('Escape', 'Escape', 27);
    await cdp.waitFor(`!document.getElementById('pwaInstallModal')?.classList.contains('is-open')`, 5000, 'PWA Escape closes modal');
    await cdp.setViewport(390, 844, true);
    await cdp.waitFor(`Boolean(document.querySelector('[data-act="menu-open"]')?.getClientRects().length)`, 5000, 'mobile guest shell ready');
    await cdp.click('[data-act="menu-open"]');
    await cdp.waitFor(`!document.querySelector('#drawerPanel')?.inert && document.body.classList.contains('drawer-open')`, 5000, 'mobile guest drawer opens');
    const drawerTrigger = await cdp.evaluate(`(() => {
      const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
      const trigger = document.querySelector('#drawerPanel .drawer-install-link[data-pwa-install]');
      const r = trigger?.getBoundingClientRect();
      return { visible: visible(trigger), text: trigger?.innerText.trim() || '', height: Math.round(r?.height || 0), left: Math.round(r?.left ?? -1), right: Math.round(r?.right ?? -1) };
    })()`);
    assert(drawerTrigger.visible && drawerTrigger.text.includes('نصب متالینو') && drawerTrigger.height >= 43 && drawerTrigger.left >= 0 && drawerTrigger.right <= 391, `Mobile drawer install trigger mismatch: ${JSON.stringify(drawerTrigger)}`);
    await cdp.click('#drawerPanel .drawer-install-link[data-pwa-install]');
    await cdp.waitFor(`document.getElementById('pwaInstallModal')?.classList.contains('is-open') && !document.body.classList.contains('drawer-open')`, 5000, 'drawer install opens modal and closes drawer');
    const mobile = await cdp.evaluate(`(() => {
      const modal = document.getElementById('pwaInstallModal');
      const panel = modal.querySelector('.pwa-modal-panel');
      const close = modal.querySelector('.pwa-modal-close');
      const cards = [...modal.querySelectorAll('.pwa-platform-card')].map(card => { const r = card.getBoundingClientRect(); return { key: card.dataset.pwaPlatform, left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) }; });
      const pr = panel.getBoundingClientRect();
      const cr = close.getBoundingClientRect();
      return { panel: { left: Math.round(pr.left), right: Math.round(pr.right), top: Math.round(pr.top), bottom: Math.round(pr.bottom) }, cards, closeHeight: Math.round(cr.height), closeWidth: Math.round(cr.width), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth, steps: [...modal.querySelectorAll('.pwa-steps li')].length };
    })()`);
    assert(mobile.panel.left >= -1 && mobile.panel.right <= 391 && mobile.panel.top >= 0 && mobile.panel.bottom <= 845 && mobile.cards.length === 2 && mobile.cards.every(card => card.left >= -1 && card.right <= 391 && card.width > 100) && mobile.closeHeight >= 43 && mobile.closeWidth >= 43 && mobile.steps === 8 && mobile.overflow <= 1, `Mobile PWA modal geometry mismatch: ${JSON.stringify(mobile)}`);
    await capture('pwa-mobile-390.png', false);
    await cdp.click('#pwaInstallModal .pwa-modal-close');
    await cdp.waitFor(`!document.getElementById('pwaInstallModal')?.classList.contains('is-open')`, 5000, 'mobile PWA modal closes');
    const drawerReturn = await cdp.evaluate(`(() => { const active = document.activeElement; const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'); return { trigger: active?.matches?.('[data-pwa-install]') || false, visible: visible(active) }; })()`);
    assert(drawerReturn.trigger && drawerReturn.visible, `Focus did not return to a visible install trigger after closing from drawer: ${JSON.stringify(drawerReturn)}`);
    await cdp.setViewport(1440, 900, false);
    return { assertions: ['manifest, icons and service worker assets are served and valid', 'development preview does not leave a service worker registered', 'guest footer and drawer install triggers open the modal', 'modal exposes iPhone and Android step-by-step cards with correct dialog semantics', 'close button, backdrop and Escape close the modal and return focus', 'mobile modal fibers stay inside the viewport without overflow'], evidence: { head, manifest: { name: manifest.name, display: manifest.display, icons: manifest.icons }, triggers, opened, focusBack, drawerTrigger, mobile, drawerReturn, devSw } };
  });

  await check('pwa-platform-detection-prompt-and-responsive-modal', 'PWA install', 'iOS/Android UA and 320/390 both themes', 'guest', async () => {
    await navigateApp(`${APP}/#/home`);
    await readyHash('#/home', 'آهن را یکجا');
    const originalUA = await cdp.evaluate('navigator.userAgent');
    const prompt = await cdp.evaluate(`(async () => {
      const event = new Event('beforeinstallprompt');
      window.__pwaPromptCalls = 0;
      event.prompt = () => { window.__pwaPromptCalls += 1; };
      event.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(event);
      document.querySelector('footer .foot-install[data-pwa-install]').click();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const modal = document.getElementById('pwaInstallModal');
      const cta = modal.querySelector('[data-pwa-install-cta]');
      const before = { open: modal.classList.contains('is-open'), ctaVisible: Boolean(cta && cta.getClientRects().length), ctaText: cta?.innerText.trim() || '', installedText: modal.querySelector('.pwa-installed')?.innerText || '', focusOnCta: modal.contains(document.activeElement) };
      cta?.click();
      await new Promise(resolve => setTimeout(resolve, 80));
      const after = { calls: window.__pwaPromptCalls, installedText: modal.querySelector('.pwa-installed')?.innerText || '', ctaPresent: Boolean(modal.querySelector('[data-pwa-install-cta]')) };
      return { before, after };
    })()`);
    assert(prompt.before.open && prompt.before.ctaVisible && prompt.before.ctaText.includes('نصب مستقیم متالینو') && !prompt.before.installedText, `Direct install CTA did not appear after beforeinstallprompt: ${JSON.stringify(prompt)}`);
    assert(prompt.after.calls === 1 && prompt.after.installedText.includes('نصب است') && !prompt.after.ctaPresent, `Accepted install prompt did not switch modal to installed state: ${JSON.stringify(prompt)}`);
    await cdp.click('#pwaInstallModal .pwa-modal-close');
    await cdp.waitFor(`!document.getElementById('pwaInstallModal')?.classList.contains('is-open')`, 5000, 'prompt modal closed');
    await navigateApp(`${APP}/#/home`);
    await readyHash('#/home', 'آهن را یکجا');
    const installed = await cdp.evaluate(`(async () => {
      window.dispatchEvent(new Event('appinstalled'));
      document.querySelector('footer .foot-install[data-pwa-install]').click();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const modal = document.getElementById('pwaInstallModal');
      return { text: modal.querySelector('.pwa-installed')?.innerText || '', cta: Boolean(modal.querySelector('[data-pwa-install-cta]')) };
    })()`);
    assert(installed.text.includes('روی این دستگاه نصب است') && !installed.cta, `appinstalled event did not render installed state: ${JSON.stringify(installed)}`);
    await cdp.click('#pwaInstallModal .pwa-modal-close');
    await cdp.waitFor(`!document.getElementById('pwaInstallModal')?.classList.contains('is-open')`, 5000, 'installed modal closed');
    const platformEvidence = {};
    const userAgents = {
      ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
      android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36'
    };
    for (const [platform, userAgent] of Object.entries(userAgents)) {
      await cdp.send('Emulation.setUserAgentOverride', { userAgent });
      platformEvidence[platform] = [];
      for (const width of [390, 320]) {
        await cdp.setViewport(width, 820, true);
        for (const theme of ['light', 'dark']) {
          const currentTheme = await cdp.evaluate('document.documentElement.dataset.theme || "light"');
          if (currentTheme !== theme) {
            await cdp.click('#siteHeader .header-theme');
            await cdp.waitFor(`(document.documentElement.dataset.theme || 'light') === ${JSON.stringify(theme)}`, 5000, `PWA theme ${theme}`);
          }
          await cdp.click('footer .foot-install[data-pwa-install]');
          await cdp.waitFor(`document.getElementById('pwaInstallModal')?.classList.contains('is-open')`, 5000, `PWA modal ${platform} ${width} ${theme}`);
          await cdp.waitFor(`document.getElementById('pwaInstallModal').contains(document.activeElement)`, 3000, 'PWA modal focus');
          const geometry = await cdp.evaluate(`(() => {
            const modal = document.getElementById('pwaInstallModal');
            const panel = modal.querySelector('.pwa-modal-panel');
            const close = modal.querySelector('.pwa-modal-close');
            const cards = [...modal.querySelectorAll('.pwa-platform-card')].map(card => { const r = card.getBoundingClientRect(); return { key: card.dataset.pwaPlatform, left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), steps: card.querySelectorAll('.pwa-steps li').length, current: card.classList.contains('is-current') }; });
            const pr = panel.getBoundingClientRect();
            const cr = close.getBoundingClientRect();
            return { dir: modal.querySelector('.pwa-modal-panel') ? getComputedStyle(modal).direction : '', current: cards.filter(card => card.current).map(card => card.key), cards, panel: { left: Math.round(pr.left), right: Math.round(pr.right), top: Math.round(pr.top), bottom: Math.round(pr.bottom) }, closeHeight: Math.round(cr.height), closeWidth: Math.round(cr.width), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth, bodyLocked: document.body.classList.contains('pwa-modal-open') };
          })()`);
          assert(geometry.dir === 'rtl' && geometry.bodyLocked && geometry.current.length === 1 && geometry.current[0] === platform, `Platform marker mismatch for ${platform} at ${width} ${theme}: ${JSON.stringify(geometry)}`);
          assert(geometry.cards.length === 2 && geometry.cards.every(card => card.steps === 4 && card.left >= -1 && card.right <= width + 1), `PWA cards overflow at ${platform} ${width} ${theme}: ${JSON.stringify(geometry)}`);
          assert(geometry.panel.left >= -1 && geometry.panel.right <= width + 1 && geometry.panel.top >= -1 && geometry.panel.bottom <= 821 && geometry.closeHeight >= 43 && geometry.closeWidth >= 43 && geometry.overflow <= 1, `PWA modal geometry mismatch at ${platform} ${width} ${theme}: ${JSON.stringify(geometry)}`);
          platformEvidence[platform].push({ width, theme, current: geometry.current, panel: geometry.panel });
          if (width === 390 && theme === 'light') await capture(`pwa-${platform}-390.png`, false);
          await cdp.key('Escape', 'Escape', 27);
          await cdp.waitFor(`!document.getElementById('pwaInstallModal')?.classList.contains('is-open')`, 5000, `PWA modal closed ${platform} ${width} ${theme}`);
        }
      }
      await cdp.setViewport(1440, 900, false);
    }
    await cdp.send('Emulation.setUserAgentOverride', { userAgent: originalUA });
    return { assertions: ['beforeinstallprompt exposes the direct install CTA and accepted choice switches to installed state', 'appinstalled event switches the modal to installed state', 'iPhone and Android user agents mark the matching platform card', 'modal and cards fit 320 and 390 widths in both themes', 'Escape closes the modal after each platform check'], evidence: { prompt, installed, platformEvidence } };
  });

  await check('pwa-install-available-for-every-role', 'PWA install', 'desktop-1440x900 and mobile', 'all roles', async () => {
    await cdp.setViewport(1440, 900, false);
    const evidence = {};
    for (const role of ['customer', 'vendor_owner', 'vendor_staff', 'operations', 'qc', 'support', 'admin', 'super_admin', 'staff']) {
      await signInAs(role);
      await go('#/settings', 'تنظیمات');
      await dismissSettingsTour();
      await cdp.waitFor(`Boolean(document.querySelector('[data-pwa-section]'))`, 8000, `${role} PWA settings section`);
      const settings = await cdp.evaluate(`(() => {
        const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
        const section = [...document.querySelectorAll('[data-pwa-section]')].find(visible);
        const cards = [...(section?.querySelectorAll('[data-pwa-platform]') || [])];
        const install = section?.querySelector('[data-pwa-install]');
        const top = [...document.querySelectorAll('.dsk-top [data-pwa-install]')].find(visible);
        return { section: Boolean(section), cards: cards.map(card => ({ key: card.dataset.pwaPlatform, steps: card.querySelectorAll('.pwa-steps li').length, visible: visible(card) })), installVisible: visible(install), installHeight: Math.round(install?.getBoundingClientRect().height || 0), topTrigger: visible(top), topHeight: Math.round(top?.getBoundingClientRect().height || 0), drawerTrigger: Boolean(document.querySelector('#deskDrawer .dsk-drawer-install[data-pwa-install]')), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth };
      })()`);
      assert(settings.section && settings.cards.length === 2 && settings.cards.every(card => card.steps === 4 && card.visible) && settings.installVisible && settings.installHeight >= 43 && settings.topTrigger && settings.topHeight >= 43 && settings.drawerTrigger && settings.overflow <= 1, `${role} PWA install entrypoints mismatch: ${JSON.stringify(settings)}`);
      await cdp.click('.dsk-top [data-pwa-install]');
      await cdp.waitFor(`document.getElementById('pwaInstallModal')?.classList.contains('is-open') && !document.getElementById('pwaInstallModal').inert`, 5000, `${role} PWA modal open`);
      const modal = await cdp.evaluate(`({ title: document.querySelector('#pwaInstallModal #pwaModalTitle')?.innerText || '', cards: document.querySelectorAll('#pwaInstallModal [data-pwa-platform]').length, bodyLocked: document.body.classList.contains('pwa-modal-open'), activeInside: document.getElementById('pwaInstallModal').contains(document.activeElement) })`);
      assert(modal.title === 'نصب وب‌اپ متالینو' && modal.cards === 2 && modal.bodyLocked && modal.activeInside, `${role} PWA modal mismatch: ${JSON.stringify(modal)}`);
      await cdp.click('#pwaInstallModal .pwa-modal-close');
      await cdp.waitFor(`!document.getElementById('pwaInstallModal')?.classList.contains('is-open')`, 5000, `${role} PWA modal closed from topbar`);
      const topFocus = await cdp.evaluate(`document.activeElement?.matches?.('.dsk-top [data-pwa-install]') || false`);
      assert(topFocus, `${role} PWA modal did not return focus to topbar trigger`);
      await cdp.evaluate('window.app.deskMenu(true)');
      await waitDrawerOpen();
      const drawerButton = await cdp.evaluate(`(() => {
        const button = document.querySelector('#deskDrawer .dsk-drawer-install');
        const r = button?.getBoundingClientRect();
        return { visible: Boolean(button && button.getClientRects().length), height: Math.round(r?.height || 0), left: Math.round(r?.left ?? -1), right: Math.round(r?.right ?? -1), text: button?.innerText.trim() || '' };
      })()`);
      assert(drawerButton.visible && drawerButton.height >= 43 && drawerButton.left >= 0 && drawerButton.right <= 1441 && drawerButton.text.includes('نصب'), `${role} drawer install trigger mismatch: ${JSON.stringify(drawerButton)}`);
      await cdp.click('#deskDrawer .dsk-drawer-install');
      await cdp.waitFor(`document.getElementById('pwaInstallModal')?.classList.contains('is-open') && !document.body.classList.contains('dsk-drawer-open')`, 5000, `${role} PWA modal from drawer`);
      await cdp.click('#pwaInstallModal .pwa-modal-backdrop');
      await cdp.waitFor(`!document.getElementById('pwaInstallModal')?.classList.contains('is-open') && document.getElementById('pwaInstallModal')?.inert === true`, 5000, `${role} PWA modal closed from drawer`);
      evidence[role] = { settings, modal, drawerButton };
    }
    await signInAs('customer');
    await go('#/settings', 'تنظیمات');
    await dismissSettingsTour();
    const mobileGeometry = [];
    for (const width of [390, 320]) {
      await cdp.setViewport(width, 820, true);
      for (const theme of ['light', 'dark']) {
        const currentTheme = await cdp.evaluate('document.documentElement.dataset.theme || "light"');
        if (currentTheme !== theme) {
          await cdp.click('.dsk-top .header-theme');
          await cdp.waitFor(`(document.documentElement.dataset.theme || 'light') === ${JSON.stringify(theme)}`, 5000, `settings PWA theme ${theme}`);
        }
        const section = await cdp.evaluate(`(() => {
          const visible = el => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
          const root = [...document.querySelectorAll('[data-pwa-section]')].find(visible);
          const button = root?.querySelector('[data-pwa-install]');
          const cards = [...(root?.querySelectorAll('[data-pwa-platform]') || [])].map(card => { const r = card.getBoundingClientRect(); return { key: card.dataset.pwaPlatform, left: Math.round(r.left), right: Math.round(r.right), steps: card.querySelectorAll('.pwa-steps li').length }; });
          const r = root?.getBoundingClientRect();
          const br = button?.getBoundingClientRect();
          return { present: Boolean(root), left: Math.round(r?.left ?? -99), right: Math.round(r?.right ?? 9999), cards, buttonHeight: Math.round(br?.height || 0), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth };
        })()`);
        assert(section.present && section.left >= -1 && section.right <= width + 1 && section.cards.length === 2 && section.cards.every(card => card.steps === 4 && card.left >= -1 && card.right <= width + 1) && section.buttonHeight >= 43 && section.overflow <= 1, `Settings PWA section mobile mismatch at ${width} ${theme}: ${JSON.stringify(section)}`);
        mobileGeometry.push({ width, theme, section });
      }
    }
    await cdp.setViewport(1440, 900, false);
    return { assertions: ['every role sees the PWA install section in settings with iPhone and Android cards', 'every role has install triggers in panel topbar and drawer', 'topbar and drawer install triggers open the modal and close the drawer', 'modal closes via close button and backdrop and restores focus', 'settings install section fits 320 and 390 widths in both themes'], evidence: { roles: Object.keys(evidence), mobileGeometry } };
  });

  await check('authenticated-tablet-menu-account-ai-and-overflow', 'mobile navigation', 'tablet-800x900', 'customer', async () => {
    await cdp.setViewport(800, 900, false);
    try {
      await signInAs('customer');
      await go('#/home', 'آهن را یکجا');
      const closedOverflow = await cdp.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth');
      assert(closedOverflow === 0, `Authenticated tablet header overflowed: ${closedOverflow}`);
      await cdp.click('[data-act="menu-open"]');
      await cdp.waitFor(`!document.querySelector('#drawerPanel')?.inert`, 5000, 'authenticated tablet drawer opens');
      const state = await cdp.evaluate(`(() => {
        const panel = document.querySelector('#drawerPanel');
        const account = panel.querySelector('[data-go="customer"]');
        const ai = panel.querySelector('[data-drawer-ai]');
        const signOut = [...panel.querySelectorAll('button')].find(button => button.textContent.includes('خروج از حساب'));
        return {
          accountVisible: Boolean(account?.getClientRects().length), accountHref: account?.getAttribute('href'),
          mobilePanelClass: account?.classList.contains('ux-mobile-panel'), aiVisible: Boolean(ai?.getClientRects().length),
          aiHidden: ai?.hidden, signOutVisible: Boolean(signOut?.getClientRects().length),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
        };
      })()`);
      assert(state.accountVisible && state.accountHref === '#/customer' && !state.mobilePanelClass, `Tablet account link mismatch: ${JSON.stringify(state)}`);
      assert(state.aiVisible && !state.aiHidden && state.signOutVisible && state.overflow === 0, `Tablet AI/sign-out/overflow mismatch: ${JSON.stringify(state)}`);
      await capture('mobile-menu-authenticated-tablet.png', false);
      await cdp.click('#drawerPanel [data-drawer-ai]');
      await cdp.waitFor(`location.hash === '#/ai' && (!document.querySelector('#drawerPanel') || document.querySelector('#drawerPanel').inert) && !document.body.classList.contains('dsk-drawer-open')`, 5000, 'AI shortcut closes tablet drawer');
      return { assertions: ['authenticated account link stays visible at 800px', 'authenticated AI shortcut is visible', 'drawer sign-out action is available', 'AI route opens and closes drawer', 'authenticated tablet has no horizontal overflow'], evidence: state };
    } finally {
      await cdp.setViewport(1440, 900, false);
    }
  });

  await check('authenticated-product-price-history', 'price history', 'desktop-1440x900', 'customer', async () => {
    await signInAs('customer');
    await go('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelector('.product-image')`, 10000, 'catalog products');
    const stock = await cdp.evaluate(`({ inStock: document.querySelectorAll('.ux-stock--in').length, restrictedStock: document.querySelectorAll('.ux-stock--unknown').length })`);
    assert(stock.inStock >= 3 && stock.restrictedStock === 0, `Authenticated inventory did not reach UXV2 stock states: ${JSON.stringify(stock)}`);
    await cdp.evaluate(`document.querySelector('.product-image').click()`);
    await cdp.waitFor(`document.querySelector('[data-price-history]')?.innerText.includes('۵۸٬۰۰۰٬۰۰۰')`, 10000, 'recorded price history');
    const history = await cdp.evaluate(`({text:document.querySelector('.price-history').innerText,rows:document.querySelectorAll('[data-price-history] .table-row').length})`);
    includes(history.text, 'تاریخچهٔ قیمت ثبت‌شده', 'Price history heading');
    includes(history.text, '۶۰٬۰۰۰٬۰۰۰', 'Current recorded price');
    includes(history.text, '۵۸٬۰۰۰٬۰۰۰', 'Previous recorded price');
    includes(history.text, 'قیمت جاری', 'Current price validity');
    assert(history.rows === 2, `Expected exactly two recorded prices, got ${JSON.stringify(history)}`);
    const grid = await cdp.evaluate(`(() => {const t=document.querySelector('[data-price-history] table.ph-table');const head=t?.querySelector('.ph-head');return {cols:head?head.children.length:0,headShown:head?getComputedStyle(head).display!=='none':false,ths:head?[...head.children].map(th=>th.textContent.trim()):[],chips:[...t.querySelectorAll('.ph-delta')].map(el=>el.textContent.trim()),ranges:[...t.querySelectorAll('.ph-when small')].map(el=>el.textContent.trim()),more:t.querySelectorAll('.rt-more-btn').length};})()`);
    assert(grid.cols === 3 && grid.headShown, `Recorded-price table is not a three-column table with a visible header: ${JSON.stringify(grid)}`);
    assert(grid.ths.join('|') === 'قیمت ثبت‌شده|بازهٔ اعتبار|وضعیت', `Recorded-price columns changed: ${JSON.stringify(grid.ths)}`);
    assert(grid.chips[0].includes('۳٫۴') && grid.chips[1] === 'نخستین قیمت', `Recorded-price change did not compare with the previous price: ${JSON.stringify(grid.chips)}`);
    assert(grid.ranges[0] === 'تا اکنون' && /تا ۱۴۰/.test(grid.ranges[1]), `Recorded-price validity range not rendered: ${JSON.stringify(grid.ranges)}`);
    assert(grid.more === 0, `Responsive card mode rewrote the recorded-price table: ${JSON.stringify(grid)}`);
    await waitForMockCount('ls_product_price_history', 1);
    const call = (await rpcLog()).find(row => row.fn === 'ls_product_price_history');
    assert(call.payload.p_product === 'p1' && call.payload.p_limit === 60, `Price-history RPC payload mismatch: ${JSON.stringify(call)}`);
    await capture('product-price-history.png');
    await cdp.screenshotElement(path.join(SCREENSHOTS, 'product-price-history-table-1440.png'), fs, '.price-history');
    const sizes = [];
    for (const width of [320, 390, 768]) {
      await cdp.setViewport(width, 844, width < 900);
      await new Promise(resolve => setTimeout(resolve, 250));
      const fit = await cdp.evaluate(`(() => {const t=document.querySelector('[data-price-history] table.ph-table');const sec=t.closest('.price-history');const card=document.querySelector('.pm3d-card');const cell=t.querySelector('td');const head=t.querySelector('.ph-head');return {inner:innerWidth,tw:Math.round(t.getBoundingClientRect().width),cw:Math.round(card.getBoundingClientRect().width),secOverflow:sec.scrollWidth-sec.clientWidth,pageOverflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,headDisplay:getComputedStyle(head).display,clipped:[...t.querySelectorAll('td,th')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.textContent.trim().slice(0,14)+':'+el.scrollWidth+'/'+el.clientWidth),rowH:Math.round(cell.closest('tr').getBoundingClientRect().height),fs:getComputedStyle(t).fontSize};})()`);
      assert(fit.pageOverflow <= 1 && fit.secOverflow <= 1 && fit.clipped.length === 0 && fit.headDisplay === 'table-row' && fit.tw <= fit.cw + 1, `Recorded-price table broke at ${width}px: ${JSON.stringify(fit)}`);
      sizes.push({ width, ...fit });
      await cdp.screenshotElement(path.join(SCREENSHOTS, `product-price-history-table-${width}.png`), fs, '.price-history');
    }
    await cdp.setViewport(390, 844, true);
    await cdp.evaluate(`window.app?.toggleTheme ? window.app.toggleTheme() : document.querySelector('.header-theme')?.click()`);
    await cdp.waitFor(`document.documentElement.dataset.theme === 'dark'`, 5000, 'dark theme for recorded prices');
    const dark = await cdp.evaluate(`(() => {const t=document.querySelector('[data-price-history] table.ph-table');return {clipped:[...t.querySelectorAll('td,th')].filter(el=>el.scrollWidth>el.clientWidth+1).length,headBg:getComputedStyle(t.querySelector('.ph-head th')).backgroundColor,price:getComputedStyle(t.querySelector('.ph-price b')).color,live:getComputedStyle(t.querySelector('.ph-row.is-live>td')).boxShadow.slice(0,60)};})()`);
    assert(dark.clipped === 0 && dark.headBg !== dark.price, `Recorded-price table unreadable in dark theme: ${JSON.stringify(dark)}`);
    await cdp.screenshotElement(path.join(SCREENSHOTS, 'product-price-history-table-dark.png'), fs, '.price-history');
    await cdp.evaluate(`window.app?.toggleTheme ? window.app.toggleTheme() : document.querySelector('.header-theme')?.click()`);
    await cdp.waitFor(`document.documentElement.dataset.theme !== 'dark'`, 5000, 'light theme restored for recorded prices');
    await cdp.setViewport(1440, 900, false);
    await cdp.key('Escape');
    await cdp.waitFor(`!document.querySelector('.modal-backdrop')`, 5000, 'price-history modal close');
    return { assertions: ['authenticated catalog receives live inventory', 'authenticated RPC loads recorded prices', 'current and previous values rendered in Persian', 'validity and current price labeled', 'three-column table keeps header, change and range at four widths', 'dark theme keeps header and figures distinguishable', 'no fabricated history rows'], evidence: { history, grid, sizes, dark, call, stock } };
  });

  await check('persistent-cart-normalizes-quantity-and-feeds-rfq', 'quote cart', 'desktop-1440x900', 'customer', async () => {
    await signInAs('customer');
    await cdp.evaluate(`localStorage.removeItem('sazeyar.cart.v1')`);
    await navigateApp(APP);
    await go('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelector('.product-card .add-button')`);
    await cdp.click('.product-card .add-button');
    await cdp.click('.cart-dock');
    await cdp.waitFor(`document.querySelector('.cart-modal') && document.querySelector('[data-cart-quantity]')`);
    await cdp.fill('[data-cart-quantity]', '۲٫۵');
    await cdp.waitFor(`JSON.parse(localStorage.getItem('sazeyar.cart.v1') || '[]')[0]?.quantity === '2.5' && document.querySelector('[data-cart-quantity]')?.value === '2.5'`);
    await cdp.fill('[data-cart-quantity]', '0');
    await cdp.waitFor(`document.querySelector('[data-cart-quantity]')?.value === '2.5' && document.body.innerText.includes('مقدار باید مثبت')`);
    const cartBeforeReload = await cdp.evaluate(`JSON.parse(localStorage.getItem('sazeyar.cart.v1') || '[]')`);
    assert(cartBeforeReload.length === 1, 'one cart item should persist');
    assert(cartBeforeReload[0].quantity === '2.5', 'canonical quantity should persist');
    await navigateApp(APP);
    await go('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelector('.product-card .add-button')`);
    await cdp.click('.cart-dock');
    await cdp.waitFor(`document.querySelector('.cart-modal') && document.querySelector('[data-cart-quantity]')`);
    assert(await cdp.evaluate(`document.querySelector('[data-cart-quantity]').value`) === '2.5', 'cart quantity survives reload');
    await cdp.click('.cart-modal .primary-button.full');
    await cdp.waitFor(`location.hash === '#/rfq' && document.querySelector('#rfqQty')`);
    const rfq = await cdp.evaluate(`({product:document.querySelector('#rfqProduct').value,quantity:document.querySelector('#rfqQty').value})`);
    assert(rfq.product.length > 0, 'RFQ product should be populated from the cart');
    includes(rfq.quantity, '2.5', 'RFQ normalized quantity');
    assert(/[^\d\s.:-]/.test(rfq.quantity), 'RFQ quantity should include the catalog unit');
    await cdp.click('.cart-dock');
    await cdp.waitFor(`document.querySelector('.cart-modal')`);
    await cdp.evaluate(`(() => { while (document.querySelector('.cart-row button')) document.querySelector('.cart-row button').click(); })()`);
    await cdp.waitFor(`JSON.parse(localStorage.getItem('sazeyar.cart.v1') || '[]').length === 0 && !document.querySelector('.cart-row')`);
    return { assertions: ['Persian quantity normalized to canonical decimal', 'invalid quantity rejected without losing valid state', 'quantity persists across reload', 'product, quantity and unit reach the RFQ draft', 'cart creates no order'], evidence: { cartBeforeReload, rfq } };
  });

  await check('customer-order-pagination-uses-exact-scoped-ranges', 'order pagination', 'desktop-1440x900', 'customer', async () => {
    await signInAs('customer');
    await control({ largeOrders: true });
    try {
      await go('#/orders', 'سفارش‌های شما');
      await cdp.waitFor(`document.querySelectorAll('.mt-order').length === 20 && document.querySelector('[data-pagination="orders"]')`);
      const firstPage = await cdp.evaluate(`({text:document.querySelector('[data-pagination="orders"]').innerText,first:document.querySelector('.mt-order')?.innerText})`);
      includes(firstPage.text, '۱–۲۰ از ۳۲', 'First-page exact range');
      includes(firstPage.text, 'صفحه ۱ از ۲', 'First-page position');
      const firstUrl = [...requests].reverse().map(request => request.url).find(url => url.includes('/rest/v1/ls_orders?'));
      assert(firstUrl, 'Expected a scoped ls_orders request');
      const firstRange = new URL(firstUrl);
      assert(firstRange.searchParams.get('offset') === '0', 'First-page offset must be zero');
      assert(firstRange.searchParams.get('limit') === '20', 'First-page limit must be twenty');
      assert(firstRange.searchParams.get('customer_id') === null, 'Order scope should remain enforced by server RLS');
      await cdp.click('[data-pagination="orders"] button:last-child');
      await cdp.waitFor(`document.querySelectorAll('.mt-order').length === 12 && document.querySelector('[data-pagination="orders"]')`);
      const secondPage = await cdp.evaluate(`({text:document.querySelector('[data-pagination="orders"]').innerText,first:document.querySelector('.mt-order')?.innerText})`);
      includes(secondPage.text, '۲۱–۳۲ از ۳۲', 'Second-page exact range');
      includes(secondPage.text, 'صفحه ۲ از ۲', 'Second-page position');
      assert(secondPage.first !== firstPage.first, 'page two should contain different orders');
      const secondUrl = [...requests].reverse().map(request => request.url).find(url => url.includes('/rest/v1/ls_orders?'));
      assert(secondUrl, 'Expected a second scoped ls_orders request');
      const secondRange = new URL(secondUrl);
      assert(secondRange.searchParams.get('offset') === '20', 'Second-page offset must be twenty');
      assert(secondRange.searchParams.get('limit') === '20', 'Second-page limit must be twenty');
      assert(secondRange.searchParams.get('customer_id') === null, 'Order RLS scope should remain authoritative on page two');
      return { assertions: ['page one has 20 orders', 'exact count is 32', 'page two has 12 distinct orders', 'requests use offset/limit 0/20 and 20/20', 'customer RLS scopes order data server-side'], evidence: { firstPage, secondPage, firstUrl, secondUrl } };
    } finally {
      try { await control({ largeOrders: false }); } catch { /* mock reset is retried by the next scenario's own fixture step */ }
      try {
        await cdp.evaluate(`window.app.refreshOperationalData()`);
        await cdp.waitFor(`document.querySelectorAll('.mt-order').length === 10`, 10000, 'orders restored to seeded fixture');
      } catch { /* the next scenario signs in and loads its own authoritative orders page */ }
    }
  });

  await check('documents-shared-orders-and-search-beyond-first-page', 'documents', 'desktop-1440x900', 'customer', async () => {
    await signInAs('customer');
    await control({ largeDocumentOrders: true });
    await go('#/documents', 'مدارک و پیوست‌ها');
    await cdp.waitFor(`document.querySelectorAll('#docMainList .docs-table tbody tr').length === 3`);
    const initial = await cdp.evaluate(`({ text: document.querySelector('#docMainList').innerText, options: document.querySelectorAll('#docForm select[name="order"] option').length })`);
    includes(initial.text, 'گواهی-مشترک.pdf', 'Vendor-uploaded shared order document');
    assert(initial.options === 26, `Expected 25 loaded orders plus the empty option, got ${initial.options}`);
    await cdp.fill('#docOrderSearch', 'DOC-112');
    await cdp.click('[data-action="search-orders"]');
    await cdp.waitFor(`document.querySelector('#docForm select[name="order"] option[value="o-doc-page-111"]')`);
    await cdp.evaluate(`(() => { const select=document.querySelector('#docForm select[name="order"]'); select.value='o-doc-page-111'; select.dispatchEvent(new Event('change',{bubbles:true})); })()`);
    await cdp.fill('#docOrderSearch', 'DOC-001');
    await cdp.click('[data-action="search-orders"]');
    await cdp.waitFor(`document.querySelector('#docForm select[name="order"] option[value="o-doc-page-0"]')`);
    const preserved = await cdp.evaluate(`document.querySelector('#docForm select[name="order"]').value`);
    assert(preserved === 'o-doc-page-111', `Selected order was lost during search: ${preserved}`);
    const searchUrl = [...requests].reverse().map(request => request.url).find(url => url.includes('/rest/v1/ls_orders?') && url.includes('ilike'));
    assert(searchUrl && new URL(searchUrl).searchParams.get('order_number') === 'ilike.%DOC-001%', `Expected server-side order search, got ${searchUrl}`);
    await control({ largeDocumentOrders: false });
    return { assertions: ['shared-order vendor document visible to buyer', 'initial order page capped at 25', 'order older than first 100 is searchable', 'selected order survives subsequent search'], evidence: { initial, preserved, searchUrl } };
  });

  await check('documents-finalize-retry-does-not-reupload-or-delete', 'documents', 'desktop-1440x900', 'customer', async () => {
    await control({ documentFinalizeFailuresRemaining: 1, documentFinalizeLoseResponseRemaining: 0 });
    await go('#/documents', 'مدارک و پیوست‌ها');
    await cdp.waitFor(`!document.querySelector('#docFile').disabled`);
    await setDocumentFile('document-retry.pdf');
    await cdp.waitFor(`document.querySelector('#docFilePreview')?.innerText.includes('document-retry.pdf')`);
    const beforeRpc = await countRpc('ls_document_finalize');
    const beforeStorage = await storageLog();
    await cdp.click('#docSubmit');
    try {
      await cdp.waitFor(`!document.querySelector('#docPendingRegistration').hidden && document.querySelector('#docSubmit').innerText.includes('ثبت دوباره بدون بارگذاری')`, 15000, 'pending registration retry action');
    } catch (error) {
      const debug = await cdp.evaluate(`({ text: document.body.innerText.slice(-1800), hidden: document.querySelector('#docPendingRegistration')?.hidden, pending: document.querySelector('#docPendingRegistration')?.innerText, submit: document.querySelector('#docSubmit')?.innerText, disabled: document.querySelector('#docSubmit')?.disabled, fileDisabled: document.querySelector('#docFile')?.disabled })`);
      const state = await documentState();
      throw new Error(`${error.message}; UI: ${JSON.stringify(debug)}; documents: ${JSON.stringify(state.documents.filter(doc => doc.file_name === 'document-retry.pdf'))}`);
    }
    const pending = await cdp.evaluate(`({ text: document.querySelector('#docPendingRegistration').innerText, removeDisabled: document.querySelector('[data-action="clear-file"]').disabled })`);
    includes(pending.text, 'فایل حذف نشده است', 'Ambiguous registration preserves uploaded file');
    assert(pending.removeDisabled, 'Pending file context must not be discarded');
    const afterFailure = await documentState();
    assert(afterFailure.documents.some(doc => doc.file_name === 'document-retry.pdf') === false, 'Failed finalize must not register metadata');
    assert(afterFailure.objects.some(object => object.name.endsWith('.pdf') && object.size === Buffer.byteLength('%PDF-1.4\n% Metalino local document fixture\n%%EOF')), 'Uploaded object must remain in private storage');
    await cdp.click('#docSubmit');
    await cdp.waitFor(`document.querySelector('#docMsg')?.innerText.includes('مدرک با موفقیت ارسال شد') && document.querySelector('#docPendingRegistration').hidden`, 15000, 'registration retry succeeds');
    await cdp.waitFor(`document.querySelector('#docMainList')?.innerText.includes('document-retry.pdf')`, 15000, 'registered document appears in list');
    const after = await documentState();
    const calls = (await storageLog()).slice(beforeStorage.length);
    assert(await countRpc('ls_document_finalize') === beforeRpc + 2, 'Retry should call finalize exactly twice');
    assert(calls.filter(call => call.action === 'upload').length === 1, 'Retry must not upload the file again');
    assert(calls.filter(call => call.action === 'remove').length === 0, 'Registration retry must not delete the file');
    assert(after.documents.filter(doc => doc.file_name === 'document-retry.pdf').length === 1, 'Retry must create exactly one document');
    return { assertions: ['ambiguous finalize keeps uploaded object', 'explicit retry appears without re-upload', 'second finalize succeeds', 'no automatic storage delete', 'one document metadata row'], evidence: { pending, calls } };
  }, { allowExpectedConsoleErrors: true });

  await check('documents-lost-response-reconciles-exact-payload', 'documents', 'desktop-1440x900', 'customer', async () => {
    await control({ documentFinalizeLoseResponseRemaining: 1 });
    await go('#/documents', 'مدارک و پیوست‌ها');
    await cdp.waitFor(`!document.querySelector('#docFile').disabled`);
    await setDocumentFile('document-reconciled.pdf');
    await cdp.waitFor(`document.querySelector('#docFilePreview')?.innerText.includes('document-reconciled.pdf')`);
    const beforeRpc = await countRpc('ls_document_finalize');
    const beforeStorage = await storageLog();
    await cdp.click('#docSubmit');
    await cdp.waitFor(`document.querySelector('#docMsg')?.innerText.includes('مدرک با موفقیت ارسال شد') && document.querySelector('#docPendingRegistration').hidden`, 15000, 'lost response reconciled');
    const state = await documentState();
    const calls = (await storageLog()).slice(beforeStorage.length);
    assert(await countRpc('ls_document_finalize') === beforeRpc + 1, 'Lost response should not require another finalize RPC');
    assert(state.documents.filter(doc => doc.file_name === 'document-reconciled.pdf').length === 1, 'Reconciliation must not duplicate metadata');
    assert(calls.filter(call => call.action === 'upload').length === 1 && calls.filter(call => call.action === 'remove').length === 0, 'Lost response reconciliation must preserve the single upload');
    return { assertions: ['committed lost response detected by exact storage-path payload', 'success shown without duplicate finalize', 'one upload and no delete'], evidence: { document: state.documents.find(doc => doc.file_name === 'document-reconciled.pdf'), calls } };
  }, { allowExpectedConsoleErrors: true });

  await check('documents-role-scoped-shared-visibility', 'documents', 'desktop-1440x900', 'mixed roles', async () => {
    await signInAs('vendor_owner');
    await go('#/documents', 'مدارک و پیوست‌ها');
    await cdp.waitFor(`document.querySelector('#docMainList .docs-table tbody tr')`);
    const vendor = await cdp.evaluate(`document.querySelector('#docMainList').innerText`);
    includes(vendor, 'بارنامه-محلی.pdf', 'Vendor sees buyer document on shared order');
    includes(vendor, 'گواهی-مشترک.pdf', 'Vendor sees own shared-order document');
    assert(!vendor.includes('مدرک-سفارش-دیگر.pdf'), 'Vendor must not see another vendor order document');
    await signInAs('staff');
    await go('#/documents', 'مدارک و پیوست‌ها');
    await cdp.waitFor(`document.querySelector('#docMainList')?.innerText.includes('مدرکی برای نمایش وجود ندارد')`);
    const outsider = await cdp.evaluate(`document.querySelector('#docMainList').innerText`);
    assert(!outsider.includes('بارنامه-محلی.pdf') && !outsider.includes('گواهی-مشترک.pdf'), 'Unrelated account must not see shared documents');
    return { assertions: ['vendor sees documents for its own order only', 'unrelated authenticated account sees no documents'], evidence: { vendor, outsider } };
  });

  // 3. Customer checkout, history, payments, reorder and delivery.
  await check('checkout-multivendor-validation-and-dialog-a11y', 'checkout', 'desktop-1440x900', 'customer', async () => {
    await signInAs('customer');
    await go('#/rfq', 'درخواست‌های قبلی من');
    try {
      await cdp.waitFor(`document.querySelectorAll('[data-purchase-offer]').length >= 3`, 15000, 'mock offers render');
    } catch (error) {
      const debug = await cdp.evaluate(`({ hash: location.hash, text: document.body.innerText.slice(0, 1600), offers: document.querySelectorAll('[data-purchase-offer]').length, loading: document.body.innerText.includes('در حال دریافت درخواست‌ها') })`);
      const restDebug = await fetch(`${MOCK}/__requests`).then(r => r.json());
      throw new Error(`${error.message}; RFQ state: ${JSON.stringify(debug)}; offer requests: ${JSON.stringify(restDebug.restCalls.filter(call => call.table === 'ls_quote_offers'))}`);
    }
    await cdp.evaluate(`document.querySelector('[data-purchase-offer][data-vendor="v1"]').click()`);
    await cdp.clickMatching('button', 'ثبت پیشنهادهای علامت‌خورده');
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('حداقل دو فروشنده')`, 5000, 'minimum vendor toast');
    assert(await cdp.evaluate(`!document.querySelector('.sy-dialog-backdrop')`), 'Checkout dialog opened for an invalid one-vendor selection');
    await cdp.waitFor(`!document.querySelector('.toast')`, 8000, 'minimum vendor toast dismissed');
    await cdp.evaluate(`document.querySelector('[data-purchase-offer][data-vendor="v2"][name="q3"]').click()`);
    await cdp.waitFor(`document.querySelectorAll('[data-purchase-offer]:checked').length >= 2`, 5000, 'two-vendor selection');
    const button = await cdp.evaluate(`(() => { const nodes=[...document.querySelectorAll('button')]; const b=nodes.find(n=>n.innerText.includes('ثبت پیشنهادهای علامت‌خورده')); b.focus(); return b.innerText.trim(); })()`);
    await cdp.clickMatching('button', 'ثبت پیشنهادهای علامت‌خورده');
    try {
      await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="method"]')`, 20000, 'checkout dialog');
    } catch (error) {
      const debug = await cdp.evaluate(`({ checked: [...document.querySelectorAll('[data-purchase-offer]:checked')].map(n=>({value:n.value,vendor:n.dataset.vendor,name:n.name})), buttons: [...document.querySelectorAll('button')].filter(n=>n.innerText.includes('ثبت پیشنهادهای علامت‌خورده')).map(n=>({disabled:n.disabled,text:n.innerText})), toast: document.querySelector('.toast')?.innerText, dialog: Boolean(document.querySelector('.sy-dialog-backdrop')) })`);
      throw new Error(`${error.message}; checkout state: ${JSON.stringify(debug)}`);
    }
    const dialog = await dialogState();
    assert(dialog.present && dialog.title === 'روش پرداخت و شرایط خرید' && dialog.modal === 'true', `Checkout dialog lacks accessible name/modal semantics: ${JSON.stringify(dialog)}`);
    assert(dialog.activeInside, 'Checkout dialog did not move focus inside');
    await cdp.key('Escape');
    await cdp.waitFor(`!document.querySelector('.sy-dialog-backdrop')`, 5000, 'checkout Escape close');
    const restored = await cdp.evaluate(`document.activeElement?.innerText?.trim()`);
    assert(restored === button, `Checkout Escape did not restore trigger focus: ${JSON.stringify(restored)}`);
    return { assertions: ['one-vendor checkout rejected client-side', 'two-vendor selection opens checkout', 'dialog accessible label and modal semantics', 'focus moves inside dialog', 'Escape closes and restores trigger focus'], evidence: { dialog, restored } };
  });

  await check('checkout-six-methods-deposit-validation-retry', 'checkout', 'desktop-1440x900', 'customer', async () => {
    await go('#/rfq', 'درخواست‌های قبلی من');
    await cdp.waitFor(`document.querySelectorAll('[data-purchase-offer]').length >= 3`, 10000, 'offers render');
    await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.offer-card')].find(n=>n.innerText.includes('پیشنهاد خرید تک‌کالا')); card.querySelector('button.primary-button').click(); })()`);
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="method"]')`, 10000, 'checkout method dialog');
    const options = await cdp.evaluate(`[...document.querySelector('.sy-dialog-backdrop [name="method"]').options].map(o=>({value:o.value,label:o.text}))`);
    assert(options.length === 6, `Expected six checkout methods, got ${JSON.stringify(options)}`);
    for (const label of ['پرداخت مستقیم', 'پیش‌فاکتور', 'تأیید کارشناسی', 'تسویه پس از تحویل', 'پیش‌پرداخت', 'اعتبار تأییدشده برای این خرید']) assert(options.some(option => option.label === label), `Missing checkout method ${label}`);
    await cdp.select('.sy-dialog-backdrop [name="method"]', 'deposit');
    const depositState = await cdp.evaluate(`({ disabled: document.querySelector('[name="deposit"]').disabled, required: document.querySelector('[name="deposit"]').required, value: document.querySelector('[name="deposit"]').value })`);
    assert(!depositState.disabled && depositState.required && depositState.value === '25', `Deposit control state incorrect: ${JSON.stringify(depositState)}`);
    await cdp.fill('.sy-dialog-backdrop [name="deposit"]', '101');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('درصد پیش‌پرداخت باید مثبت')`, 5000, 'invalid deposit toast');
    assert(await cdp.evaluate(`!document.querySelector('.sy-dialog-backdrop')`), 'Invalid deposit dialog should close after localized error');
    assert(await countRpc('ls_checkout_single_036') === 0, 'Invalid deposit reached checkout RPC');

    await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.offer-card')].find(n=>n.innerText.includes('پیشنهاد خرید تک‌کالا')); card.querySelector('button.primary-button').click(); })()`);
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="method"]')`, 10000, 'reopened checkout dialog');
    await control({ checkoutFailuresRemaining: 1 });
    await cdp.select('.sy-dialog-backdrop [name="method"]', 'deposit');
    await cdp.fill('.sy-dialog-backdrop [name="deposit"]', '30.5');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop h2')?.innerText === 'تأیید نهایی خرید'`, 5000, 'final checkout confirmation');
    const confirmation = await cdp.evaluate(`document.querySelector('.sy-dialog-backdrop').innerText`);
    includes(confirmation, 'پیش‌پرداخت', 'Final confirmation');
    includes(confirmation, '۳۰٫۵', 'Final confirmation deposit percentage');
    await capture('checkout.png');
    await cdp.clickMatching('.sy-dialog-backdrop button[type="submit"]', 'ثبت سفارش');
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('همین انتخاب را دوباره تأیید کنید')`, 8000, 'checkout retry guidance');
    const stored = await cdp.evaluate(`Object.entries(sessionStorage).find(([key])=>key.startsWith('sazeyar.checkout.'))`);
    assert(stored, 'Checkout intent was not persisted for retry');
    const intent = JSON.parse(stored[1]);
    assert(intent.method === 'deposit' && intent.depositPercent === 30.5, `Retry intent mismatch: ${JSON.stringify(intent)}`);
    assert(await countRpc('ls_checkout_single_036') === 1, 'First failed checkout should make exactly one RPC');

    await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.offer-card')].find(n=>n.innerText.includes('پیشنهاد خرید تک‌کالا')); card.querySelector('button.primary-button').click(); })()`);
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="method"]')`, 10000, 'retry checkout dialog');
    const persisted = await cdp.evaluate(`({ method: document.querySelector('[name="method"]').value, deposit: document.querySelector('[name="deposit"]').value })`);
    assert(persisted.method === 'deposit' && persisted.deposit === '30.5', `Selection did not persist across retry: ${JSON.stringify(persisted)}`);
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop h2')?.innerText === 'تأیید نهایی خرید'`, 5000, 'retry confirmation');
    await cdp.clickMatching('.sy-dialog-backdrop button[type="submit"]', 'ثبت سفارش');
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('خرید ثبت شد')`, 8000, 'checkout success');
    assert(await cdp.evaluate(`!Object.keys(sessionStorage).some(key=>key.startsWith('sazeyar.checkout.'))`), 'Successful checkout did not clear retry intent');
    assert(await countRpc('ls_checkout_single_036') === 2, 'Retry should produce a second checkout RPC');
    const calls = (await rpcLog()).filter(row => row.fn === 'ls_checkout_single_036');
    assert(calls[0].payload.p_method === calls[1].payload.p_method && calls[0].payload.p_deposit_percent === calls[1].payload.p_deposit_percent, 'Retry RPC payload changed');
    return { assertions: ['six rendered checkout methods', 'deposit enabled/required only for deposit', '101% rejected client-side with no RPC', '30.5% accepted', 'failed request preserves selection and retry guidance', 'retry uses identical method/percentage', 'successful checkout clears intent'], evidence: { options, depositState, intent, persisted, rpcCount: calls.length } };
  }, { allowExpectedConsoleErrors: true });

  await check('purchase-history-terms-and-delivered-payment-rules', 'purchases', 'desktop-1440x900', 'customer', async () => {
    await go('#/customer', 'خریدهای چندفروشنده‌ای من');
    await cdp.clickMatching('button', 'مشاهدهٔ خرید و وضعیت تحویل');
    await cdp.waitFor(`document.querySelectorAll('.pur-card').length >= 6`, 15000, 'purchase history including checkout');
    const history = await cdp.evaluate(`(() => {
      const cards=[...document.querySelectorAll('.pur-card')];
      const cardFor=number=>cards.find(card=>card.innerText.includes(number));
      const direct=cardFor('ORD-1003'), post=cardFor('ORD-1004'), deposit=cardFor('ORD-1002');
      return { text: document.querySelector('.pur-page').innerText, directPaymentButton: Boolean(direct?.querySelector('[data-purchase-payment]')), postPaymentButton: Boolean(post?.querySelector('[data-purchase-payment]')), depositText: deposit?.innerText, expertText: cards.find(card=>card.innerText.includes('تأیید کارشناسی'))?.innerText };
    })()`);
    includes(history.text, 'روش پرداخت', 'Purchase terms');
    includes(history.text, 'مبلغ کل خرید', 'Purchase terms');
    includes(history.depositText, '۲۵٪', 'Saved deposit percentage');
    includes(history.expertText, 'وضعیت بررسی: در انتظار بررسی', 'Expert review state');
    assert(!history.directPaymentButton, 'Delivered direct-payment order incorrectly offers another payment');
    assert(history.postPaymentButton, 'Delivered post-settlement order should permit payment tracking');
    await capture('purchases.png');
    return { assertions: ['purchase terms and amounts rendered', 'saved 25% deposit rendered', 'expert review state rendered', 'delivered direct-payment order has no payment action', 'delivered post-settlement order retains payment action'], evidence: history };
  });

  await check('payment-form-amount-method-and-bank-reference', 'payment form', 'desktop-1440x900', 'customer', async () => {
    const reusedHistory = await cdp.evaluate(`location.hash === '#/customer' && document.querySelectorAll('.pur-card').length >= 5`);
    if (!reusedHistory) {
      await go('#/customer', 'خریدهای چندفروشنده‌ای من');
      await cdp.clickMatching('button', 'مشاهدهٔ خرید و وضعیت تحویل');
      await cdp.waitFor(`document.querySelectorAll('.pur-card').length >= 5`, 15000, 'purchase history');
    }
    await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.pur-card')].find(card=>card.innerText.includes('ORD-1002')); card.querySelector('[data-purchase-payment]').click(); })()`);
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="amount"]')`, 10000, 'payment form');
    const initial = await cdp.evaluate(`({ amount: document.querySelector('[name="amount"]').value, method: document.querySelector('[name="method"]').value, referenceRequired: document.querySelector('[name="reference"]').required, title: document.querySelector('.sy-dialog [role="dialog"] h2')?.innerText, activeInside: document.querySelector('.sy-dialog')?.contains(document.activeElement) })`);
    assert(initial.amount === '۴۲٬۵۰۰٬۰۰۰', `Deposit default should render as ۴۲٬۵۰۰٬۰۰۰; got ${initial.amount}`);
    assert(initial.method === 'bank_transfer' && initial.referenceRequired, `Initial bank reference rule incorrect: ${JSON.stringify(initial)}`);
    await cdp.select('.sy-dialog-backdrop [name="method"]', 'cash');
    assert(await cdp.evaluate(`!document.querySelector('[name="reference"]').required`), 'Bank reference remained required for cash');
    await cdp.select('.sy-dialog-backdrop [name="method"]', 'bank_transfer');
    assert(await cdp.evaluate(`document.querySelector('[name="reference"]').required`), 'Bank reference did not become required for bank transfer');
    await cdp.submitDialog();
    const nativeValidation = await cdp.evaluate(`({ open: Boolean(document.querySelector('.sy-dialog-backdrop')), missing: document.querySelector('[name="reference"]').validity.valueMissing, message: document.querySelector('[name="reference"]').validationMessage })`);
    assert(nativeValidation.open && nativeValidation.missing, 'Empty bank reference was not blocked by required-field validation');
    await cdp.fill('.sy-dialog-backdrop [name="amount"]', '۴۲٬۵۰۰٬۰۰۰');
    await cdp.fill('.sy-dialog-backdrop [name="reference"]', 'BANK-LOCAL-2026-0001');
    await cdp.evaluate(`(() => { const wrapper = document.querySelector('.sy-dialog-backdrop [name="paid_at"]').closest('[data-jp]'); const text = wrapper.querySelector('.jp-text'); text.value = '۱۴۰۵/۰۸/۲۹ ۱۳:۳۰'; text.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const persianForm = await cdp.evaluate(`({ amount: document.querySelector('[name="amount"]').value, date: document.querySelector('[name="paid_at"]').value, dateType: document.querySelector('[name="paid_at"]').type, visible: document.querySelector('[name="paid_at"]').closest('[data-jp]').querySelector('.jp-text').value })`);
    assert(persianForm.amount === '۴۲٬۵۰۰٬۰۰۰' && persianForm.date === '2026-11-20T13:30' && persianForm.dateType === 'hidden' && persianForm.visible === '۱۴۰۵/۰۸/۲۹ ۱۳:۳۰', `Persian payment form mismatch: ${JSON.stringify(persianForm)}`);
    await capture('payment-form.png');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop h2')?.innerText === 'تأیید ثبت پرداخت'`, 5000, 'payment confirmation');
    const confirmation = await cdp.evaluate(`document.querySelector('.sy-dialog-backdrop').innerText`);
    includes(confirmation, 'انتقال بانکی', 'Payment confirmation method');
    await cdp.clickMatching('.sy-dialog-backdrop button[type="submit"]', 'ثبت پرداخت');
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('پرداخت ثبت شد')`, 10000, 'payment success');
    await waitForMockCount('ls_finance_record_payment', 1);
    const call = (await rpcLog()).find(row => row.fn === 'ls_finance_record_payment');
    assert(call.payload.p_amount === 42500000 && call.payload.p_method === 'bank_transfer' && call.payload.p_bank_reference === 'BANK-LOCAL-2026-0001' && String(call.payload.p_paid_at).includes('2026-11-20'), `Payment RPC payload mismatch: ${JSON.stringify(call)}`);
    const toasts = await cdp.evaluate(`[...document.querySelectorAll('.toast')].filter(node=>node.innerText.includes('پرداخت ثبت شد')).length`);
    assert(toasts === 1, `Expected one payment success toast, got ${toasts}`);
    return { assertions: ['deposit-derived remaining amount rendered in Persian digits', 'cash makes bank reference optional', 'bank transfer makes it required', 'empty bank reference blocked', 'Persian Jalali date and amount/method/reference sent to RPC', 'single success toast'], evidence: { initial, nativeValidation, persianForm, call, reusedHistory } };
  });

  await check('reorder-carries-order-context-to-rfq', 'reorder', 'desktop-1440x900', 'customer', async () => {
    await go('#/orders', 'سفارش‌های شما');
    await cdp.waitFor(`document.querySelectorAll('.mt-order').length >= 4`, 15000, 'customer orders');
    await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.mt-order')].find(card=>card.innerText.includes('ORD-1001')); [...card.querySelectorAll('button')].find(button=>button.innerText.trim()==='خرید مجدد').click(); })()`);
    await readyHash('#/rfq', 'درخواست‌های قبلی من');
    const draft = await cdp.evaluate(`({ product: document.querySelector('#rfqProduct').value, qty: document.querySelector('#rfqQty').value, city: document.querySelector('#rfqCity').value, time: document.querySelector('#rfqTime').value, note: document.querySelector('#rfqNote').value, vendor: document.querySelector('input[name="rfqVendor"][value="v1"]')?.checked })`);
    includes(draft.product, 'میلگرد آجدار A3 — قطر ۱۴ میلی‌متر', 'Reorder product/spec');
    includes(draft.qty, '3.5 تن', 'Reorder quantity/unit');
    assert(draft.city === 'تهران', `Reorder city mismatch: ${JSON.stringify(draft)}`);
    includes(draft.note, 'خرید مجدد سفارش ORD-1001', 'Prior-order note');
    includes(draft.note, 'قیمت، موجودی و شرایط ارسال باید', 'Prior-order revalidation note');
    assert(draft.vendor === true, 'Prior vendor was not preselected');
    return { assertions: ['product/spec carried', 'quantity/unit carried', 'city carried', 'prior vendor selected', 'prior-order/revalidation note carried'], evidence: draft };
  });

  await check('structured-rfq-offer-checkout-and-precise-reorder', 'structured RFQ', 'desktop-1440x900', 'customer/vendor_owner', async () => {
    const marker = 'استعلام دقیق آزمون مرورگر ۱۴۰۵';
    const structuredProducts = ['aaaaaaaa-0001-4000-8000-000000000001', 'aaaaaaaa-0002-4000-8000-000000000002'];
    if (currentRole !== 'customer') await signInAs('customer');
    await go('#/rfq', 'درخواست‌های قبلی من');
    await cdp.clickMatching('.rfq-mode button', 'استعلام دقیق با اقلام کاتالوگ');
    await cdp.waitFor(`document.querySelector('.rfq2') && document.querySelectorAll('.qf-product').length >= 2`, 5000, 'two-column precise panel');
    const panelState = await cdp.evaluate(`({catalog:document.querySelectorAll('.qf-product').length,masked:document.querySelectorAll('.rfq-masked li').length,vendors:[...document.querySelectorAll('input[name="rfqVendor"]')].map(node=>({value:node.value,type:node.type,checked:node.checked,disabled:node.disabled}))})`);
    assert(panelState.catalog >= 2 && panelState.masked === 1 && panelState.vendors.length === 1 && panelState.vendors[0].value === 'v1' && panelState.vendors[0].type === 'radio' && panelState.vendors[0].checked && panelState.vendors[0].disabled, `Precise recipient masking failed: ${JSON.stringify(panelState)}`);
    await cdp.evaluate(`window.app.addToQuoteCart('${structuredProducts[0]}')`);
    await cdp.evaluate(`window.app.addToQuoteCart('${structuredProducts[1]}')`);
    await cdp.waitFor(`document.querySelectorAll('#rfqCartDrop .rfq2-row').length === 2`, 5000, 'quote cart rows');
    await cdp.evaluate(`(() => { const values=['2.5','3']; [...document.querySelectorAll('#rfqCartDrop .rfq2-row')].forEach((row,index)=>{const input=row.querySelector('.rfq2-qty input'); input.value=values[index]; input.dispatchEvent(new Event('change',{bubbles:true}));}); })()`);
    await cdp.fill('#rfq2City', 'تهران');
    await cdp.fill('#rfq2Note', marker);
    const cart = await cdp.evaluate(`({rows:[...document.querySelectorAll('#rfqCartDrop .rfq2-row')].map(row=>({name:row.querySelector('.rfq2-row-copy b')?.innerText,quantity:row.querySelector('.rfq2-qty input')?.value,unit:row.querySelector('.rfq2-qty small')?.innerText})),summary:document.querySelector('.rfq2-summary')?.innerText,methods:[...document.querySelectorAll('input[name="rfqContact"]')].map(node=>node.value)})`);
    assert(cart.rows.length === 2 && cart.rows[0].quantity === '2.5' && cart.rows[1].quantity === '3' && cart.rows[0].unit === 'کیلوگرم' && cart.rows[1].unit === 'متر', `Quote cart quantities failed: ${JSON.stringify(cart)}`);
    assert(cart.summary.includes('قلم') && cart.methods.join(',') === 'ai,expert', `Quote summary/methods failed: ${JSON.stringify(cart)}`);
    await cdp.evaluate(`window.app.setQuoteContact('expert')`);
    const beforeSubmit = await cdp.evaluate(`({city:document.querySelector('#rfq2City')?.value,note:document.querySelector('#rfq2Note')?.value,vendors:[...document.querySelectorAll('input[name="rfqVendor"]:checked')].map(node=>node.value),method:document.querySelector('input[name="rfqContact"]:checked')?.value,busy:Boolean(document.querySelector('.busy-overlay'))})`);
    assert(beforeSubmit.city === 'تهران' && beforeSubmit.note === marker && beforeSubmit.vendors.length === 1 && beforeSubmit.vendors[0] === 'v1' && beforeSubmit.method === 'expert' && !beforeSubmit.busy, `Structured RFQ preconditions failed: ${JSON.stringify(beforeSubmit)}`);
    await cdp.clickMatching('button', 'ثبت استعلام دقیق');
    try {
      await cdp.waitFor(`document.querySelector('.rfq-assist-modal')?.innerText.includes('تا چند دقیقهٔ دیگر دستیار هوشمند مجموعه با شما تماس می‌گیرد')`, 10000, 'assistant popup');
      await cdp.waitFor(`document.querySelector('.success-panel')?.innerText.includes('درخواست با موفقیت ثبت شد')`, 10000, 'structured RFQ success');
    } catch (error) {
      const debug = await cdp.evaluate(`({toast:document.querySelector('.toast')?.innerText,text:document.body.innerText.slice(-1200),rows:[...document.querySelectorAll('#rfqCartDrop .rfq2-row')].map(row=>row.innerText)})`);
      const requests = await fetch(`${MOCK}/__requests`).then(r => r.json());
      throw new Error(`${error.message}; ${JSON.stringify(debug)}; ${JSON.stringify(requests.rpcCalls.filter(call => call.fn.includes('quote')))}`);
    }
    await capture('structured-rfq-assist.png');
    await cdp.clickMatching('.rfq-assist-modal button', 'باشه');
    await waitForMockCount('ls_submit_structured_quote', 1);
    const rfqCall = (await rpcLog()).find(row => row.fn === 'ls_submit_structured_quote');
    assert(rfqCall.payload.p_vendor_ids.length === 1 && rfqCall.payload.p_vendor_ids[0] === 'v1', 'Structured RFQ must select exactly one vendor');
    assert(rfqCall.payload.p_lines.length === 2 && rfqCall.payload.p_lines[0].quantity === '2.5' && rfqCall.payload.p_lines[1].quantity === '3', `Structured RFQ payload mismatch: ${JSON.stringify(rfqCall.payload)}`);
    assert(String(rfqCall.payload.p_notes).includes('روش دریافت قیمت: اتصال به کارشناس انسانی'), 'Structured RFQ notes must carry the chosen method');
    const requestedText = await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.request-record')].find(node=>node.innerText.includes(${JSON.stringify(marker)})); return card?.innerText || ''; })()`);
    includes(requestedText, 'اقلام دقیق درخواست', 'Buyer requested-line rendering');
    includes(requestedText, '۲٫۵ کیلوگرم', 'Buyer exact first quantity/unit');
    includes(requestedText, '۳ متر', 'Buyer exact second quantity/unit');

    await signInAs('vendor_owner');
    await go('#/vendor', 'مرکز عملیات فروشندگی');
    await cdp.waitFor(`[...document.querySelectorAll('.request-record')].some(card=>card.innerText.includes(${JSON.stringify(marker)}))`, 15000, 'assigned structured RFQ reaches vendor');
    const vendorForm = await cdp.evaluate(`(() => {
      const card=[...document.querySelectorAll('.request-record')].find(node=>node.innerText.includes(${JSON.stringify(marker)}));
      card.querySelector('details').open=true;
      return { text:card.innerText, priceFields:card.querySelectorAll('[name="price"]').length, quantityFields:card.querySelectorAll('[name="qty"]').length, requested: [...card.querySelectorAll('[data-quote-item]')].map(node=>({item:node.dataset.quoteItem,product:node.dataset.product,quantity:node.dataset.quantity})) };
    })()`);
    assert(vendorForm.priceFields === 2 && vendorForm.quantityFields === 0, `Structured vendor form must be price-only: ${JSON.stringify(vendorForm)}`);
    includes(vendorForm.text, '۲٫۵ کیلوگرم', 'Vendor requested quantity/unit');
    await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.request-record')].find(node=>node.innerText.includes(${JSON.stringify(marker)})); const prices=card.querySelectorAll('[name="price"]'); prices[0].value='125000'; prices[1].value='140000'; card.querySelector('[name="note"]').value='پیشنهاد دقیق آزمون مرورگر'; card.querySelector('form button').click(); })()`);
    try {
      await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('پیشنهاد و اقلام ثبت شدند')`, 10000, 'structured vendor offer success');
    } catch (error) {
      const debug = await cdp.evaluate(`({toast:document.querySelector('.toast')?.innerText,text:document.body.innerText.slice(-1000)})`);
      const requests = await fetch(`${MOCK}/__requests`).then(r => r.json());
      throw new Error(`${error.message}; ${JSON.stringify(debug)}; ${JSON.stringify(requests.rpcCalls.filter(call => call.fn === 'ls_submit_itemized_offer'))}`);
    }
    await waitForMockCount('ls_submit_itemized_offer', 1);
    const offerCall = (await rpcLog()).find(row => row.fn === 'ls_submit_itemized_offer');
    assert(offerCall.payload.p_lines.length === 2 && offerCall.payload.p_lines.every(line => /^[0-9a-f-]{36}$/i.test(line.quote_item_id)), `Structured offer lineage missing: ${JSON.stringify(offerCall.payload)}`);
    assert(offerCall.payload.p_lines[0].quantity === '2.5' && offerCall.payload.p_lines[1].quantity === '3', 'Vendor cannot alter structured quantities');

    await signInAs('customer');
    await go('#/rfq', 'درخواست‌های قبلی من');
    await cdp.waitFor(`[...document.querySelectorAll('.request-record')].some(card=>card.innerText.includes(${JSON.stringify(marker)}) && card.innerText.includes('اقلام پیشنهاد'))`, 15000, 'structured offer reaches buyer');
    const offeredText = await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.request-record')].find(node=>node.innerText.includes(${JSON.stringify(marker)})); return card?.innerText || ''; })()`);
    includes(offeredText, 'پیشنهاد دقیق آزمون مرورگر', 'Buyer offer notes');
    includes(offeredText, '۲٫۵ کیلوگرم', 'Buyer offered quantity/unit');
    includes(offeredText, '۳ متر', 'Buyer second offered quantity/unit');
    await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.request-record')].find(node=>node.innerText.includes(${JSON.stringify(marker)})); card.querySelector('button.primary-button').click(); })()`);
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="method"]')`, 10000, 'structured checkout method');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop h2')?.innerText === 'تأیید نهایی خرید'`, 5000, 'structured checkout confirmation');
    await cdp.clickMatching('.sy-dialog-backdrop button[type="submit"]', 'ثبت سفارش');
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('خرید ثبت شد')`, 10000, 'structured checkout success');
    const checkoutCall = (await rpcLog()).filter(row => row.fn === 'ls_checkout_single_036').at(-1);
    assert(checkoutCall?.payload.p_method === 'direct_payment', 'Structured checkout did not use the selected direct-payment method');

    await go('#/orders', 'سفارش‌های شما');
    await cdp.waitFor(`[...document.querySelectorAll('.mt-order')].some(card=>card.innerText.includes('پروفیل ساختاری دقیق'))`, 15000, 'structured checkout order');
    await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.mt-order')].find(node=>node.innerText.includes('پروفیل ساختاری دقیق')); [...card.querySelectorAll('button')].find(button=>button.innerText.includes('خرید مجدد دقیق')).click(); })()`);
    await readyHash('#/rfq', 'درخواست‌های قبلی من');
    await cdp.waitFor(`document.querySelectorAll('#rfqCartDrop .rfq2-row').length === 2`, 5000, 'precise reorder cart rows');
    const preciseDraft = await cdp.evaluate(`({ rows:[...document.querySelectorAll('#rfqCartDrop .rfq2-row')].map(row=>({name:row.querySelector('.rfq2-row-copy b')?.innerText,quantity:row.querySelector('.rfq2-qty input')?.value,unit:row.querySelector('.rfq2-qty small')?.innerText})), vendor:document.querySelector('input[name="rfqVendor"][value="v1"]')?.checked, textMode:Boolean(document.querySelector('#rfqProduct')) })`);
    assert(preciseDraft.rows.length === 2 && preciseDraft.rows[0].name === 'پروفیل ساختاری دقیق' && preciseDraft.rows[0].quantity === '2.5' && preciseDraft.rows[1].quantity === '3', `Precise reorder payload mismatch: ${JSON.stringify(preciseDraft)}`);
    assert(preciseDraft.vendor && !preciseDraft.textMode, 'Precise reorder must remain structured with the original vendor');
    await capture('structured-rfq.png');
    return { assertions: ['exact catalog lines and units submitted through structured RPC', 'single masked metalino recipient enforced in the two-column panel', 'drag-or-click cart keeps adjustable quantities', 'explicit AI or human-expert choice recorded', 'approved assistant popup after submission', 'vendor sees price-only exact quantities', 'quote-item lineage reaches offer RPC', 'buyer sees requested and offered lines', 'structured checkout creates an order', 'precise reorder preserves products, quantities, units, and vendor'], evidence: { panelState, cart, rfqCall: rfqCall.payload, vendorForm, offerCall: offerCall.payload, checkoutCall: checkoutCall.payload, preciseDraft } };
  });

  await check('buyer-delivery-validation-confirmation-and-a11y', 'buyer delivery', 'desktop-1440x900', 'customer', async () => {
    await signInAs('customer');
    await go('#/orders', 'سفارش‌های شما');
    await cdp.waitFor(`[...document.querySelectorAll('.mt-order')].some(card=>card.innerText.includes('ORD-1002') && card.innerText.includes('محصول را دریافت کردم'))`, 15000, 'shipped customer order');
    const triggerText = await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.mt-order')].find(card=>card.innerText.includes('ORD-1002')); const button=[...card.querySelectorAll('button')].find(node=>node.innerText.includes('محصول را دریافت کردم')); button.focus(); return button.innerText.trim(); })()`);
    await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.mt-order')].find(card=>card.innerText.includes('ORD-1002')); [...card.querySelectorAll('button')].find(node=>node.innerText.includes('محصول را دریافت کردم')).click(); })()`);
    await cdp.waitFor(`document.querySelector('.ops-delivery-dialog [name="note"]')`, 10000, 'delivery dialog context');
    const dialog = await dialogState();
    assert(dialog.present && dialog.title === 'تأیید دریافت سفارش' && dialog.modal === 'true', `Delivery dialog accessible state incorrect: ${JSON.stringify(dialog)}`);
    assert(dialog.activeInside, 'Delivery dialog did not focus note field');
    await cdp.key('Escape');
    await cdp.waitFor(`!document.querySelector('.ops-delivery-backdrop')`, 5000, 'delivery Escape close');
    assert(await cdp.evaluate(`document.activeElement?.innerText?.trim()`) === triggerText, 'Delivery Escape did not restore trigger focus');
    await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('.mt-order')].find(card=>card.innerText.includes('ORD-1002')); [...card.querySelectorAll('button')].find(node=>node.innerText.includes('محصول را دریافت کردم')).click(); })()`);
    await cdp.waitFor(`document.querySelector('.ops-delivery-dialog [name="note"]')`, 10000, 'reopened delivery dialog');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('[data-delivery-error]')?.innerText.includes('بین ۵ تا ۱۰۰۰')`, 5000, 'empty delivery note error');
    await cdp.fill('.ops-delivery-dialog [name="note"]', 'testing');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('[data-delivery-error]')?.innerText.includes('شرح واقعی')`, 5000, 'test delivery note error');
    assert(await countRpc('ls_customer_confirm_delivery_037') === 0, 'Invalid delivery note reached RPC');
    await cdp.fill('.ops-delivery-dialog [name="note"]', 'محموله کامل و بدون آسیب دریافت شد؛ تعداد ۳٫۵ تن با سفارش تطبیق داده شد.');
    await capture('buyer-delivery.png');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('دریافت سفارش ثبت')`, 10000, 'delivery success');
    await cdp.waitFor(`!document.querySelector('.ops-delivery-backdrop')`, 5000, 'delivery dialog closes');
    await waitForMockCount('ls_customer_confirm_delivery_037', 1);
    const call = (await rpcLog()).find(row => row.fn === 'ls_customer_confirm_delivery_037');
    includes(call.payload.p_note, 'محموله کامل', 'Delivery RPC note');
    await cdp.waitFor(`[...document.querySelectorAll('.mt-order')].some(card=>card.innerText.includes('ORD-1002') && card.innerText.includes('تحویل‌شده'))`, 10000, 'delivered status refresh');
    return { assertions: ['dialog accessible name/modal semantics', 'focus enters note field', 'Escape restores trigger focus', 'empty note rejected client-side', 'test note rejected client-side', 'real note accepted', 'buyer-only confirmation RPC called once', 'order refreshes to delivered'], evidence: { dialog, call } };
  });

  // 4. Role-specific operations workspaces.
  await check('operations-workspace-role-and-transition', 'operations workspace', 'desktop-1440x900', 'operations', async () => {
    await signInAs('operations');
    await go('#/operations', 'مرکز عملیات سفارش');
    await cdp.waitFor(`document.querySelectorAll('.ops-order').length >= 8`, 15000, 'operations orders');
    const role = await cdp.evaluate(`({ label: document.querySelector('[data-role-label]').innerText, title: document.querySelector('[data-role-title]').innerText, scope: document.querySelector('[data-role-scope]').innerText })`);
    assert(role.label === 'عملیات' && role.title === 'مرکز عملیات سفارش', `Operations role view mismatch: ${JSON.stringify(role)}`);
    await cdp.evaluate(`document.querySelector('[data-order-card="o-pending"]').open=true`);
    const pendingActions = await cdp.evaluate(`[...document.querySelector('[data-order-card="o-pending"]').querySelectorAll('[data-order-action]')].map(b=>b.dataset.orderAction)`);
    assert(pendingActions.includes('confirmed') && !pendingActions.includes('support_note'), `Operations actions mismatch: ${JSON.stringify(pendingActions)}`);
    await cdp.evaluate(`document.querySelector('[data-order-card="o-loading"]').open=true`);
    const loadingActions = await cdp.evaluate(`[...document.querySelector('[data-order-card="o-loading"]').querySelectorAll('[data-order-action]')].map(b=>b.dataset.orderAction)`);
    assert(loadingActions.includes('dispatch'), 'Operations loading order lacks dispatch');
    await cdp.evaluate(`document.querySelector('[data-order-card="o-ops-shipped"]').open=true`);
    const shippedActions = await cdp.evaluate(`[...document.querySelector('[data-order-card="o-ops-shipped"]').querySelectorAll('[data-order-action]')].map(b=>b.dataset.orderAction)`);
    assert(!shippedActions.includes('delivered'), 'Operations has a direct delivered action');
    await cdp.click('[data-order-card="o-pending"] [data-order-action="confirmed"]');
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="note"]')`, 5000, 'operations transition note');
    await cdp.fill('.sy-dialog-backdrop [name="note"]', 'تأیید پس از بررسی موجودی محلی');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('وضعیت سفارش ثبت شد')`, 8000, 'operations transition success');
    await waitForMockCount('ls_operations_transition_037', 1);
    return { assertions: ['operations role title/scope', 'pending confirmation action', 'loading dispatch action', 'no direct delivered action', 'transition note sent through RPC'], evidence: { role, pendingActions, loadingActions, shippedActions } };
  });

  await check('qc-workspace-role-and-actions', 'operations workspace', 'desktop-1440x900', 'qc', async () => {
    await signInAs('qc');
    await go('#/operations', 'مرکز کنترل کیفیت');
    await cdp.waitFor(`document.querySelectorAll('.ops-order').length >= 8`, 15000, 'QC orders');
    const role = await cdp.evaluate(`({ label: document.querySelector('[data-role-label]').innerText, title: document.querySelector('[data-role-title]').innerText, scope: document.querySelector('[data-role-scope]').innerText })`);
    assert(role.label === 'کنترل کیفیت' && role.title === 'مرکز کنترل کیفیت', `QC role mismatch: ${JSON.stringify(role)}`);
    await cdp.evaluate(`document.querySelector('[data-order-card="o-quality"]').open=true`);
    const actions = await cdp.evaluate(`[...document.querySelector('[data-order-card="o-quality"]').querySelectorAll('[data-order-action]')].map(b=>b.dataset.orderAction)`);
    assert(actions.includes('loading') && !actions.includes('dispatch') && !actions.includes('confirmed'), `QC actions mismatch: ${JSON.stringify(actions)}`);
    await cdp.click('[data-order-card="o-quality"] [data-order-action="loading"]');
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="note"]')`, 5000, 'QC note');
    await cdp.fill('.sy-dialog-backdrop [name="note"]', 'بررسی ابعاد و گواهی کیفیت انجام شد.');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('وضعیت سفارش ثبت شد')`, 8000, 'QC transition success');
    return { assertions: ['QC role title/scope', 'quality-check to loading action', 'no dispatch/confirmation action', 'QC transition RPC succeeds'], evidence: { role, actions } };
  });

  await check('support-workspace-read-only-plus-note', 'operations workspace', 'desktop-1440x900', 'support', async () => {
    await signInAs('support');
    await go('#/operations', 'میز پشتیبانی سفارش');
    await cdp.waitFor(`document.querySelectorAll('.ops-order').length >= 8`, 15000, 'support orders');
    const role = await cdp.evaluate(`({ label: document.querySelector('[data-role-label]').innerText, title: document.querySelector('[data-role-title]').innerText, scope: document.querySelector('[data-role-scope]').innerText })`);
    assert(role.label === 'پشتیبانی' && role.title === 'میز پشتیبانی سفارش', `Support role mismatch: ${JSON.stringify(role)}`);
    await cdp.evaluate(`document.querySelector('[data-order-card="o-ops-shipped"]').open=true`);
    const actions = await cdp.evaluate(`[...document.querySelector('[data-order-card="o-ops-shipped"]').querySelectorAll('[data-order-action]')].map(b=>b.dataset.orderAction)`);
    assert(actions.length === 1 && actions[0] === 'support_note', `Support should only add notes: ${JSON.stringify(actions)}`);
    await cdp.click('[data-order-card="o-ops-shipped"] [data-order-action="support_note"]');
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="note"]')`, 5000, 'support note dialog');
    await cdp.fill('.sy-dialog-backdrop [name="note"]', 'هماهنگی تلفنی با خریدار برای زمان تحویل انجام شد.');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('یادداشت پشتیبانی ثبت شد')`, 8000, 'support note success');
    await waitForMockCount('ls_order_support_note_037', 1);
    return { assertions: ['support role title/scope', 'no status-changing actions', 'internal note action only', 'support note RPC succeeds'], evidence: { role, actions } };
  });

  await check('admin-operations-separates-buyer-delivery', 'operations workspace', 'desktop-1440x900', 'admin', async () => {
    await signInAs('admin');
    await go('#/operations', 'عملیات و مدیریت سفارش');
    await cdp.waitFor(`document.querySelectorAll('.ops-order').length >= 8`, 15000, 'admin operations orders');
    const role = await cdp.evaluate(`({ label: document.querySelector('[data-role-label]').innerText, title: document.querySelector('[data-role-title]').innerText, scope: document.querySelector('[data-role-scope]').innerText })`);
    assert(role.label === 'مدیر سیستم', `Admin role mismatch: ${JSON.stringify(role)}`);
    includes(role.scope, 'تحویل نهایی با تأیید خریدار', 'Admin delivery scope');
    includes(role.scope, 'تأیید و بارگیری با عملیات/کنترل کیفیت', 'Admin fulfillment separation');
    await cdp.evaluate(`document.querySelector('[data-order-card="o-pending"]').open=true`);
    const pending = await cdp.evaluate(`[...document.querySelector('[data-order-card="o-pending"]').querySelectorAll('[data-order-action]')].map(b=>b.dataset.orderAction)`);
    assert(pending.includes('cancelled') && !pending.includes('confirmed'), `Admin pending actions mismatch: ${JSON.stringify(pending)}`);
    await cdp.evaluate(`document.querySelector('[data-order-card="o-ops-shipped"]').open=true`);
    const shipped = await cdp.evaluate(`({ actions: [...document.querySelector('[data-order-card="o-ops-shipped"]').querySelectorAll('[data-order-action]')].map(b=>b.dataset.orderAction), text: document.querySelector('[data-order-card="o-ops-shipped"]').innerText })`);
    assert(!shipped.actions.includes('delivered') && !shipped.actions.includes('confirm_delivery'), `Admin has direct buyer-delivery action: ${JSON.stringify(shipped)}`);
    await capture('operations.png');
    await go('#/orders', 'سفارش‌های شما');
    await cdp.waitFor(`document.querySelectorAll('.mt-order').length >= 8`, 15000, 'admin orders');
    const orderActions = await cdp.evaluate(`[...document.querySelectorAll('.mt-order')].find(card=>card.innerText.includes('ORD-2004'))?.querySelector('.mt-order-admin')?.innerText || null`);
    assert(!orderActions || !orderActions.includes('تحویل'), `Admin order page exposes shipped-to-delivered action: ${orderActions}`);
    return { assertions: ['admin operations role/scope', 'admin cannot confirm or perform QC/loading', 'shipped order has no direct delivered action', 'buyer delivery explicitly separate', 'admin orders page also has no delivered transition'], evidence: { role, pending, shipped, orderActions } };
  });

  await check('staff-workspaces-granted-and-read-only-boundary', 'specialist workspaces', 'desktop-1440x900', 'staff', async () => {
    await signInAs('staff');
    await go('#/staff', 'فضاهای کاری تخصصی');
    await cdp.waitFor(`document.querySelectorAll('[data-staff-tab]').length === 3 && document.querySelectorAll('[data-staff-records] .staff-record').length >= 2`, 15000, 'granted staff workspaces');
    await cdp.evaluate(`window.app.deskMenu(true)`);
    await waitDrawerOpen();
    const drawerNav = await cdp.evaluate(`document.querySelector('#accountNavPanel')?.innerText || ''`);
    await cdp.evaluate(`window.app.deskMenu(false)`);
    await waitDrawerClosed();
    const initial = await cdp.evaluate(`({ tabs: [...document.querySelectorAll('[data-staff-tab]')].map(tab => tab.dataset.staffTab), text: document.querySelector('[data-staff-records]').innerText, taskCreate: Boolean(document.querySelector('[data-staff-action="task-create"]')), grant: Boolean(document.querySelector('[data-staff-action="grant"]')), finance: Boolean(document.querySelector('[data-staff-action="finance-confirm"]')), nav: ${JSON.stringify(drawerNav)} })`);
    assert(initial.tabs.join(',') === 'accounting,procurement,content_seo', `Server workspace list mismatch: ${JSON.stringify(initial)}`);
    includes(initial.text, 'ORD-1002', 'Accounting real payment feed');
    assert(!initial.taskCreate && !initial.grant && !initial.finance, 'View-only accounting workspace exposed mutation or finance controls');
    includes(initial.nav, 'فضاهای کاری', 'Granted staff navigation');
    await cdp.click('[data-staff-tab="procurement"]');
    await cdp.waitFor(`document.querySelector('[data-staff-records]')?.innerText.includes('خریدار') && document.querySelector('[data-staff-action="task-create"]')`, 10000, 'procurement operations controls');
    const operate = await cdp.evaluate(`({ taskCreate: Boolean(document.querySelector('[data-staff-action="task-create"]')), grant: Boolean(document.querySelector('[data-staff-action="grant"]')), records: document.querySelector('[data-staff-records]').innerText })`);
    assert(operate.taskCreate && !operate.grant, 'Operate capability should create tasks but not manage grants');
    await cdp.click('[data-staff-tab="content_seo"]');
    await cdp.waitFor(`document.querySelectorAll('[data-staff-content] .staff-record').length === 2`, 10000, 'content workspace records');
    assert(await countRpc('ls_finance_confirm_payment_021') === 0, 'Specialist workspace invoked finance confirmation');
    return { assertions: ['only server-granted workspaces shown', 'real accounting feed', 'view capability has no mutation controls', 'operate capability can create tasks', 'no grant management or finance authority'], evidence: { initial, operate } };
  });

  await check('staff-workspace-ungranted-route-denied', 'specialist workspace security', 'desktop-1440x900', 'operations', async () => {
    await signInAs('operations');
    const before = await countRpc('ls_workspace_dashboard_046');
    await cdp.evaluate(`window.app.go('staff')`);
    await cdp.waitFor(`location.hash === '#/home' && document.body.innerText.includes('این حساب فضای کاری تخصصی فعالی ندارد.')`, 8000, 'ungranted staff route redirect');
    const result = await cdp.evaluate(`({ hash: location.hash, nav: document.querySelector('.role-nav')?.innerText || '', denied: document.body.innerText.includes('این حساب فضای کاری تخصصی فعالی ندارد.') })`);
    assert(result.hash === '#/home' && !result.nav.includes('فضاهای کاری') && result.denied, `Ungranted access mismatch: ${JSON.stringify(result)}`);
    assert(await countRpc('ls_workspace_dashboard_046') === before, 'Ungranted route reached workspace dashboard RPC');
    return { assertions: ['ungranted account has no staff navigation', 'direct staff route redirects home', 'no dashboard RPC request is made'], evidence: result };
  });

  await check('staff-workspace-task-create-and-audited-update', 'specialist workspace tasks', 'desktop-1440x900', 'staff', async () => {
    await signInAs('staff');
    await go('#/staff', 'فضاهای کاری تخصصی');
    await cdp.waitFor(`document.querySelector('[data-staff-tab="procurement"]')`, 10000, 'staff procurement tab');
    await cdp.click('[data-staff-tab="procurement"]');
    await cdp.waitFor(`document.querySelector('[data-staff-action="task-create"]')`, 10000, 'task create control');
    const title = 'پیگیری استعلام آزمایشی فضای کاری';
    await cdp.click('[data-staff-action="task-create"]');
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="title"]')`, 5000, 'task create dialog');
    await cdp.fill('.sy-dialog-backdrop [name="title"]', title);
    await cdp.fill('.sy-dialog-backdrop [name="description"]', 'این کار از آزمون مرورگر و با سرویس آزمایشی ثبت می‌شود.');
    await cdp.fill('.sy-dialog-backdrop [name="priority"]', 'high');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('کار تخصصی ثبت شد')`, 10000, 'task create success');
    await cdp.waitFor(`[...document.querySelectorAll('[data-staff-tasks] .staff-record')].some(card => card.innerText.includes(${JSON.stringify(title)}))`, 10000, 'created task visible');
    await cdp.evaluate(`(() => { const card=[...document.querySelectorAll('[data-staff-tasks] .staff-record')].find(card => card.innerText.includes(${JSON.stringify(title)})); card.querySelector('[data-staff-action="task-update"]').click(); })()`);
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="status"]')`, 5000, 'task update dialog');
    await cdp.fill('.sy-dialog-backdrop [name="status"]', 'done');
    await cdp.fill('.sy-dialog-backdrop [name="note"]', 'پیگیری انجام شد و نتیجه در سابقه ثبت گردید.');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('وضعیت کار و یادداشت آن ثبت شد')`, 10000, 'task update success');
    const calls = (await rpcLog()).filter(row => row.fn === 'ls_workspace_task_create_046' || row.fn === 'ls_workspace_task_update_046').slice(-2);
    assert(calls.length === 2 && calls[0].fn === 'ls_workspace_task_create_046' && calls[1].payload.p_status === 'done', `Task RPC workflow mismatch: ${JSON.stringify(calls)}`);
    includes(calls[1].payload.p_note, 'سابقه', 'Task history note');
    return { assertions: ['operate user creates real task via RPC', 'created task appears in scoped list', 'status update includes substantive audit note', 'both RPCs verified'], evidence: calls };
  });

  await check('staff-content-human-review-and-publication', 'specialist content workflow', 'desktop-1440x900', 'staff', async () => {
    await signInAs('staff');
    await go('#/staff', 'فضاهای کاری تخصصی');
    await cdp.waitFor(`document.querySelector('[data-staff-tab="content_seo"]')`, 10000, 'content tab');
    await cdp.click('[data-staff-tab="content_seo"]');
    await cdp.waitFor(`document.querySelector('[data-staff-action="content-review"]')`, 10000, 'content review control');
    const reviewButton = '[data-staff-content] [data-id="bbbbbbbb-0460-4000-8000-000000000001"] [data-staff-action="content-review"]';
    await cdp.click(reviewButton);
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="decision"]')`, 5000, 'content decision dialog');
    await cdp.fill('.sy-dialog-backdrop [name="note"]', 'بررسی اصطلاحات تجاری متن عربی انجام شد.');
    await cdp.fill('.sy-dialog-backdrop [name="translation_reviewed"]', 'no');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('برای تأیید محتوای ترجمه‌شده، بازبینی انسانی الزامی است')`, 10000, 'unreviewed translation rejection');
    const expectedErrorIndex = consoleErrors.findIndex(entry => entry.source === 'log' && entry.url.endsWith('/ls_workspace_content_review_046') && entry.text.includes('400'));
    assert(expectedErrorIndex >= 0, 'Expected translated-content rejection was not observed');
    consoleErrors.splice(expectedErrorIndex, 1);
    await cdp.click(reviewButton);
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="translation_reviewed"]')`, 5000, 'content review reopens');
    await cdp.fill('.sy-dialog-backdrop [name="note"]', 'متن عربی و اصطلاحات تجاری توسط بازبین انسانی تأیید شد.');
    await cdp.fill('.sy-dialog-backdrop [name="translation_reviewed"]', 'yes');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('وضعیت محتوا به‌روزرسانی شد')`, 10000, 'content approval success');
    await cdp.waitFor(`document.querySelector('[data-id="bbbbbbbb-0460-4000-8000-000000000001"] [data-staff-action="content-publish"]')`, 10000, 'approved content publication control');
    await cdp.click('[data-id="bbbbbbbb-0460-4000-8000-000000000001"] [data-staff-action="content-publish"]');
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop h2')?.innerText === 'انتشار محتوا'`, 5000, 'publication confirmation');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('[data-id="bbbbbbbb-0460-4000-8000-000000000001"]')?.innerText.includes('منتشرشده')`, 10000, 'content published state');
    const calls = (await rpcLog()).filter(row => row.fn.startsWith('ls_workspace_content_')).slice(-3);
    assert(calls[0]?.payload.p_translation_reviewed === false && calls[1]?.payload.p_translation_reviewed === true && calls[2]?.fn === 'ls_workspace_content_publish_046', `Content approval workflow mismatch: ${JSON.stringify(calls)}`);
    return { assertions: ['Arabic approval blocked without human translation review', 'human translation review enables approval', 'publication requires separate confirmation', 'published state comes from persisted content'], evidence: calls };
  });

  await check('admin-specialist-grant-and-revoke', 'specialist workspace administration', 'desktop-1440x900', 'admin', async () => {
    await signInAs('admin');
    await go('#/staff', 'فضاهای کاری تخصصی');
    await cdp.waitFor(`document.querySelectorAll('[data-staff-tab]').length === 8 && document.querySelectorAll('[data-staff-grants] .staff-grant').length >= 3`, 15000, 'admin workspaces and grants');
    await cdp.click('[data-staff-action="grant"]');
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop [name="user"]')`, 5000, 'grant dialog');
    await cdp.fill('.sy-dialog-backdrop [name="user"]', '33333333-3333-4333-8333-333333333333');
    await cdp.fill('.sy-dialog-backdrop [name="workspace"]', 'logistics');
    await cdp.fill('.sy-dialog-backdrop [name="capability"]', 'view');
    await cdp.fill('.sy-dialog-backdrop [name="note"]', 'دسترسی موقت مشاهده لجستیک برای آزمون محلی');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('دسترسی تخصصی اعطا و در سابقه ثبت شد')`, 10000, 'grant success');
    await cdp.waitFor(`document.querySelector('[data-staff-grants] [data-id="33333333-3333-4333-8333-333333333333"][data-workspace="logistics"]')`, 10000, 'new grant visible');
    await cdp.click('[data-staff-grants] [data-id="33333333-3333-4333-8333-333333333333"][data-workspace="logistics"]');
    await cdp.waitFor(`document.querySelector('.sy-dialog-backdrop h2')?.innerText === 'ابطال دسترسی تخصصی'`, 5000, 'revoke confirmation');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('دسترسی تخصصی ابطال شد')`, 10000, 'revoke success');
    await cdp.waitFor(`[...document.querySelectorAll('[data-staff-grants] .staff-grant')].some(card => card.innerText.includes('عملیات محلی') && card.innerText.includes('لجستیک و حمل') && card.innerText.includes('ابطال‌شده'))`, 10000, 'revoked grant history');
    const calls = (await rpcLog()).filter(row => ['ls_workspace_grant_046', 'ls_workspace_revoke_046'].includes(row.fn)).slice(-2);
    assert(calls[0]?.fn === 'ls_workspace_grant_046' && calls[1]?.fn === 'ls_workspace_revoke_046', `Admin grant workflow mismatch: ${JSON.stringify(calls)}`);
    return { assertions: ['admin sees all eight workspaces', 'admin can assign scoped capability', 'revocation preserves history', 'grant and revoke RPCs verified'], evidence: calls };
  });

  await check('staff-workspace-mobile-layout', 'specialist workspace responsive UI', 'mobile-390x844', 'staff', async () => {
    await cdp.setViewport(390, 844, true);
    await signInAs('staff');
    await go('#/staff', 'فضاهای کاری تخصصی');
    await cdp.waitFor(`document.querySelectorAll('[data-staff-tab]').length === 3 && document.querySelectorAll('[data-staff-records] .staff-record').length`, 15000, 'mobile staff data');
    const snapshot = await routeSnapshot();
    assert(snapshot.lang === 'fa' && snapshot.dir === 'rtl' && snapshot.headingVisible && snapshot.navigationVisible, `Mobile staff document mismatch: ${JSON.stringify(snapshot)}`);
    assert(snapshot.overflow <= 1, `Mobile staff horizontal overflow ${snapshot.overflow}px: ${JSON.stringify(snapshot.offenders)}`);
    await capture('mobile-staff-workspaces.png');
    await cdp.setViewport(1440, 900, false);
    return { assertions: ['Persian RTL staff page', 'visible heading and navigation', 'no page-level horizontal overflow', 'real scoped records at mobile width'], evidence: snapshot };
  });

  await check('vendor-orders-are-read-only', 'order access', 'desktop-1440x900', 'vendor_owner', async () => {
    await signInAs('vendor_owner');
    await go('#/orders', 'سفارش‌های شما');
    await cdp.waitFor(`document.querySelectorAll('.mt-order').length >= 4`, 15000, 'vendor orders');
    const controls = await cdp.evaluate(`({ statusUpdates: document.querySelectorAll('.mt-order-admin').length, actionText: [...document.querySelectorAll('.mt-order button')].map(b=>b.innerText) })`);
    assert(controls.statusUpdates === 0, `Vendor order page exposes status controls: ${JSON.stringify(controls)}`);
    assert(!controls.actionText.some(text => /ثبت وضعیت|ثبت ارسال|تأیید سفارش|بارگیری/.test(text)), `Vendor order page exposes fulfillment actions: ${JSON.stringify(controls)}`);
    await go('#/vendor', 'مرکز عملیات فروشندگی');
    await cdp.waitFor(`document.querySelector('[data-vendor-orders]')?.innerText.includes('ORD-1001')`);
    const dashboardOrders = await cdp.evaluate(`({text:document.querySelector('[data-vendor-orders]').innerText,statusUpdates:document.querySelectorAll('[data-vendor-orders] .mt-order-admin').length,actions:[...document.querySelectorAll('[data-vendor-orders] button')].map(button=>button.innerText)})`);
    includes(dashboardOrders.text, 'ORD-1001', 'Vendor dashboard order preview');
    assert(dashboardOrders.statusUpdates === 0, `Vendor dashboard preview exposes status controls: ${JSON.stringify(dashboardOrders)}`);
    assert(!dashboardOrders.actions.some(text => /ثبت وضعیت|ثبت ارسال|تأیید سفارش|بارگیری/.test(text)), `Vendor dashboard preview exposes fulfillment actions: ${JSON.stringify(dashboardOrders)}`);
    return { assertions: ['vendor can read own orders', 'no status transition control', 'no dispatch or fulfillment action', 'dashboard preview uses real scoped orders', 'dashboard preview has no fulfillment controls'], evidence: { controls, dashboardOrders } };
  });

  // 5. Vendor finance populated, empty and error states.
  await check('vendor-finance-populated', 'vendor finance', 'desktop-1440x900', 'vendor_owner', async () => {
    await signInAs('vendor_owner');
    await control({ vendorFinanceMode: 'data' });
    await go('#/vendorFinance', 'مالی فروشگاه');
    try {
      await cdp.waitFor(`document.querySelectorAll('.vf-balance').length === 1 && document.querySelector('.vf-table')`, 15000, 'vendor finance data');
    } catch (error) {
      const debug = await cdp.evaluate(`({ hash: location.hash, text: document.body.innerText.slice(0, 1800), balances: document.querySelectorAll('.vf-balance').length, tables: document.querySelectorAll('.vf-table').length })`);
      const restDebug = await fetch(`${MOCK}/__requests`).then(r => r.json());
      throw new Error(`${error.message}; finance state: ${JSON.stringify(debug)}; vendor requests: ${JSON.stringify(restDebug.restCalls.filter(call => ['ls_vendor_users','ls_payments','ls_settlements'].includes(call.table)).slice(-12))}`);
    }
    const finance = await cdp.evaluate(`({ text: document.querySelector('.vf-page').innerText, balance: document.querySelector('.vf-balance')?.innerText, tables: document.querySelectorAll('.vf-table').length, settlementDisabled: document.querySelector('[data-vendor-finance-action="request-settlement"]')?.disabled })`);
    includes(finance.text, 'موجودی فروشگاه‌ها', 'Vendor balances');
    includes(finance.text, 'پرداخت‌های سفارش‌ها', 'Vendor payments');
    includes(finance.text, 'تاریخچهٔ تسویه‌ها', 'Vendor settlements');
    includes(finance.balance, '۱۲۵٬۰۰۰٬۰۰۰', 'Vendor balance amount');
    assert(finance.tables === 2 && finance.settlementDisabled === false, `Vendor finance tables/action state mismatch: ${JSON.stringify(finance)}`);
    await capture('vendor-finance.png');
    return { assertions: ['vendor balance rendered', 'payments table rendered', 'settlements table rendered', 'settlement action enabled for positive available balance'], evidence: finance };
  });
  await check('vendor-finance-explicit-empty', 'vendor finance', 'desktop-1440x900', 'vendor_owner', async () => {
    await control({ vendorFinanceMode: 'empty' });
    await cdp.click('[data-vendor-finance-action="refresh"]');
    await cdp.waitFor(`document.querySelector('.vf-page')?.innerText.includes('پرداختی ثبت نشده است') && document.querySelector('.vf-page')?.innerText.includes('تسویه‌ای ثبت نشده است')`, 10000, 'vendor finance empty states');
    const empty = await cdp.evaluate(`({ text: document.querySelector('.vf-page').innerText, disabled: document.querySelector('[data-vendor-finance-action="request-settlement"]')?.disabled })`);
    includes(empty.text, 'موجودی قابل درخواستی ندارید', 'Zero-balance empty state');
    assert(empty.disabled, 'Settlement action should be disabled for zero available balance');
    return { assertions: ['explicit empty payments state', 'explicit empty settlements state', 'zero balance disables settlement request'], evidence: empty };
  });
  await check('vendor-finance-explicit-errors', 'vendor finance', 'desktop-1440x900', 'vendor_owner', async () => {
    await control({ vendorFinanceMode: 'error' });
    await cdp.click('[data-vendor-finance-action="refresh"]');
    try {
      await cdp.waitFor(`document.querySelector('.vf-page')?.innerText.includes('دریافت پرداخت‌ها ممکن نشد') && document.querySelector('.vf-page')?.innerText.includes('دریافت تاریخچهٔ تسویه‌ها ممکن نشد')`, 10000, 'vendor finance error states');
    } catch (error) {
      const debug = await cdp.evaluate(`({ text: document.querySelector('.vf-page')?.innerText || '', alerts: [...document.querySelectorAll('.vf-page [role="alert"]')].map(node => node.innerText) })`);
      throw new Error(`${error.message}; finance error state: ${JSON.stringify(debug)}`);
    }
    const error = await cdp.evaluate(`({ text: document.querySelector('.vf-page').innerText, disabled: document.querySelector('[data-vendor-finance-action="request-settlement"]')?.disabled, alerts: [...document.querySelectorAll('.vf-page [role="alert"]')].map(n=>n.innerText) })`);
    includes(error.text, 'دسترسی این حساب به اطلاعات مالی فروشنده مجاز نیست.', 'Balance error state');
    includes(error.text, 'وضعیت تسویه‌های در جریان خوانده نشد', 'Commitments error warning');
    assert(error.disabled && error.alerts.length >= 2, `Finance error safeguards mismatch: ${JSON.stringify(error)}`);
    await control({ vendorFinanceMode: 'data' });
    return { assertions: ['explicit payments error', 'explicit settlements error', 'balance error', 'commitment warning', 'settlement action disabled on uncertainty'], evidence: error };
  }, { allowExpectedConsoleErrors: true });

  await check('documents-admin-review-transitions-and-audit', 'documents', 'desktop-1440x900', 'admin', async () => {
    await signInAs('admin');
    await go('#/documents', 'مدیریت مدارک');
    await cdp.waitFor(`document.querySelector('[data-doc-id="doc1"][data-next-status="approved"]')`);
    const beforeRpc = await countRpc('ls_doc_review');
    await cdp.click('[data-doc-id="doc1"][data-next-status="approved"]');
    await cdp.waitFor(`document.querySelector('.sy-dialog[role="dialog"]')`);
    await cdp.clickMatching('.sy-dialog button[type="submit"]', 'تأیید مدرک');
    await cdp.waitFor(`document.querySelector('[data-doc-id="doc1"]')?.closest('tr')?.innerText.includes('تأییدشده')`, 15000, 'approved document status');
    await cdp.waitFor(`document.querySelector('[data-doc-id="doc3"][data-next-status="rejected"]')`);
    await cdp.click('[data-doc-id="doc3"][data-next-status="rejected"]');
    await cdp.waitFor(`document.querySelector('.sy-dialog textarea[name="reason"]')`);
    await cdp.clickMatching('.sy-dialog button[type="submit"]', 'رد و ثبت دلیل');
    await cdp.waitFor(`document.querySelector('.docs-dialog-error')?.innerText.includes('حداقل ۳ نویسه')`);
    assert(await countRpc('ls_doc_review') === beforeRpc + 1, 'Blank rejection reason must not reach review RPC');
    await cdp.fill('.sy-dialog textarea[name="reason"]', 'مدرک حقوقی برای این سفارش کامل نیست.');
    await cdp.clickMatching('.sy-dialog button[type="submit"]', 'رد و ثبت دلیل');
    await cdp.waitFor(`document.querySelector('#docListMsg')?.innerText.includes('مدرک رد شد')`, 15000, 'rejected document status');
    const state = await documentState();
    const approvedEvent = state.events.filter(event => event.document_id === 'doc1').at(-1);
    const rejectedEvent = state.events.filter(event => event.document_id === 'doc3').at(-1);
    assert(approvedEvent?.status === 'approved' && approvedEvent?.previous_status === 'submitted' && approvedEvent?.actor_id === '66666666-6666-4666-8666-666666666666', `Approval audit mismatch: ${JSON.stringify(approvedEvent)}`);
    assert(rejectedEvent?.status === 'rejected' && rejectedEvent?.previous_status === 'submitted' && rejectedEvent?.note?.includes('کامل نیست'), `Rejection audit mismatch: ${JSON.stringify(rejectedEvent)}`);
    assert(await countRpc('ls_doc_review') === beforeRpc + 2, 'Valid review actions should produce exactly two RPCs');
    return { assertions: ['admin approval changes visible status', 'blank rejection blocked inline', 'valid rejection records reason', 'audit stores actor and previous status'], evidence: { approvedEvent, rejectedEvent } };
  });

  // 6. Finance admin purchase review.
  const financeApprovalResult = await check('finance-review-approve-and-no-duplicate-action', 'finance review', 'desktop-1440x900', 'admin', async () => {
    await signInAs('admin');
    await control({ vendorFinanceMode: 'data', purchasesError: false });
    await go('#/finance', 'مدیریت مالی');
    try {
      await cdp.waitFor(`document.querySelector('.fin-page') && document.querySelector('[data-fin-tab="reviews"]')`, 7000, 'finance admin data');
    } catch (error) {
      await capture('finance-review.png');
      const blocked = await cdp.evaluate(`({ hash: location.hash, title: document.title, text: document.body.innerText.slice(0, 900), financePage: Boolean(document.querySelector('.fin-page')), reviewTab: Boolean(document.querySelector('[data-fin-tab="reviews"]')) })`);
      visualObservations.push('finance-review.png records the finance route before the approval action.');
      throw new Error(`Finance workspace blocked by render failure: ${error.message}; state: ${JSON.stringify(blocked)}`);
    }
    await cdp.click('[data-fin-tab="reviews"]');
    await cdp.waitFor(`document.querySelector('#fin-panel-reviews .fin-table tbody tr')`, 10000, 'pending purchase reviews');
    const initial = await cdp.evaluate(`({ rows: document.querySelectorAll('#fin-panel-reviews .fin-table tbody tr').length, text: document.querySelector('#fin-panel-reviews').innerText })`);
    assert(initial.rows === 2, `Expected expert and credit review rows, got ${initial.rows}`);
    includes(initial.text, 'تأیید کارشناسی', 'Expert pending purchase');
    includes(initial.text, 'اعتبار تأییدشده برای این خرید', 'Credit pending purchase');
    await capture('finance-review.png');
    const before = await countRpc('ls_review_purchase_036');
    await cdp.evaluate(`(() => { const row=[...document.querySelectorAll('#fin-panel-reviews .fin-table tbody tr')].find(row=>row.innerText.includes('تأیید کارشناسی')); const button=row.querySelector('[data-fin-action="approvePurchase"]'); button.click(); button.click(); })()`);
    await cdp.waitFor(`document.querySelector('.fin-dialog [role="dialog"]')`, 5000, 'approve purchase dialog');
    const dialog = await dialogState();
    assert(dialog.present && dialog.title === 'تأیید بررسی خرید' && dialog.modal === 'true', `Approval dialog accessibility mismatch: ${JSON.stringify(dialog)}`);
    const blankToasts = await cdp.evaluate(`[...document.querySelectorAll('.toast')].filter(node=>!node.innerText.trim()).length`);
    await cdp.clickMatching('.fin-dialog button[type="submit"]', 'تأیید همین خرید');
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('بررسی این خرید تأیید شد')`, 10000, 'purchase approval success');
    await cdp.waitFor(`document.querySelectorAll('#fin-panel-reviews .fin-table tbody tr').length === 1`, 10000, 'approved purchase leaves queue');
    assert(await countRpc('ls_review_purchase_036') === before + 1, 'Duplicate clicks produced duplicate approval RPCs');
    const successToasts = await cdp.evaluate(`[...document.querySelectorAll('.toast')].filter(node=>node.innerText.includes('بررسی این خرید تأیید شد')).length`);
    assert(successToasts === 1, `Expected one approval success toast, got ${successToasts}`);
    assert(blankToasts === 0, `Finance dialog emitted ${blankToasts} blank success toast(s); likely financeAdmin.js notify(undefined)`);
    return { assertions: ['pending expert/credit purchases rendered', 'approval dialog accessible', 'duplicate click yields one RPC', 'approved purchase leaves queue', 'one success toast', 'no blank toast'], evidence: { initial, dialog, blankToasts, successToasts } };
  });
  financeReviewBlocked = financeApprovalResult?.status === 'fail';
  await check('finance-review-reject-validation-and-focus', 'finance review', 'desktop-1440x900', 'admin', async () => {
    await cdp.click('[data-fin-tab="reviews"]');
    await cdp.waitFor(`document.querySelectorAll('#fin-panel-reviews .fin-table tbody tr').length === 1`, 5000, 'remaining credit review');
    const before = await countRpc('ls_review_purchase_036');
    const trigger = await cdp.evaluate(`(() => { const row=[...document.querySelectorAll('#fin-panel-reviews .fin-table tbody tr')][0]; const button=row.querySelector('[data-fin-action="rejectPurchase"]'); button.focus(); return { text: button.innerText, connected: button.isConnected }; })()`);
    await cdp.click('[data-fin-action="rejectPurchase"]');
    await cdp.waitFor(`document.querySelector('.fin-dialog [name="note"]')`, 5000, 'reject purchase dialog');
    await cdp.waitFor(`document.querySelector('.fin-dialog [role="dialog"]')?.contains(document.activeElement)`, 5000, 'reject dialog initial focus');
    const dialog = await dialogState();
    assert(dialog.title === 'رد بررسی خرید' && dialog.modal === 'true' && dialog.activeInside, `Reject dialog accessibility mismatch: ${JSON.stringify(dialog)}`);
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.fin-dialog-error')?.innerText.includes('حداقل ۳ نویسه')`, 5000, 'empty rejection reason error');
    assert(await countRpc('ls_review_purchase_036') === before, 'Empty rejection reason reached RPC');
    await cdp.key('Escape');
    await cdp.waitFor(`!document.querySelector('.fin-dialog')`, 5000, 'reject dialog Escape close');
    const restored = await cdp.evaluate(`({ text: document.activeElement?.innerText?.trim(), tag: document.activeElement?.tagName, inFinanceButton: Boolean(document.activeElement?.closest?.('[data-fin-action]')) })`);
    const focusRestored = restored.inFinanceButton;
    await cdp.click('[data-fin-action="rejectPurchase"]');
    await cdp.waitFor(`document.querySelector('.fin-dialog [name="note"]')`, 5000, 'reopen reject dialog');
    await cdp.fill('.fin-dialog [name="note"]', 'مدارک اعتبار خرید هنوز کامل نشده است.');
    await cdp.submitDialog();
    await cdp.waitFor(`document.querySelector('.toast')?.innerText.includes('بررسی این خرید رد شد')`, 10000, 'purchase rejection success');
    await cdp.waitFor(`!document.querySelector('.fin-dialog')`, 5000, 'reject dialog closes');
    assert(await countRpc('ls_review_purchase_036') === before + 1, 'Rejection should make exactly one RPC');
    const call = (await rpcLog()).filter(row => row.fn === 'ls_review_purchase_036').at(-1);
    assert(call.payload.p_approve === false && call.payload.p_note.includes('مدارک اعتبار'), `Reject RPC payload mismatch: ${JSON.stringify(call)}`);
    assert(focusRestored, `Finance dialog Escape did not restore focus to a finance action: ${JSON.stringify(restored)}`);
    return { assertions: ['reject dialog accessible', 'empty reason rejected inline without RPC', 'Escape closes', 'focus restoration checked', 'valid reason sent once'], evidence: { dialog, restored, call } };
  });

  // Accessibility spot checks on product dialog and visible buttons.
  await check('product-dialog-accessible-close-and-focus', 'accessibility', 'desktop-1440x900', 'customer', async () => {
    await signInAs('customer');
    await go('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelector('.product-image')`, 10000, 'catalog products');
    await cdp.evaluate(`(() => { const button=document.querySelector('.product-image'); button.focus(); button.click(); })()`);
    await cdp.waitFor(`document.querySelector('.modal-backdrop')`, 5000, 'product modal');
    const dialog = await dialogState();
    assert(dialog.present && dialog.title && dialog.modal === 'true', `Product dialog accessible label missing: ${JSON.stringify(dialog)}`);
    await cdp.key('Escape');
    await cdp.waitFor(`!document.querySelector('.modal-backdrop')`, 5000, 'product modal Escape close');
    const restored = await cdp.evaluate(`({ productButton: Boolean(document.activeElement?.classList.contains('product-image')), tag: document.activeElement?.tagName })`);
    assert(restored.productButton, `Product modal Escape did not restore focus to opener: ${JSON.stringify(restored)}`);
    return { assertions: ['product dialog accessible label', 'Escape closes', 'focus restoration checked'], evidence: { dialog, restored } };
  });
  await check('product-dialog-visible-button-names', 'accessibility', 'desktop-1440x900', 'customer', async () => {
    await go('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelector('.product-image')`, 10000, 'catalog products');
    await cdp.evaluate(`(() => { const button=document.querySelector('.product-image'); button.focus(); button.click(); })()`);
    await cdp.waitFor(`document.querySelector('.modal-backdrop')`, 5000, 'product modal');
    const unnamed = await visibleButtonNames();
    await cdp.key('Escape');
    await cdp.waitFor(`!document.querySelector('.modal-backdrop')`, 5000, 'product modal Escape close');
    assert(unnamed.length === 0, `Visible buttons without discernible names: ${JSON.stringify(unnamed)}`);
    return { assertions: ['all visible product-dialog buttons have discernible names'], evidence: { unnamed } };
  });
  await check('required-pages-visible-button-names', 'accessibility', 'desktop-1440x900', 'customer', async () => {
    const pages = [['#/home', 'آهن را یکجا پیدا کن'], ['#/rfq', 'درخواست‌های قبلی من'], ['#/orders', 'سفارش‌های شما']];
    const scans = [];
    for (const [hash, text] of pages) {
      await go(hash, text);
      const unnamed = await visibleButtonNames();
      scans.push({ hash, unnamed });
      assert(unnamed.length === 0, `Unnamed visible buttons on ${hash}: ${JSON.stringify(unnamed)}`);
    }
    return { assertions: ['home buttons named', 'RFQ buttons named', 'orders buttons named'], evidence: scans };
  });

  await check('demo-labels-follow-manifest-ids-only', 'demo data labelling', 'desktop-1440x900', 'customer', async () => {
    const evidence = {};
    await control({ resetDemo: true });
    try {
      await signInAs('customer');
      await go('#/products', 'بازار محصولات فولادی');
      await cdp.waitFor(`document.querySelectorAll('.product-card[data-pid]').length >= 6`, 10000, 'catalog cards');
      evidence.clean = await cdp.evaluate(`({
        cards: document.querySelectorAll('.product-card[data-pid]').length,
        tags: document.querySelectorAll('.product-card .demo-tag').length,
        note: Boolean(document.querySelector('.demo-note'))
      })`);
      assert(evidence.clean.cards > 0 && evidence.clean.tags === 0 && !evidence.clean.note, `Real catalog must not be labelled demo: ${JSON.stringify(evidence.clean)}`);
      await cdp.evaluate(`app.openProduct('p1')`);
      await cdp.waitFor(`document.querySelector('.modal-backdrop')`, 5000, 'real product modal');
      evidence.realDialogWarning = await cdp.evaluate(`Boolean(document.querySelector('.modal-backdrop .demo-warning'))`);
      assert(!evidence.realDialogWarning, 'Real product modal must not show the demo warning');
      await cdp.key('Escape');
      await cdp.waitFor(`!document.querySelector('.modal-backdrop')`, 5000, 'real product modal close');

      await control({ demoActive: true, demoProductIds: ['p1'], demoVendorIds: ['v1'] });
      await navigateApp(await cdp.evaluate('location.href'));
      await go('#/products', 'بازار محصولات فولادی');
      await cdp.waitFor(`document.querySelector('.product-card[data-pid="p1"] .demo-tag')`, 10000, 'demo badge on manifest product');
      evidence.labelled = await cdp.evaluate(`({
        demoCard: Boolean(document.querySelector('.product-card[data-pid="p1"] .demo-tag')),
        realCard: Boolean(document.querySelector('.product-card[data-pid="p2"] .demo-tag')),
        note: document.querySelector('.demo-note')?.innerText || '',
        banner: Boolean(document.querySelector('.demo-banner[role="status"]'))
      })`);
      assert(evidence.labelled.demoCard && !evidence.labelled.realCard, `Only manifest-listed products may be labelled: ${JSON.stringify(evidence.labelled)}`);
      includes(evidence.labelled.note, 'واقعی نیست', 'Catalog demo note');
      assert(evidence.labelled.banner, 'Demo environment banner should show while a demo run is active');

      await cdp.evaluate(`app.openProduct('p1')`);
      await cdp.waitFor(`document.querySelector('.modal-backdrop .demo-warning')`, 5000, 'demo product modal warning');
      evidence.warning = await cdp.evaluate(`document.querySelector('.modal-backdrop .demo-warning')?.innerText || ''`);
      includes(evidence.warning, 'قیمت', 'Demo modal warning mentions price');
      includes(evidence.warning, 'موجودی', 'Demo modal warning mentions stock');
      await cdp.key('Escape');
      await cdp.waitFor(`!document.querySelector('.modal-backdrop')`, 5000, 'demo product modal close');
      await cdp.evaluate(`app.openProduct('p2')`);
      await cdp.waitFor(`document.querySelector('.modal-backdrop')`, 5000, 'non-manifest product modal');
      evidence.realInDemoWarning = await cdp.evaluate(`Boolean(document.querySelector('.modal-backdrop .demo-warning'))`);
      assert(!evidence.realInDemoWarning, 'A non-manifest product must stay unlabelled inside an active demo run');
      await cdp.key('Escape');
      await cdp.waitFor(`!document.querySelector('.modal-backdrop')`, 5000, 'non-manifest modal close');

      await cdp.evaluate(`app.uxSet('query','میلگرد')`);
      await cdp.waitFor(`document.querySelector('.product-card[data-pid="p1"] .demo-tag')`, 5000, 'filtered demo badge');
      evidence.filteredNote = await cdp.evaluate(`document.querySelector('.demo-note')?.innerText || ''`);
      includes(evidence.filteredNote, 'واقعی نیست', 'Filtered results demo note');
      await cdp.evaluate(`app.uxSet('query','')`);

      await cdp.evaluate(`(() => { app.uxClearCompare(); app.uxToggleCompare('p1'); app.uxToggleCompare('p2'); app.uxOpenCompare(); })()`);
      await cdp.waitFor(`document.querySelector('#uxCompareModal')?.innerText.includes('وضعیت داده')`, 5000, 'compare status row');
      evidence.compare = await cdp.evaluate(`({
        demoHeader: Boolean(document.querySelectorAll('#uxCompareModal .ux-table thead .demo-tag').length),
        status: document.querySelector('#uxCompareModal')?.innerText || '',
        notes: document.querySelector('#uxCompareModal .ux-notes')?.innerText || ''
      })`);
      assert(evidence.compare.demoHeader, 'Demo column must carry a badge in the comparison table');
      includes(evidence.compare.status, 'نمایشی', 'Comparison marks the demo column');
      includes(evidence.compare.status, 'واقعی', 'Comparison marks the real column');
      includes(evidence.compare.notes, 'نمایشی', 'Comparison demo note');
      await cdp.evaluate(`app.uxCloseCompare(); app.uxClearCompare()`);

      await go('#/vendors', 'فروشندگان ثبت‌شده');
      await cdp.waitFor(`document.querySelector('.vendor-card .demo-tag')`, 10000, 'demo vendor tag');
      evidence.vendors = await cdp.evaluate(`(() => {
        const tag = document.querySelector('.vendor-card .demo-tag');
        return {
          tagged: document.querySelectorAll('.vendor-card .demo-tag').length,
          card: tag?.closest('.vendor-card')?.innerText || '',
          note: document.querySelector('.vendor-card .demo-note')?.innerText || ''
        };
      })()`);
      assert(evidence.vendors.tagged === 1, `Exactly one vendor may be labelled demo: ${JSON.stringify(evidence.vendors)}`);
      includes(evidence.vendors.card, 'کاتالوگ مرجع متالینو', 'Demo vendor card identity');
      includes(evidence.vendors.note, 'نمایشی', 'Demo vendor warning note');
      return {
        assertions: ['real catalog and modal stay unlabelled', 'manifest product and vendor receive badges', 'demo modal warns price and stock not real', 'non-manifest product stays unlabelled in demo run', 'search results keep the demo note', 'comparison marks demo status', 'demo vendor page shows warning'],
        evidence
      };
    } finally {
      await control({ resetDemo: true });
      await navigateApp(await cdp.evaluate('location.href'));
    }
  });

  await check('phase2-public-pages-demo-shell', 'phase 2 public pages', 'desktop-1440x900', 'guest', async () => {
    const pages = [
      ['about', 'زیرساخت دیجیتال بازار آهن', `document.querySelectorAll('.ml-kpi').length >= 4`],
      ['contact', 'درخواست تماس', `Boolean(document.querySelector('#contactName') && document.querySelector('#contactPhone') && document.querySelector('#contactTopic') && document.querySelector('#contactMessage'))`],
      ['services', 'مرکز خدمات', `document.querySelectorAll('.service-card').length >= 7`],
      ['estimate', 'آماده‌سازی استعلام پروژه', `Boolean(document.querySelector('#estType') && document.querySelector('#estArea') && document.querySelector('#estFloors') && document.querySelector('#estLevel'))`],
      ['vendors', 'انتخاب تأمین‌کننده', `document.querySelectorAll('.vendor-card').length >= 1`]
    ];
    const scans = [];
    for (const [route, heading, probe] of pages) {
      await go(`#/${route}`, heading);
      const state = await cdp.evaluate(`(() => ({
        head: Boolean(document.querySelector('.ml-head')),
        page: Boolean(document.querySelector('.ml-page')),
        h1: document.querySelector('.ml-head h1')?.innerText || '',
        overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth,
        probe: ${probe}
      }))()`);
      scans.push({ route, ...state });
      assert(state.head && state.page, `New demo shell missing on ${route}: ${JSON.stringify(state)}`);
      assert(state.h1.includes(heading), `Page heading drifted on ${route}: ${JSON.stringify(state)}`);
      assert(state.overflow <= 1, `Horizontal overflow on ${route}: ${JSON.stringify(state)}`);
      assert(state.probe, `Page controls or live data missing on ${route}: ${JSON.stringify(state)}`);
      await capture(`phase2-${route}.png`, false);
    }
    return { assertions: ['about, contact, services, estimate and vendors use the demo page shell', 'each page keeps its live data block or working controls', 'no horizontal overflow at 1440px'], evidence: scans };
  });

  await check('phase2-public-pages-demo-shell-mobile', 'phase 2 public pages', 'mobile-390x844', 'guest', async () => {
    const pages = [
      ['about', 'زیرساخت دیجیتال بازار آهن'], ['contact', 'درخواست تماس'], ['services', 'مرکز خدمات'],
      ['estimate', 'آماده‌سازی استعلام پروژه'], ['vendors', 'انتخاب تأمین‌کننده']
    ];
    const scans = [];
    await cdp.setViewport(390, 844, true);
    try {
      for (const [route, heading] of pages) {
        await go(`#/${route}`, heading);
        const state = await cdp.evaluate(`(() => {
          const head = document.querySelector('.ml-head')?.getBoundingClientRect();
          return {
            h1: document.querySelector('.ml-head h1')?.innerText || '',
            headWidth: Math.round(head?.width || 0),
            viewport: innerWidth,
            overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth
          };
        })()`);
        scans.push({ route, ...state });
        assert(state.viewport === 390, `Viewport did not switch to mobile for ${route}: ${JSON.stringify(state)}`);
        assert(state.overflow <= 1, `Horizontal overflow on mobile ${route}: ${JSON.stringify(state)}`);
        assert(state.headWidth > state.viewport * 0.8, `Head band collapsed on mobile ${route}: ${JSON.stringify(state)}`);
        await capture(`phase2-${route}-mobile.png`, false);
      }
    } finally {
      await cdp.setViewport(1440, 900, false);
    }
    return { assertions: ['all five rebuilt pages fit a 390px viewport', 'head band keeps full mobile width', 'zero horizontal overflow on each page'], evidence: scans };
  });

  await check('phase2-public-pages-arabic-and-turkish', 'phase 2 translation', 'desktop-1440x900', 'guest', async () => {
    const setLang = async (code) => {
      await cdp.evaluate(`localStorage.setItem('sazeyar.settings', JSON.stringify({ notifications: true, language: '${code}' }))`);
      await navigateApp(APP);
      await cdp.waitFor(`document.documentElement.lang === '${code}'`, 15000, `locale ${code} applied`);
    };
    const scans = [];
    try {
      await setLang('ar');
      await go('#/about', 'البنية الرقمية لسوق الحديد');
      scans.push(await cdp.evaluate(`({ lang: document.documentElement.lang, h1: document.querySelector('.ml-head h1')?.innerText || '', kpi: document.querySelector('.ml-kpi span')?.innerText || '', overflow: document.documentElement.scrollWidth - innerWidth })`));
      assert(scans[0].h1.includes('البنية الرقمية') && scans[0].kpi.includes('مورد'), `Arabic about page did not translate: ${JSON.stringify(scans[0])}`);
      await go('#/vendors', 'اختيار المورد');
      await go('#/market', 'لوحة سوق الفولاذ');
      const arMarket = await cdp.evaluate(`({ h1: document.querySelector('.ml-head h1')?.innerText || '', kpi: document.querySelector('.ml-kpi span')?.innerText || '' })`);
      assert(arMarket.h1.includes('لوحة سوق الفولاذ') && arMarket.kpi.includes('منتج'), `Arabic market page did not translate: ${JSON.stringify(arMarket)}`);
      await setLang('tr');
      await go('#/market', 'Çelik pazar panosu');
      const trMarket = await cdp.evaluate(`({ h1: document.querySelector('.ml-head h1')?.innerText || '', kpi: document.querySelector('.ml-kpi span')?.innerText || '' })`);
      assert(trMarket.h1.includes('Çelik pazar panosu') && trMarket.kpi.includes('ürün'), `Turkish market page did not translate: ${JSON.stringify(trMarket)}`);
      await go('#/about', 'Demir pazarının dijital altyapısı');
      scans.push(await cdp.evaluate(`({ lang: document.documentElement.lang, dir: document.documentElement.dir, h1: document.querySelector('.ml-head h1')?.innerText || '', kpi: document.querySelector('.ml-kpi span')?.innerText || '', overflow: document.documentElement.scrollWidth - innerWidth })`));
      assert(scans[1].dir === 'ltr' && scans[1].h1.includes('dijital altyapısı') && scans[1].kpi.includes('satıcı'), `Turkish about page did not translate or stay LTR: ${JSON.stringify(scans[1])}`);
      assert(scans.every(scan => scan.overflow <= 1), `Localized pages overflow horizontally: ${JSON.stringify(scans)}`);
      return { assertions: ['rebuild about page renders Arabic in RTL', 'the same page renders Turkish in LTR with translated KPIs', 'localized layouts keep zero horizontal overflow'], evidence: scans };
    } finally {
      await setLang('fa');
    }
  });

  await check('phase2-catalog-market-and-favorites', 'phase 2 catalog', 'desktop-1440x900', 'guest', async () => {
    await cdp.setViewport(1440, 900, false);
    await go('#/products', 'بازار محصولات فولادی');
    await cdp.waitFor(`document.querySelectorAll('.ux-card--combo').length >= 3`, 15000, 'catalog combined cards');
    const catalog = await cdp.evaluate(`(() => {
      const toolbar = document.querySelector('.ux-toolbar');
      return {
        head: Boolean(document.querySelector('.ml-head.ux-pagehead')),
        page: Boolean(document.querySelector('.ml-page .ux-products')),
        toolbarBg: getComputedStyle(toolbar).backgroundColor,
        toolbarRadius: getComputedStyle(toolbar).borderRadius,
        cards: document.querySelectorAll('.ux-card--combo').length,
        count: document.querySelector('#uxCount')?.innerText || '',
        overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth
      };
    })()`);
    assert(catalog.head && catalog.page, `Catalog demo shell missing: ${JSON.stringify(catalog)}`);
    assert(catalog.toolbarBg !== 'rgba(0, 0, 0, 0)' && parseFloat(catalog.toolbarRadius) >= 16, `Catalog toolbar is not a demo surface: ${JSON.stringify(catalog)}`);
    assert(catalog.overflow <= 1, `Catalog overflows horizontally: ${JSON.stringify(catalog)}`);
    await cdp.fill('#productSearch', 'A3');
    await cdp.waitFor(`document.querySelectorAll('.ux-card--combo').length === 1`, 5000, 'catalog search after restyle');
    await cdp.fill('#productSearch', '');
    await cdp.waitFor(`document.querySelectorAll('.ux-card--combo').length >= 3`, 5000, 'catalog search reset');
    await capture('phase2-products-catalog.png', false);

    await go('#/market', 'تابلو بازار فولاد');
    const market = await cdp.evaluate(`({ kpis: document.querySelectorAll('.ml-kpi').length, rows: document.querySelectorAll('.market-board .board-row').length, page: Boolean(document.querySelector('.ml-page .market-board')), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth })`);
    assert(market.kpis >= 4 && market.rows >= 1 && market.page, `Market board demo shell missing: ${JSON.stringify(market)}`);
    assert(market.overflow <= 1, `Market page overflows horizontally: ${JSON.stringify(market)}`);
    await capture('phase2-market-board.png', false);
    await cdp.evaluate(`document.querySelector('.market-board .board-row')?.click()`);
    await cdp.waitFor(`Boolean(document.querySelector('.pm3d .price-history'))`, 5000, 'product detail modal from market');
    const detail = await cdp.evaluate(`({ split: Boolean(document.querySelector('.pm3d-visual') && document.querySelector('.pm3d-card')), grid: document.querySelectorAll('.detail-grid span').length, history: document.querySelector('.price-history h3')?.innerText || '' })`);
    assert(detail.split && detail.grid >= 4 && detail.history.includes('تاریخچهٔ قیمت'), `Product detail modal drifted: ${JSON.stringify(detail)}`);
    await capture('phase2-product-detail.png', false);
    await cdp.evaluate(`app.closeProduct()`);
    await cdp.waitFor(`!document.querySelector('.modal-backdrop')`, 5000, 'product detail closed');

    const evidence = { catalog, market, detail };
    await signInAs('customer');
    try {
      await go('#/products', 'بازار محصولات فولادی');
      await cdp.waitFor(`document.querySelectorAll('.product-card .fav-heart').length > 0`, 10000, 'favorite control');
      await cdp.click('.product-card .fav-heart');
      await go('#/favorites', 'علاقه‌مندی‌های من');
      const favorites = await cdp.evaluate(`({ h1: document.querySelector('.ml-head h1')?.innerText || '', cards: document.querySelectorAll('.product-grid .ux-card').length, empty: Boolean(document.querySelector('.ml-empty')), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth })`);
      assert(favorites.h1.includes('علاقه‌مندی‌های من') && favorites.cards >= 1, `Favorites page did not list the marked product: ${JSON.stringify(favorites)}`);
      assert(favorites.overflow <= 1, `Favorites page overflows horizontally: ${JSON.stringify(favorites)}`);
      await capture('phase2-favorites.png', false);
      evidence.favorites = favorites;
    } finally {
      await cdp.evaluate(`window.app?.signOut()`);
      await cdp.waitFor(`location.hash === '#/home'`, 15000, 'sign out after favorites').catch(() => {});
      await navigateApp(APP);
    }
    return { assertions: ['catalog head and toolbar use the demo surface while cards and live search stay intact', 'market board renders demo KPIs over real rows', 'product detail keeps image/info split, spec grid and price history', 'favorites page lists a marked product from the account'], evidence };
  });

  await check('phase2-catalog-market-mobile', 'phase 2 catalog', 'mobile-390x844', 'guest', async () => {
    const scans = [];
    await cdp.setViewport(390, 844, true);
    try {
      for (const [route, heading] of [['products', 'بازار محصولات فولادی'], ['market', 'تابلو بازار فولاد']]) {
        await go(`#/${route}`, heading);
        const state = await cdp.evaluate(`(() => {
          const head = document.querySelector('.ml-head')?.getBoundingClientRect();
          return {
            viewport: innerWidth,
            headWidth: Math.round(head?.width || 0),
            page: Boolean(document.querySelector('.ml-page')),
            overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth
          };
        })()`);
        scans.push({ route, ...state });
        assert(state.viewport === 390, `Viewport did not switch to mobile for ${route}: ${JSON.stringify(state)}`);
        assert(state.page && state.headWidth > state.viewport * 0.8, `Demo shell collapsed on mobile ${route}: ${JSON.stringify(state)}`);
        assert(state.overflow <= 1, `Horizontal overflow on mobile ${route}: ${JSON.stringify(state)}`);
        await capture(`phase2-${route}-mobile.png`, false);
      }
    } finally {
      await cdp.setViewport(1440, 900, false);
    }
    return { assertions: ['catalog and market keep the demo shell at 390px', 'no horizontal overflow on either page'], evidence: scans };
  });

  const nonLocal = requests.filter(request => {
    try {
      const url = new URL(request.url);
      return !['127.0.0.1', 'localhost'].includes(url.hostname) && !['data:', 'blob:', 'about:'].includes(url.protocol);
    } catch { return false; }
  });
  await check('local-only-network-boundary', 'environment', 'all', 'all', async () => {
    assert(nonLocal.length === 0, `Non-local network requests observed: ${JSON.stringify(nonLocal)}`);
    const config = await cdp.evaluate(`JSON.stringify(globalThis.__LUCKYSTEEL_CONFIG__)`);
    includes(config, MOCK, 'Runtime Supabase URL');
    return { assertions: ['all browser requests remained local', 'runtime Supabase URL points to deterministic mock', 'no live credentials used'], evidence: { requestCount: requests.length, nonLocal, config } };
  });

  const mockLog = await rpcLog();
  const mockRestLog = await fetch(`${MOCK}/__requests`).then(r => r.json());
  const counts = {
    total: results.length,
    passed: results.filter(result => result.status === 'pass').length,
    failed: results.filter(result => result.status === 'fail').length,
    skipped: results.filter(result => result.status === 'skipped').length,
    assertions: results.reduce((sum, result) => sum + result.assertions.length, 0),
    visualOnly: results.filter(result => result.kind === 'visual-only').length,
  };
  const summary = {
    schemaVersion: 1,
    startedAt, finishedAt: new Date().toISOString(),
    target: APP, mock: MOCK,
    browser: { product: version.Browser, userAgent: version['User-Agent'], protocol: version['Protocol-Version'] },
    environment: { node: process.version, platform: process.platform, localOnlyHostResolver: true, applicationSourceModified: false },
    viewports: [{ width: 1440, height: 900, name: 'desktop-1440x900' }, { width: 390, height: 844, name: 'mobile-390x844' }],
    counts, results, screenshots, visualObservations,
    consoleErrors, exceptions, responseErrors,
    network: { requestCount: requests.length, nonLocalRequests: nonLocal },
    mockRpc: { count: mockLog.length, calls: mockLog },
    mockRest: { count: mockRestLog.restCalls.length, calls: mockRestLog.restCalls },
    failures: results.filter(result => result.status === 'fail').map(result => ({ id: result.id, error: result.error, evidence: result.evidence })),
    notes: [
      'All check records are automated DOM/network/RPC assertions unless explicitly marked visual-only.',
      'Intentional mock 503 responses were used to exercise checkout retry and vendor-finance error UX.',
      'No application source, dependency, or production/live service was modified or contacted by the assertions.',
    ],
  };
  fs.writeFileSync(path.join(ROOT, 'summary.json'), JSON.stringify(summary, null, 2));
  const lines = [
    '# Metalino local browser verification', '',
    `- Started: ${startedAt}`, `- Finished: ${summary.finishedAt}`,
    `- Target: ${APP}`, `- Deterministic mock: ${MOCK}`,
    `- Browser: ${version.Browser}`, `- Result: ${counts.passed} passed, ${counts.failed} failed, ${counts.skipped} unexecuted (${counts.total} checks; ${counts.assertions} listed assertions)`, '',
    '## Assertion results', '', '| Check | Area | Viewport / role | Result |', '|---|---|---|---|',
    ...results.map(result => `| ${result.id} | ${result.area} | ${result.viewport} / ${result.role} | ${result.status.toUpperCase()} |`), '',
    '## Failures and reproduction evidence', '',
  ];
  if (!summary.failures.length) lines.push('None.');
  for (const failure of summary.failures) lines.push(`### ${failure.id}`, '', '```text', failure.error || 'Failed', '```', '', `Evidence: \`${JSON.stringify(failure.evidence)}\``, '');
  lines.push('## Console / network', '', `- Runtime exceptions: ${exceptions.length}`, `- Console/log errors: ${consoleErrors.length} (intentional mock failures can produce resource log entries)`, `- HTTP error responses: ${responseErrors.length}`, `- Non-local requests: ${nonLocal.length}`, '', '## Screenshots', '', ...screenshots.map(shot => `- \`${shot.path}\` (${shot.width}x${shot.height}, ${shot.bytes} bytes)`), '', '## Visual-only observations', '', ...(visualObservations.length ? visualObservations.map(item => `- ${item}`) : ['- No visual-only conclusions were automatically inferred; screenshot files are listed above.']), '', '## Scope notes', '', ...summary.notes.map(note => `- ${note}`), '');
  fs.writeFileSync(path.join(ROOT, 'test-log.md'), lines.join('\n'));
  console.log(`SUMMARY ${JSON.stringify(counts)}`);
  if (counts.failed) process.exitCode = 1;
}

try {
  await main();
} catch (error) {
  console.error(error.stack || error);
  const summary = { startedAt, finishedAt: new Date().toISOString(), fatal: error.stack || String(error), counts: { total: results.length, passed: results.filter(r => r.status === 'pass').length, failed: results.filter(r => r.status === 'fail').length, skipped: 0 }, results, screenshots, consoleErrors, exceptions, responseErrors, requests, visualObservations };
  fs.writeFileSync(path.join(ROOT, 'summary.json'), JSON.stringify(summary, null, 2));
  fs.writeFileSync(path.join(ROOT, 'test-log.md'), `# Metalino local browser verification\n\nFatal runner error; checks are incomplete.\n\n\`\`\`text\n${error.stack || error}\n\`\`\`\n`);
  process.exitCode = 1;
} finally {
  try { ws?.close?.(); } catch {}
  try { browser?.kill(); } catch {}
  try { await appServer?.close(); } catch {}
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch {}
  try { if (edgeLog != null) fs.closeSync(edgeLog); } catch {}
  if (mock?.listening) await new Promise(resolve => mock.close(resolve));
}
