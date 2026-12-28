/* Shared between the Chrome worker, isolated media controller and offline player. */
(() => {
  'use strict';
  if (globalThis.SecondListenCore) return;
  const MIN = 0.5;
  const MAX = 3;
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const hundredths = n => Math.round(n * 100) / 100;
  const validRate = n => typeof n === 'number' && n >= MIN && n <= MAX;
  const defaults = Object.freeze({ seconds: 10, cap: 1, captions: false, notices: true, step: 0.1, minutes: '15', shortBudget: '15' });
  const choices = { seconds: [5, 10, 15, 20, 30], cap: [0.5, 0.75, 1, 1.25, 1.5], step: [0.05, 0.1, 0.25] };
  function valid(key, value) {
    if (Object.hasOwn(choices, key)) return choices[key].includes(value);
    if (key === 'notices' || key === 'captions') return typeof value === 'boolean';
    return (key === 'minutes' || key === 'shortBudget') && typeof value === 'string' && /^\d{0,4}([.,]\d{0,2})?$/.test(value);
  }
  function options(input) {
    const out = { ...defaults };
    for (const key of Object.keys(defaults)) if (valid(key, input?.[key])) out[key] = input[key];
    return out;
  }
  function duration(n) {
    if (!Number.isFinite(n)) return '—';
    const s = Math.max(0, Math.round(n));
    const pad = x => String(x).padStart(2, '0');
    return (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + pad(Math.floor(s % 3600 / 60)) + ':' + pad(s % 60);
  }
  function estimate(media) {
    if (!media || !Number.isFinite(media.duration) || !Number.isFinite(media.time) ||
        !Number.isFinite(media.rate) || media.duration <= 0 || media.rate <= 0) return null;
    const remaining = Math.max(0, media.duration - media.time);
    const replay = media.replay;
    const tail = replay ? clamp(media.duration - replay.anchor, 0, remaining) : remaining;
    const extra = replay ? (remaining - tail) / media.rate : 0;
    const pace = replay ? replay.before : media.rate;
    if (!(pace > 0) || !Number.isFinite(pace)) return null;
    const left = extra + tail / pace;
    return { remaining, left, saved: remaining - left, extra, tail };
  }
  /** Round up, so the estimate never promises a finish the calculated speed cannot meet. */
  function fit(remaining, raw, short = false) {
    if (!Number.isFinite(remaining) || remaining <= 0) return { error: 'unavailable' };
    if (!valid('minutes', raw)) return { error: 'invalid' };
    const value = Number(raw.replace(',', '.'));
    if (!(value > 0 && value <= 9999)) return { error: 'invalid' };
    const seconds = value * (short ? 1 : 60);
    const n = Math.ceil(remaining / seconds * 100 - 1e-8) / 100;
    if (n > MAX) return { error: 'tooFast', shortest: Math.ceil(remaining / MAX - 1e-8) };
    return { rate: Math.max(MIN, n), earlier: remaining / seconds < MIN };
  }
  // The range has evenly spaced positions at the five common rates.
  function toMark(rate) { return clamp(rate <= 2 ? (rate - MIN) * 2 : 3 + rate - 2, 0, 4); }
  function fromMark(x) {
    return clamp(Math.round((x <= 3 ? (x + 1) / 2 : x - 1) * 20) / 20, MIN, MAX);
  }
  function adjusted(rate, delta) {
    return clamp(hundredths(rate + delta), MIN, MAX);
  }
  function replayStart(ranges, time, seconds) {
    if (!Number.isFinite(time) || time <= 0.12) return null;
    for (let i = ranges.length - 1; i >= 0; i--) {
      const start = ranges.start(i);
      if (time >= start && time <= ranges.end(i) + 0.05) {
        const value = Math.max(start, time - seconds);
        return time - value >= 0.12 ? value : null;
      }
    }
    return null;
  }
  globalThis.SecondListenCore = Object.freeze({
    MIN, MAX, clamp, hundredths, validRate, defaults, valid, options, duration, estimate, fit, toMark, fromMark, adjusted, replayStart
  });
})();
