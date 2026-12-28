'use strict';
importScripts('src/core.js', 'src/bridge.js');
const C = globalThis.SecondListenCore;
const bridge = globalThis.SecondListenBridge;
const local = chrome.storage.local;
const onlyExtension = local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => undefined);
const root = chrome.runtime.getURL('');
// Chrome opens this page only after removal. No visit or playback data is attached.
async function setFeedback() {
  const fragment = new URLSearchParams({
    product: 'second-listen', source: 'chrome',
    version: chrome.runtime.getManifest().version, lang: chrome.i18n.getUILanguage()
  });
  try {
    await chrome.runtime.setUninstallURL('https://molodchyk.com/extensions/uninstall/#' + fragment);
  } catch { console.warn('Chrome could not register the optional feedback page.'); }
}
chrome.runtime.onInstalled.addListener(setFeedback);
chrome.runtime.onStartup.addListener(setFeedback);
let saves = Promise.resolve();
async function read() {
  await onlyExtension;
  return C.options(await local.get(Object.keys(C.defaults)));
}
async function save(key, value) {
  if (!C.valid(key, value)) throw new Error('Invalid setting');
  await onlyExtension;
  // Only write this field, preserving concurrent edits and unrelated future keys.
  for (const wait of [0, 100, 400]) {
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    try {
      await local.set({ [key]: value });
      const result = await local.get(Object.keys(C.defaults));
      if (Object.hasOwn(result, key) && result[key] === value) return { ok: true, options: C.options(result) };
    } catch { /* Retry a transient storage failure. */ }
  }
  throw new Error('Write not confirmed');
}
chrome.runtime.onMessage.addListener((data, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(root) ||
      !['save', 'read'].includes(data?.op)) return false;
  const task = data.op === 'save' ? () => save(data.key, data.value) :
    async () => ({ ok: true, options: await read() });
  saves = saves.then(task).then(result => { reply(result); }, () => { reply({ ok: false }); })
    .catch(() => undefined);
  return true;
});
async function flash(tabId, warning) {
  if (!tabId) return;
  await chrome.action.setBadgeText({ tabId, text: warning ? '!' : '' }).catch(() => {});
}
async function shortcut(cmd, tab) {
  if (!['faster', 'slower', 'replay', 'normal'].includes(cmd)) return;
  if (!tab?.id) [tab] = await chrome.tabs.query({active:true, lastFocusedWindow:true});
  if (!tab?.id) return;
  try {
    const prefs = await read().catch(() => C.options(null));
    if (tab.url?.startsWith(root + 'index.html?demo')) {
      await chrome.runtime.sendMessage({ op:'key', tabId:tab.id, cmd, prefs });
      return;
    }
    const target = await bridge.attach(tab);
    const result = await bridge.invoke(target, { cmd, prefs, keyboard: true });
    await flash(tab.id, result.error && result.error !== 'editing');
  } catch { await flash(tab.id, true); }
}
let actions = Promise.resolve();
chrome.commands.onCommand.addListener((cmd, tab) => {
  actions = actions.then(() => shortcut(cmd, tab)).catch(() => {});
});
