import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Self-hosted (from @fontsource) so builds never depend on fetching Google Fonts.
const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-inter", weight: "100 900", display: "swap",
});
const bodoni = localFont({
  src: [
    { path: "../../node_modules/@fontsource/bodoni-moda/files/bodoni-moda-latin-600-normal.woff2", weight: "600" },
    { path: "../../node_modules/@fontsource/bodoni-moda/files/bodoni-moda-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-bodoni", display: "swap",
});

export const metadata: Metadata = {
  title: { default: "TRYON AI | Virtual try-on for your existing online store", template: "%s | TRYON AI" },
  description: "Add AI virtual try-on to the store you already have. One script or plugin: no new store, no catalogue to rebuild.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#0e0d0f" }],
};

// Applies the saved or system theme before paint to avoid a flash.
const themeScript = `try{var t=localStorage.getItem('tryme-theme');var d=t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d)}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${bodoni.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
