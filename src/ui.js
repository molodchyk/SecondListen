(() => {
  'use strict';
  const C = globalThis.SecondListenCore, store = globalThis.SecondListenStore;
  const { t, lang, rate } = globalThis.SecondListenLang;
  const installed = location.protocol === 'chrome-extension:';
  const demo = !installed || location.search === '?demo';
  const $ = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const set = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
  const button = $('replay');
  const media = $('lesson');
  let prefs = C.options(null), state = null, target = null, key = null;
  let prior = 0, pollId, noteId, updating = false, generation = 0;
  let queued = Promise.resolve(), revision = 0, moving = false;
  let blocked = false, objectURL = '', activeDemoTab = -1;
  let keys = { replay: 'Alt+J', slower: 'Alt+,', faster: 'Alt+.', normal: '', _execute_action: 'Alt+Shift+J' };
  const prettyKey = key => (key || '').replace(/\+/g,' + ');
  const short = () => state?.duration > 0 && state.duration < 60;
  const budgetName = () => short() ? 'shortBudget' : 'minutes';
  document.documentElement.lang = lang;
  document.documentElement.classList.toggle('preview', demo);
  $('demo').hidden = !demo;

  function initView() {
    all('[data-i]').forEach(node => { node.textContent = t(node.dataset.i); });
    all('[data-aria]').forEach(node => {
      node.setAttribute('aria-label', t(node.dataset.aria));
      node.title = t(node.dataset.aria);
    });
    $('minutes').setAttribute('aria-label', t('minutes'));
    $('minutes').title = $('left').title = $('saved').title = t('hold');
    $('settings').setAttribute('aria-label', t('prefs'));
    $('settings').title = t('prefs');
    $('ticks').append(...Array.from({ length: 33 }, () => document.createElement('i')));
    for (const [id, values] of Object.entries({ seconds:[5,10,15,20,30], cap:[0.5,0.75,1,1.25,1.5], step:[0.05,0.1,0.25] })) {
      for (const v of values) $(id).add(new Option(id === 'seconds' ? v + ' s' : rate(v), v));
    }
    for (const el of all('[data-rate]')) {
      el.textContent = rate(Number(el.dataset.rate));
      el.addEventListener('click', () => send('rate', Number(el.dataset.rate)));
    }
    for (const el of all('[data-demo]')) {
      el.hidden = demo;
      el.addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('index.html?demo') }));
    }
    $('rebind').hidden = !installed;
    $('rebind').onclick = () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    $('rescan').onclick = () => connect();
    $('settings').onclick = () => preferences($('preferences').hidden);
    $('backBtn').onclick = () => preferences(false);
    for (const el of all('[data-option]')) el.addEventListener('change', () => {
      store.save(el.dataset.option, el.type === 'checkbox' ? el.checked : Number(el.value));
    });
    $('retrySave').onclick = () => store.retry();
    $('minus').onclick = () => send('slower');
    $('plus').onclick = () => send('faster');
    $('rate').onclick = () => send('normal');
    $('picker').onchange = () => { send('select', $('picker').value); };
    $('slider').addEventListener('keydown', e => {
      const shift = { ArrowRight:0.05, ArrowUp:0.05, ArrowLeft:-0.05, ArrowDown:-0.05, PageUp:0.25, PageDown:-0.25 };
      if (e.key in shift || e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        const desired = e.key === 'Home' ? C.MIN : e.key === 'End' ? C.MAX :
          C.adjusted(Number($('slider').dataset.current || 1), shift[e.key]);
        showSpeed(desired, true);
        send('rate', desired);
      }
    });
    $('slider').addEventListener('input', () => {
      moving = true;
      showSpeed(C.fromMark(Number($('slider').value) / 100), false);
    });
    $('slider').addEventListener('change', () => {
      moving = false;
      send('rate', C.fromMark(Number($('slider').value) / 100));
    });
    $('slider').addEventListener('pointercancel', () => { moving = false; render(); });
    $('slider').addEventListener('blur', () => { moving = false; });
    button.onclick = () => send('replay');
    $('minutes').oninput = () => {
      notice('');
      const v = $('minutes').value;
      if (C.valid('minutes',v)) store.save(budgetName(),v);
      else $('minutes').value = prefs[budgetName()];
      plan();
    };
    $('minutes').onblur = () => { $('minutes').value = prefs[budgetName()]; plan(); };
    $('plan').onsubmit = e => {
      e.preventDefault();
      const p = C.fit(C.estimate(state)?.remaining, $('minutes').value, short());
      if (p.rate && !state?.replay) send('rate', p.rate, true);
    };
  }
  async function keyHints() {
    if (installed) {
      const commands = await chrome.commands.getAll();
      keys = Object.fromEntries(commands.map(x => [x.name, x.shortcut || '']));
    }
    const keyText = prettyKey(keys.replay);
    $('binding').hidden = !keyText;
    $('binding').classList.toggle('long', keyText.length > 9);
    set('binding', keyText);
    const list = $('keyList');
    list.replaceChildren();
    for (const [name, id] of Object.entries({ replay:'result', slower:'slower', faster:'faster', normal:'normal', _execute_action:'open' })) {
      if (!installed && !['replay','slower','faster'].includes(name)) continue;
      const row = document.createElement('div'), label = document.createElement('dt'), value = document.createElement('dd');
      label.textContent = t(id);
      value.textContent = prettyKey(keys[name]) || t('unbound');
      row.append(label, value); list.append(row);
    }
    if (keys.slower) $('minus').title = t('slower') + ' · ' + prettyKey(keys.slower);
    if (keys.faster) $('plus').title = t('faster') + ' · ' + prettyKey(keys.faster);
  }
  function preferences(show) {
    $('preferences').hidden = !show;
    $('settings').setAttribute('aria-expanded', String(show));
    $('settings').setAttribute('aria-label', t(show ? 'done' : 'prefs'));
    $('settings').title = t(show ? 'done' : 'prefs');
    $('gear').toggleAttribute('hidden', show);
    $('back').toggleAttribute('hidden', !show);
    $('controls').hidden = show || !state;
    $('empty').hidden = show || !!state;
    $('note').hidden = true;
    if (show) { keyHints(); $('seconds').focus(); }
    else { $('keys').open = false; $('settings').focus(); refresh(); }
  }
  function settingsChanged(next, failed, pending) {
    prefs = next;
    for (const el of all('[data-option]')) {
      if (el.type === 'checkbox') el.checked = prefs[el.id];
      else el.value = String(prefs[el.id]);
    }
    if (document.activeElement !== $('minutes')) $('minutes').value = prefs[budgetName()];
    $('failure').hidden = !failed;
    if (prior !== pending) set('sync', pending ? t('saving') : failed ? '' : t('verified'));
    prior = pending;
    if (state) render();
  }
  function notice(text, success = false) {
    clearTimeout(noteId);
    $('note').hidden = !text;
    $('note').classList.toggle('success', success);
    set('note', text || '');
    if (text) noteId = setTimeout(() => { $('note').hidden = true; }, 4200);
  }
  function empty(code, embedded = false) {
    state = null; key = null;
    $('controls').hidden = true;
    $('empty').hidden = !$('preferences').hidden;
    const restricted = code === 'restricted', stale = code === 'stale';
    set('emptyTitle', t(code));
    set('help', t(restricted ? 'noAccess' : stale ? 'reload' : 'noPlayer') + (embedded ? ' ' + t('embedded') : ''));
    $('rescan').hidden = restricted;
    notice('');
  }
  function showSpeed(value, moveSlider = true) {
    const text = rate(C.hundredths(value));
    set('rate', text);
    $('rate').classList.toggle('wide', text.length >= 5);
    $('rate').setAttribute('aria-label', text + ' · ' + t('normal'));
    const mark = C.toMark(value);
    if (moveSlider) $('slider').value = String(Math.round(mark * 100));
    $('slider').dataset.current = value;
    $('slider').setAttribute('aria-valuetext', text);
    $('needle').style.left = (mark * 25) + '%';
    $('minus').disabled = value <= C.MIN;
    $('plus').disabled = value >= C.MAX;
    for (const el of all('[data-rate]')) {
      el.setAttribute('aria-pressed', String(Math.abs(Number(el.dataset.rate) - value) < 0.0001));
    }
  }
  function plan() {
    if (!state) return;
    const m = C.estimate(state);
    $('plan').hidden = !m || !m.remaining;
    const key = budgetName();
    if ($('minutes').dataset.budget !== key) {
      $('minutes').dataset.budget = key;
      $('minutes').value = prefs[key];
      $('minutes').setAttribute('aria-label', t(short() ? 'budgetSec' : 'minutes'));
      set('unit', t(short() ? 'sec' : 'min'));
    }
    // Keep the proposed post-replay speed stable while the snippet is playing.
    const p = C.fit(m?.tail, $('minutes').value, short());
    const hint = state.replay && m ? t('replan', {time:C.duration(m.extra)}) :
      p.error === 'invalid' ? t('invalid') : p.error === 'tooFast' ? t('fastest', {time:C.duration(p.shortest)}) :
      p.earlier ? t('earlier') : '';
    $('planHint').hidden = !hint || $('plan').hidden;
    set('planHint', hint);
    $('minutes').classList.toggle('wide', $('minutes').value.length > 4);
    $('minutes').setAttribute('aria-invalid', String(p.error === 'invalid'));
    $('apply').disabled = !p.rate || !!state.replay;
    const text = p.rate ? t('apply', {rate:rate(p.rate)}) : '—';
    $('apply').classList.toggle('compact', text.length > 7);
    set('apply', text);
  }
  function render() {
    if (!state) return;
    $('empty').hidden = true;
    $('controls').hidden = !$('preferences').hidden;
    if (!moving) showSpeed(state.rate);
    const during = Math.min(state.rate, prefs.cap);
    const s = state.replay;
    const seconds = Math.max(1, Math.min(prefs.seconds, Math.round(state.available)));
    const remaining = s ? Math.max(0, Math.ceil((s.anchor - state.time) / state.rate)) : 0;
    button.disabled = !s && (!state.available || state.rate <= 0);
    button.dataset.state = s ? 'replay' : 'ready';
    const action = s ? t('again') : !state.available ? t('seekFirst') : t('replay', {s:seconds, rate: rate(during)});
    set('replayLabel', action);
    const width = action.length + ($('binding').hidden ? 0 : $('binding').textContent.length);
    button.classList.toggle('compact', width > 23);
    button.classList.toggle('tiny', width > 27);
    const after = s ? t(s.paused ? 'pausedIn' : 'remaining', {s:remaining, rate:rate(s.before)}) :
      !state.available ? t(state.time > 0.12 ? 'cannotSeek' : 'playFirst') :
      state.paused ? t('paused', {time:C.duration(state.time)}) : t('after', {rate:rate(state.rate)});
    set('after', after);
    const m = C.estimate(state);
    const left = !m ? t(state.live ? 'liveTime' : 'waiting') : m.left <= 0 ? t('complete') : t('left', { time:C.duration(m.left) });
    const saved = !m || !m.remaining ? '' : Math.abs(m.saved) < 0.5 ? t('actual') :
      t(m.saved > 0 ? 'saved' : 'longer', {time:C.duration(Math.abs(m.saved))});
    set('left', left); set('saved', saved);
    $('left').parentElement.classList.toggle('compact', left.length + saved.length > 26);
    plan();
  }
  function accept(result) {
    if (!result?.media) { empty(result?.error || 'missing', result?.embedded); return; }
    if (result.list) {
      $('pickerRow').hidden = result.list.length < 2;
      if (result.list.length > 1) {
        $('picker').replaceChildren(...result.list.map(a => new Option(
          t(a.kind) + ' ' + a.order + '  ·  ' + (a.duration ? C.duration(a.duration) : '—') + (a.playing ? '  ·  ' + t('playing') : ''), a.key)));
      }
    }
    key = result.media.key;
    $('picker').value = key;
    if (result.error || result.media.code && state?.code !== result.media.code) notice(t(result.error || result.media.code));
    state = result.media;
    render();
  }
  async function run(req) {
    if (demo) return globalThis.SecondListenPlayer.run(req);
    return globalThis.SecondListenBridge.invoke(target, req);
  }
  async function connect() {
    const attempt = ++generation;
    clearTimeout(pollId);
    try {
      if (!demo) {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) chrome.action.setBadgeText({ tabId:tab.id, text:'' }).catch(() => undefined);
        target = await globalThis.SecondListenBridge.attach(tab);
      }
      const result = await run({ cmd:'scan' });
      if (attempt !== generation) return;
      accept(result);
      blocked = false;
    } catch { blocked = true; empty('restricted'); }
    schedule();
  }
  function send(cmd, value, confirm = false) {
    const rev = ++revision, attempt = generation;
    queued = queued.then(async () => {
      if (generation !== attempt || !state) return;
      notice('');
      const request = { cmd, prefs, key: cmd === 'select' ? value : key };
      if (cmd === 'rate') request.value = value;
      const result = await run(request);
      if (generation !== attempt) return;
      if (cmd === 'select' && result?.media) key = result.media.key;
      if (rev !== revision) return;
      accept(result);
      if (confirm && state && !result.error) {
        notice(t('applied', { rate:rate(state.rate), time:C.duration(C.estimate(state)?.left) }), true);
      }
    }).catch(() => { if (attempt === generation) empty('stale'); });
    queued = queued.then(() => { if (rev === revision) schedule(); });
    return queued;
  }
  function schedule() {
    clearTimeout(pollId);
    if (state && !blocked && !document.hidden) pollId = setTimeout(refresh, state.replay ? 130 : 480);
  }
  async function refresh() {
    if (updating || document.hidden || !state || blocked) return;
    const rev = revision, attempt = generation;
    updating = true;
    try {
      await queued;
      if (state && $('preferences').hidden && attempt === generation) {
        const result = await run({cmd:'status', key});
        if (rev === revision && attempt === generation) accept(result);
      }
    } catch { if (attempt === generation) empty('stale'); }
    finally { updating = false; schedule(); }
  }
  async function startDemo() {
    if (installed) {
      activeDemoTab = (await chrome.tabs.getCurrent())?.id;
      chrome.runtime.onMessage.addListener((data,sender,reply) => {
        if (sender.id !== chrome.runtime.id || data.op !== 'key' || data.tabId !== activeDemoTab) return;
        const result = globalThis.SecondListenPlayer.run({cmd:data.cmd, prefs:data.prefs, keyboard:true});
        if (result.media) accept(result);
        reply(true);
      });
    } else {
      document.addEventListener('keydown', e => {
        if (e.repeat || e.ctrlKey || e.metaKey || e.shiftKey || !e.altKey || e.target.matches('input,textarea,select')) return;
        const cmd = {KeyJ:'replay', Comma:'slower', Period:'faster'}[e.code];
        if (!cmd) return;
        e.preventDefault();
        send(cmd);
      });
    }
    const lines = [
      [
        0.2,
        1.75,
        "Here’s a little puzzle."
      ],
      [
        2,
        6.25,
        "You’ve got thirty minutes of video left,"
      ],
      [
        6.3,
        11.8,
        "and only twenty minutes to watch it. What speed do you need?"
      ],
      [
        12.3,
        17.2,
        "Divide thirty by twenty. That’s one and a half."
      ],
      [
        17.6,
        24.3,
        "Now, every minute on your clock covers ninety seconds of video."
      ],
      [
        24.8,
        29.8,
        "So you finish in twenty minutes, with ten minutes saved."
      ],
      [
        30.3,
        35.8,
        "If you miss a detail, play the last ten seconds at normal speed."
      ],
      [
        36.4,
        41.5,
        "Then carry on at your original speed, right where you left off."
      ]
    ];
    let captions;
    function source(file) {
      media.pause();
      if (captions) {
        captions.remove();
        URL.revokeObjectURL(captions.src);
        captions = null;
      }
      if (objectURL) URL.revokeObjectURL(objectURL);
      objectURL = file ? URL.createObjectURL(file) : '';
      $('sample').hidden = !file;
      set('demoHint', t('demoHint'));
      media.preload = 'auto';
      media.src = objectURL || 'sample/lesson.webm';
      media.load();
      if (!file) {
        const stamp = sec => '00:00:' + sec.toFixed(3).padStart(6,'0');
        const vtt = 'WEBVTT\n\n' + lines.map(([from,to,text]) => stamp(from) + ' --> ' + stamp(to) +
          '\n' + text + '\n').join('\n');
        captions = document.createElement('track');
        captions.kind = 'captions';
        captions.label = 'English';
        captions.srclang = 'en';
        captions.src = URL.createObjectURL(new Blob([vtt], {type:'text/vtt'}));
        media.append(captions);
      }
      connect();
    }
    media.addEventListener('loadedmetadata', () => {
      if (!objectURL) {
        media.playbackRate = 1.5;
        media.currentTime = Math.max(0, media.duration - 30);
      }
      connect();
    });
    media.addEventListener('canplay', refresh);
    media.addEventListener('error', () => {
      set('demoHint',t('unsupported')); empty('missing'); $('sample').hidden = false;
    });
    $('file').onchange = () => {
      const file = $('file').files[0];
      if (file) source(file);
      $('file').value = '';
    };
    $('sample').onclick = () => source(null);
    source(null);
  }
  async function boot() {
    initView();
    store.watch(settingsChanged);
    await Promise.all([store.load(),keyHints()]);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    if (demo) await startDemo();
    else await connect();
  }
  boot().catch(() => empty('restricted'));
})();
