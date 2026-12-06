import type { Metadata, Viewport } from 'next';
import {
  Inter,
  Montserrat,
  Poppins,
  Caveat,
} from 'next/font/google';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { Navbar } from '@/components/navbar';
import { Footer } from '@/components/footer';
import { AiChatWidget } from '@/components/chatbot';
import { ThemeProvider } from '@/components/themeprovider';
import { CookieConsent } from '@/components/cookies';
import { FeedbackToasts } from '@/components/ui/feedback-toasts';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { VisitorTracker } from '@/components/visitors';
import { LoginDeviceTracker } from '@/components/trackdevices';
import { AccountSuspensionGate } from '@/components/suspension';
import { PageRestorationGuard } from '@/components/auth/pageguard';

const inter = Inter({
  weight: ['400', '500', '600'],
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const montserrat = Montserrat({
  weight: ['800'],
  subsets: ['latin'],
  variable: '--font-montserrat',
  display: 'swap',
});

const poppins = Poppins({
  weight: ['500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-poppins',
  display: 'swap',
});

const sigCaveat = Caveat({
  weight: ['500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-sig-caveat',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Dagat Ta Bai',
  description:
    'Find beaches, not filters. Discover local beach resorts and coastlines in Barangay Binongkalan, Catmon, Cebu with verified rates, 360° tours, and an interactive map.',
  icons: {
    icon: [
      { url: '/logo.png', type: 'image/png' },
    ],
    shortcut: '/logo.png',
    apple: '/logo.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${montserrat.variable} ${poppins.variable} ${sigCaveat.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Poppins:wght@500;600;700&family=Inter:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="flex flex-col min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200">
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('dtb_theme');if(t!=='dark'&&t!=='light'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}var d=t==='dark';document.documentElement.classList.toggle('dark',d);document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`,
          }}
        />
        <ThemeProvider>
          <FeedbackToasts />
          <PageRestorationGuard />
          <AccountSuspensionGate />
          <ConfirmDialog />
          <VisitorTracker />
          <Navbar />
          <LoginDeviceTracker />
          <main className="flex-1">{children}</main>
          <Footer />
          <AiChatWidget />
          <CookieConsent />
        </ThemeProvider>
      </body>
    </html>
  );
}