import { useState } from "react";

// Components
import Icon from "@/components/Icon";

// Store
import useMusicStore from "@/store/useMusicStore";

// Utils
import { getSocket } from "@/utils/socket";

// Moves a saved video to Music, or back to the videos (HOMETUBE_MUSIC): only the mark changes, its file stays as it is.
// Nothing while the server doesn't offer music. Other props (data-grownup) go on the button.
const MusicMark = ({ video, ...props }) => {
  const on = useMusicStore((state) => state.on);
  const [busy, setBusy] = useState(false);
  if (!on) return null;

  const toggle = () => {
    setBusy(true);
    getSocket().emit("music:mark", { id: video.id, on: !video.music }, () => setBusy(false));
  };

  return (
    <button type="button" className="btn" onClick={toggle} disabled={busy} data-music-mark={video.music ? "on" : "off"} {...props}>
      <Icon name="music" size={20} /> {video.music ? "Move back to videos" : "Move to Music"}
    </button>
  );
};

export default MusicMark;
