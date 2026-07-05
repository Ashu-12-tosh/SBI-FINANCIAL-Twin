"use client";

import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type { FinancialHealthResult } from "@/lib/utils/financeMath";

const bandLabel: Record<FinancialHealthResult["band"], string> = {
  excellent: "Excellent",
  good: "Good",
  fair: "Fair",
  needs_attention: "Needs attention",
};

const bandColor: Record<FinancialHealthResult["band"], string> = {
  excellent: "#22C55E",
  good: "#5B8DEF",
  fair: "#F5A623",
  needs_attention: "#EF4444",
};

const bandBadgeVariant: Record<FinancialHealthResult["band"], "success" | "info" | "warning" | "critical"> = {
  excellent: "success",
  good: "info",
  fair: "warning",
  needs_attention: "critical",
};

interface HealthScoreCardProps {
  health: FinancialHealthResult;
  userName: string;
}

const RADIUS = 80;
const STROKE = 14;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
// 270-degree arc (gauge style), leaving a 90deg gap at the bottom
const ARC_FRACTION = 0.75;

export function HealthScoreCard({ health, userName }: HealthScoreCardProps) {
  const [animatedScore, setAnimatedScore] = useState(0);

  useEffect(() => {
    const target = health.score;
    const duration = 1100;
    const start = performance.now();

    function tick(now: number) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out-cubic
      setAnimatedScore(Math.round(eased * target));
      if (progress < 1) requestAnimationFrame(tick);
    }
    const raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [health.score]);

  const arcLength = CIRCUMFERENCE * ARC_FRACTION;
  const filledLength = (animatedScore / 100) * arcLength;
  const gapLength = CIRCUMFERENCE - arcLength;

  return (
    <Card className="bg-gradient-to-br from-surface to-surface2 relative overflow-hidden">
      <div
        className="absolute -top-24 -right-24 w-64 h-64 rounded-full opacity-20 blur-3xl"
        style={{ background: bandColor[health.band] }}
      />
      <CardContent className="p-6 relative">
        <div className="flex items-center justify-between mb-1">
          <p className="text-sm text-muted">Hi {userName.split(" ")[0]}, your</p>
          <Badge variant={bandBadgeVariant[health.band]}>{bandLabel[health.band]}</Badge>
        </div>
        <h2 className="text-lg font-semibold mb-4">Financial Health Score</h2>

        <div className="flex flex-col items-center">
          <svg
            viewBox="0 0 200 200"
            className="w-48 h-48 -rotate-[225deg]"
          >
            <circle
              cx="100"
              cy="100"
              r={RADIUS}
              fill="none"
              stroke="#1A1F2B"
              strokeWidth={STROKE}
              strokeDasharray={`${arcLength} ${gapLength}`}
              strokeLinecap="round"
            />
            <circle
              cx="100"
              cy="100"
              r={RADIUS}
              fill="none"
              stroke={bandColor[health.band]}
              strokeWidth={STROKE}
              strokeDasharray={`${filledLength} ${CIRCUMFERENCE - filledLength}`}
              strokeLinecap="round"
              style={{ transition: "stroke 0.3s ease" }}
            />
          </svg>
          <div className="absolute flex flex-col items-center mt-2">
            <span className="text-5xl font-bold tabular-nums">{animatedScore}</span>
            <span className="text-xs text-muted mt-1">out of 100</span>
          </div>
        </div>

        <p className="text-sm text-center text-muted mt-4 px-2">{health.verdict}</p>

        <div className="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-border">
          <div>
            <p className="text-xs text-muted">Savings rate</p>
            <p className="text-base font-semibold mt-0.5">
              {health.savingsRate.toFixed(1)}%
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">Debt-to-income</p>
            <p className="text-base font-semibold mt-0.5">
              {health.debtToIncomeRatio.toFixed(1)}%
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
