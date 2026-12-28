/* Settings are the only persistent data. No player or page identifier is saved. */
(() => {
  'use strict';
  const C = globalThis.SecondListenCore;
  const installed = location.protocol === 'chrome-extension:';
  const prefix = 'second-listen-v1-';
  const dirty = new Map();
  const failed = new Set();
  let rev = 0, current = C.options(null), subscriber = () => {};
  function publish() {
    subscriber({ ...current }, failed.size > 0, dirty.size);
  }
  function change(key, value) {
    if (!dirty.has(key) && Object.hasOwn(C.defaults, key) && C.valid(key, value)) {
      current[key] = value;
      publish();
    }
  }
  function localValues() {
    const values = {};
    for (const key of Object.keys(C.defaults)) {
      const raw = localStorage.getItem(prefix + key);
      if (raw !== null) {
        try { values[key] = JSON.parse(raw); } catch { /* Ignore obsolete fields. */ }
      }
    }
    return C.options(values);
  }
  async function load() {
    try {
      if (installed) {
        const res = await chrome.runtime.sendMessage({ op: 'read' });
        if (!res?.ok) throw new Error('Settings unavailable');
        current = C.options(res.options);
      } else current = localValues();
      failed.delete('load');
    } catch { failed.add('load'); }
    for (const [k,v] of dirty) current[k] = v.value;
    publish();
    return { ...current };
  }
  async function save(key, value) {
    if (!C.valid(key, value)) return false;
    const event = { value, rev: ++rev };
    dirty.set(key, event);
    current[key] = value;
    publish();
    let ok = false;
    try {
      if (installed) {
        const result = await chrome.runtime.sendMessage({ op: 'save', key, value });
        ok = !!result?.ok && result.options[key] === value;
      } else {
        const json = JSON.stringify(value);
        localStorage.setItem(prefix + key, json);
        ok = localStorage.getItem(prefix + key) === json;
      }
    } catch { /* Retry is offered for unsaved edits. */ }
    if (dirty.get(key) === event) {
      if (ok) { dirty.delete(key); failed.delete(key); }
      else failed.add(key);
      publish();
    }
    return ok;
  }
  async function retry() {
    if (failed.has('load')) await load();
    for (const [key, event] of Array.from(dirty)) {
      if (dirty.get(key) === event) await save(key, event.value);
    }
  }
  function watch(fn) {
    subscriber = fn;
    if (installed) {
      chrome.storage.onChanged.addListener((edits, area) => {
        if (area !== 'local') return;
        for (const [name, edit] of Object.entries(edits)) change(name, edit.newValue ?? C.defaults[name]);
      });
    } else {
      window.addEventListener('storage', e => {
        if (!e.key?.startsWith(prefix)) return;
        const key = e.key.slice(prefix.length);
        try { change(key, e.newValue === null ? C.defaults[key] : JSON.parse(e.newValue)); } catch {}
      });
    }
  }
  globalThis.SecondListenStore = Object.freeze({ load, save, watch, retry });
})();
