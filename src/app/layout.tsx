import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { LiveTicker } from "@/components/LiveTicker";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { getPublishedNews } from "@/lib/content-service";
import { getSiteUrl, toAbsoluteUrl } from "@/lib/site-url";
import type { LiveTickerItem } from "@/types/content";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const siteUrl = getSiteUrl();
const defaultOgImage = toAbsoluteUrl("/images/editorial-hero.jpg");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "SüperZeka.club — Gürültüsüz Yapay Zeka Gazeteciliği",
    template: "%s • SüperZeka.club",
  },
  description:
    "24+ birincil kaynaktan çapraz doğrulanmış yapay zeka gündemi. Her haberde Sade Anlatım ve Derin Analiz.",
  openGraph: {
    type: "website",
    locale: "tr_TR",
    url: siteUrl,
    siteName: "SüperZeka.club",
    title: "SüperZeka.club — Gürültüsüz Yapay Zeka Gazeteciliği",
    description:
      "24+ birincil kaynaktan çapraz doğrulanmış yapay zeka gündemi. Her haberde Sade Anlatım ve Derin Analiz.",
    images: [
      {
        url: defaultOgImage,
        width: 1200,
        height: 675,
        alt: "SüperZeka.club — Gürültüsüz Yapay Zeka Gazeteciliği",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@superzekaclub",
    creator: "@superzekaclub",
    title: "SüperZeka.club — Gürültüsüz Yapay Zeka Gazeteciliği",
    description:
      "24+ birincil kaynaktan çapraz doğrulanmış yapay zeka gündemi. Her haberde Sade Anlatım ve Derin Analiz.",
    images: [defaultOgImage],
  },
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('superzeka-theme');
    if (stored === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let tickerItems: LiveTickerItem[] = [];
  try {
    const liveNews = await getPublishedNews({ allowMockFallback: false });
    tickerItems = liveNews.slice(0, 6).map((article) => ({
      id: article.id,
      label: "CANLI NABIZ",
      headline: article.title,
      time: article.publishedTime || article.publishedAt,
      source: article.deskLabel ?? article.category,
      href: `/nabiz/${article.slug}`,
    }));
  } catch {
    tickerItems = [];
  }

  const todayLabel = new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());

  return (
    <html
      lang="tr"
      suppressHydrationWarning
      className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased">
        <ThemeProvider>
          <div className="flex min-h-screen flex-col">
            <LiveTicker items={tickerItems} todayLabel={todayLabel} />
            <Header />
            <main className="flex-1">{children}</main>
            <Footer />
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
