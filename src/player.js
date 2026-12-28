/* Executed in Chrome's isolated world after an invocation, or beside the offline example.
   No persistent site listener. A replay owns listeners only until it ends or is interrupted. */
(() => {
  'use strict';
  if (globalThis.SecondListenPlayer) return;
  const C = globalThis.SecondListenCore;
  const ids = new WeakMap();
  const keys = new Map();
  let serial = 0, selected = null, replay = null, tip = null, timer = null;
  let remembered = { key: '', code: '', until: 0 };
  const idFor = media => {
    if (!ids.has(media)) ids.set(media, String(++serial));
    return ids.get(media);
  };
  function attached(media) {
    if (!media?.isConnected) return false;
    try {
      let win = media.ownerDocument.defaultView;
      let hops = 0;
      while (win && win !== window && ++hops < 12) {
        const frame = win.frameElement;
        if (!frame?.isConnected || frame.contentWindow !== win) return false;
        win = win.parent;
      }
      return win === window;
    } catch { return false; }
  }
  function inEditor() {
    let a = document.activeElement;
    for (let i = 0; a && i < 10; ++i) {
      if (a.matches('input, textarea, select, [role="textbox"], [role="searchbox"], [role="combobox"]') || a.isContentEditable) return true;
      const inner = a.shadowRoot?.activeElement || a.contentDocument?.activeElement;
      if (!inner || inner === a) return false;
      a = inner;
    }
    return false;
  }
  function eligible(el) {
    if (el.error || el.srcObject || !attached(el)) return false;
    return !!(el.currentSrc || el.getAttribute('src') || el.querySelector('source[src]') || el.readyState);
  }
  function score(el) {
    const rect = el.getBoundingClientRect();
    const win = el.ownerDocument.defaultView;
    const w = Math.max(0, Math.min(rect.right, win.innerWidth) - Math.max(rect.left, 0));
    const h = Math.max(0, Math.min(rect.bottom, win.innerHeight) - Math.max(rect.top, 0));
    const onScreen = !!(w && h && el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }));
    let points = 0;
    if (el.ownerDocument.pictureInPictureElement === el) points += 1000;
    if (el.ownerDocument.fullscreenElement?.contains(el)) points += 200;
    if (!el.paused && !el.ended) points += !el.muted && el.volume > 0 ? 100 : 16;
    if (onScreen) points += 25 + Math.min(20, w * h / 18000);
    if (el.readyState) points += 5;
    if (el.currentTime > 0 && !el.ended) points += 5;
    if (el.ended) points -= 10;
    return points;
  }
  function discover() {
    const found = [], visited = new Set();
    let embedded = false, budget = 30000;
    function scan(root, depth) {
      if (!root || depth > 10 || visited.has(root) || found.length >= 100) return;
      visited.add(root);
      for (const el of root.querySelectorAll('video, audio, iframe, frame')) {
        if (found.length >= 100) break;
        if (el.localName === 'iframe' || el.localName === 'frame') {
          try {
            const doc = el.contentDocument;
            if (doc) scan(doc, depth + 1);
            else if (el.clientWidth > 150 && el.clientHeight > 90) embedded = true;
          } catch { embedded = true; }
        } else if (eligible(el)) found.push(el);
      }
      // Only a discovery operation walks hosts. Status reads use the existing handle.
      const walker = (root.ownerDocument || root).createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
      while (budget-- > 0 && walker.nextNode()) {
        const shadow = walker.currentNode.shadowRoot;
        if (shadow) scan(shadow, depth + 1);
      }
    }
    scan(document, 0);
    keys.clear();
    const list = found.map((el, order) => {
      const key = idFor(el);
      keys.set(key, new WeakRef(el));
      return { key, kind: el.localName, order: order + 1, duration: Number.isFinite(el.duration) ? el.duration : null,
        playing: !el.paused && !el.ended, rank: score(el) };
    }).sort((a,b) => b.rank - a.rank);
    if (!keys.has(selected)) selected = null;
    return { list, embedded, key: replay ? idFor(replay.media) : selected || list[0]?.key };
  }
  function nativeTrack(media) {
    const tracks = Array.from(media.textTracks).filter(t => t.kind === 'captions' || t.kind === 'subtitles');
    if (!tracks.length || tracks.some(t => t.mode === 'showing')) return null;
    const language = navigator.language.split('-')[0];
    return tracks.find(t => t.language.split('-')[0] === language) || tracks[0];
  }
  function snapshot(media) {
    if (!eligible(media)) return null;
    const key = idFor(media), own = replay?.media === media ? replay : null;
    const { currentTime: time, duration, playbackRate: rate } = media;
    const live = duration === Infinity;
    const start = C.replayStart(media.seekable, time, 30);
    return {
      key, time, duration: Number.isFinite(duration) ? duration : null, rate,
      available: start === null ? 0 : Math.max(0, time - start), live,
      paused: media.paused, ready: media.readyState > 0, ended: media.ended,
      code: remembered.key === key && performance.now() < remembered.until ? remembered.code : '',
      replay: own ? { anchor: own.anchor, before: own.before, paused: own.paused, captions: !!own.track } : null
    };
  }
  function message(media, code) {
    remembered = { key: idFor(media), code, until: performance.now() + 3500 };
  }
  function clearTip() {
    clearTimeout(timer);
    tip?.remove();
    tip = null;
  }
  function notice(media, text, delay = 1200) {
    clearTip();
    if (!text || !attached(media)) return;
    try {
      const doc = media.ownerDocument;
      const host = doc.createElement('div');
      host.setAttribute('aria-live', 'polite');
      host.setAttribute('role', 'status');
      const shadow = host.attachShadow({ mode: 'closed' });
      const label = doc.createElement('div');
      // These are numeric playback values and symbols. Never add page-provided markup.
      label.textContent = text;
      label.style.cssText = 'background:#0a1220f5;color:#64f3cb;border:1px solid #67efc785;box-shadow:0 6px 24px #0004;' +
        'font:650 16px/1.35 system-ui,sans-serif;font-variant-numeric:tabular-nums;padding:9px 15px;border-radius:12px;' +
        'text-align:center;white-space:nowrap;letter-spacing:0.01em;direction:ltr';
      shadow.append(label);
      const full = doc.fullscreenElement;
      const rect = media.getBoundingClientRect();
      const left = Math.max(8, Math.min(doc.documentElement.clientWidth - 196, rect.left + 18));
      const top = Math.max(8, Math.min(doc.documentElement.clientHeight - 55, rect.top + 16));
      host.style.cssText = 'all:initial!important;position:fixed!important;z-index:2147483647!important;pointer-events:none!important;' +
        'display:block!important;contain:content!important;top:' + top + 'px!important;left:' + left + 'px!important;';
      (full && full !== media ? full : doc.documentElement).append(host);
      tip = host;
      timer = setTimeout(clearTip, delay);
    } catch { /* A site may block the optional visual hint. */ }
  }
  function finish(reason) {
    const s = replay;
    if (!s) return;
    replay = null;
    s.events.abort();
    clearTimeout(s.idle);
    clearInterval(s.tick);
    const el = s.media;
    const same = el.currentSrc === s.src && attached(el) && !el.srcObject;
    if (s.track && s.track.mode === 'showing' && Array.from(el.textTracks).includes(s.track)) {
      try { s.track.mode = s.trackBefore; } catch { /* The player replaced its tracks. */ }
    }
    // A speed set through the native player or another extension always wins.
    const ownsRate = Math.abs(el.playbackRate - s.during) < 0.00001;
    if (ownsRate && same) {
      try { el.playbackRate = s.before; } catch { /* Player was torn down. */ }
    }
    if (!same) return;
    const jump = reason === 'return' || reason === 'blocked' || (reason === 'done' && s.paused);
    if (jump && s.paused) el.pause();
    if (jump && Number.isFinite(s.anchor) && Math.abs(el.currentTime - s.anchor) > 0.01) {
      try { el.currentTime = s.anchor; } catch { /* The seekable time window may have moved. */ }
    }
    if (reason === 'blocked') message(el, 'blocked');
    if (reason === 'external') message(el, 'changed');
    if (s.show && (reason === 'done' || reason === 'return')) {
      notice(el, (s.paused ? 'Ⅱ  ' : '▶  ') + C.hundredths(el.playbackRate) + '×');
    } else clearTip();
  }
  function begin(media, prefs, show) {
    if (replay?.media === media) { finish('return'); return ''; }
    if (replay) finish('return');
    const anchor = media.currentTime, before = media.playbackRate;
    const start = C.replayStart(media.seekable, anchor, prefs.seconds);
    if (start === null || !(before > 0)) return 'cannotSeek';
    const during = Math.min(before, prefs.cap);
    const s = {
      media, anchor, start, before, during, src: media.currentSrc, paused: media.paused, show,
      events: new AbortController(), seeking: true, lastTime: start, lastProgress: performance.now()
    };
    replay = s;
    const on = (name, f) => media.addEventListener(name, () => {
      if (replay === s) f();
    }, { signal: s.events.signal });
    function tick() {
      if (replay !== s) return;
      if (!attached(media) || media.currentSrc !== s.src || media.srcObject) return finish('source');
      if (Math.abs(media.playbackRate - s.during) > 0.00001) return finish('external');
      if (Math.abs(media.currentTime - s.lastTime) > 0.005) {
        s.lastTime = media.currentTime; s.lastProgress = performance.now();
      }
      if (performance.now() - s.lastProgress > 30000) return finish('stalled');
      if (media.seeking) return;
      if (media.currentTime >= anchor - 0.005) return finish('done');
      if (media.currentTime < start - 0.35) return finish('seek');
    }
    on('timeupdate', tick);
    on('ratechange', tick);
    on('seeking', () => {
      if (!s.seeking || Math.abs(media.currentTime - start) > 0.35) finish('seek');
    });
    on('seeked', () => { s.seeking = false; tick(); });
    on('pause', () => { if (media.paused && !media.ended) finish('pause'); });
    on('ended', () => finish('done'));
    for (const event of ['emptied', 'loadstart', 'abort', 'error']) on(event, () => finish('source'));
    window.addEventListener('pagehide', () => { if (replay === s) finish('leave'); }, { signal: s.events.signal });
    try {
      if (prefs.captions) {
        s.track = nativeTrack(media);
        if (s.track) {
          s.trackBefore = s.track.mode;
          try { s.track.mode = 'showing'; } catch { s.track = null; }
        }
      }
      media.playbackRate = during;
      media.currentTime = start;
      if (Math.abs(media.currentTime - start) > 0.35) throw new Error('Seek refused');
      s.tick = setInterval(tick, 40);
      s.idle = setTimeout(() => { if (replay === s) finish('stalled'); }, 180000);
      if (media.paused) {
        media.play().catch(() => {
          if (replay === s) { finish('blocked'); if (show) notice(media, '▶  ?'); }
        });
      }
      if (show) notice(media, '↶  ' + Math.round(anchor - start) + 's  ·  ' + C.hundredths(during) + '×  →  ' +
        C.hundredths(before) + '×', 2000);
      return '';
    } catch {
      finish('blocked');
      return 'blocked';
    }
  }
  function run(request = {}) {
    const { cmd, keyboard } = request;
    if (keyboard && inEditor()) return { error: 'editing' };
    const prefs = C.options(request.prefs);
    const show = !!keyboard && prefs.notices;
    const info = cmd === 'scan' || !request.key ? discover() : null;
    const key = request.key || info?.key;
    const media = keys.get(key)?.deref();
    if (!media || !eligible(media)) return { ...info, media: null, error: 'missing' };
    let error = '';
    if (cmd === 'select') {
      if (replay && replay.media !== media) finish('return');
      selected = key;
    } else if (cmd === 'replay') {
      message(media, '');
      error = begin(media, prefs, show);
      if (error && show) notice(media, '↶  —');
    } else if (['rate', 'faster', 'slower', 'normal'].includes(cmd)) {
      const base = replay?.media === media ? replay.before : media.playbackRate;
      const value = cmd === 'rate' ? request.value : cmd === 'normal' ? 1 :
        C.adjusted(base, (cmd === 'faster' ? 1 : -1) * prefs.step);
      if (!C.validRate(value)) return { error: 'invalid' };
      if (replay?.media === media) finish('speed');
      message(media, '');
      try {
        media.playbackRate = value;
        if (Math.abs(media.playbackRate - value) > 1e-5) error = 'changed';
      } catch { error = 'changed'; }
      if (show) notice(media, C.hundredths(media.playbackRate) + '×');
    }
    return { ...info, key, media: snapshot(media), error };
  }
  globalThis.SecondListenPlayer = Object.freeze({ run });
})();
