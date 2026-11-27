import { channelShortsOf, videoIdOf } from "./youtube.js";

// Music (HOMETUBE_MUSIC=1): the rules that need no database, apart from lib/music.js so they can be
// tested on their own (and read by lib/profileGate.js, which stays free of mongoose).

// Clients show the Music page, the "Add as music" box and the music marks only after hearing this:
// sent to every new connection (with profiles on, once it has picked one) as { quality, qualities },
// and to everyone again when the music quality changes. Never sent while the feature is off.
export const NOTICE = "music:on";

// music:mark { id, on } → {}: a video saved already becomes music (on) or a video again; its file stays as it is.
// music:quality { quality } → { quality }: the quality new music downloads at unless an add picks another.
// Both exist only with the flag on; lib/profileGate.js treats them as unknown otherwise.
export const MUSIC_EVENTS = new Set(["music:mark", "music:quality"]);

// highest video height a music download gets; the sound is the same at every one of them
export const MUSIC_QUALITIES = [144, 240, 360, 480, 720, 1080];
export const DEFAULT_QUALITY = 360;

export const MUSIC_ERRORS = {
  quality: "Pick one of the music qualities.",
  gone: "This video is no longer in your library.",
};

// The adds that can be music: their data may carry music: { quality } (or music: true for the default).
export const ADD_EVENTS = new Set(["video:add", "channel:download", "playlist:download"]);

export const qualityOf = (raw, fallback = DEFAULT_QUALITY) => (MUSIC_QUALITIES.includes(Number(raw)) ? Number(raw) : fallback);

// The quality an add asks for, or null when it isn't music. fallback: the music quality in the settings.
export function musicOf(data, fallback = DEFAULT_QUALITY) {
  const music = data && typeof data === "object" ? data.music : undefined;
  if (music === true) return fallback;
  if (!music || typeof music !== "object") return null;
  return qualityOf(music.quality, fallback);
}

const ID = /^[\w-]{11}$/;
const idsOf = (list) => [...new Set((Array.isArray(list) ? list : []).map((v) => (typeof v === "string" ? v : v?.ytId)).filter((id) => ID.test(id || "")))];

// The YouTube ids an add would download: a pasted video or Short (a channel's Shorts link isn't known
// before YouTube is read, so it isn't music), a channel's picked uploads ([{ ytId }]) or a playlist's
// picked videos (ytIds).
export function ytIdsFor(name, data) {
  const d = data && typeof data === "object" ? data : {};
  if (name === "video:add") {
    if (channelShortsOf(d.url)) return [];
    const id = videoIdOf(d.url);
    return id && ID.test(id) ? [id] : [];
  }
  if (name === "channel:download" || name === "playlist:download") return idsOf(d.videos);
  return [];
}

// The settings one download uses: a music track's quality instead of the library's, the rest as they are.
export const settingsFor = (settings, track) => (track && MUSIC_QUALITIES.includes(track.quality) ? { ...settings, quality: track.quality } : settings);

// The library's answer with music: true on every video that is music. music: a Set of YouTube ids.
export const withMusic = (lib, music) =>
  Array.isArray(lib?.videos) && music.size ? { ...lib, videos: lib.videos.map((v) => (music.has(v.ytId) ? { ...v, music: true } : v)) } : lib;

// What music:mark asks for: { id, on }, or null when it isn't a video id.
export function markOf(data) {
  const d = data && typeof data === "object" ? data : {};
  if (typeof d.id !== "string" || !/^[0-9a-f]{24}$/i.test(d.id)) return null;
  return { id: d.id, on: d.on !== false };
}

// The notice's payload.
export const noticeOf = (quality) => ({ quality, qualities: MUSIC_QUALITIES });
