import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { WebsiteAnalytics } from "@/components/website-analytics";
import { YouTubeStats } from "@/components/youtube-stats";
import { SocialStats } from "@/components/social-stats";

// Every section loads real numbers and hides itself when its account isn't connected.
export default function Analytics() {
  return (
    <div className="px-4 py-6 lg:px-8 lg:py-8 max-w-7xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Analytics</h1>
        <p className="text-white/40 text-sm mt-1">
          Live numbers from your website and connected platforms
        </p>
      </div>

      <WebsiteAnalytics />

      <YouTubeStats />

      <SocialStats platform="facebook" />

      <SocialStats platform="instagram" />

      <p className="text-white/30 text-sm text-center py-6 border-t border-white/5">
        Sections appear for connected YouTube, Facebook and Instagram accounts.{" "}
        <Link href="/accounts" className="inline-flex items-center gap-1 text-violet-400 hover:text-violet-300">
          Manage accounts <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </p>
    </div>
  );
}
