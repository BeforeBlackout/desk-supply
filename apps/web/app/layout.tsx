import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { CartProvider } from '@/components/cart-provider';
import './globals.css';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: {
    default: 'Desk Supply',
    template: '%s · Desk Supply',
  },
  description: 'Everyday desk essentials',
};

// The cart provider reads the pathname for the whole app, including opening the drawer on /cart.
export const instant = false;

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
