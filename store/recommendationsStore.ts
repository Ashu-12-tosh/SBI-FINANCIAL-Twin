import { create } from "zustand";
import type { ProductRecommendation } from "@/types/agent";

interface RecommendationsStore {
  recommendations: ProductRecommendation[];
  loading: boolean;
  fetched: boolean;
  fetchRecommendations: () => Promise<void>;
}

export const useRecommendationsStore = create<RecommendationsStore>((set, get) => ({
  recommendations: [],
  loading: false,
  fetched: false,

  fetchRecommendations: async () => {
    if (get().fetched || get().loading) return;
    set({ loading: true });
    try {
      const res = await fetch("/api/recommendations");
      if (!res.ok) throw new Error("Failed to load recommendations");
      const data = await res.json();
      set({ recommendations: data.recommendations, loading: false, fetched: true });
    } catch (err) {
      console.error(err);
      set({ loading: false });
    }
  },
}));
