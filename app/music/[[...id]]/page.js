"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

// Components
import AddVideoDialog from "@/components/AddVideoDialog";
import AppShell from "@/components/AppShell";
import GrownUp from "@/components/GrownUp";
import Icon from "@/components/Icon";

// Partials
import MusicPlayer from "./partials/MusicPlayer";

// Hooks
import { useKids } from "@/hooks/useKids";

// Store
import useLibraryStore from "@/store/useLibraryStore";
import useMusicStore from "@/store/useMusicStore";
import useUiStore from "@/store/useUiStore";

// Utils
import { playOrder } from "@/utils/musicQueue";
import { fmtDuration, fmtLength, matches } from "@/utils/shortcuts";

// Styles
import Styles from "./styles.module.scss";

const statusText = (video) => {
  if (video.status === "queued") return "Queued";
  if (video.status === "failed") return "Download failed";
  if (video.status === "waiting") return "Waiting for connection";
  return `Downloading ${Math.floor(video.progress?.percent || 0)}%`;
};

// Music (HOMETUBE_MUSIC): every track in a list, the player on top. A track that ends gives way to the next one;
// shuffle, repeat and sound only are kept per device. Music plays only on this page. /music/<id> starts with that track.
// A track that isn't downloaded yet opens its video page, where its state, Retry and Delete are.
const MusicPage = () => {
  const params = useParams();
  const startId = params.id?.[0];
  const { videos, channels, loaded } = useLibraryStore();
  const { on, known, shuffle, load } = useMusicStore();
  const query = useUiStore((state) => state.query);
  const kids = useKids() === "locked";
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 32));
  const [current, setCurrent] = useState(startId || "");
  // whether a track should start on its own: after a pick, or when the address named one
  const [autoplay, setAutoplay] = useState(!!startId);
  const list = useRef();

  useEffect(load, []);

  const channelName = (id) => channels.find((c) => c.id === id)?.name || "Unknown channel";
  // downloaded ones first (they play here), then the ones still to come, newest first as the server sends them
  const tracks = videos.filter((v) => v.music && matches(v, channelName(v.channel), query)).sort((a, b) => (b.status === "ready") - (a.status === "ready"));
  const ready = tracks.filter((v) => v.status === "ready");
  const readyKey = ready.map((v) => v.id).join(",");
  // shuffled from the track that played when shuffle was turned on (or the one the address named), the rest after it
  const [anchor, setAnchor] = useState(startId);
  useEffect(() => {
    if (shuffle) setAnchor((was) => current || was);
  }, [shuffle]);
  // the play order: the list's, or shuffled once per visit
  const order = useMemo(() => playOrder(ready.map((v) => v.id), { shuffle, seed, first: anchor }), [readyKey, shuffle, anchor]);
  const byId = Object.fromEntries(ready.map((v) => [v.id, v]));
  const playing = byId[current] ? current : order[0] || "";
  const video = byId[playing];
  const length = ready.reduce((a, v) => a + v.duration, 0);

  // the address follows the track, so it can be shared or reloaded
  useEffect(() => {
    if (playing && autoplay) window.history.replaceState(null, "", `/music/${playing}`);
  }, [playing, autoplay]);

  const pick = (id) => {
    setCurrent(id);
    setAutoplay(true);
  };

  // the row of the track that plays stays in view
  useEffect(() => {
    list.current?.querySelector(`[data-music-row="${playing}"]`)?.scrollIntoView({ block: "nearest" });
  }, [playing]);

  if (!known) return <AppShell />;

  if (!on) {
    return (
      <AppShell>
        <div className={Styles.missing}>
          <h2>Music isn't turned on.</h2>
          <Link href="/" className="btn">
            Back to home
          </Link>
        </div>
      </AppShell>
    );
  }

  const all = videos.filter((v) => v.music);

  return (
    <AppShell>
      <title>Music · HomeTube</title>
      <div className={Styles.page} data-music-page="">
        <header className={Styles.head}>
          <h1>
            <Icon name="music" size={28} /> Music
          </h1>
          {!!ready.length && (
            <span className={Styles.summary}>
              {ready.length} {ready.length === 1 ? "track" : "tracks"} · {fmtLength(length)}
            </span>
          )}
          <GrownUp name="add-music">
            <AddVideoDialog label="Add music" music />
          </GrownUp>
        </header>

        {video && (
          <MusicPlayer
            video={video}
            channel={channelName(video.channel)}
            order={order}
            autoplay={autoplay}
            locked={kids}
            go={pick}
            onPlay={() => setAutoplay(true)}
          />
        )}

        {loaded && !all.length && (
          <div className={Styles.empty}>
            <Icon name="music" size={56} />
            <h2>No music yet</h2>
            {kids ? (
              <p>A grown-up can add music to this profile with the parent lock in the profile menu.</p>
            ) : (
              <p>Add a song, an album or a playlist with “Add as music” ticked. music.youtube.com links are ticked on their own.</p>
            )}
          </div>
        )}

        {!!all.length && !tracks.length && <p className={Styles.none}>{`Nothing in your music matches "${query}".`}</p>}

        <ol ref={list} className={Styles.list} aria-label="Tracks">
          {tracks.map((v) => {
            const row = (
              <>
                {v.status === "ready" ? <img src={`/media/${v.id}/thumb.jpg`} alt="" loading="lazy" /> : <span className={Styles.noCover} />}
                <span className={Styles.text}>
                  <b data-track-name="">{v.title}</b>
                  <small>
                    <span data-track-name="">{channelName(v.channel)}</span>
                    {v.status !== "ready" && <em>{statusText(v)}</em>}
                  </small>
                </span>
                {v.status === "ready" && <span className={Styles.time}>{fmtDuration(v.duration)}</span>}
                {v.id === playing && autoplay && <Icon name="volume" size={20} />}
              </>
            );
            return (
              <li key={v.id}>
                {v.status === "ready" ? (
                  <button type="button" className={Styles.row} data-music-row={v.id} data-current={v.id === playing} onClick={() => pick(v.id)}>
                    {row}
                  </button>
                ) : (
                  <Link href={`/watch/${v.id}`} className={Styles.row} data-music-row={v.id} data-status={v.status}>
                    {row}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </AppShell>
  );
};

export default MusicPage;
