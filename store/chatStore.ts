import { create } from "zustand";
import type { AgentTrace } from "@/types/agent";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  intent?: string[];
  traces?: AgentTrace[];
  isError?: boolean;
}

interface ChatStore {
  messages: ChatMessage[];
  isThinking: boolean;
  sendMessage: (text: string) => Promise<void>;
  clearChat: () => void;
}

const STARTER_PROMPTS = [
  "How much did I spend this month?",
  "Can I afford a bike?",
  "Should I open an FD?",
  "Where am I overspending?",
];

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const useChatStore = create<ChatStore>((set, get) => ({
  messages: [],
  isThinking: false,

  sendMessage: async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const userMessage: ChatMessage = {
      id: makeId(),
      role: "user",
      content: trimmed,
      timestamp: Date.now(),
    };

    set((state) => ({
      messages: [...state.messages, userMessage],
      isThinking: true,
    }));

    try {
      const recentTurns = get()
        .messages.slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, history: recentTurns }),
      });

      if (!res.ok) throw new Error("Chat request failed");
      const data = await res.json();

      const assistantMessage: ChatMessage = {
        id: makeId(),
        role: "assistant",
        content: data.reply,
        timestamp: Date.now(),
        intent: data.intent,
        traces: data.traces,
      };

      set((state) => ({
        messages: [...state.messages, assistantMessage],
        isThinking: false,
      }));
    } catch (err) {
      const errorMessage: ChatMessage = {
        id: makeId(),
        role: "assistant",
        content: "I couldn't reach my reasoning engine just now. Please try again.",
        timestamp: Date.now(),
        isError: true,
      };
      set((state) => ({
        messages: [...state.messages, errorMessage],
        isThinking: false,
      }));
    }
  },

  clearChat: () => set({ messages: [] }),
}));

export { STARTER_PROMPTS };
