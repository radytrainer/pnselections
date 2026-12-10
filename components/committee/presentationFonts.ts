import localFont from "next/font/local";

/**
 * Fonts for the committee presentation's "notebook" look
 * (components/committee/SocialFormPresentation.tsx). Bundled in app/fonts
 * (no download at build time) and self-hosted by next/font, so they also work offline. Open Sans for all content (easy to read on a
 * projector); the Caveat handwriting only for titles.
 */
export const bodyFont = localFont({
  src: [
    { path: "../../app/fonts/open-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../app/fonts/open-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../../app/fonts/open-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-body",
  display: "swap",
});
export const titleFont = localFont({
  src: [
    { path: "../../app/fonts/caveat-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../../app/fonts/caveat-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-title",
  display: "swap",
});
