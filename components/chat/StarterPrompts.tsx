import { STARTER_PROMPTS } from "@/store/chatStore";

export function StarterPrompts({ onSelect }: { onSelect: (text: string) => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-6">
      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-accent flex items-center justify-center mb-4">
        <span className="text-white font-bold">T</span>
      </div>
      <h2 className="text-lg font-semibold mb-1.5">Ask your Financial Twin</h2>
      <p className="text-sm text-muted mb-6 max-w-sm">
        I know your spending, accounts, and goals. Ask me anything.
      </p>
      <div className="flex flex-wrap gap-2 justify-center max-w-md">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            onClick={() => onSelect(prompt)}
            className="text-sm px-3.5 py-2 rounded-full border border-border bg-surface hover:bg-surface2 hover:border-primary/30 transition-colors"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
}
