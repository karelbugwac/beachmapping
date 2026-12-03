import type { Metadata, Viewport } from 'next';
import {
  Inter,
  Cinzel,
  Montserrat,
  Great_Vibes,
  Alex_Brush,
  Parisienne,
  Sacramento,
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
import { PageLoader } from '@/components/pageloader';
import { LoginDeviceTracker } from '@/components/trackdevices';
import { AccountSuspensionGate } from '@/components/suspension';
import { PageRestorationGuard } from '@/components/auth/pageguard';
import { Suspense } from 'react';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const cinzel = Cinzel({
  subsets: ['latin'],
  variable: '--font-cinzel',
  display: 'swap',
});

const montserrat = Montserrat({
  subsets: ['latin'],
  variable: '--font-montserrat',
  display: 'swap',
});

const sigBrittany = Great_Vibes({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-sig-brittany',
  display: 'swap',
});

const sigAutography = Alex_Brush({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-sig-autography',
  display: 'swap',
});

const sigAmsterdam = Parisienne({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-sig-amsterdam',
  display: 'swap',
});

const sigSouthampton = Sacramento({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-sig-southampton',
  display: 'swap',
});

const sigCaveat = Caveat({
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
      className={`${inter.variable} ${cinzel.variable} ${montserrat.variable} ${sigBrittany.variable} ${sigAutography.variable} ${sigAmsterdam.variable} ${sigSouthampton.variable} ${sigCaveat.variable}`}
      suppressHydrationWarning
    >
      <body className="flex flex-col min-h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-zinc-100 transition-colors duration-200">
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('dtb_theme');if(t!=='dark'&&t!=='light'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}var d=t==='dark';document.documentElement.classList.toggle('dark',d);document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`,
          }}
        />
        <ThemeProvider>
          <Suspense fallback={null}>
            <PageLoader />
          </Suspense>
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