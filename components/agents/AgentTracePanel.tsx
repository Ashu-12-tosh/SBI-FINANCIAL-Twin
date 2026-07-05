"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ArrowDown, CheckCircle, AlertCircle, SkipForward, Zap, Clock, Cpu } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { AgentTrace, AgentName } from "@/types/agent";

const AGENT_LABELS: Record<AgentName, string> = {
  router: "Intent Router",
  spending_analysis: "Spending Analysis",
  product_recommendation: "Product Recommender",
  goal_planning: "Goal Planner",
  digital_adoption: "Digital Adoption",
  engagement: "Engagement",
  response_synthesizer: "Response Synthesizer",
  budget_optimization: "Budget Optimizer",
  home_loan_eligibility: "Home Loan Eligibility",
  investment_planning: "Investment Planner",
  retirement_advisor: "Retirement Advisor",
  risk_assessment: "Risk Assessment",
  affordability_check: "Affordability Check",
  spending_impact: "Spending Impact",
  debt_analysis: "Debt Analysis",
};

const AGENT_COLORS: Record<AgentName, string> = {
  router: "bg-violet-500/15 border-violet-500/30 text-violet-400",
  spending_analysis: "bg-blue-500/15 border-blue-500/30 text-blue-400",
  product_recommendation: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
  goal_planning: "bg-amber-500/15 border-amber-500/30 text-amber-400",
  digital_adoption: "bg-sky-500/15 border-sky-500/30 text-sky-400",
  engagement: "bg-pink-500/15 border-pink-500/30 text-pink-400",
  response_synthesizer: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400",
  budget_optimization: "bg-teal-500/15 border-teal-500/30 text-teal-400",
  home_loan_eligibility: "bg-orange-500/15 border-orange-500/30 text-orange-400",
  investment_planning: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400",
  retirement_advisor: "bg-purple-500/15 border-purple-500/30 text-purple-400",
  risk_assessment: "bg-rose-500/15 border-rose-500/30 text-rose-400",
  affordability_check: "bg-lime-500/15 border-lime-500/30 text-lime-400",
  spending_impact: "bg-fuchsia-500/15 border-fuchsia-500/30 text-fuchsia-400",
  debt_analysis: "bg-red-500/15 border-red-500/30 text-red-400",
};

function ConfidenceBadge({ value }: { value: number }) {
  const color =
    value >= 90
      ? "bg-emerald-500/20 text-emerald-400"
      : value >= 70
      ? "bg-sky-500/20 text-sky-400"
      : "bg-amber-500/20 text-amber-400";
  return (
    <span className={cn("text-[10px] font-semibold px-1.5 py-0.5 rounded-full", color)}>
      {value}% confidence
    </span>
  );
}

function StatusIcon({ status }: { status: AgentTrace["status"] }) {
  if (status === "success")
    return <CheckCircle size={12} className="text-emerald-400 shrink-0" />;
  if (status === "fallback")
    return <AlertCircle size={12} className="text-amber-400 shrink-0" />;
  return <SkipForward size={12} className="text-muted-foreground shrink-0" />;
}

function TraceCard({ trace, expanded, onToggle }: {
  trace: AgentTrace;
  expanded: boolean;
  onToggle: () => void;
}) {
  const colorClass = AGENT_COLORS[trace.agent] ?? "bg-surface2 border-border text-foreground";
  const label = AGENT_LABELS[trace.agent] ?? trace.agent;

  return (
    <div className={cn("rounded-xl border px-3 py-2 text-xs", colorClass)}>
      {/* Header row */}
      <div className="flex items-center gap-2">
        <StatusIcon status={trace.status} />
        <span className="font-semibold flex-1 truncate">{label}</span>
        {trace.confidence !== undefined && <ConfidenceBadge value={trace.confidence} />}
        {trace.geminiUsed && (
          <span className="flex items-center gap-0.5 text-[10px] opacity-60">
            <Zap size={9} />AI
          </span>
        )}
        <span className="text-[10px] opacity-50 flex items-center gap-0.5 shrink-0">
          <Clock size={9} />{trace.durationMs}ms
        </span>
        <button
          onClick={onToggle}
          className="opacity-50 hover:opacity-100 transition-opacity shrink-0"
          aria-label={expanded ? "Collapse" : "Expand"}
        >
          {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </button>
      </div>

      {/* Output summary — always visible */}
      {trace.outputSummary && (
        <p className="mt-1 text-[10px] opacity-70 leading-snug truncate">
          {trace.outputSummary}
        </p>
      )}

      {/* Expanded details */}
      {expanded && (
        <div className="mt-2 pt-2 border-t border-current/10 space-y-1.5">
          <p className="text-[10px] leading-snug opacity-80">{trace.reasoning}</p>
          {trace.selectionReason && trace.selectionReason !== trace.reasoning && (
            <p className="text-[10px] leading-snug opacity-60 italic">{trace.selectionReason}</p>
          )}
          {trace.modelUsed && (
            <div className="flex items-center gap-1 text-[10px] opacity-50">
              <Cpu size={9} />
              <span>{trace.modelUsed}</span>
              {trace.tokenCount !== undefined && <span>· {trace.tokenCount} tokens</span>}
            </div>
          )}
          {trace.errorReason && (
            <p className="text-[10px] text-amber-400/80 italic">{trace.errorReason}</p>
          )}
        </div>
      )}
    </div>
  );
}

interface AgentTracePanelProps {
  traces: AgentTrace[];
}

export function AgentTracePanel({ traces }: AgentTracePanelProps) {
  const [expandedAgents, setExpandedAgents] = useState<Set<string>>(new Set());
  const [panelExpanded, setPanelExpanded] = useState(false);

  if (!traces || traces.length === 0) return null;

  // Order: router → middle agents → synthesizer
  const routerTrace = traces.find((t) => t.agent === "router");
  const synthTrace = traces.find((t) => t.agent === "response_synthesizer");
  const middleTraces = traces.filter(
    (t) => t.agent !== "router" && t.agent !== "response_synthesizer"
  );
  const orderedTraces = [
    ...(routerTrace ? [routerTrace] : []),
    ...middleTraces,
    ...(synthTrace ? [synthTrace] : []),
  ];

  const totalTokens = traces.reduce((s, t) => s + (t.tokenCount ?? 0), 0);
  const totalMs = traces.reduce((s, t) => s + t.durationMs, 0);
  const successCount = traces.filter((t) => t.status === "success").length;

  const toggle = (agent: string) => {
    setExpandedAgents((prev) => {
      const next = new Set(prev);
      next.has(agent) ? next.delete(agent) : next.add(agent);
      return next;
    });
  };

  return (
    <div className="mt-3 rounded-2xl border border-border bg-surface/50 overflow-hidden text-xs">
      {/* Header */}
      <button
        onClick={() => setPanelExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 hover:bg-surface2/50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Cpu size={13} className="text-primary" />
          <span className="font-semibold text-foreground/80">Agent Pipeline</span>
          <span className="text-[10px] bg-surface2 rounded-full px-2 py-0.5 text-muted-foreground">
            {traces.length} agents
          </span>
        </div>
        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
          <span>{successCount}/{traces.length} AI</span>
          {totalMs > 0 && <span>{(totalMs / 1000).toFixed(1)}s</span>}
          {totalTokens > 0 && <span>{totalTokens.toLocaleString()} tokens</span>}
          {panelExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </div>
      </button>

      {/* Expanded trace list */}
      {panelExpanded && (
        <div className="px-3 pb-3 space-y-1">
          {orderedTraces.map((trace, i) => (
            <div key={`${trace.agent}-${i}`}>
              <TraceCard
                trace={trace}
                expanded={expandedAgents.has(trace.agent)}
                onToggle={() => toggle(trace.agent)}
              />
              {i < orderedTraces.length - 1 && (
                <div className="flex justify-center my-0.5">
                  <ArrowDown size={10} className="text-muted-foreground/40" />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
