"use client";

import { useState } from "react";
import { Sparkles, AlertCircle } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils/cn";
import { AgentTracePanel } from "@/components/agents/AgentTracePanel";
import type { ChatMessage } from "@/store/chatStore";
import type { Components } from "react-markdown";

const markdownComponents: Components = {
  h2: ({ children }) => (
    <h2 className="text-sm font-bold mt-3 mb-1 text-foreground first:mt-0">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-xs font-semibold mt-2 mb-0.5 text-foreground/80">{children}</h3>
  ),
  p: ({ children }) => (
    <p className="text-sm leading-relaxed mb-1.5 last:mb-0">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="my-1.5 space-y-0.5 list-none pl-0">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-1.5 space-y-0.5 list-decimal pl-4">{children}</ol>
  ),
  li: ({ children }) => (
    <li className="text-sm leading-relaxed flex gap-1.5">
      <span className="shrink-0 mt-0.5 text-primary">–</span>
      <span>{children}</span>
    </li>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  code: ({ children }) => (
    <code className="bg-surface2 rounded px-1 py-0.5 text-xs font-mono">{children}</code>
  ),
  hr: () => <hr className="border-border my-2" />,
};

function MarkdownContent({ content }: { content: string }) {
  return (
    <div className="text-sm leading-relaxed text-foreground/90">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {content}
      </ReactMarkdown>
    </div>
  );
}

export function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  const [showTrace, setShowTrace] = useState(false);
  const hasTraces = !isUser && message.traces && message.traces.length > 0;

  return (
    <div className={cn("flex gap-3 animate-fade-up", isUser && "flex-row-reverse")}>
      {/* Avatar */}
      <div
        className={cn(
          "w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5",
          isUser ? "bg-surface2" : "bg-gradient-to-br from-primary to-accent"
        )}
      >
        {isUser ? (
          <span className="text-xs font-medium">You</span>
        ) : message.isError ? (
          <AlertCircle size={15} className="text-white" />
        ) : (
          <Sparkles size={15} className="text-white" />
        )}
      </div>

      {/* Bubble */}
      <div className={cn("max-w-[80%] flex flex-col", isUser && "items-end")}>
        <div
          className={cn(
            "rounded-2xl px-4 py-3 text-sm leading-relaxed",
            isUser
              ? "bg-primary text-primary-foreground rounded-tr-sm"
              : "bg-surface border border-border rounded-tl-sm",
            message.isError && "border-danger/40 text-danger"
          )}
        >
          {isUser ? (
            <span>{message.content}</span>
          ) : (
            <MarkdownContent content={message.content} />
          )}
        </div>

        {/* Agent badges + trace toggle */}
        {hasTraces && !isUser && (
          <div className="mt-1 px-1 w-full">
            <button
              onClick={() => setShowTrace((v) => !v)}
              className="text-[10px] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
            >
              <Sparkles size={9} />
              {showTrace ? "Hide" : "Show"} agent pipeline ({message.traces!.length} agents)
            </button>
            {showTrace && <AgentTracePanel traces={message.traces!} />}
          </div>
        )}
      </div>
    </div>
  );
}
