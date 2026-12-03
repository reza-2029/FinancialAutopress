import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import Nav from "@/components/Nav";
import { clerkConfigured } from "@/lib/clerk-config";

export const metadata: Metadata = {
  title: "Financial Autopress",
  applicationName: "Financial Autopress",
  description: "Independent market intelligence, built from live investor surveys.",
  openGraph: {
    title: "Financial Autopress",
    description: "The autonomous market intelligence paper.",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Financial Autopress",
    description: "The autonomous market intelligence paper.",
  },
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
    --bg: #f4f1ea;
    --fg: #18212b;
    --line: #d6d1c7;
    --panel: #fbfaf7;
    --muted: #6d726e;
    --accent: #d4512b;
    --navy: #13283a;
    --danger: #b43b33;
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
    font-family: Arial, Helvetica, sans-serif;
    margin: 0;
    line-height: 1.55;
  }
  a { color: inherit; }
  .site-nav { background: var(--navy); color: #f7f3eb; }
  .nav-inner { max-width: 1180px; margin: 0 auto; padding: 1.15rem 1.5rem; display: flex; align-items: center; justify-content: space-between; gap: 1.5rem; }
  .wordmark { display: inline-flex; align-items: center; gap: .7rem; color: inherit; text-decoration: none; font-family: Georgia, 'Times New Roman', serif; font-size: 1.15rem; font-weight: 700; letter-spacing: -.02em; }
  .wordmark-mark { display: grid; place-items: center; width: 2rem; height: 2rem; border: 1px solid rgba(255,255,255,.6); color: #fff; font: 700 .75rem Arial, sans-serif; letter-spacing: -.08em; }
  .nav-meta { display: flex; align-items: center; gap: 1.5rem; color: rgba(247,243,235,.65); font-size: .68rem; letter-spacing: .1em; text-transform: uppercase; }
  .nav-admin { color: rgba(247,243,235,.75); text-decoration: none; border: 1px solid rgba(255,255,255,.25); padding: .3rem .6rem; font-size: .68rem; letter-spacing: .1em; text-transform: uppercase; }
  .nav-admin:hover { color: #fff; border-color: rgba(255,255,255,.5); }
    .wordmark { white-space: nowrap; }
  /* The masthead repeats this line immediately below, so on a narrow
     screen drop it rather than let it wrap the wordmark. */
  @media (max-width: 680px) { .nav-inner { padding: 1rem; } .nav-meta > span { display: none; } }
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const shell = (
    <html lang="en">
      <head>
        <style dangerouslySetInnerHTML={{ __html: globalCss }} />
      </head>
      <body>
        <Nav />
        {children}
      </body>
    </html>
  );

  // ClerkProvider needs a publishable key and throws without one. Wrapping the
  // whole tree in it unconditionally took the public site down on a deployment
  // that has no Clerk project, so it only goes on when Clerk is configured.
  return clerkConfigured() ? <ClerkProvider>{shell}</ClerkProvider> : shell;
}
