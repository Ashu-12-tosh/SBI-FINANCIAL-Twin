"use client";

import { AlertTriangle, Info, CheckCircle2, X, Sparkles } from "lucide-react";
import { useDashboardStore } from "@/store/dashboardStore";
import type { Alert } from "@/types/db";
import { cn } from "@/lib/utils/cn";

const severityConfig: Record<
  Alert["severity"],
  { icon: typeof Info; border: string; iconColor: string }
> = {
  info: { icon: Info, border: "border-primary/30", iconColor: "text-primary" },
  warning: { icon: AlertTriangle, border: "border-warning/30", iconColor: "text-warning" },
  success: { icon: CheckCircle2, border: "border-success/30", iconColor: "text-success" },
  critical: { icon: AlertTriangle, border: "border-danger/30", iconColor: "text-danger" },
};

interface AlertBannerProps {
  alerts: Alert[];
}

export function AlertBanner({ alerts }: AlertBannerProps) {
  const dismissAlert = useDashboardStore((s) => s.dismissAlert);

  if (alerts.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs font-medium text-muted uppercase tracking-wide">
        <Sparkles size={13} className="text-accent" />
        Your Twin noticed this
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {alerts.map((alert) => {
          const config = severityConfig[alert.severity];
          const Icon = config.icon;
          return (
            <div
              key={alert.id}
              className={cn(
                "flex items-start gap-3 rounded-xl border bg-surface p-3.5 animate-fade-up",
                config.border
              )}
            >
              <Icon size={18} className={cn("shrink-0 mt-0.5", config.iconColor)} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{alert.title}</p>
                <p className="text-xs text-muted mt-0.5">{alert.message}</p>
              </div>
              <button
                onClick={() => dismissAlert(alert.id)}
                className="text-muted hover:text-foreground shrink-0 mt-0.5"
                aria-label="Dismiss alert"
              >
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
