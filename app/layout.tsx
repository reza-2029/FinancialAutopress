import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import Nav from "@/components/Nav";

export const metadata: Metadata = {
  title: "Bellwether",
  description: "Survey questions fielded by Flashpoint.AI, with results on the page.",
};

/**
 * Colour tokens live here so every page shares them.
 *
 * `color` must be set EXPLICITLY on body: a dark --panel on an input with
 * `color: inherit` inherits the user agent's default black, which is invisible
 * against it. `color-scheme` additionally tells the browser to render form
 * controls, scrollbars and caret in the matching theme.
 */
const globalCss = `
  :root {
    color-scheme: light;
    --bg: #ffffff;
    --fg: #16181d;
    --line: #d8d8d8;
    --panel: #fafafa;
    --muted: #5c6370;
    --accent: #1a5fb4;
    --danger: #c01c28;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      color-scheme: dark;
      --bg: #0e0f11;
      --fg: #eceef2;
      --line: #2e3238;
      --panel: #17191d;
      --muted: #9aa1ad;
      --accent: #78aeed;
      --danger: #ff7b72;
    }
  }
  :root[data-theme="dark"] {
    color-scheme: dark;
    --bg: #0e0f11;
    --fg: #eceef2;
    --line: #2e3238;
    --panel: #17191d;
    --muted: #9aa1ad;
    --accent: #78aeed;
    --danger: #ff7b72;
  }

  html { background: var(--bg); }
  body {
    background: var(--bg);
    color: var(--fg);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    max-width: 820px;
    margin: 0 auto;
    padding: 3rem 1rem;
    line-height: 1.6;
  }
  @media (max-width: 640px) { body { padding: 2rem 1rem; } }
  a { color: var(--accent); }
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider>
    <html lang="en">
      <head>
        <style dangerouslySetInnerHTML={{ __html: globalCss }} />
      </head>
      <body>
        <Nav />
        {children}
      </body>
    </html>
    </ClerkProvider>
  );
}
