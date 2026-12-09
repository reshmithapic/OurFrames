import type { Config } from "tailwindcss";

// Single source of truth for the soft neumorphic theme. Components use these semantic names, never raw hex.
// Surfaces (page, cards) share one cream; depth comes from paired dark/light shadows.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: { DEFAULT: "#EEE8DE", inset: "#EAE3D7" },
        ink: { DEFAULT: "#1F2A2B", muted: "#5C5548", disabled: "#8A8275" },
        accent: { DEFAULT: "#0F4E54", hover: "#0A3A3F", soft: "#D6E6E2" },
        danger: { DEFAULT: "#B3261E", soft: "#F6DAD7" },
        warning: { DEFAULT: "#8A5A00", soft: "#F7E7C4" },
        shadow: { dark: "#D3C9B9", light: "#FFFFFF" },
        line: "#CFC4B3",
      },
      fontFamily: {
        sans: ["var(--font-manrope)", "system-ui", "sans-serif"],
      },
      borderRadius: { card: "28px", panel: "20px", well: "22px" },
      boxShadow: {
        raised: "8px 8px 18px #D3C9B9, -8px -8px 18px #FFFFFF",
        "raised-sm": "4px 4px 10px #D3C9B9, -4px -4px 10px #FFFFFF",
        "raised-lg": "11px 11px 22px #D3C9B9, -11px -11px 22px #FFFFFF",
        inset: "inset 5px 5px 10px #D3C9B9, inset -5px -5px 10px #FFFFFF",
        "inset-sm": "inset 2px 2px 4px #D3C9B9, inset -2px -2px 4px #FFFFFF",
        pressed: "inset 3px 3px 7px #D3C9B9, inset -3px -3px 7px #FFFFFF",
        "pressed-accent": "inset 3px 3px 7px rgb(0 0 0 / 0.35), inset -2px -2px 6px rgb(255 255 255 / 0.12)",
      },
      keyframes: {
        scan: { "0%, 100%": { top: "8%" }, "50%": { top: "88%" } },
        "fade-in": { from: { opacity: "0", transform: "translateY(-6px)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: { scan: "scan 1.6s ease-in-out infinite", "fade-in": "fade-in 220ms ease-out both" },
    },
  },
  plugins: [],
};

export default config;
