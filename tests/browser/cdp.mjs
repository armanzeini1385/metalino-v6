export class CDP {
  constructor(ws, sessionId) {
    this.ws = ws;
    this.sessionId = sessionId;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message}`));
        else pending.resolve(message.result || {});
        return;
      }
      if (!message.sessionId || message.sessionId !== sessionId) return;
      const key = message.method;
      const callbacks = this.listeners.get(key) || [];
      for (const callback of callbacks) callback(message.params || {});
    });
  }

  send(method, params = {}, timeout = 30000) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (this.sessionId) payload.sessionId = this.sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} timed out`));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer, method });
      this.ws.send(JSON.stringify(payload));
    });
  }

  on(method, callback) {
    const callbacks = this.listeners.get(method) || [];
    callbacks.push(callback);
    this.listeners.set(method, callbacks);
    return () => this.listeners.set(method, callbacks.filter(item => item !== callback));
  }

  async evaluate(expression, userGesture = true) {
    const response = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture,
      allowUnsafeEvalBlockedByCSP: true,
    });
    if (response.exceptionDetails) {
      const description = response.exceptionDetails.exception?.description || response.exceptionDetails.text;
      throw new Error(`Runtime evaluation failed: ${description}`);
    }
    return response.result?.value;
  }

  async waitFor(expression, timeout = 15000, label = expression) {
    const wrapped = `new Promise((resolve, reject) => {
      const started = Date.now();
      const tick = () => {
        let value = false;
        try { value = Boolean(${expression}); } catch {}
        if (value) return resolve(true);
        if (Date.now() - started > ${timeout}) return reject(new Error('Timed out waiting for ${label.replace(/'/g, "\\'")}'));
        setTimeout(tick, 50);
      };
      tick();
    })`;
    return this.evaluate(wrapped, false);
  }

  async navigate(url) {
    await this.send('Page.navigate', { url });
    await this.waitFor(`document.readyState === 'complete' && document.querySelector('#app') && !document.body.innerText.includes('در حال بررسی نشست کاربر') && document.querySelector('h1,h2')`, 20000, `navigation to ${url}`);
    await this.evaluate(`document.fonts ? document.fonts.ready : Promise.resolve()`);
  }

  async setViewport(width, height, mobile = false) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile, screenWidth: width, screenHeight: height });
  }

  async click(selector) {
    const clicked = await this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return false;
      element.scrollIntoView({ block: 'center', inline: 'center' });
      element.click();
      return true;
    })()`);
    if (!clicked) throw new Error(`Click target not found: ${selector}`);
  }

  async clickMatching(selector, text) {
    const clicked = await this.evaluate(`(() => {
      const elements = [...document.querySelectorAll(${JSON.stringify(selector)})];
      const element = elements.find(node => node.innerText.trim().includes(${JSON.stringify(text)}) || node.getAttribute('aria-label')?.includes(${JSON.stringify(text)}));
      if (!element) return false;
      element.scrollIntoView({ block: 'center', inline: 'center' });
      element.click();
      return true;
    })()`);
    if (!clicked) throw new Error(`Click target not found: ${selector} containing ${text}`);
  }

  async fill(selector, value) {
    const filled = await this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return false;
      const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, 'value').set;
      setter.call(element, ${JSON.stringify(String(value))});
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return element.value;
    })()`);
    if (filled === false) throw new Error(`Fill target not found: ${selector}`);
    return filled;
  }

  async select(selector, value) { return this.fill(selector, value); }

  async key(key, code = key, windowsVirtualKeyCode = key === 'Escape' ? 27 : key === 'Tab' ? 9 : 13) {
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, nativeVirtualKeyCode: windowsVirtualKeyCode, ...(key === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {}) });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode, nativeVirtualKeyCode: windowsVirtualKeyCode });
  }

  async submitDialog() {
    await this.evaluate(`(() => {
      const dialog = [...document.querySelectorAll('.sy-dialog-backdrop')].at(-1);
      const form = dialog?.querySelector('form');
      if (!form) throw new Error('No dialog form');
      if (typeof form.requestSubmit === 'function') form.requestSubmit();
      else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      return true;
    })()`);
  }

  async screenshotElement(path, fs, selector, padding = 10) {
    const rect = await this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return null;
      element.scrollIntoView({ block: 'center', inline: 'nearest' });
      const r = element.getBoundingClientRect();
      return { x: r.left + window.scrollX, y: r.top + window.scrollY, width: r.width, height: r.height };
    })()`);
    if (!rect) throw new Error(`Screenshot target not found: ${selector}`);
    await this.evaluate(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))`);
    const metrics = await this.send('Page.getLayoutMetrics');
    const x = Math.max(0, Math.floor(rect.x - padding));
    const y = Math.max(0, Math.floor(rect.y - padding));
    const width = Math.min(Math.max(1, Math.ceil(rect.width + padding * 2)), Math.ceil(metrics.cssContentSize.width) - x);
    const height = Math.min(Math.max(1, Math.ceil(rect.height + padding * 2)), Math.ceil(metrics.cssContentSize.height) - y);
    const response = await this.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      captureBeyondViewport: true,
      clip: { x, y, width, height, scale: 1 },
    });
    await fs.promises.writeFile(path, Buffer.from(response.data, 'base64'));
    return { path, width, height, bytes: Buffer.byteLength(response.data, 'base64') };
  }

  async screenshot(path, fs, fullPage = true) {
    await this.evaluate(`(() => {
      document.querySelectorAll('img[loading="lazy"]').forEach(image => { image.loading = 'eager'; });
      window.scrollTo(0, 0);
      return true;
    })()`);
    await this.evaluate(`Promise.all([...document.images].map(image => image.complete ? Promise.resolve() : new Promise(resolve => {
      const timer = setTimeout(resolve, 4000);
      image.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
      image.addEventListener('error', () => { clearTimeout(timer); resolve(); }, { once: true });
    })))`);
    await this.evaluate(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))`);
    const metrics = await this.send('Page.getLayoutMetrics');
    const width = fullPage ? Math.max(1, Math.ceil(metrics.cssContentSize.width)) : metrics.cssLayoutViewport.clientWidth;
    const height = fullPage ? Math.max(1, Math.ceil(metrics.cssContentSize.height)) : metrics.cssLayoutViewport.clientHeight;
    const response = await this.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      captureBeyondViewport: fullPage,
      ...(fullPage ? { clip: { x: 0, y: 0, width, height, scale: 1 } } : {}),
    });
    await fs.promises.writeFile(path, Buffer.from(response.data, 'base64'));
    return { path, width, height, bytes: Buffer.byteLength(response.data, 'base64') };
  }
}
