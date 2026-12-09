import type { Metadata } from 'next';
import './globals.css';
import { AppProvider } from '@/lib/store/demo-context';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';

export const metadata: Metadata = {
  title: 'Swiggy Campus Circles — Your Campus. Your Circle. Your Food.',
  description:
    'Collaborative campus group food ordering prototype for Swiggy Food for Thought 2.0. Create circles, add dishes together, split bills automatically, and eliminate delivery fees.',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: [
      { url: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth">
      <head>
        <link rel="preload" href="/campus3d/food3d.js" as="script" />
        <link rel="preload" href="/campus3d/slider.js" as="script" />
      </head>
      <body
        className="antialiased min-h-screen flex flex-col bg-[#FAFAF8] dark:bg-[#0b0f19] text-charcoal-900 dark:text-slate-100 selection:bg-swiggy-light selection:text-swiggy-orange transition-colors"
        style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Open Sans", "Helvetica Neue", sans-serif' }}
      >
        <AppProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
        </AppProvider>
      </body>
    </html>
  );
}
