// Opt-in local keyboard, pointer and standard-pad recording for the street test build.
const GRInputTrace = (() => {
  'use strict';
  const version = 1, maxFrames = 36000, maxEvents = 50000;
  const codePattern = /^(?:Key[A-Z]|Digit[0-9]|Arrow(?:Up|Down|Left|Right)|Shift(?:Left|Right)|Control(?:Left|Right)|Space|Tab|Enter|Backspace|Escape|F[12])$/;
  const pointerTypes = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'];
  let mode = 'idle', trace = null, frame = 0, cursor = 0, replayPad = null, lastPad = '';
  let game, note;
  const replayKeys = new Map(), replayPointers = new Map(), heldPointers = new Map();
  const memory = () => trace && trace.events.length <= maxEvents && trace.frames.length < maxFrames;
  const show = message => { if (note) note.textContent = message; };
  function stop() {
    mode = 'idle';
    for (const [code,key] of replayKeys) document.body.dispatchEvent(new KeyboardEvent('keyup',{code,key,bubbles:true}));
    replayKeys.clear();
    for (const row of replayPointers.values()) inject([row[0], 'pointer', 'pointercancel', ...row.slice(3)]);
    replayPointers.clear();
    replayPad = null;
    heldPointers.clear();
    show(trace ? trace.frames.length + ' recorded frames.' : 'No recording.');
  }
  function remember(row) {
    if (mode !== 'record') return;
    if (!memory()) { stop(); return; }
    trace.events.push([frame, ...row]);
  }
  function safeTarget(target) {
    if (!target || target.closest?.('input, textarea, select, dialog, [contenteditable=true]')) return '';
    const owner = target.closest?.('[id]');
    if (!owner?.id || owner.id === 'sessionButton') return '';
    if (owner === target) return owner.id;
    const key = target.dataset?.k;
    return key ? owner.id + '/' + key : '';
  }
  function targetOf(name) {
    const [id, key] = name.split('/');
    const owner = document.getElementById(id);
    return owner && key ? [...owner.querySelectorAll('[data-k]')].find(el => el.dataset.k === key) : owner;
  }
  function capture(event) {
    if (mode !== 'record' || !game || !game.escape() || document.hidden ||
        document.querySelector('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.type === 'keydown' || event.type === 'keyup') {
      if (event.isTrusted !== false && !event.repeat && codePattern.test(event.code) &&
          !event.target.closest?.('input, textarea, select, [contenteditable=true]')) {
        remember(['key', event.type, event.code, event.key?.length === 1 ? event.key : event.code]);
      }
      return;
    }
    if (event.isTrusted === false) return;
    const attached = safeTarget(event.target);
    const owner = attached ? {name:attached,element:event.target} : heldPointers.get(event.pointerId);
    if (!owner) return;
    if (event.type === 'pointerdown') heldPointers.set(event.pointerId,owner);
    if (event.type === 'pointerup' || event.type === 'pointercancel') heldPointers.delete(event.pointerId);
    const target = owner.name, box = owner.element.getBoundingClientRect();
    remember(['pointer', event.type, target, event.pointerId, event.pointerType, event.button, event.buttons,
      (event.clientX - box.left) / Math.max(1, box.width), (event.clientY - box.top) / Math.max(1, box.height),
      event.movementX || 0, event.movementY || 0]);
  }
  for (const type of ['keydown', 'keyup', ...pointerTypes]) window.addEventListener(type, capture, true);
  function inputPads(original) {
    if (mode === 'play') {
      // The browser may poll the controller before or after the street's frame callback.
      // Supply this frame's last recorded sample even when the game has not ticked yet.
      for (let i=cursor; i<trace.events.length && trace.events[i][0]<=frame; i++) {
        if (trace.events[i][1] === 'pad') inject(trace.events[i]);
      }
      return replayPad === null ? [] : [replayPad];
    }
    return original;
  }
  function samplePad(p) {
    if (mode !== 'record') return;
    const shape = p ? [p.axes.slice(0, 4), p.buttons.slice(0, 17).map(b => [b.value, b.pressed])] : null;
    const encoded = JSON.stringify(shape);
    if (encoded !== lastPad) { lastPad = encoded; remember(['pad', shape]); }
  }
  function inject(row) {
    const [, kind, type, target] = row;
    if (kind === 'pad') {
      replayPad = type && { id: 'Replay controller', index: 0, connected: true, mapping: 'standard',
        axes: type[0], buttons: type[1].map(([value, pressed]) => ({value, pressed})) };
    } else if (kind === 'key') {
      if (type === 'keydown') replayKeys.set(target, row[4]); else replayKeys.delete(target);
      document.body.dispatchEvent(new KeyboardEvent(type, {code: target, key: row[4], bubbles: true, cancelable: true}));
    } else if (kind === 'pointer') {
      const el = targetOf(target);
      if (!el || typeof PointerEvent !== 'function') return;
      const r = el.getBoundingClientRect();
      if (type === 'pointerdown') replayPointers.set(row[4], row);
      if (type === 'pointerup' || type === 'pointercancel') replayPointers.delete(row[4]);
      const capture = ['setPointerCapture', 'releasePointerCapture'];
      const own = capture.map(name => Object.getOwnPropertyDescriptor(el, name));
      // Browsers refuse to capture a synthetic pointer. All its events already target this element.
      for (const name of capture) Object.defineProperty(el,name,{value:()=>{},configurable:true});
      try { el.dispatchEvent(new PointerEvent(type, {bubbles: true, cancelable: true, pointerId:row[4], pointerType:row[5],
        button:row[6], buttons:row[7], clientX:r.left + row[8]*r.width, clientY:r.top + row[9]*r.height,
        movementX:row[10], movementY:row[11]})); }
      finally { capture.forEach((name,i)=>{ if(own[i]) Object.defineProperty(el,name,own[i]); else delete el[name]; }); }
    }
  }
  function tick(dt) {
    if (mode === 'record') {
      if (!memory()) { stop(); return dt; }
      trace.frames.push(dt);
      frame++;
    } else if (mode === 'play') {
      if (frame >= trace.frames.length) { stop(); return dt; }
      while (cursor < trace.events.length && trace.events[cursor][0] <= frame) inject(trace.events[cursor++]);
      return trace.frames[frame++];
    }
    return dt;
  }
  function begin() {
    if (!game?.ready()) return false;
    stop();
    trace = { version, view:'street', checkpoint:game.snapshot(), frames:[], events:[] };
    frame = 0; lastPad = ''; mode = 'record'; show('Recording controls.'); return true;
  }
  function replay() {
    if (!trace?.frames.length || !game?.valid(trace.checkpoint)) return false;
    stop(); game.restore(trace.checkpoint); frame = cursor = 0; mode = 'play'; show('Replaying recorded controls.'); return true;
  }
  function valid(value) {
    if (value?.version !== version || value.view !== 'street' || !game.valid(value.checkpoint) ||
        !Array.isArray(value.frames) || !value.frames.length || value.frames.length > maxFrames ||
        !value.frames.every(dt => Number.isFinite(dt) && dt >= 0 && dt <= .15) ||
        !Array.isArray(value.events) || value.events.length > maxEvents) return false;
    let previous = -1;
    return value.events.every(row => {
      if (!Array.isArray(row) || !Number.isInteger(row[0]) || row[0] < previous || row[0] > value.frames.length) return false;
      previous = row[0];
      if (row[1] === 'key') return ['keydown','keyup'].includes(row[2]) && codePattern.test(row[3]) && typeof row[4] === 'string' && row[4].length <= 16;
      if (row[1] === 'pointer') return pointerTypes.includes(row[2]) && typeof row[3] === 'string' && /^[\w-]+(?:\/[\w-]+)?$/.test(row[3]) &&
        ['touch','mouse','pen'].includes(row[5]) && [4,6,7,8,9,10,11].every(i => Number.isFinite(row[i]));
      const pad = row[2];
      return row[1] === 'pad' && (pad === null || (Array.isArray(pad) && Array.isArray(pad[0]) && pad[0].length <= 4 &&
        pad[0].every(x => Number.isFinite(x) && Math.abs(x) <= 1) && Array.isArray(pad[1]) && pad[1].length <= 17 &&
        pad[1].every(b => Array.isArray(b) && Number.isFinite(b[0]) && b[0] >= 0 && b[0] <= 1 && typeof b[1] === 'boolean')));
    });
  }
  function install(api, dialog, close) {
    game = api;
    const host = dialog.querySelector('#menu-page-game');
    if (!host || dialog.querySelector('#inputTraceTools')) return;
    const box = document.createElement('details'); box.id = 'inputTraceTools'; box.classList.add('gr-dev-only'); // v16.86: Show developer tools
    const title = document.createElement('summary'); title.textContent = 'Input replay';
    note = document.createElement('output'); note.setAttribute('aria-live', 'polite');
    box.append(title);
    const button = (label, action) => { const b = document.createElement('button'); b.type='button'; b.textContent=label; b.onclick=action; box.append(b); };
    button('Record controls', () => { if (begin()) close(); });
    button('Stop', stop);
    button('Replay', () => { if (replay()) close(); else show('Record or import a trace first.'); });
    button('Export trace', () => {
      stop(); if (!trace?.frames.length) return;
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(trace)], {type:'application/json'}));
      a.href=url; a.download='grand-rapids-input.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    const file=document.createElement('input'); file.type='file'; file.accept='.json,application/json'; file.setAttribute('aria-label','Import input trace');
    file.onchange = async () => {
      try {
        const selected=file.files[0]; if (!selected) return;
        if (selected.size > 8*1024*1024) throw Error();
        const value=JSON.parse(await selected.text()); if (!valid(value)) throw Error();
        stop(); trace=value; show('Imported '+trace.frames.length+' frames.');
      } catch { show('Choose a compatible street input trace under 8 MB.'); }
      finally { file.value=''; }
    };
    box.append(file,note); host.append(box);
  }
  return { install, tick, inputPads, samplePad, begin, stop, replay, valid, get state(){return mode;}, get data(){return trace;} };
})();
globalThis.GRInputTrace = GRInputTrace;
