import { NOTICE, ADD_EVENTS, DEFAULT_QUALITY, MUSIC_ERRORS, musicOf, qualityOf, ytIdsFor, settingsFor, withMusic, markOf, noticeOf } from "./musicRules.js";

// Music: a section of its own, like Shorts, for videos saved to listen to. A video is music because
// someone added it as music (or moved it there), never because of what it is; music downloads at a
// lower quality of its own (360p unless picked otherwise), since the sound is the same at every one.
// Off unless HOMETUBE_MUSIC=1, and then nothing here runs: no collection, no event, no notice, no log
// line; the library answers and downloads as before. It never writes a video: the mark lives in its
// own collection (musictracks, by YouTube id), so turning it off leaves every track a plain video.
export const ON = /^(1|true|yes)$/i.test(process.env.HOMETUBE_MUSIC || "");

const HOUR = 3_600_000;

// created only when music is on, so the collections don't exist otherwise (mongoose and the library's models
// are loaded only then too, so the rules here can be tested without a database)
function compileModels(mongoose) {
  const track = new mongoose.Schema(
    {
      ytId: { type: String, required: true, unique: true },
      // highest video height to download it at (MUSIC_QUALITIES)
      quality: { type: Number, default: DEFAULT_QUALITY },
    },
    { timestamps: true },
  );
  // kept apart from the library's settings, so settings:save stays as it is
  const settings = new mongoose.Schema({
    key: { type: String, default: "app", unique: true },
    quality: { type: Number, default: DEFAULT_QUALITY },
  });
  return {
    Track: mongoose.model("MusicTrack", track, "musictracks"),
    MusicSettings: mongoose.model("MusicSettings", settings, "musicsettings"),
  };
}

const duplicate = (err) => err?.code === 11000 || err?.writeErrors?.every?.((e) => e.code === 11000);

function mongoStore({ Track, MusicSettings, Video, mongoose }) {
  return {
    async quality() {
      const doc = await MusicSettings.findOne({ key: "app" }).lean();
      return qualityOf(doc?.quality);
    },
    async setQuality(quality) {
      await MusicSettings.updateOne({ key: "app" }, { quality }, { upsert: true });
    },
    // the ones the library has
    async saved(ytIds) {
      if (!ytIds.length) return new Set();
      return new Set((await Video.find({ ytId: { $in: ytIds } }, { ytId: 1 }).lean()).map((v) => v.ytId));
    },
    async tracked(ytIds) {
      if (!ytIds.length) return new Set();
      return new Set((await Track.find({ ytId: { $in: ytIds } }, { ytId: 1 }).lean()).map((t) => t.ytId));
    },
    async all() {
      return new Set(await Track.distinct("ytId"));
    },
    async track(ytId) {
      return Track.findOne({ ytId }, { quality: 1 }).lean();
    },
    async add(docs) {
      if (!docs.length) return;
      try {
        await Track.insertMany(docs, { ordered: false });
      } catch (err) {
        // made meanwhile by another add: the rest went in
        if (!duplicate(err)) throw err;
      }
    },
    async mark(ytId, quality) {
      await Track.updateOne({ ytId }, { $setOnInsert: { ytId, quality } }, { upsert: true });
    },
    async drop(ytIds) {
      if (ytIds.length) await Track.deleteMany({ ytId: { $in: ytIds } });
    },
    async ytIdOf(id) {
      if (!mongoose.isValidObjectId(id)) return "";
      return (await Video.findById(id, { ytId: 1 }).lean())?.ytId || "";
    },
    // tracks whose video is gone (removed, or an add that never made it), older than before
    async dropOrphans(before) {
      const { deletedCount } = await Track.deleteMany({ createdAt: { $lt: before }, ytId: { $nin: await Video.distinct("ytId") } });
      return deletedCount;
    },
    async count() {
      return Track.countDocuments();
    },
  };
}

// The rules over the music collections, with the database passed in so they can be tested without one.
export function createMusic({ store, log = console }) {
  let quality = DEFAULT_QUALITY;

  return {
    get quality() {
      return quality;
    },
    async load() {
      quality = await store.quality();
      return quality;
    },
    // Before an add runs: a track for each video it would download that the library doesn't have yet,
    // so the queue finds it before the first download starts. Returns { fresh, quality }: the tracks made.
    async before(name, data) {
      const picked = musicOf(data, quality);
      if (picked === null) return { fresh: [], quality: picked };
      const ids = ytIdsFor(name, data);
      if (!ids.length) return { fresh: [], quality: picked };
      const [saved, have] = await Promise.all([store.saved(ids), store.tracked(ids)]);
      const fresh = ids.filter((id) => !saved.has(id) && !have.has(id));
      await store.add(fresh.map((ytId) => ({ ytId, quality: picked })));
      return { fresh, quality: picked };
    },
    // Once the add answered: the tracks made for videos that didn't get into the library (refused, a link
    // that isn't one, already saved, can't be downloaded) are dropped again.
    async after({ fresh, quality: picked }) {
      if (!fresh.length) return 0;
      const saved = await store.saved(fresh);
      await store.drop(fresh.filter((id) => !saved.has(id)));
      if (saved.size) log.log(`music: ${saved.size} tracks queued at ${picked}p`);
      return saved.size;
    },
    // music:mark { id, on } → {}
    async mark(data) {
      const mark = markOf(data);
      const ytId = mark && (await store.ytIdOf(mark.id));
      if (!ytId) return { error: MUSIC_ERRORS.gone };
      if (mark.on) await store.mark(ytId, quality);
      else await store.drop([ytId]);
      log.log(`music: ${mark.on ? "marked" : "unmarked"} 1`);
      return {};
    },
    // music:quality { quality } → { quality }
    async setQuality(data) {
      const picked = qualityOf(data?.quality, 0);
      if (!picked) return { error: MUSIC_ERRORS.quality };
      await store.setQuality(picked);
      quality = picked;
      return { quality };
    },
    async label(lib) {
      return Array.isArray(lib?.videos) && lib.videos.length ? withMusic(lib, await store.all()) : lib;
    },
    async settingsFor(video, settings) {
      return settingsFor(settings, video?.ytId ? await store.track(video.ytId) : null);
    },
    // a removed video's track goes with it (with profiles on, only once no profile has it)
    async forget(ytId) {
      if (!(await store.saved([ytId])).size) await store.drop([ytId]);
    },
    tidy: (before) => store.dropOrphans(before),
    count: () => store.count(),
    ytIdOf: (id) => store.ytIdOf(id),
    tracked: (ytIds) => store.tracked(ytIds),
  };
}

// Calls after() once the event's answer is out. The answer is always asked for, so after() runs even
// when the client didn't want one.
function onAnswer(packet, after) {
  const ack = typeof packet.at(-1) === "function" ? packet.at(-1) : null;
  const answer = (...res) => {
    if (ack) ack(...res);
    Promise.resolve()
      .then(after)
      .catch((err) => console.error("music failed", err.message));
  };
  if (ack) packet[packet.length - 1] = answer;
  else packet.push(answer);
}

// With profiles on (lib/profileGate.js), a connection that hasn't picked one yet hears it once it has.
const listening = (socket) => socket.data.profile !== null;

// The two events, the notice, and a look at every add and removal before anything else sees it: wired
// before the profiles (server.js), so it runs ahead of their gate, which answers some adds itself.
// core: createMusic's (or a promise of it); changed() as server.js has it (sends the library out).
export function wireMusic(io, core, { changed, log = console }) {
  const tellAll = async () => {
    const notice = noticeOf((await core).quality);
    for (const socket of io.sockets.sockets.values()) if (listening(socket)) socket.emit(NOTICE, notice);
  };

  async function look(packet) {
    const [name, data] = packet;
    const music = await core;
    if (ADD_EVENTS.has(name)) {
      const made = await music.before(name, data);
      if (made.fresh.length) onAnswer(packet, () => music.after(made));
      return;
    }
    if (name === "video:remove") {
      const ytId = await music.ytIdOf(data);
      if (ytId && (await music.tracked([ytId])).size) onAnswer(packet, () => music.forget(ytId));
    }
  }

  io.on("connection", (socket) => {
    socket.use((packet, next) =>
      look(packet).then(
        () => next(),
        (err) => {
          log.error("music failed", err.message);
          next();
        },
      ),
    );
    socket.on("music:mark", async (data, ack) => {
      const res = await (await core).mark(data).catch((err) => ({ error: err.message }));
      if (typeof ack === "function") ack(res);
      if (!res.error) await changed();
    });
    socket.on("music:quality", async (data, ack) => {
      const res = await (await core).setQuality(data).catch((err) => ({ error: err.message }));
      if (typeof ack === "function") ack(res);
      if (!res.error) await tellAll();
    });
    Promise.resolve(core).then((music) => listening(socket) && socket.emit(NOTICE, noticeOf(music.quality)), () => {});
  });
}

// what the library and the queue ask while music is off: their own answer, as before
let active = null;

// The library's answer with music: true on the music (server.js's library()).
export const labelMusic = async (lib) => (active ? (await active).label(lib).catch(() => lib) : lib);

// The settings a download uses: a music track downloads at its own quality (lib/queue.js).
export const downloadSettings = async (video, settings) => {
  if (!active) return settings;
  try {
    return await (await active).settingsFor(video, settings);
  } catch (err) {
    console.error("music failed", err.message);
    return settings;
  }
};

// io: the socket.io server; changed() from server.js. Call it before startProfiles.
export function startMusic(io, { changed }) {
  if (!ON) return;
  const made = Promise.all([import("mongoose"), import("./models.js")]).then(([{ default: mongoose }, { Video }]) =>
    createMusic({ store: mongoStore({ ...compileModels(mongoose), Video, mongoose }) }),
  );
  active = made.then(async (music) => {
    await music.load().catch((err) => console.error("music failed", err.message));
    console.log(`music on: ${await music.count().catch(() => "?")} tracks, quality ${music.quality}p`);
    return music;
  });
  active.catch((err) => console.error("music failed", err.message));
  wireMusic(io, active, { changed });
  const tidy = () =>
    active
      .then((music) => music.tidy(new Date(Date.now() - HOUR)))
      .then((n) => n && console.log(`music: dropped ${n} tracks of removed videos`))
      .catch((err) => console.error("music cleanup failed", err.message));
  setInterval(tidy, HOUR);
}
