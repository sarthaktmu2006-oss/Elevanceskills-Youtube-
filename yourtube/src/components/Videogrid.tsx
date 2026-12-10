import React, { useCallback, useEffect, useState } from "react";
import Videocard from "./videocard";
import axiosInstance from "@/lib/axiosinstance";
import { Button } from "./ui/button";

const VideoCardSkeleton = () => (
  <div className="space-y-3 animate-pulse" aria-hidden="true">
    <div className="aspect-video rounded-2xl skeleton" />
    <div className="flex gap-3">
      <div className="w-10 h-10 rounded-full skeleton flex-shrink-0" />
      <div className="flex-1 space-y-2 pt-1">
        <div className="h-4 skeleton rounded w-full" />
        <div className="h-3 skeleton rounded w-2/3" />
        <div className="h-3 skeleton rounded w-1/2" />
      </div>
    </div>
  </div>
);

const Videogrid = () => {
  const [videos, setvideo] = useState<any[]>([]);
  const [loading, setloading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const fetchvideo = useCallback(async () => {
    setLoadError(false);
    setloading(true);
    try {
      const res = await axiosInstance.get("/video/getall");
      if (Array.isArray(res.data)) setvideo(res.data);
      else if (Array.isArray(res.data?.videos)) setvideo(res.data.videos);
      else if (Array.isArray(res.data?.data)) setvideo(res.data.data);
      else setvideo([]);
    } catch (error) {
      console.error("Error fetching videos:", error);
      setLoadError(true);
      setvideo([]);
    } finally {
      setloading(false);
    }
  }, []);

  useEffect(() => { void fetchvideo(); }, [fetchvideo]);

  return (
    <section aria-label="Videos" aria-busy={loading} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-5 gap-y-9">
      {loading ? (
        Array.from({ length: 8 }).map((_, i) => <VideoCardSkeleton key={i} />)
      ) : loadError ? (
        <div role="alert" className="col-span-full mx-auto my-8 max-w-md rounded-2xl border theme-border theme-card p-7 text-center">
          <h2 className="text-lg font-semibold">Videos couldn’t load</h2>
          <p className="mt-2 text-sm theme-text-secondary">Check your connection and try again.</p>
          <Button className="mt-5" onClick={() => void fetchvideo()}>Try again</Button>
        </div>
      ) : videos.length > 0 ? (
        videos.map((video: any) => <Videocard key={video._id} video={video} />)
      ) : (
        <div className="col-span-full mx-auto my-8 max-w-md rounded-2xl border theme-border theme-card p-8 text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full theme-bg-secondary text-xl" aria-hidden="true">▶</div>
          <h2 className="text-lg font-semibold">Nothing to watch yet</h2>
          <p className="mt-2 text-sm theme-text-secondary">New videos will appear here when they’re uploaded.</p>
        </div>
      )}
    </section>
  );
};

export default Videogrid;
