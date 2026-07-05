"use client";

import { useEffect, useRef } from "react";
import { useChatStore } from "@/store/chatStore";
import { MessageBubble } from "./MessageBubble";
import { ThinkingIndicator } from "./ThinkingIndicator";
import { ChatInput } from "./ChatInput";
import { StarterPrompts } from "./StarterPrompts";
import { RecommendationRail } from "./RecommendationRail";

export function ChatWindow() {
  const { messages, isThinking, sendMessage } = useChatStore();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, isThinking]);

  return (
    <div className="flex flex-col h-screen">
      <div className="h-16 flex items-center px-6 border-b border-border shrink-0">
        <h1 className="text-base font-semibold">Ask Twin</h1>
      </div>

      <RecommendationRail />

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {messages.length === 0 ? (
          <StarterPrompts onSelect={sendMessage} />
        ) : (
          <>
            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} />
            ))}
            {isThinking && <ThinkingIndicator />}
          </>
        )}
      </div>

      <ChatInput onSend={sendMessage} disabled={isThinking} />
    </div>
  );
}
