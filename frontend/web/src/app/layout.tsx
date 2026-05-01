import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Arthlogic — Algorithmic Trading Platform',
  description: 'Automate your trading strategies with institutional-grade execution, risk management, and analytics.',
  openGraph: {
    title: 'Arthlogic',
    description: 'Algorithmic trading for retail investors',
    url: 'https://arthlogic.in',
    siteName: 'Arthlogic',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
