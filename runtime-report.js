// Keep uncaught game errors visible even when initialization or the frame loop stops.
(() => {
  'use strict';
  let panel, summary, detail;
  function report(value, file, line) {
    const message = String(value?.message || value || 'Unexpected runtime error').slice(0, 650);
    if (!panel) {
      panel = document.createElement('aside');
      panel.id = 'runtimeReport';
      panel.setAttribute('role', 'alert');
      panel.style.cssText = 'position:fixed;z-index:10000;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));max-width:560px;padding:12px;background:#291916;color:#fff5e4;border:1px solid #b66f52;border-radius:6px;font:15px/1.35 system-ui;overflow-wrap:anywhere';
      summary = document.createElement('strong');
      summary.textContent = 'Game error';
      detail = document.createElement('p');
      detail.style.cssText = 'margin:4px 0 8px;white-space:pre-wrap';
      const close = document.createElement('button');
      close.type = 'button';
      close.textContent = 'Dismiss';
      close.addEventListener('click', () => { panel.hidden = true; });
      panel.append(summary, detail, close);
      document.body.append(panel);
    }
    let location = '';
    try {
      if (file) {
        const url = new URL(file, window.location.href);
        if (url.origin === window.location.origin) location = url.pathname.split('/').pop();
      }
    } catch {}
    detail.textContent = message + (location ? '\n' + location + (line ? ' · line ' + line : '') : '');
    panel.hidden = false;
  }
  window.addEventListener('error', event => {
    if (event.message || event.error) report(event.error || event.message, event.filename, event.lineno);
    else if (event.target?.tagName === 'SCRIPT') report('A game script failed to load.', event.target.src);
  }, true);
  window.addEventListener('unhandledrejection', event => report(event.reason));
})();
