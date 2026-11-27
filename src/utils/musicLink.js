// The add dialog's music box (src/components/AddVideoDialog): a music.youtube.com link is ticked as music on its own.
export function isMusicLink(raw) {
  try {
    return new URL(String(raw || "").trim()).hostname === "music.youtube.com";
  } catch {
    return false;
  }
}

// The YouTube id of a pasted video link, to find it in the library ("" when it isn't one).
export function videoIdOfLink(raw) {
  let url;
  try {
    url = new URL(String(raw || "").trim());
  } catch {
    return "";
  }
  const parts = url.pathname.split("/").filter(Boolean);
  const id = url.hostname.endsWith("youtu.be") ? parts[0] : url.pathname === "/watch" ? Object.fromEntries(url.searchParams).v : ["shorts", "embed", "live", "v"].includes(parts[0]) ? parts[1] : "";
  return /^[\w-]{11}$/.test(id || "") ? id : "";
}
