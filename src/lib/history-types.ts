// Shape returned by GET /api/history (safe to import from client components).
export interface HistoryItem {
  id: string;
  content: string;
  platforms: string[];
  mediaType: string;
  publishedAt: string;
  source: "now" | "scheduled";
  results: { platform: string; success: boolean; url?: string; error?: string }[];
}

export interface HistoryResponse {
  total: number;
  published: number;
  items: HistoryItem[];
}
