/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}", "./features/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#c0dbf7",
        surface: "#F1E4D1",
        primaryText: "#121212",
        secondaryText: "#121212",
        color:"#c0dbf7",
       
        brand: "#162660",
        brandPressed: "#c0dbf7",
        positive: "#357650",
        warning: "#F59E0B", // Muted amber
        error: "#A84D4D"
      }
    },
  },
  plugins: [],
  presets: [require("nativewind/preset")],
}
