"use client";

import { useEffect, useRef, useState } from "react";

// Components
import VideoCard from "@/components/VideoCard";

// Styles
import Styles from "./styles.module.scss";

const PAGE = 24;

// The home and channel pages' grid of video cards: draws one page of cards, then the next as you scroll near the end.
const ScrollGrid = ({ videos }) => {
  const [count, setCount] = useState(PAGE);
  const end = useRef(null);
  const more = count < videos.length;

  useEffect(() => {
    if (!more) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setCount((c) => c + PAGE), { rootMargin: end.current.dataset.ahead });
    io.observe(end.current);
    return () => io.disconnect();
  }, [more, count]);

  return (
    <>
      <section className={Styles.grid}>
        {videos.slice(0, count).map((v) => (
          <VideoCard key={v.id} video={v} />
        ))}
      </section>
      {/* the end marker: how far below the screen it starts loading the next page */}
      {more && <div ref={end} data-ahead="800px" />}
    </>
  );
};

// A paged grid (HOMETUBE_PAGING): the page has cut its page already and has a "Show more" under it, so every card given
// is drawn and nothing loads on scroll. shown / total: its counts, as data-shown / data-total.
const PagedGrid = ({ videos, shown, total }) => (
  <section className={Styles.grid} data-shown={shown} data-total={total}>
    {videos.map((v) => (
      <VideoCard key={v.id} video={v} />
    ))}
  </section>
);

// The home and channel pages' grid: paged when the page passes shown, else loading more as you scroll.
const VideoGrid = ({ videos, shown, total }) => (shown === undefined ? <ScrollGrid videos={videos} /> : <PagedGrid videos={videos} shown={shown} total={total} />);

export default VideoGrid;
