const $ = (id) => document.getElementById(id);
const cards = new Map(); // key -> card
let pageKey = "";
let pageTitle = "page";
let pageUrl = "";
let scrolling = false;
let zipping = false;
let noticeUntil = 0;
let searching = false;
const replaced = new Set(); // thumbnails for which the bigger picture is listed
const playlists = new Map(); // playlist url -> what reading it told us
const variants = new Set();  // playlists that are one quality of a listed stream

function el(tag, props = {}) {
  return Object.assign(document.createElement(tag), props);
}

function fileName(url) {
  if (url.startsWith("data:")) return "embedded image";
  const u = new URL(url);
  const last = u.pathname.split("/").filter(Boolean).pop() || u.hostname;
  try { return decodeURIComponent(last); } catch { return last; }
}

function addCard(item) {
  const key = `${["stream", "link", "hls"].includes(item.type) ? "v:" : ""}${item.url}`;
  const old = cards.get(key);
  if (old) {
    if (item.thumb && !old.hasThumb) setThumb(old, item.thumb);
    if (item.page && !old.upgraded) old.item.page = item.page;
    if (item.small) old.item.small = item.small;
    return;
  }

  const card = { item, width: 0, height: 0, node: el("div", { className: "card" }),
                 thumb: el("div", { className: "thumb" }), box: null, hasThumb: false };
  const meta = el("div", { className: "meta" });
  const label = el("span", { title: item.url });
  card.label = label;
  card.node.append(card.thumb, meta);

  if (item.type === "image" || item.type === "video") {
    card.box = el("input", { type: "checkbox" });
    card.box.setAttribute("aria-label", `Select ${fileName(item.url)}`);
    card.box.onchange = update;
    card.thumb.onclick = () => { card.box.checked = !card.box.checked; update(); };
    label.textContent = fileName(item.url);
    meta.append(card.box, label);
  } else {
    const copy = el("button", { textContent: "Copy link" });
    copy.onclick = async () => {
      await navigator.clipboard.writeText(item.url);
      copy.textContent = "Copied";
      setTimeout(() => (copy.textContent = "Copy link"), 1500);
    };
    const send = el("button", { textContent: "Send to Chompy DL", className: "primary send" });
    send.onclick = () => sendToChompy(item, send);
    label.textContent = new URL(item.url).hostname.replace(/^www\./, "");
    meta.append(label, copy);
    card.node.append(send);
    card.note = el("div", {
      className: "note",
      textContent: item.type === "stream"
        ? "This page’s link. If a stream is listed too, try this first on well-known sites."
        : item.type === "hls" ? "Stream found while the page played." : "Embedded video.",
    });
    card.node.append(card.note);
  }

  if (item.type === "image") {
    setThumb(card, item.url);
  } else if (item.thumb) {
    setThumb(card, item.thumb);
  } else if (item.type === "video") {
    card.thumb.append(el("video", { src: item.url, preload: "metadata", muted: true }));
  } else {
    card.thumb.textContent = "▶ Video";
  }

  cards.set(key, card);
  $("grid").append(card.node);
}

const clock = (seconds) => {
  const s = Math.round(seconds);
  const rest = `${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return s >= 3600 ? `${Math.floor(s / 3600)}:${rest}` : rest;
};

// Read an HLS playlist: a "master" lists qualities, any other lists the pieces.
async function describe(url) {
  try {
    const response = await fetch(url, { credentials: "include" });
    const text = await response.text();
    if (!response.ok || !text.startsWith("#EXTM3U")) return { children: [] };
    const lines = text.split(/\r?\n/);
    if (text.includes("#EXT-X-STREAM-INF")) {
      const children = lines.filter((l) => l && !l.startsWith("#"));
      for (const [, uri] of text.matchAll(/^#EXT-X-(?:MEDIA|I-FRAME-STREAM-INF):.*URI="([^"]+)"/gm)) {
        children.push(uri);
      }
      const heights = [...text.matchAll(/RESOLUTION=\d+x(\d+)/g)].map((m) => Number(m[1]));
      return { children: children.map((c) => new URL(c, response.url).href),
               label: heights.length ? `up to ${Math.max(...heights)}p` : "" };
    }
    const seconds = [...text.matchAll(/^#EXTINF:([\d.]+)/gm)].reduce((n, m) => n + Number(m[1]), 0);
    const live = !text.includes("#EXT-X-ENDLIST");
    return { children: [], label: live ? "live" : seconds ? clock(seconds) : "" };
  } catch {
    return { children: [] };
  }
}

async function addStreams(streams) {
  for (const { url } of streams) {
    if (!playlists.has(url)) playlists.set(url, await describe(url));
    const info = playlists.get(url);
    info.children.forEach((c) => variants.add(c));
  }
  for (const { url, referer } of streams) {
    addCard({ type: "hls", url, referer });
    const card = cards.get(`v:${url}`);
    const { label } = playlists.get(url);
    if (label) card.label.textContent = `Stream · ${label}`;
  }
}

function setThumb(card, src) {
  const img = el("img", { alt: "" });
  img.onload = () => {
    if (card.item.type === "image") {
      card.width = img.naturalWidth;
      card.height = img.naturalHeight;
      card.label.textContent = `${card.width}×${card.height}`;
      // The link really was a picture, so the small copy is not needed.
      if (card.item.small) replaced.add(card.item.small);
    }
    update();
  };
  img.onerror = () => {
    card.thumb.textContent = "No preview";
    // Some links ending in .jpg are really pages: search those like any other page.
    const small = card.item.small && cards.get(card.item.small);
    if (small) {
      small.item.page = card.item.url;
      card.broken = true;
      update();
    }
  };
  img.src = src;
  card.thumb.replaceChildren(img);
  card.hasThumb = true;
}

function visible(card) {
  const wanted = $("type").value;
  const isImage = card.item.type === "image";
  if (card.broken || (isImage && replaced.has(card.item.url))) return false;
  if (wanted === "image" && !isImage) return false;
  if (wanted === "video" && isImage) return false;
  if (wanted === "chompy" && !["link", "stream", "hls"].includes(card.item.type)) return false;
  if (card.item.type === "hls" && variants.has(card.item.url)) return false;
  // SVGs without a fixed size and unloaded previews report 0: keep those.
  return !isImage || !card.width || Math.max(card.width, card.height) >= Number($("min").value);
}

const selected = () => [...new Set(cards.values())].filter((c) => c.box?.checked && !c.node.hidden);

function update() {
  let shown = 0;
  for (const card of new Set(cards.values())) {
    card.node.hidden = !visible(card);
    card.node.classList.toggle("selected", Boolean(card.box?.checked));
    if (!card.node.hidden) shown++;
  }
  const count = selected().length;
  $("download").disabled = !count;
  $("download").textContent = count ? `Download ${count}` : "Download";
  $("zip").disabled = zipping || !count;
  const linked = expandable().length;
  $("full").disabled = searching || !linked;
  $("full").textContent = linked ? `Find full size (${linked})` : "Find full size";
  if (zipping || searching || Date.now() < noticeUntil) return;
  $("status").textContent = shown
    ? `${shown} shown. Scroll the page to find more.`
    : "Nothing found yet. Scroll the page or lower the size filter.";
}

// A message that the routine scan must not overwrite straight away.
function notice(text) {
  noticeUntil = Date.now() + 8000;
  $("status").textContent = text;
}

function reset() {
  cards.clear();
  replaced.clear();
  $("grid").replaceChildren();
}

async function scan() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const frames = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: scanPage,
    });
    const top = frames.find((f) => f.frameId === 0)?.result;
    if (!top) return;
    // A new tab or a full page load starts a new list. Scrolling never does.
    const key = `${tab.id}:${top.page.loadedAt}`;
    if (key !== pageKey) { reset(); pageKey = key; }
    pageTitle = top.page.title || "page";
    pageUrl = tab.url;
    for (const frame of frames) frame.result?.items.forEach(addCard);
    const stored = `streams:${tab.id}`;
    await addStreams((await chrome.storage.session.get(stored))[stored] || []);
    update();
  } catch {
    reset();
    pageKey = "";
    $("download").disabled = true;
    $("status").textContent = "Chrome doesn’t allow scanning this page.";
  }
}

// A readable file name for a stream, which otherwise arrives as "master.mp4".
function streamName(url) {
  let hash = 0;
  for (const c of url) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  return `${folderName(pageTitle)} ${hash.toString(16).slice(0, 6)}`;
}

async function sendToChompy(item, button) {
  const message = item.type === "hls"
    ? { url: item.url, referer: item.referer || pageUrl, name: streamName(item.url) }
    : { url: item.url, referer: pageUrl };
  button.disabled = true;
  try {
    const reply = await chrome.runtime.sendNativeMessage("me.chmp.chompy_dl", message);
    if (!reply.ok) throw new Error(reply.error);
    button.textContent = "Sent";
  } catch (error) {
    button.textContent = "Send to Chompy DL";
    notice(/host not found|forbidden/i.test(error.message)
      ? "Mac helper not set up. See the README, or use Copy link."
      : `Could not send: ${error.message}`);
  }
  setTimeout(() => { button.textContent = "Send to Chompy DL"; button.disabled = false; }, 3000);
}

// Runs in the page. Scrolls one step and reports where it got to.
function scrollStep() {
  let box = document.scrollingElement;
  if (box.scrollHeight <= box.clientHeight + 10) {
    // Some sites scroll an inner panel instead of the page.
    box = [...document.querySelectorAll("body *")]
      .filter((e) => e.scrollHeight > e.clientHeight + 100 &&
                     /auto|scroll/.test(getComputedStyle(e).overflowY))
      .sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0] || box;
  }
  box.scrollBy({ top: box.clientHeight * 0.8, behavior: "instant" });
  return { height: box.scrollHeight,
           atEnd: box.scrollTop + box.clientHeight >= box.scrollHeight - 5 };
}

const MAX_STEPS = 150; // endless feeds would otherwise never stop

async function autoScroll() {
  if (scrolling) { scrolling = false; return; }
  scrolling = true;
  $("scroll").textContent = "Stop scrolling";
  let reason = "Stopped.";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    let height = 0, quiet = 0, steps = 0;
    while (scrolling) {
      const [now] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (now.id !== tab.id) break;
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id }, func: scrollStep,
      });
      await new Promise((done) => setTimeout(done, 900));
      await scan();
      // Give slow pages a few tries at the bottom before giving up.
      quiet = result.atEnd && result.height === height ? quiet + 1 : 0;
      height = result.height;
      if (quiet >= 4) { reason = "Reached the end."; break; }
      if (++steps >= MAX_STEPS) { reason = "Stopped at the limit. Click again to continue."; break; }
    }
  } catch {
    reason = "Chrome doesn’t allow scrolling this page.";
  }
  scrolling = false;
  $("scroll").textContent = "Auto-scroll";
  notice(`${reason} ${[...new Set(cards.values())].filter((c) => !c.node.hidden).length} shown.`);
}

async function loop() {
  await scan();
  setTimeout(loop, 1500);
}

const folderName = (title) =>
  title.replace(/[\\/:*?"<>|~\x00-\x1f]/g, " ").replace(/\s+/g, " ")
    .replace(/^[. ]+/, "").slice(0, 60).replace(/[. ]+$/, "") || "page";

// Keep Chrome's own file name, but put it in "Downloads/Chompy DL/<page title>".
const targets = new Map(); // url -> function from Chrome's name to our path
chrome.downloads.onDeterminingFilename.addListener((download, suggest) => {
  const target = download.byExtensionId === chrome.runtime.id && targets.get(download.url);
  if (target) {
    suggest({ filename: target(download.filename), conflictAction: "uniquify" });
  } else {
    suggest();
  }
});

$("download").onclick = async () => {
  const folder = folderName(pageTitle);
  let failed = 0;
  for (const card of selected()) {
    targets.set(card.item.url, (name) => `Chompy DL/${folder}/${name}`);
    try { await chrome.downloads.download({ url: card.item.url }); }
    catch { failed++; }
    card.box.checked = false;
  }
  update();
  if (failed) notice(`${failed} could not be downloaded.`);
};

const ZIP_LIMIT = 1024 ** 3; // the whole zip is built in memory
const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif",
  "image/webp": "webp", "image/avif": "avif", "image/svg+xml": "svg",
  "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };

function entryName(url, type, used) {
  let name = url.startsWith("data:") ? "image" : fileName(url);
  name = name.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").replace(/^\.+/, "").slice(-100) || "file";
  const dot = name.lastIndexOf(".");
  let stem = dot > 0 ? name.slice(0, dot) : name;
  let ext = dot > 0 ? name.slice(dot) : "";
  if (EXTENSIONS[type] && !/^\.(jpe?g|png|gif|webp|avif|svg|mp4|webm|mov|m4v|mkv)$/i.test(ext)) {
    stem = name;
    ext = `.${EXTENSIONS[type]}`;
  }
  let result = stem + ext;
  for (let n = 2; used.has(result.toLowerCase()); n++) result = `${stem} (${n})${ext}`;
  used.add(result.toLowerCase());
  return result;
}

$("zip").onclick = async () => {
  const chosen = selected(), title = folderName(pageTitle);
  const files = [], used = new Set();
  let total = 0, failed = 0;
  zipping = true;
  update();
  for (const [i, card] of chosen.entries()) {
    $("status").textContent = `Zipping ${i + 1} of ${chosen.length}…`;
    try {
      const response = await fetch(card.item.url, { credentials: "include" });
      const type = (response.headers.get("content-type") || "").split(";")[0];
      // A web page here means the site refused and sent something else.
      if (!response.ok || type === "text/html") throw new Error("refused");
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (total + bytes.length > ZIP_LIMIT) throw new Error("too big");
      total += bytes.length;
      files.push({ name: entryName(card.item.url, type, used), bytes });
      card.box.checked = false; // anything left ticked did not make it in
    } catch {
      failed++;
    }
  }
  if (files.length) {
    const url = URL.createObjectURL(makeZip(files));
    targets.set(url, () => `Chompy DL/${title}.zip`);
    await chrome.downloads.download({ url });
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
  }
  zipping = false;
  update();
  notice(failed
    ? `Zipped ${files.length}. Left out ${failed} (failed or too big), still ticked.`
    : `Zipped ${files.length}.`);
};

// Thumbnails that lead to a page not yet searched. Includes ones the size
// filter hides, since thumbnails are usually small. Icons are skipped.
const expandable = () => [...new Set(cards.values())].filter((c) =>
  c.item.page && !c.searched && !replaced.has(c.item.url) && Math.max(c.width, c.height) >= 80);

const PER_CLICK = 100;

$("full").onclick = async () => {
  const queue = expandable().slice(0, PER_CLICK), list = cards;
  const results = [];
  searching = true;
  update();
  for (const [i, card] of queue.entries()) {
    $("status").textContent = `Searching linked page ${i + 1} of ${queue.length}…`;
    card.searched = true;
    const best = await findFullSize(card.item.page, card.item.url, card.width, card.height);
    if (best) results.push({ card, best });
  }
  // One picture offered for different thumbnails is a site logo or banner.
  const times = new Map();
  for (const { best } of results) times.set(best.url, (times.get(best.url) || 0) + 1);
  let found = 0;
  for (const { card, best } of results) {
    if (times.get(best.url) > 1 || list.has(best.url)) continue;
    card.upgraded = true;
    card.item.url = best.url;
    card.label.title = best.url;
    list.set(best.url, card);
    setThumb(card, best.url);
    found++;
  }
  searching = false;
  notice(`Found bigger copies for ${found} of ${queue.length}.`);
  update();
};

$("all").onclick = () => {
  for (const c of cards.values()) if (c.box && !c.node.hidden) c.box.checked = true;
  update();
};
$("none").onclick = () => {
  for (const c of cards.values()) if (c.box) c.box.checked = false;
  update();
};
$("scroll").onclick = autoScroll;
$("clear").onclick = () => { reset(); scan(); };
$("type").onchange = update;
// Remember the size filter between visits.
$("min").value = localStorage.getItem("min") ?? "400";
$("min").onchange = () => { localStorage.setItem("min", $("min").value); update(); };

loop();
