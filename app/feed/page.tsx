"use client";

import { useEffect, useState } from "react";
import { Lightbulb, Sparkles, TrendingUp, Gift, Megaphone } from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import type { EngagementFeedItem } from "@/types/db";

const itemIcon: Record<EngagementFeedItem["item_type"], typeof Lightbulb> = {
  tip: Lightbulb,
  opportunity: Sparkles,
  investment: TrendingUp,
  recommendation: Megaphone,
  reward: Gift,
};

const itemColor: Record<EngagementFeedItem["item_type"], string> = {
  tip: "text-warning bg-warning/15",
  opportunity: "text-accent bg-accent/15",
  investment: "text-success bg-success/15",
  recommendation: "text-primary bg-primary/15",
  reward: "text-pink-400 bg-pink-400/15",
};

export default function FeedPage() {
  const [feed, setFeed] = useState<EngagementFeedItem[] | null>(null);

  useEffect(() => {
    fetch("/api/feed")
      .then((res) => res.json())
      .then((data) => setFeed(data.feed ?? []));
  }, []);

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold">Your daily feed</h1>
        <p className="text-sm text-muted mt-1">
          Tips, opportunities, and rewards your Twin picked out for today.
        </p>
      </div>

      {feed === null && (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 bg-surface2 rounded-2xl animate-pulse" />
          ))}
        </div>
      )}

      {feed?.length === 0 && (
        <p className="text-sm text-muted">Nothing new today — check back tomorrow.</p>
      )}

      <div className="space-y-3">
        {feed?.map((item) => {
          const Icon = itemIcon[item.item_type];
          return (
            <Card key={item.id}>
              <CardContent className="p-4 flex items-start gap-3.5">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${itemColor[item.item_type]}`}>
                  <Icon size={17} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="text-xs text-muted mt-1 leading-relaxed">{item.body}</p>
                </div>
                {item.action_label && (
                  <Button variant="secondary" size="sm" className="shrink-0">
                    {item.action_label}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
