import { Caveat, Open_Sans } from "next/font/google";

/**
 * Fonts for the committee presentation's "notebook" look
 * (components/committee/SocialFormPresentation.tsx). Self-hosted by next/font,
 * so they also work offline. Open Sans for all content (easy to read on a
 * projector); the Caveat handwriting only for titles.
 */
export const bodyFont = Open_Sans({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-body", display: "swap" });
export const titleFont = Caveat({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-title", display: "swap" });
