/* Only extension contexts use this helper. Always aim follow-up operations at the initial document. */
(() => {
  'use strict';
  const web = /^https?:\/\//i;
  async function attach(tab) {
    if (!tab?.id || !web.test(tab.url || '')) throw new Error('restricted');
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId: tab.id }, files: ['src/core.js', 'src/player.js']
    });
    if (!frame?.documentId) throw new Error('restricted');
    return { tabId: tab.id, documentIds: [frame.documentId] };
  }
  async function invoke(target, request) {
    const [frame] = await chrome.scripting.executeScript({
      target, func: data => globalThis.SecondListenPlayer.run(data), args: [request]
    });
    if (!frame?.result || frame.documentId !== target.documentIds[0]) throw new Error('stale');
    return frame.result;
  }
  globalThis.SecondListenBridge = Object.freeze({ attach, invoke });
})();
