import { create } from "zustand";

// Music (lib/music.js), kept by useMusic.
// on: this connection heard `music:on`; the server never says it while HOMETUBE_MUSIC is off, so then there's no Music
// page, no "Add as music" box and no music mark. known: the notice came, or the connection stayed quiet long enough
// to tell it won't. quality / qualities: the music quality new music downloads at, and the ones offered.
// The player's own choices (shuffle, repeat, sound only) are kept per device.
const SAVED = { key: "hometube:music" };

const saved = () => {
  try {
    return JSON.parse(localStorage.getItem(SAVED.key)) || {};
  } catch {
    return {};
  }
};

const keep = (state) => {
  try {
    localStorage.setItem(SAVED.key, JSON.stringify({ shuffle: state.shuffle, repeat: state.repeat, soundOnly: state.soundOnly }));
  } catch {}
};

const useMusicStore = create((set, get) => ({
  on: false,
  known: false,
  quality: 360,
  qualities: [],
  shuffle: false,
  // REPEAT in src/utils/musicQueue.js: off, all (the list starts again) or one (the same track again)
  repeat: 0,
  soundOnly: false,
  loaded: false,

  setOn: (on, notice) => set(on ? { on, known: true, quality: notice?.quality ?? get().quality, qualities: notice?.qualities ?? get().qualities } : { on, known: true }),
  // the player's choices from this device, read once in the browser
  load: () => {
    if (get().loaded) return;
    const { shuffle, repeat, soundOnly } = saved();
    set({ shuffle: !!shuffle, repeat: [0, 1, 2].includes(repeat) ? repeat : 0, soundOnly: !!soundOnly, loaded: true });
  },
  choose: (change) => {
    set(change);
    keep(get());
  },
}));

export default useMusicStore;
