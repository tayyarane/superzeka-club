import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { LiveTicker } from "@/components/LiveTicker";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { getPublishedNews } from "@/lib/content-service";
import {
  BRAND_DEFAULT_DESCRIPTION,
  BRAND_NAME,
  BRAND_X_URL,
} from "@/lib/brand-constants";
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
  description: BRAND_DEFAULT_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "tr_TR",
    url: siteUrl,
    siteName: BRAND_NAME,
    title: "SüperZeka.club — Gürültüsüz Yapay Zeka Gazeteciliği",
    description: BRAND_DEFAULT_DESCRIPTION,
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
    site: "@SuperZekaClub",
    creator: "@SuperZekaClub",
    title: "SüperZeka.club — Gürültüsüz Yapay Zeka Gazeteciliği",
    description: BRAND_DEFAULT_DESCRIPTION,
    images: [defaultOgImage],
  },
};

const siteStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      url: siteUrl,
      name: BRAND_NAME,
      description: BRAND_DEFAULT_DESCRIPTION,
      inLanguage: "tr-TR",
      publisher: {
        "@id": `${siteUrl}/#organization`,
      },
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${siteUrl}/nabiz?q={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "NewsMediaOrganization",
      "@id": `${siteUrl}/#organization`,
      name: BRAND_NAME,
      url: siteUrl,
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl}/icon.png`,
        width: 512,
        height: 512,
      },
      sameAs: [BRAND_X_URL],
      publishingPrinciples: `${siteUrl}/kunye`,
      masthead: `${siteUrl}/kunye`,
    },
  ],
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(siteStructuredData).replace(/</g, "\\u003c"),
          }}
        />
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
