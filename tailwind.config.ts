import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#0B0E14",
        foreground: "#E6E9F0",
        surface: "#12161F",
        surface2: "#1A1F2B",
        border: "#252B38",
        primary: {
          DEFAULT: "#5B8DEF",
          foreground: "#FFFFFF",
        },
        accent: {
          DEFAULT: "#7C5CFC",
          foreground: "#FFFFFF",
        },
        success: "#22C55E",
        warning: "#F5A623",
        danger: "#EF4444",
        muted: "#8B93A7",
      },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.5rem",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 40px -10px rgba(91, 141, 239, 0.35)",
        card: "0 4px 24px -4px rgba(0,0,0,0.4)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.6" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.4s ease-out forwards",
        "pulse-soft": "pulse-soft 2s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
