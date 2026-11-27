import assert from "node:assert/strict";
import { formatFor } from "./youtube.js";
import {
  NOTICE,
  MUSIC_EVENTS,
  MUSIC_QUALITIES,
  DEFAULT_QUALITY,
  MUSIC_ERRORS,
  ADD_EVENTS,
  qualityOf,
  musicOf,
  ytIdsFor,
  settingsFor,
  withMusic,
  markOf,
  noticeOf,
} from "./musicRules.js";
import { ON, createMusic, wireMusic, startMusic, labelMusic, downloadSettings } from "./music.js";

// Music (HOMETUBE_MUSIC=1) with the database and socket.io faked: a track is written before the add runs,
// so the first download already gets the music quality; tracks of adds that didn't make it go again; and
// without the flag nothing here runs.

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
let checks = 0;
const check = (fn) => {
  fn();
  checks += 1;
};

// ---- the rules ----
check(() => {
  assert.equal(NOTICE, "music:on");
  assert.deepEqual([...MUSIC_EVENTS].sort(), ["music:mark", "music:quality"]);
  assert.deepEqual(MUSIC_QUALITIES, [144, 240, 360, 480, 720, 1080]);
  assert.equal(DEFAULT_QUALITY, 360);
  assert.deepEqual([...ADD_EVENTS].sort(), ["channel:download", "playlist:download", "video:add"]);
  assert.deepEqual(noticeOf(240), { quality: 240, qualities: MUSIC_QUALITIES });
});
check(() => {
  assert.equal(qualityOf(480), 480);
  assert.equal(qualityOf("720"), 720);
  assert.equal(qualityOf(2160), DEFAULT_QUALITY);
  assert.equal(qualityOf("x", 0), 0);
  // not music: no music field, or a false one
  assert.equal(musicOf({ url: "x" }), null);
  assert.equal(musicOf({ music: false }), null);
  assert.equal(musicOf(null), null);
  // music: the picked quality, or the settings' one for a quality that isn't offered
  assert.equal(musicOf({ music: { quality: 144 } }), 144);
  assert.equal(musicOf({ music: { quality: 999 } }, 480), 480);
  assert.equal(musicOf({ music: true }, 240), 240);
});
check(() => {
  const V = "aaaaaaaaaaa";
  assert.deepEqual(ytIdsFor("video:add", { url: `https://music.youtube.com/watch?v=${V}&si=x` }), [V]);
  assert.deepEqual(ytIdsFor("video:add", { url: `https://youtu.be/${V}` }), [V]);
  assert.deepEqual(ytIdsFor("video:add", { url: `https://www.youtube.com/shorts/${V}` }), [V]);
  // a channel's Shorts link isn't known before YouTube is read, so it isn't music
  assert.deepEqual(ytIdsFor("video:add", { url: "https://www.youtube.com/@someone/shorts" }), []);
  assert.deepEqual(ytIdsFor("video:add", { url: "not a link" }), []);
  assert.deepEqual(ytIdsFor("channel:download", { videos: [{ ytId: V }, { ytId: V }, { ytId: "bad" }, { ytId: "bbbbbbbbbbb" }] }), [V, "bbbbbbbbbbb"]);
  assert.deepEqual(ytIdsFor("playlist:download", { videos: [V, "ccccccccccc", 5] }), [V, "ccccccccccc"]);
  assert.deepEqual(ytIdsFor("video:remove", V), []);
});
check(() => {
  const settings = { quality: 1080, compatible: true, rateLimit: 0 };
  assert.equal(settingsFor(settings, null), settings);
  assert.deepEqual(settingsFor(settings, { quality: 360 }), { quality: 360, compatible: true, rateLimit: 0 });
  // a stored quality that isn't offered leaves the library's
  assert.equal(settingsFor(settings, { quality: 5 }), settings);
  // what yt-dlp is asked for: at most 360 pixels high, the best sound
  assert.equal(formatFor(settingsFor(settings, { quality: 360 })), "bv*[ext=mp4][vcodec^=avc1][height<=360]+ba[ext=m4a]/b[ext=mp4][height<=360]/bv*[height<=360]+ba/b");
  // a Short as music keeps the Short's rule (its width)
  assert.match(formatFor(settingsFor(settings, { quality: 240 }), true), /\[width<=240\]/);
});
check(() => {
  const lib = { videos: [{ id: "1", ytId: "a" }, { id: "2", ytId: "b" }], channels: [], categories: [] };
  assert.equal(withMusic(lib, new Set()), lib);
  const out = withMusic(lib, new Set(["b"]));
  assert.deepEqual(out.videos, [{ id: "1", ytId: "a" }, { id: "2", ytId: "b", music: true }]);
  // the library's own answer isn't changed (it goes to every profile)
  assert.equal(lib.videos[1].music, undefined);
  assert.equal(withMusic({ error: "x" }, new Set(["b"])).error, "x");
  assert.deepEqual(markOf({ id: "0123456789abcdef01234567" }), { id: "0123456789abcdef01234567", on: true });
  assert.deepEqual(markOf({ id: "0123456789abcdef01234567", on: false }), { id: "0123456789abcdef01234567", on: false });
  assert.equal(markOf({ id: "nope" }), null);
});

// ---- the collections, in memory ----
function memory() {
  const db = { videos: new Map(), tracks: new Map(), quality: undefined, log: [] };
  const store = {
    quality: async () => qualityOf(db.quality),
    setQuality: async (q) => (db.quality = q),
    saved: async (ids) => new Set(ids.filter((id) => [...db.videos.values()].includes(id))),
    tracked: async (ids) => new Set(ids.filter((id) => db.tracks.has(id))),
    all: async () => new Set(db.tracks.keys()),
    track: async (ytId) => db.tracks.get(ytId) || null,
    add: async (docs) => docs.forEach((d) => !db.tracks.has(d.ytId) && db.tracks.set(d.ytId, { quality: d.quality, at: 0 })),
    mark: async (ytId, quality) => !db.tracks.has(ytId) && db.tracks.set(ytId, { quality, at: 0 }),
    drop: async (ids) => ids.forEach((id) => db.tracks.delete(id)),
    ytIdOf: async (id) => db.videos.get(id) || "",
    dropOrphans: async () => {
      const gone = [...db.tracks.keys()].filter((id) => ![...db.videos.values()].includes(id));
      gone.forEach((id) => db.tracks.delete(id));
      return gone.length;
    },
    count: async () => db.tracks.size,
  };
  const log = { log: (m) => db.log.push(m), error: (...m) => db.log.push(["error", ...m]) };
  return { db, store, log };
}

const ids = { a: "0000000000000000000000a1", b: "0000000000000000000000b2" };

{
  const { db, store, log } = memory();
  const music = createMusic({ store, log });
  assert.equal(await music.load(), 360);
  db.videos.set(ids.a, "savedsaved1");
  // only what the library doesn't have yet gets a track; a saved video stays a video (Move to Music marks it)
  let made = await music.before("playlist:download", { videos: ["savedsaved1", "newnewnew01", "newnewnew02"], music: { quality: 240 } });
  assert.deepEqual(made, { fresh: ["newnewnew01", "newnewnew02"], quality: 240 });
  assert.deepEqual([...db.tracks.keys()], ["newnewnew01", "newnewnew02"]);
  // one was queued, one couldn't be: its track goes
  db.videos.set(ids.b, "newnewnew01");
  assert.equal(await music.after(made), 1);
  assert.deepEqual([...db.tracks.keys()], ["newnewnew01"]);
  assert.deepEqual(db.log, ["music: 1 tracks queued at 240p"]);
  // not music: nothing written
  assert.deepEqual(await music.before("video:add", { url: "https://youtu.be/zzzzzzzzzzz" }), { fresh: [], quality: null });
  assert.equal(db.tracks.has("zzzzzzzzzzz"), false);
  // the queue: a track downloads at its quality, anything else as the settings say
  const settings = { quality: 1080, compatible: true };
  assert.deepEqual(await music.settingsFor({ ytId: "newnewnew01" }, settings), { quality: 240, compatible: true });
  assert.equal(await music.settingsFor({ ytId: "savedsaved1" }, settings), settings);
  // the library: music: true on the tracks
  const lib = await music.label({ videos: [{ id: ids.a, ytId: "savedsaved1" }, { id: ids.b, ytId: "newnewnew01" }] });
  assert.deepEqual(lib.videos.map((v) => !!v.music), [false, true]);
  // moving a saved video to Music and back: only the mark
  assert.deepEqual(await music.mark({ id: ids.a, on: true }), {});
  assert.equal(db.tracks.get("savedsaved1").quality, 360);
  assert.deepEqual(await music.mark({ id: ids.a, on: false }), {});
  assert.equal(db.tracks.has("savedsaved1"), false);
  assert.deepEqual(await music.mark({ id: "0000000000000000000000ff", on: true }), { error: MUSIC_ERRORS.gone });
  assert.deepEqual(await music.mark({ id: "nope" }), { error: MUSIC_ERRORS.gone });
  // the quality: only an offered one
  assert.deepEqual(await music.setQuality({ quality: 2160 }), { error: MUSIC_ERRORS.quality });
  assert.deepEqual(await music.setQuality({ quality: 480 }), { quality: 480 });
  assert.equal(music.quality, 480);
  assert.equal(db.quality, 480);
  // an add without a quality of its own takes the new one
  made = await music.before("video:add", { url: "https://music.youtube.com/watch?v=newnewnew03", music: true });
  assert.deepEqual(made, { fresh: ["newnewnew03"], quality: 480 });
  // a removed video's track goes with it, one still in the library stays
  await music.forget("newnewnew01");
  assert.equal(db.tracks.has("newnewnew01"), true);
  db.videos.delete(ids.b);
  await music.forget("newnewnew01");
  assert.equal(db.tracks.has("newnewnew01"), false);
  assert.equal(await music.tidy(new Date()), 1);
  checks += 1;
}

// ---- on the wire: ahead of the profile gate ----
function fakeIo() {
  const io = { connections: [], sockets: { sockets: new Map() } };
  io.on = (event, fn) => event === "connection" && io.connections.push(fn);
  io.connect = (data = {}) => {
    const socket = { id: String(io.sockets.sockets.size), data, uses: [], handlers: {}, got: [] };
    socket.use = (fn) => socket.uses.push(fn);
    socket.on = (name, fn) => (socket.handlers[name] = fn);
    socket.emit = (name, payload) => socket.got.push([name, payload]);
    io.sockets.sockets.set(socket.id, socket);
    io.connections.forEach((fn) => fn(socket));
    return socket;
  };
  // a packet through the socket's middleware in order, then the handler (as socket.io does)
  io.send = (socket, name, ...args) =>
    new Promise((resolve) => {
      const packet = [name, ...args, (res) => resolve(res)];
      const run = (i) => {
        if (i < socket.uses.length) return socket.uses[i](packet, () => run(i + 1));
        socket.handlers[packet[0]]?.(...packet.slice(1));
      };
      run(0);
    });
  return io;
}

{
  const { db, store, log } = memory();
  const music = createMusic({ store, log });
  await music.load();
  const io = fakeIo();
  let changes = 0;
  wireMusic(io, Promise.resolve(music), { changed: async () => (changes += 1), log });
  // the library's video:add, which looks at the track the moment it runs (as the queue does once the ack is out)
  const seenAtAdd = [];
  const library = (socket) => {
    socket.on("video:add", async (data, ack) => {
      const ytId = /v=([\w-]{11})/.exec(data.url)?.[1];
      seenAtAdd.push(await store.track(ytId));
      if ([...db.videos.values()].includes(ytId)) return ack({ error: "This video is already in your library." });
      db.videos.set(String(db.videos.size + 1).padStart(24, "0"), ytId);
      ack({ id: "1" });
    });
  };
  // a gate after music that refuses a kids profile before anything runs
  const gate = (socket) =>
    socket.use((packet, next) => {
      if (socket.data.profile?.kid) return packet.at(-1)({ error: "Not available in a kids profile." });
      next();
    });
  io.on("connection", (socket) => {
    gate(socket);
    library(socket);
  });

  // a new connection hears the notice; one with profiles on that hasn't picked one doesn't
  const tv = io.connect({ profile: { id: "p", kid: false } });
  await settle();
  assert.deepEqual(tv.got, [[NOTICE, { quality: 360, qualities: MUSIC_QUALITIES }]]);
  const picking = io.connect({ profile: null });
  await settle();
  assert.deepEqual(picking.got, []);

  // added as music: the track is there BEFORE the library's handler runs (so before the queue), at the picked quality
  let res = await io.send(tv, "video:add", { url: "https://music.youtube.com/watch?v=musicmusic1", music: { quality: 144 } });
  assert.deepEqual(res, { id: "1" });
  assert.deepEqual(seenAtAdd.at(-1), { quality: 144, at: 0 });
  await settle();
  assert.equal(db.tracks.get("musicmusic1").quality, 144);
  // already in the library: the answer is the same words, and no track is left behind
  res = await io.send(tv, "video:add", { url: "https://www.youtube.com/watch?v=musicmusic1", music: true });
  assert.deepEqual(res, { error: "This video is already in your library." });
  db.tracks.delete("musicmusic1");
  db.videos.clear();
  db.videos.set("0000000000000000000000c3", "musicmusic1");
  res = await io.send(tv, "video:add", { url: "https://www.youtube.com/watch?v=musicmusic1", music: true });
  await settle();
  assert.equal(db.tracks.has("musicmusic1"), false);
  // a kids profile is refused by the gate after music: the track music made goes again
  const kid = io.connect({ profile: { id: "k", kid: true } });
  res = await io.send(kid, "video:add", { url: "https://music.youtube.com/watch?v=kidkidkid01", music: true });
  assert.deepEqual(res, { error: "Not available in a kids profile." });
  await settle();
  assert.equal(db.tracks.has("kidkidkid01"), false);
  // music:quality tells everyone who has a profile
  res = await io.send(tv, "music:quality", { quality: 720 });
  assert.deepEqual(res, { quality: 720 });
  await settle();
  assert.deepEqual(tv.got.at(-1), [NOTICE, { quality: 720, qualities: MUSIC_QUALITIES }]);
  assert.equal(picking.got.length, 0);
  // music:mark changes the library (sent out again)
  res = await io.send(tv, "music:mark", { id: "0000000000000000000000c3", on: true });
  assert.deepEqual(res, {});
  assert.equal(changes, 1);
  assert.equal(db.tracks.get("musicmusic1").quality, 720);
  // video:remove: the track goes once the video is gone
  tv.on("video:remove", (id, ack) => {
    db.videos.delete(id);
    ack();
  });
  await io.send(tv, "video:remove", "0000000000000000000000c3");
  await settle();
  assert.equal(db.tracks.has("musicmusic1"), false);
  assert.deepEqual(db.log.filter((l) => Array.isArray(l)), []);
  checks += 1;
}

// ---- off: nothing runs ----
{
  assert.equal(ON, false, "the tests run without HOMETUBE_MUSIC");
  const io = fakeIo();
  assert.equal(startMusic(io, { changed: () => {} }), undefined);
  assert.equal(io.connections.length, 0);
  const lib = { videos: [{ id: "1", ytId: "a" }] };
  assert.equal(await labelMusic(lib), lib);
  const settings = { quality: 1080 };
  assert.equal(await downloadSettings({ ytId: "a" }, settings), settings);
  checks += 1;
}

console.log(`music ok (${checks} checks)`);
