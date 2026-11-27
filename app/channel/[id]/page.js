"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

// Components
import AppShell from "@/components/AppShell";
import ChannelAvatar from "@/components/ChannelAvatar";
import GrownUp from "@/components/GrownUp";
import Icon from "@/components/Icon";
import ShortsGrid from "@/components/ShortsGrid";
import ShowMore from "@/components/ShowMore";
import VideoGrid from "@/components/VideoGrid";

// Partials
import ChannelFollow from "./partials/ChannelFollow";
import ChannelImport from "./partials/ChannelImport";
import ChannelRefresh from "./partials/ChannelRefresh";
import ChannelStop from "./partials/ChannelStop";

// Hooks
import { useKids } from "@/hooks/useKids";
import { useMore } from "@/hooks/usePaging";

// Store
import useLibraryStore from "@/store/useLibraryStore";
import usePagingStore from "@/store/usePagingStore";

// Utils
import { pageOf } from "@/utils/homeFeed";

// Styles
import Styles from "./styles.module.scss";

const ChannelPage = () => {
  const { id } = useParams();
  const { videos, channels, loaded } = useLibraryStore();
  const channel = channels.find((c) => c.id === id);
  const saved = videos.filter((v) => v.channel === id);
  // queued, waiting or downloading: what "Stop downloads" takes off the queue
  const unfinished = saved.filter((v) => ["queued", "waiting", "downloading"].includes(v.status)).length;
  // HOMETUBE_MUSIC: music has its own tab, out of the other two
  const longs = saved.filter((v) => !v.short && !v.music);
  const shorts = saved.filter((v) => v.short && !v.music);
  const musics = saved.filter((v) => v.music);
  const [tab, setTab] = useState("videos");
  // a kids profile gets the channel without its buttons (the row goes with them)
  const kids = useKids() === "locked";
  // a channel with only Shorts (or only music) opens on them
  const tabs = { videos: longs, shorts, music: musics };
  const shown = tabs[tab]?.length ? tab : Object.keys(tabs).find((name) => tabs[name].length) || "videos";
  // HOMETUBE_PAGING: a page of the tab at a time, each tab counted on its own
  const paging = usePagingStore((state) => state.on);
  const [moreVideos, showMoreVideos] = useMore(id);
  const [moreShorts, showMoreShorts] = useMore(id);
  const [moreMusic, showMoreMusic] = useMore(id);
  const [list, more, showMore] =
    shown === "shorts" ? [shorts, moreShorts, showMoreShorts] : shown === "music" ? [musics, moreMusic, showMoreMusic] : [longs, moreVideos, showMoreVideos];
  const page = paging ? pageOf(list, more) : null;

  if (!channel) {
    return (
      <AppShell>
        {loaded && (
          <div className={Styles.missing}>
            <h2>This channel has no saved videos.</h2>
            <Link href="/" className="btn">
              Back to home
            </Link>
          </div>
        )}
      </AppShell>
    );
  }

  return (
    <AppShell>
      <title>{`${channel.name} · HomeTube`}</title>
      <header className={Styles.head}>
        <ChannelAvatar channel={channel} size={120} />
        <div>
          <h1>{channel.name}</h1>
          <p>
            {longs.length} saved {longs.length === 1 ? "video" : "videos"}
            {!!shorts.length && ` · ${shorts.length} ${shorts.length === 1 ? "Short" : "Shorts"}`}
            {!!musics.length && ` · ${musics.length} ${musics.length === 1 ? "track" : "tracks"}`}
          </p>
          {channel.url && !kids && (
            <div className={Styles.actions}>
              <GrownUp name="follow">
                <ChannelFollow channel={channel} />
              </GrownUp>
              <GrownUp name="import">
                <ChannelImport channel={channel} />
              </GrownUp>
              <GrownUp name="channel-youtube">
                <a href={channel.url} target="_blank" rel="noreferrer" className="btn">
                  <Icon name="external" size={20} /> Channel on YouTube
                </a>
              </GrownUp>
              <GrownUp name="refresh">
                <ChannelRefresh channel={channel} />
              </GrownUp>
              <GrownUp name="stop">
                <ChannelStop channel={channel} count={unfinished} />
              </GrownUp>
            </div>
          )}
        </div>
      </header>

      <div className={`${Styles.tabs} ${Styles.pageTabs}`} role="tablist" aria-label="Uploads">
        <button type="button" role="tab" aria-selected={shown === "videos"} onClick={() => setTab("videos")}>
          Videos
        </button>
        {!!shorts.length && (
          <button type="button" role="tab" aria-selected={shown === "shorts"} onClick={() => setTab("shorts")}>
            Shorts
          </button>
        )}
        {!!musics.length && (
          <button type="button" role="tab" aria-selected={shown === "music"} onClick={() => setTab("music")} data-music-tab="">
            Music
          </button>
        )}
      </div>

      {shown === "shorts" ? (
        <ShortsGrid videos={page ? page.videos : shorts} shown={page?.videos.length} total={page?.total} />
      ) : (
        <VideoGrid videos={page ? page.videos : shown === "music" ? musics : longs} shown={page?.videos.length} total={page?.total} />
      )}
      {page?.left > 0 && <ShowMore where="channel" onClick={showMore} />}
    </AppShell>
  );
};

export default ChannelPage;
