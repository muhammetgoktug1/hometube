import { useEffect } from "react";

// Store
import useMusicStore from "@/store/useMusicStore";

// Utils
import { getSocket } from "@/utils/socket";

// The server sends `music:on` ({ quality, qualities }) on every connection while HOMETUBE_MUSIC is on (with profiles on,
// once this device has picked one), and again when the music quality changes. Until then no music event is ever sent.

// the notice comes right after a connection; a connection without it in this time (a server started again without the
// flag) turns music off
const QUIET_MS = 3000;

let bound = false;

// Listens once per page load (AppShell, on every page, so the notice of the first connection is never missed).
const bind = () => {
  if (bound) return;
  bound = true;

  const socket = getSocket();
  const { setOn } = useMusicStore.getState();
  let quiet;
  const wait = () => {
    clearTimeout(quiet);
    quiet = setTimeout(() => setOn(false), QUIET_MS);
  };
  if (socket.connected) wait();
  socket.on("connect", wait);
  socket.on("music:on", (notice) => {
    clearTimeout(quiet);
    setOn(true, notice);
  });
};

const useMusic = () => {
  useEffect(bind, []);
};

export default useMusic;
