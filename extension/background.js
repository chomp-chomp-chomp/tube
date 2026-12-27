importScripts("shared.js");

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

// All downloads start here, so that one place decides where files go.
const targets = new Map(); // url -> path, where {name} is Chrome's own file name

function download(url, path) {
  targets.set(url, path);
  return chrome.downloads.download({ url });
}

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  const path = item.byExtensionId === chrome.runtime.id && targets.get(item.url);
  if (path) {
    suggest({ filename: path.replace("{name}", () => item.filename), conflictAction: "uniquify" });
  } else {
    suggest();
  }
});

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || message.type !== "download") return;
  download(message.url, message.path).then(
    () => reply({ ok: true }),
    (error) => reply({ ok: false, error: error.message }));
  return true; // the reply comes later
});

// Right-click "Save with Chompy"
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => chrome.contextMenus.create({
    id: "save", title: "Save with Chompy",
    contexts: ["page", "frame", "link", "image", "video"],
  }));
});

const MEDIA_FILE = /\.(jpe?g|png|gif|webp|avif|svg|mp4|webm|mov|m4v|mkv)$/i;
const isFile = (url) => /^(https?|data):/.test(url || "") && !/\.(m3u8|mpd)([?#]|$)/i.test(url);

// What a right-click means: a file the browser can save, or a link for the Mac.
function choose(info) {
  if (info.mediaType === "image" && isFile(info.srcUrl)) return { file: info.srcUrl };
  if (info.mediaType === "video") {
    // A streamed video has no file of its own, so send the page it is on.
    return isFile(info.srcUrl) ? { file: info.srcUrl } : { send: info.frameUrl || info.pageUrl };
  }
  if (info.linkUrl) {
    const url = new URL(info.linkUrl);
    return MEDIA_FILE.test(url.pathname) ? { file: url.href } : { send: url.href };
  }
  return { send: info.frameUrl || info.pageUrl };
}

// With the panel closed, the toolbar icon is the only place to report back.
function badge(text, title) {
  chrome.action.setBadgeText({ text });
  chrome.action.setTitle({ title });
  setTimeout(() => {
    chrome.action.setBadgeText({ text: "" });
    chrome.action.setTitle({ title: "Open Chompy DL" });
  }, 8000);
}

async function save(info, tab) {
  try {
    const choice = choose(info);
    if (choice.file) {
      await download(choice.file, `Chompy DL/${folderName(tab?.title || "page")}/{name}`);
    } else {
      await sendToHelper({ url: choice.send, referer: info.pageUrl });
    }
    badge("✓", "Saved with Chompy");
  } catch (error) {
    badge("!", `Could not save: ${error.message}`);
  }
}

chrome.contextMenus.onClicked.addListener(save);
