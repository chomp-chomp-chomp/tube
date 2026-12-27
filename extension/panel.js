const $ = (id) => document.getElementById(id);
const cards = new Map(); // key -> card
let pageKey = "";
let pageTitle = "page";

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
  const key = `${item.type === "stream" || item.type === "link" ? "v:" : ""}${item.url}`;
  const old = cards.get(key);
  if (old) {
    if (item.thumb && !old.hasThumb) setThumb(old, item.thumb);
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
    label.textContent = new URL(item.url).hostname.replace(/^www\./, "");
    meta.append(label, copy);
    card.node.append(el("div", {
      className: "note",
      textContent: item.type === "stream"
        ? "Streamed video. Paste into Chompy DL. The link may fetch more than one video."
        : "Paste into Chompy DL to download.",
    }));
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

function setThumb(card, src) {
  const img = el("img", { alt: "" });
  img.onload = () => {
    if (card.item.type === "image") {
      card.width = img.naturalWidth;
      card.height = img.naturalHeight;
      card.label.textContent = `${card.width}×${card.height}`;
    }
    update();
  };
  img.onerror = () => { card.thumb.textContent = "No preview"; };
  img.src = src;
  card.thumb.replaceChildren(img);
  card.hasThumb = true;
}

function visible(card) {
  const wanted = $("type").value;
  const isImage = card.item.type === "image";
  if (wanted === "image" && !isImage) return false;
  if (wanted === "video" && isImage) return false;
  // SVGs without a fixed size and unloaded previews report 0: keep those.
  return !isImage || !card.width || Math.max(card.width, card.height) >= Number($("min").value);
}

const selected = () => [...cards.values()].filter((c) => c.box?.checked && !c.node.hidden);

function update() {
  let shown = 0;
  for (const card of cards.values()) {
    card.node.hidden = !visible(card);
    card.node.classList.toggle("selected", Boolean(card.box?.checked));
    if (!card.node.hidden) shown++;
  }
  const count = selected().length;
  $("download").disabled = !count;
  $("download").textContent = count ? `Download ${count}` : "Download";
  $("status").textContent = shown
    ? `${shown} shown. Scroll the page to find more.`
    : "Nothing found yet. Scroll the page or lower the size filter.";
}

function reset() {
  cards.clear();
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
    for (const frame of frames) frame.result?.items.forEach(addCard);
    update();
  } catch {
    reset();
    pageKey = "";
    $("download").disabled = true;
    $("status").textContent = "Chrome doesn’t allow scanning this page.";
  }
}

async function loop() {
  await scan();
  setTimeout(loop, 1500);
}

const folderName = (title) =>
  title.replace(/[\\/:*?"<>|~\x00-\x1f]/g, " ").replace(/\s+/g, " ")
    .replace(/^[. ]+/, "").slice(0, 60).replace(/[. ]+$/, "") || "page";

// Keep Chrome's own file name, but put it in "Downloads/Chompy DL/<page title>".
const folders = new Map(); // url -> folder
chrome.downloads.onDeterminingFilename.addListener((download, suggest) => {
  const folder = download.byExtensionId === chrome.runtime.id && folders.get(download.url);
  if (folder) {
    suggest({ filename: `Chompy DL/${folder}/${download.filename}`, conflictAction: "uniquify" });
  } else {
    suggest();
  }
});

$("download").onclick = async () => {
  const folder = folderName(pageTitle);
  let failed = 0;
  for (const card of selected()) {
    folders.set(card.item.url, folder);
    try { await chrome.downloads.download({ url: card.item.url }); }
    catch { failed++; }
    card.box.checked = false;
  }
  update();
  if (failed) $("status").textContent = `${failed} could not be downloaded.`;
};

$("all").onclick = () => {
  for (const c of cards.values()) if (c.box && !c.node.hidden) c.box.checked = true;
  update();
};
$("none").onclick = () => {
  for (const c of cards.values()) if (c.box) c.box.checked = false;
  update();
};
$("clear").onclick = () => { reset(); scan(); };
$("type").onchange = update;
$("min").onchange = update;

loop();
