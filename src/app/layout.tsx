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
        className="antialiased min-h-screen flex flex-col bg-[#F7F6F3] dark:bg-[#06070B] text-charcoal-900 dark:text-zinc-100 selection:bg-swiggy-light selection:text-swiggy-orange transition-colors relative overflow-x-hidden"
        style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Open Sans", "Helvetica Neue", sans-serif' }}
      >
        {/* Ambient Obsidian & Warm Light Backdrop */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <div className="absolute -top-40 -left-32 w-[520px] h-[520px] rounded-full bg-orange-400/10 dark:bg-orange-500/[0.08] blur-[120px]" />
          <div className="absolute top-1/4 -right-40 w-[480px] h-[480px] rounded-full bg-amber-300/10 dark:bg-indigo-500/[0.07] blur-[130px]" />
          <div className="absolute -bottom-40 left-1/3 w-[520px] h-[520px] rounded-full bg-emerald-400/[0.06] dark:bg-emerald-500/[0.05] blur-[130px]" />
        </div>
        <AppProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
        </AppProvider>
      </body>
    </html>
  );
}
