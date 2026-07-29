import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        pixel: ['"Press Start 2P"', "monospace"],
        body: ['"Inter"', "system-ui", "sans-serif"],
      },
      colors: {
        // Semantic tokens read from CSS custom properties (see §3.3 global.css).
        // Tailwind classes like bg-bg, text-ink, border-ink resolve to the
        // current data-heat palette at runtime.
        bg: "var(--bg)",
        primary: "var(--primary)",
        secondary: "var(--secondary)",
        ink: "var(--ink)",
        "card-bg": "var(--card-bg)",
        "accent-warm": "var(--accent-warm)",
      },
      boxShadow: {
        // Hard offset, zero blur — the poster/sticker look (§3.2). Never soft.
        hard: "6px 6px 0 #000",
        "hard-sm": "4px 4px 0 #000",
        "hard-pressed": "2px 2px 0 #000",
      },
      keyframes: {
        flicker: {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "45%": { opacity: "0.82", transform: "scale(1.04)" },
          "70%": { opacity: "0.92", transform: "scale(0.98)" },
        },
      },
      animation: {
        flicker: "flicker 0.9s ease-in-out infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
