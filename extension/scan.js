// Runs inside the web page (every frame), so it must be fully self-contained.
function scanPage() {
  const items = [];
  const IMAGE = /\.(jpe?g|png|gif|webp|avif|bmp|svg)$/i;
  const VIDEO = /\.(mp4|webm|mov|m4v|mkv)$/i;
  const STREAM = /\.(m3u8|mpd)$/i;

  const absolute = (value) => {
    if (!value) return null;
    try {
      const url = new URL(value, document.baseURI);
      if (url.protocol === "http:" || url.protocol === "https:") return url;
      if (url.href.startsWith("data:image/")) return url;
    } catch { /* not a URL */ }
    return null;
  };

  // Turn a player or watch-page address into one link for exactly one video.
  const videoLink = (url) => {
    const host = url.hostname.replace(/^(www|m)\./, "");
    const path = url.pathname;
    let m;
    if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "youtu.be") {
      const id = host === "youtu.be" ? path.slice(1)
        : path === "/watch" ? url.searchParams.get("v")
        : (m = path.match(/^\/(?:embed|shorts|live)\/([\w-]{11})/)) && m[1];
      if (id && /^[\w-]{11}$/.test(id)) {
        return { link: `https://www.youtube.com/watch?v=${id}`,
                 thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
      }
    }
    if (host === "player.vimeo.com" && (m = path.match(/^\/video\/(\d+)/))) {
      const hash = url.searchParams.get("h");
      return { link: `https://vimeo.com/${m[1]}${hash ? "/" + hash : ""}` };
    }
    if (host === "dailymotion.com" && (m = path.match(/^\/embed\/video\/(\w+)/))) {
      return { link: `https://www.dailymotion.com/video/${m[1]}` };
    }
    return null;
  };

  const addImage = (value) => {
    const url = absolute(value);
    if (url) items.push({ type: "image", url: url.href });
  };

  const largestFromSrcset = (srcset) => {
    let best = null, width = 0;
    for (const [, url, w] of (srcset || "").matchAll(/(\S+)\s+(\d+)w/g)) {
      if (Number(w) > width) { width = Number(w); best = url.replace(/^,/, ""); }
    }
    return best;
  };

  const imageOf = (img) => largestFromSrcset(img.getAttribute("srcset")) || img.currentSrc ||
    img.getAttribute("data-src") || img.src;
  for (const img of document.images) addImage(imageOf(img));

  for (const el of document.querySelectorAll("body *")) {
    const bg = getComputedStyle(el).backgroundImage;
    if (bg !== "none") {
      for (const [, , url] of bg.matchAll(/url\((["']?)(.*?)\1\)/g)) addImage(url);
    }
  }

  for (const a of document.querySelectorAll("a[href]")) {
    const url = absolute(a.getAttribute("href"));
    if (!url) continue;
    const inner = a.querySelector("img");
    const small = inner && absolute(imageOf(inner))?.href;
    if (IMAGE.test(url.pathname)) {
      items.push({ type: "image", url: url.href, small: small !== url.href ? small : undefined });
    } else if (small && url.protocol.startsWith("http") && url.pathname !== "/" &&
               url.href.split("#")[0] !== location.href.split("#")[0] &&
               !/log.?out|sign.?out|delete|remove|unsubscribe|vote|cart/i.test(url.href)) {
      // A thumbnail that leads to another page, which may hold a bigger copy.
      items.push({ type: "image", url: small, page: url.href });
    }
    if (VIDEO.test(url.pathname)) items.push({ type: "video", url: url.href });
  }

  const own = videoLink(new URL(location.href));
  for (const video of document.querySelectorAll("video")) {
    const sources = [video.currentSrc, video.src,
      ...[...video.querySelectorAll("source")].map((s) => s.src)];
    const direct = sources.map(absolute).find((u) => u && !STREAM.test(u.pathname));
    const thumb = absolute(video.poster)?.href;
    if (direct && !own) {
      items.push({ type: "video", url: direct.href, thumb });
    } else if (own) {
      items.push({ type: "link", url: own.link, thumb: own.thumb || thumb });
    } else if (sources.some(Boolean) || video.srcObject) {
      // Streamed video: there is no file to save, only the page it lives on.
      items.push({ type: "stream", url: location.href, thumb });
    }
  }

  for (const frame of document.querySelectorAll("iframe[src]")) {
    const url = absolute(frame.getAttribute("src"));
    const found = url && videoLink(url);
    if (found) items.push({ type: "link", url: found.link, thumb: found.thumb });
  }

  // A watch page whose player has not created a <video> yet.
  if (own && window === window.top) {
    items.push({ type: "link", url: own.link, thumb: own.thumb });
  }

  return { items, page: { loadedAt: performance.timeOrigin, title: document.title } };
}
