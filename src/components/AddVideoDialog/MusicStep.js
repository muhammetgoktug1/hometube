"use client";

import { useState } from "react";

// Components
import Icon from "@/components/Icon";

// Store
import useLibraryStore from "@/store/useLibraryStore";
import useMusicStore from "@/store/useMusicStore";

// Utils
import { isMusicLink, videoIdOfLink } from "@/utils/musicLink";
import { getSocket } from "@/utils/socket";

// Styles
import Styles from "./musicStep.module.scss";

// the library's answer for a video it has already (server.js; never changed, other tools read it)
const ALREADY = "This video is already in your library.";

// The add dialog's music part, only while the server offers music (useMusicStore.on); otherwise it takes nothing and
// shows nothing. "Add as music" is ticked on its own for a music.youtube.com link (and when the Music page opens the
// dialog); while it's ticked, the quality to download at (the music quality by default). A video the library has
// already can be moved to Music from here instead: its file stays as it is.
export const useMusicStep = ({ url }) => {
  const { on, quality: fallback, qualities } = useMusicStore();
  const videos = useLibraryStore((state) => state.videos);
  const [checked, setChecked] = useState(false);
  const [quality, setQuality] = useState(0);
  const asMusic = on && checked;
  const picked = quality || fallback;

  // the dialog opens: ticked when the Music page opened it
  const reset = (preset) => {
    setChecked(!!preset);
    setQuality(0);
  };

  // a new link: a music.youtube.com one is music
  const follow = (link) => {
    if (isMusicLink(link)) setChecked(true);
  };

  // what the add events carry: music: { quality } while ticked, nothing otherwise
  const extra = () => (asMusic ? { music: { quality: picked } } : {});

  // after "already in your library": the saved video, when it can be moved to Music
  const saved = (error) => {
    if (!asMusic || error !== ALREADY) return null;
    const ytId = videoIdOfLink(url);
    const video = ytId && videos.find((v) => v.ytId === ytId);
    return video && !video.music ? video : null;
  };

  // done(error): closes the dialog, or shows why it couldn't
  const move = (video, done) => getSocket().emit("music:mark", { id: video.id, on: true }, (res) => done(res?.error));

  const view = on && (
    <div className={Styles.music} data-music-add="">
      <label className={Styles.check}>
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} data-music-check="" />
        <span>
          <b>
            <Icon name="music" size={18} /> Add as music
          </b>
          <small>Shows up in Music instead of the home page, downloaded at a lower quality: the sound is the same.</small>
        </span>
      </label>
      {checked && (
        <label className={Styles.quality}>
          <span>Music quality</span>
          <select value={picked} onChange={(e) => setQuality(Number(e.target.value))} data-music-quality="">
            {qualities.map((q) => (
              <option key={q} value={q}>
                {`${q}p`}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );

  return { on, asMusic, quality: picked, view, reset, follow, extra, saved, move };
};

// Under the library's "already in your library": move that video to Music.
export const MoveToMusic = ({ video, onMove }) => (
  <button type="button" className={`btn ${Styles.move}`} onClick={() => onMove(video)} data-music-move="">
    <Icon name="music" size={18} /> Move to Music
  </button>
);
