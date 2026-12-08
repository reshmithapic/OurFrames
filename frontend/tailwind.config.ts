import type { Config } from "tailwindcss";

// Design tokens live here so every page shares one palette and type scale.
// Warm photo-album look: terracotta brand colour on cream, serif display headings.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#fff5ee",
          100: "#ffe6d5",
          200: "#fbcaa9",
          500: "#e8693c",
          600: "#d4552b",
          700: "#a8421f",
        },
        cream: { 50: "#fffdf9", 100: "#fbf6ee", 200: "#f4ebdd" },
        sage: { 100: "#e3eadb", 600: "#5b7a52" },
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "Georgia", "serif"],
      },
      keyframes: {
        scan: { "0%, 100%": { top: "8%" }, "50%": { top: "88%" } },
      },
      animation: { scan: "scan 1.6s ease-in-out infinite" },
      boxShadow: {
        soft: "0 1px 2px rgb(60 40 20 / 0.05), 0 8px 24px -8px rgb(60 40 20 / 0.12)",
        lift: "0 2px 4px rgb(60 40 20 / 0.06), 0 16px 32px -12px rgb(60 40 20 / 0.22)",
      },
    },
  },
  plugins: [],
};

export default config;
