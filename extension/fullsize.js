// Look on the page a thumbnail links to for a bigger copy of the same picture.

// File name without extension or the usual size suffixes, to match copies of one picture.
function stem(url) {
  if (url.startsWith("data:")) return "";
  const name = new URL(url).pathname.split("/").pop().replace(/\.[a-z0-9]+$/i, "");
  return name.replace(/([-_](\d+x\d+|\d+w|thumb(nail)?|small|medium|large|preview|scaled|[tsm]))+$/i, "")
    .toLowerCase();
}

function measure(url) {
  return new Promise((done) => {
    const img = new Image();
    const finish = () => done({ url, width: img.naturalWidth, height: img.naturalHeight });
    img.onload = img.onerror = finish;
    setTimeout(finish, 15000);
    img.src = url;
  });
}

// Addresses on that page which could be the picture, most trustworthy first.
async function candidates(pageUrl, thumbUrl) {
  const response = await fetch(pageUrl, { credentials: "include", signal: AbortSignal.timeout(15000) });
  const type = response.headers.get("content-type") || "";
  if (!response.ok) return [];
  if (type.startsWith("image/")) return [response.url];
  if (!type.includes("html")) return [];
  // DOMParser runs no scripts and loads nothing.
  const doc = new DOMParser().parseFromString(await response.text(), "text/html");
  const base = new URL(doc.querySelector("base[href]")?.getAttribute("href") || "", response.url);
  const all = (selector, attribute) => [...doc.querySelectorAll(selector)].flatMap((el) => {
    try {
      const url = new URL(el.getAttribute(attribute), base);
      return el.getAttribute(attribute) && /^https?:$/.test(url.protocol) ? [url.href] : [];
    } catch { return []; }
  });
  const declared = [
    ...all('meta[property="og:image"], meta[name="twitter:image"]', "content"),
    ...all('link[rel="image_src"]', "href"),
  ];
  const onPage = [
    ...all("a[download][href], a[href$='.jpg'], a[href$='.jpeg'], a[href$='.png'], a[href$='.webp']", "href"),
    ...all("img[data-src]", "data-src"),
    ...all("img[src]", "src"),
  ];
  const wanted = stem(thumbUrl);
  const matching = wanted.length > 3 ? [...onPage, ...declared].filter((u) => stem(u) === wanted) : [];
  // Without a matching name, trust only what the page declares as its picture.
  return [...new Set(matching.length ? matching : declared)].slice(0, 6);
}

async function findFullSize(pageUrl, thumbUrl, width, height) {
  try {
    const sizes = await Promise.all((await candidates(pageUrl, thumbUrl)).map(measure));
    const best = sizes.sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return best && best.width * best.height > width * height * 1.2 ? best : null;
  } catch {
    return null;
  }
}
