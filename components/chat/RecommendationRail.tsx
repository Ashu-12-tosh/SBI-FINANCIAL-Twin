"use client";

import { useEffect } from "react";
import { Sparkles } from "lucide-react";
import { useRecommendationsStore } from "@/store/recommendationsStore";
import { RecommendationCard } from "./RecommendationCard";

export function RecommendationRail() {
  const { recommendations, loading, fetchRecommendations } = useRecommendationsStore();

  useEffect(() => {
    fetchRecommendations();
  }, [fetchRecommendations]);

  if (loading) {
    return (
      <div className="flex gap-3 px-4 py-3 overflow-x-auto">
        {[0, 1, 2].map((i) => (
          <div key={i} className="w-72 h-32 rounded-2xl bg-surface2 animate-pulse shrink-0" />
        ))}
      </div>
    );
  }

  if (recommendations.length === 0) return null;

  return (
    <div className="border-b border-border bg-surface/40">
      <div className="flex items-center gap-1.5 px-4 pt-3 text-xs font-medium text-muted uppercase tracking-wide">
        <Sparkles size={13} className="text-accent" />
        Recommended for you
      </div>
      <div className="flex gap-3 px-4 py-3 overflow-x-auto">
        {recommendations.map((rec, i) => (
          <RecommendationCard key={`${rec.product}-${i}`} rec={rec} />
        ))}
      </div>
    </div>
  );
}
