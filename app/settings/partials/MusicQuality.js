import { useState } from "react";

// Store
import useMusicStore from "@/store/useMusicStore";

// Utils
import { getSocket } from "@/utils/socket";

// Styles
import Styles from "../styles.module.scss";

// typical size in MB of a song of about 3.5 minutes; the sound is the same at every one of them
const SIZES = { 144: 5, 240: 6, 360: 8, 480: 11, 720: 17, 1080: 42 };

const hint = (q) => {
  if (q === 144) return `About ${SIZES[q]} MB a song · the picture is blurry`;
  if (q === 360) return `About ${SIZES[q]} MB a song · recommended`;
  return `About ${SIZES[q]} MB a song`;
};

// Settings › Music quality (HOMETUBE_MUSIC): what new music downloads at unless the add dialog picks another.
// Nothing while the server doesn't offer music.
const MusicQuality = () => {
  const { on, quality, qualities } = useMusicStore();
  const [error, setError] = useState("");
  if (!on) return null;

  const save = (q) => getSocket().emit("music:quality", { quality: q }, (res) => setError(res?.error || ""));

  return (
    <section className={Styles.card} data-music-settings="">
      <h2>Music quality</h2>
      <p>The highest resolution music is saved at. Applies to new music; saved music stays as it is.</p>
      <div className={Styles.options} role="radiogroup" aria-label="Music quality">
        {qualities.map((q) => (
          <label key={q} className={Styles.option} data-checked={quality === q}>
            <input type="radio" name="music-quality" checked={quality === q} onChange={() => save(q)} />
            <span>
              <b>{`${q}p`}</b>
              <small>{hint(q)}</small>
            </span>
          </label>
        ))}
      </div>
      {error && <p className={Styles.note}>{error}</p>}
    </section>
  );
};

export default MusicQuality;
