"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, Heart, MessageCircle, Users, Film, ExternalLink, RefreshCw, Sparkles } from "lucide-react";
import { PlatformIcon } from "@/components/platform-icon";
import type { YouTubeStats as Data } from "@/lib/youtube-stats";
import { cn, formatNumber } from "@/lib/utils";

function Stat({ icon: Icon, label, value, hint, color, bg }: {
  icon: typeof Users; label: string; value: string; hint?: string; color: string; bg: string;
}) {
  return (
    <div className="bg-white/[0.03] border border-white/[0.07] rounded-2xl p-4">
      <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center mb-3", bg)}>
        <Icon className={color} size={18} />
      </div>
      <p className="text-white/40 text-xs font-medium mb-1">{label}</p>
      <p className="text-white text-xl font-bold">{value}</p>
      {hint && <p className="text-white/25 text-xs mt-1">{hint}</p>}
    </div>
  );
}

const ago = (iso: string) => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

type State = "loading" | "ready" | "not_connected" | "reconnect" | "error";

/** Real stats for the signed-in user's connected YouTube channel. */
export function YouTubeStats() {
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<State>("loading");
  const [reloadKey, setReloadKey] = useState(0);

  const reload = () => {
    setState("loading");
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    let cancelled = false;
    fetch("/api/stats/youtube", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 404) return setState("not_connected");
        if (res.status === 409) return setState("reconnect");
        if (!res.ok) return setState("error");
        setData(await res.json());
        setState("ready");
      })
      .catch(() => !cancelled && setState("error"));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  if (state === "not_connected") return null;

  const ch = data?.channel;

  return (
    <section className="mb-10">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <PlatformIcon platform="youtube" size="lg" />
          <div>
            <h2 className="text-white font-semibold text-lg">YouTube</h2>
            <p className="text-white/40 text-sm">
              {ch ? (
                <a href={ch.url} target="_blank" rel="noopener noreferrer" className="hover:text-white/70">
                  {ch.title}
                </a>
              ) : (
                "Your channel"
              )}{" "}
              · live numbers from YouTube
            </p>
          </div>
        </div>
        {state !== "reconnect" && (
          <button
            onClick={reload}
            disabled={state === "loading"}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/50 hover:text-white bg-white/[0.03] border border-white/[0.07] disabled:opacity-50"
          >
            <RefreshCw size={12} className={cn(state === "loading" && "animate-spin")} /> Refresh
          </button>
        )}
      </div>

      {state === "reconnect" && (
        <div className="bg-amber-500/5 border border-amber-500/20 rounded-2xl p-5 flex items-center justify-between gap-4">
          <p className="text-amber-200/80 text-sm">
            YouTube needs to be reconnected before SocialHub can read your channel stats.
          </p>
          <Link href="/accounts" className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-white/10 hover:bg-white/15 shrink-0">
            Go to Accounts
          </Link>
        </div>
      )}

      {state === "error" && (
        <div className="bg-red-500/5 border border-red-500/20 rounded-2xl p-5 flex items-center justify-between gap-4">
          <p className="text-red-300/80 text-sm">Couldn&apos;t load YouTube stats right now.</p>
          <button
            onClick={reload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/70 hover:text-white bg-white/5"
          >
            <RefreshCw size={12} /> Try again
          </button>
        </div>
      )}

      {(state === "loading" || state === "ready") && (
        <div className={cn("transition-opacity", state === "loading" && "opacity-50")}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            <Stat icon={Users} label="Subscribers"
              value={ch ? (ch.subscribers === null ? "Hidden" : formatNumber(ch.subscribers)) : "—"}
              color="text-red-400" bg="bg-red-500/10" />
            <Stat icon={Eye} label="Total channel views" value={ch ? formatNumber(ch.views) : "—"}
              hint="All time" color="text-violet-400" bg="bg-violet-500/10" />
            <Stat icon={Film} label="Videos" value={ch ? formatNumber(ch.videos) : "—"}
              color="text-cyan-400" bg="bg-cyan-500/10" />
            <Stat icon={Heart} label="Likes on recent videos" value={data ? formatNumber(data.recentTotals.likes) : "—"}
              hint={data ? `Latest ${data.recent.length} videos` : undefined}
              color="text-pink-400" bg="bg-pink-500/10" />
          </div>

          <div className="bg-white/[0.03] border border-white/[0.07] rounded-2xl p-5">
            <h3 className="text-white font-semibold text-sm mb-4">Latest videos</h3>
            {data && data.recent.length === 0 ? (
              <p className="text-white/25 text-sm py-6 text-center">No videos on this channel yet.</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {(data?.recent ?? []).map((v) => (
                  <li key={v.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                    <a href={v.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                      {v.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={v.thumbnail} alt="" className="w-28 aspect-video object-cover rounded-lg bg-white/5" />
                      ) : (
                        <div className="w-28 aspect-video rounded-lg bg-white/5" />
                      )}
                    </a>
                    <div className="min-w-0 flex-1">
                      <a href={v.url} target="_blank" rel="noopener noreferrer"
                        className="text-white/85 text-sm font-medium hover:text-white line-clamp-2 flex items-start gap-1.5">
                        {v.title}
                        <ExternalLink className="w-3 h-3 mt-1 shrink-0 text-white/30" />
                      </a>
                      <p className="text-white/30 text-xs mt-1 flex items-center gap-2">
                        {ago(v.publishedAt)}
                        {v.viaSocialHub && (
                          <span className="flex items-center gap-1 text-violet-300/80 bg-violet-500/10 px-1.5 py-0.5 rounded">
                            <Sparkles className="w-3 h-3" /> via SocialHub
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="hidden sm:flex items-center gap-4 text-xs text-white/60 tabular-nums shrink-0">
                      <span className="flex items-center gap-1" title="Views"><Eye className="w-3.5 h-3.5 text-white/30" />{formatNumber(v.views)}</span>
                      <span className="flex items-center gap-1" title="Likes"><Heart className="w-3.5 h-3.5 text-white/30" />{formatNumber(v.likes)}</span>
                      <span className="flex items-center gap-1" title="Comments"><MessageCircle className="w-3.5 h-3.5 text-white/30" />{formatNumber(v.comments)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
