// Used by both the panel and the background worker.
const folderName = (title) =>
  title.replace(/[\\/:*?"<>|~\x00-\x1f]/g, " ").replace(/\s+/g, " ")
    .replace(/^[. ]+/, "").slice(0, 60).replace(/[. ]+$/, "") || "page";

// Which browser's login yt-dlp should borrow.
const browserName = () => {
  const brands = (navigator.userAgentData?.brands || []).map((b) => b.brand).join(" ");
  return /Brave/.test(brands) ? "brave" : /Edge/.test(brands) ? "edge" : "chrome";
};

const sendToHelper = async (message) => {
  const reply = await chrome.runtime.sendNativeMessage("me.chmp.chompy_dl", message);
  if (!reply.ok) throw new Error(reply.error);
};
