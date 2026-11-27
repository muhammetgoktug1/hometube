import { useEffect, useLayoutEffect, useRef } from "react";

// Components
import Icon from "@/components/Icon";

// Store
import useMusicStore from "@/store/useMusicStore";

// Utils
import { REPEAT, after, before, nextRepeat } from "@/utils/musicQueue";
import { getSocket } from "@/utils/socket";

// Styles
import Styles from "../styles.module.scss";

// how often where it is gets told to the server while playing, in seconds (the duplicate check waits while something plays)
const TELL_EVERY = 30;
// Previous this far into a track starts it again instead
const RESTART_AFTER = 3;

const REPEAT_LABEL = { [REPEAT.off]: "Repeat: off", [REPEAT.all]: "Repeat: all", [REPEAT.one]: "Repeat: this track" };

// The Music page's player: the same file as on the track's video page, as a video, or with sound only (the picture
// hidden, which keeps playing on phones with the screen off where browsers allow it). The next track loads into the
// same element, which browsers let go on playing in a background tab or with the screen locked more readily than a new one.
// order: the track ids in play order; go(id): plays another; autoplay: starts on its own (once anything has played).
const MusicPlayer = ({ video, channel, order, autoplay, locked, go, onPlay }) => {
  const { shuffle, repeat, soundOnly, choose } = useMusicStore();
  const element = useRef();
  const reported = useRef(false);
  const toldAt = useRef(0);
  // where it was when the picture was switched on or off, to go on from there
  const resumeAt = useRef(0);
  const index = order.indexOf(video.id);

  // another track: it's reported and goes from its start
  useLayoutEffect(() => {
    reported.current = false;
    toldAt.current = 0;
    resumeAt.current = 0;
  }, [video.id]);

  const playAt = (i) => i >= 0 && order[i] && go(order[i]);
  const next = () => playAt(after(index, order.length, repeat, { pressed: true }));
  const previous = () => {
    const el = element.current;
    if (el && el.currentTime > RESTART_AFTER) {
      el.currentTime = 0;
      return;
    }
    playAt(before(index, order.length, repeat));
  };

  const ended = () => {
    const i = after(index, order.length, repeat);
    if (i === index) {
      element.current.currentTime = 0;
      element.current.play();
      return;
    }
    playAt(i);
  };

  const played = () => {
    onPlay();
    if (reported.current) return;
    reported.current = true;
    getSocket().emit("video:watched", video.id, () => {});
  };

  const timeUpdate = (e) => {
    const { currentTime } = e.currentTarget;
    resumeAt.current = currentTime;
    if (Math.abs(currentTime - toldAt.current) < TELL_EVERY) return;
    toldAt.current = currentTime;
    getSocket().emit("video:position", { id: video.id, position: currentTime });
  };

  const loaded = (e) => {
    const el = e.currentTarget;
    if (resumeAt.current) el.currentTime = resumeAt.current;
    if (autoplay || resumeAt.current) el.play().catch(() => {});
  };

  // the phone's lock screen and the keyboard's media keys: the track's name and cover, next and previous
  useEffect(() => {
    const session = typeof navigator !== "undefined" && navigator.mediaSession;
    if (!session || typeof MediaMetadata === "undefined") return;
    session.metadata = new MediaMetadata({ title: video.title, artist: channel, artwork: [{ src: `/media/${video.id}/thumb.jpg` }] });
    const actions = { nexttrack: next, previoustrack: previous };
    for (const [action, handler] of Object.entries(actions)) session.setActionHandler(action, handler);
    return () => Object.keys(actions).forEach((action) => session.setActionHandler(action, null));
  });

  const media = {
    ref: element,
    src: `/media/${video.id}/video.mp4`,
    controls: true,
    autoPlay: autoplay,
    playsInline: true,
    onPlay: played,
    onLoadedMetadata: loaded,
    onTimeUpdate: timeUpdate,
    onEnded: ended,
  };

  return (
    <section className={Styles.player} data-music-player="" data-sound-only={soundOnly}>
      <div className={Styles.screen}>
        {soundOnly ? (
          <>
            <img src={`/media/${video.id}/thumb.jpg`} alt="" className={Styles.cover} />
            <audio key="sound" {...media} controlsList={locked ? "nodownload" : undefined} />
          </>
        ) : (
          <video key="picture" poster={`/media/${video.id}/thumb.jpg`} {...media} controlsList={locked ? "nodownload" : undefined} />
        )}
      </div>
      <div className={Styles.now}>
        <b data-track-name="">{video.title}</b>
        <span data-track-name="">{channel}</span>
      </div>
      <div className={Styles.controls} role="toolbar" aria-label="Player">
        <button type="button" onClick={previous} aria-label="Previous track" title="Previous track" data-music-control="previous">
          <Icon name="previous" size={22} />
        </button>
        <button type="button" onClick={next} disabled={after(index, order.length, repeat, { pressed: true }) < 0} aria-label="Next track" title="Next track" data-music-control="next">
          <Icon name="next" size={22} />
        </button>
        <button type="button" onClick={() => choose({ shuffle: !shuffle })} aria-pressed={shuffle} aria-label="Shuffle" title="Shuffle" data-music-control="shuffle">
          <Icon name="shuffle" size={22} />
        </button>
        <button
          type="button"
          onClick={() => choose({ repeat: nextRepeat(repeat) })}
          aria-pressed={repeat !== REPEAT.off}
          aria-label={REPEAT_LABEL[repeat]}
          title={REPEAT_LABEL[repeat]}
          data-music-control="repeat"
          data-repeat={repeat}
        >
          <Icon name={repeat === REPEAT.one ? "repeatOne" : "repeat"} size={22} />
        </button>
        <button
          type="button"
          onClick={() => choose({ soundOnly: !soundOnly })}
          aria-pressed={soundOnly}
          aria-label={soundOnly ? "Show the picture" : "Sound only"}
          title={soundOnly ? "Show the picture" : "Sound only"}
          data-music-control="sound-only"
        >
          <Icon name={soundOnly ? "picture" : "soundOnly"} size={22} />
          <span>{soundOnly ? "Show the picture" : "Sound only"}</span>
        </button>
      </div>
    </section>
  );
};

export default MusicPlayer;
