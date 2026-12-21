import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: {
          50: "#FCFAF6",
          100: "#F7F4EC",
          200: "#EDE8DC",
          300: "#DDD6C5",
        },
        forest: {
          50: "#EDF5F1",
          100: "#D5E8DF",
          200: "#AECFC0",
          500: "#246B53",
          600: "#1B5340",
          700: "#154233",
          800: "#0F3025",
          900: "#0A2019",
        },
        ink: {
          900: "#181C19",
          700: "#353B37",
          500: "#5E6661",
          400: "#666D68",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 48, 37, 0.04), 0 4px 14px rgba(15, 48, 37, 0.04)",
        lift: "0 10px 30px -10px rgba(15, 48, 37, 0.14)",
      },
    },
  },
  plugins: [],
};

export default config;
