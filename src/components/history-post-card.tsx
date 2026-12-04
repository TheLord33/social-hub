"use client";
import { CheckCircle2, XCircle, ExternalLink, Clock } from "lucide-react";
import { PlatformIcon } from "./platform-icon";
import { PLATFORMS, type Platform } from "@/lib/data";
import type { HistoryItem } from "@/lib/history-types";
import { cn, formatDate } from "@/lib/utils";

const isPlatform = (p: string): p is Platform => PLATFORMS.some((c) => c.id === p);
const platformName = (p: string) => PLATFORMS.find((c) => c.id === p)?.name ?? p;

/** A post SocialHub actually published, with each platform's outcome and link. */
export function HistoryPostCard({ post }: { post: HistoryItem }) {
  const ok = post.results.filter((r) => r.success).length;
  const status = ok === post.results.length ? "published" : ok > 0 ? "partial" : "failed";

  return (
    <div className="bg-white/[0.03] border border-white/[0.07] rounded-2xl p-5 hover:bg-white/[0.05] transition-all duration-200 hover:border-white/[0.12] flex flex-col">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 flex-wrap">
          {post.platforms.filter(isPlatform).map((p) => (
            <PlatformIcon key={p} platform={p} size="sm" />
          ))}
        </div>
        <div
          className={cn(
            "flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full shrink-0",
            status === "published" && "text-emerald-400 bg-emerald-400/10",
            status === "partial" && "text-amber-400 bg-amber-400/10",
            status === "failed" && "text-red-400 bg-red-400/10"
          )}
          title={new Date(post.publishedAt).toLocaleString()}
        >
          {status === "failed" ? <XCircle className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
          {formatDate(new Date(post.publishedAt))}
        </div>
      </div>

      <p className="text-white/80 text-sm leading-relaxed line-clamp-3 mb-4">{post.content}</p>

      <ul className="mt-auto pt-3 border-t border-white/5 space-y-1.5">
        {post.results.map((r, i) => (
          <li key={`${r.platform}-${i}`} className="flex items-center gap-2 text-xs min-w-0">
            {r.success ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
            )}
            <span className="text-white/60 shrink-0">{platformName(r.platform)}</span>
            {r.success ? (
              r.url ? (
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-auto flex items-center gap-1 text-violet-400 hover:text-violet-300"
                >
                  View post <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <span className="ml-auto text-white/30">Posted</span>
              )
            ) : (
              <span className="ml-auto text-red-300/70 truncate" title={r.error}>
                {r.error ?? "Failed"}
              </span>
            )}
          </li>
        ))}
      </ul>

      {post.source === "scheduled" && (
        <p className="flex items-center gap-1 text-white/25 text-xs mt-3">
          <Clock className="w-3 h-3" /> Scheduled post
        </p>
      )}
    </div>
  );
}
