import type { Metadata } from 'next';
import './globals.css';
import './books.css';
import '@designcodeio/threeui/style.css';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/lib/auth/auth-provider';
import { DataProvider } from '@/lib/data/data-provider';
import { I18nProvider } from '@/lib/i18n';
import { IntroSplash } from '@/components/intro/intro-splash';

export const metadata: Metadata = {
  title: 'LE JURNAL TRADING — Trade Smart. Track Everything. Improve Consistently.',
  description:
    'Professional trading journal with MT4/MT5 synchronization, TradingView signals, accurate analytics and an AI Trading Coach.',
  applicationName: 'LE JURNAL TRADING',
  keywords: ['trading journal', 'MT4', 'MT5', 'TradingView', 'forex journal', 'trading analytics'],
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
  appleWebApp: { capable: true, title: 'LE JURNAL', statusBarStyle: 'black-translucent' },
};

function ThemeScript() {
  const script = `try{var t=localStorage.getItem('lejurnal_theme')||'dark';document.documentElement.classList.toggle('light',t==='light');document.documentElement.classList.toggle('dark',t!=='light')}catch(e){}`;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="dark" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <IntroSplash />
        <I18nProvider>
          <AuthProvider>
            <DataProvider>{children}</DataProvider>
          </AuthProvider>
        </I18nProvider>
        <Toaster theme="dark" position="bottom-right" richColors />
      </body>
    </html>
  );
}
