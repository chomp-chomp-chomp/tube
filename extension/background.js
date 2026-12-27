// Clicking the toolbar icon opens the side panel.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

// Note the address of every streaming playlist a tab loads, for the panel to list.
const PLAYLIST_PATH = /\.(m3u8|mpd)$/i;
const PLAYLIST_TYPE = /mpegurl|dash\+xml/i;
const LIMIT = 60;

// One change at a time, so that two requests can't overwrite each other.
let queue = Promise.resolve();
function change(tabId, edit) {
  queue = queue.then(async () => {
    const key = `streams:${tabId}`;
    const list = (await chrome.storage.session.get(key))[key] || [];
    await chrome.storage.session.set({ [key]: edit(list) });
  }).catch(console.error);
}

// A new page in the tab starts a new list.
chrome.webRequest.onBeforeRequest.addListener(
  ({ tabId }) => { if (tabId >= 0) change(tabId, () => []); },
  { urls: ["<all_urls>"], types: ["main_frame"] });

chrome.webRequest.onHeadersReceived.addListener(
  ({ tabId, url, initiator, statusCode, responseHeaders }) => {
    if (tabId < 0 || statusCode >= 400) return;
    const type = responseHeaders?.find((h) => h.name.toLowerCase() === "content-type")?.value;
    if (!PLAYLIST_PATH.test(new URL(url).pathname) && !PLAYLIST_TYPE.test(type || "")) return;
    const referer = initiator && initiator !== "null" ? `${initiator}/` : "";
    change(tabId, (list) => list.some((s) => s.url === url)
      ? list : [...list, { url, referer }].slice(-LIMIT));
  },
  { urls: ["http://*/*", "https://*/*"], types: ["xmlhttprequest", "media", "other"] },
  ["responseHeaders"]);

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(`streams:${tabId}`));
