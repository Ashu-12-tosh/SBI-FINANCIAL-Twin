"use client";

import { useEffect, useState } from "react";
import { Smartphone, TrendingUp, PiggyBank, Shield, Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import type { AdoptionGap } from "@/types/agent";

const featureIcon: Record<AdoptionGap["feature"], typeof Smartphone> = {
  UPI: Smartphone,
  SIP: TrendingUp,
  FD: PiggyBank,
  Insurance: Shield,
};

export default function AdoptionPage() {
  const [gaps, setGaps] = useState<AdoptionGap[] | null>(null);
  const [activated, setActivated] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch("/api/adoption")
      .then((res) => res.json())
      .then((data) => setGaps(data.gaps ?? []));
  }, []);

  function handleActivate(feature: string) {
    // Demo-only optimistic state — wiring to a real activation flow is out
    // of scope for the hackathon build, but the interaction reads as real.
    setActivated((prev) => new Set(prev).add(feature));
  }

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold">Opportunities</h1>
        <p className="text-sm text-muted mt-1">
          Banking features your Twin noticed you haven't activated yet.
        </p>
      </div>

      {gaps === null && (
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-surface2 rounded-2xl animate-pulse" />
          ))}
        </div>
      )}

      {gaps?.length === 0 && (
        <Card>
          <CardContent className="p-6 text-center">
            <Sparkles size={24} className="text-success mx-auto mb-2" />
            <p className="text-sm">You're using every major feature. Nicely done.</p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {gaps?.map((gap) => {
          const Icon = featureIcon[gap.feature];
          const isActivated = activated.has(gap.feature);
          return (
            <Card key={gap.feature}>
              <CardContent className="p-5">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                    <Icon size={18} className="text-primary" />
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-sm">{gap.feature}</p>
                    <p className="text-xs text-muted mt-1 leading-relaxed">{gap.nudge}</p>
                  </div>
                </div>
                <Button
                  variant={isActivated ? "secondary" : "primary"}
                  size="sm"
                  className="w-full mt-4"
                  disabled={isActivated}
                  onClick={() => handleActivate(gap.feature)}
                >
                  {isActivated ? "Activated" : `Activate ${gap.feature}`}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
