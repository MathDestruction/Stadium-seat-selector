import type { Metadata } from 'next';
import '@fontsource-variable/plus-jakarta-sans';
import './globals.css';

export const metadata: Metadata = {
  title: 'Cape Town Stadium — Interactive 3D Seat Selector',
  description:
    'Explore Cape Town Stadium (Green Point) in 3D for Springboks vs All Blacks and preview your exact matchday sightline.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased selection:bg-[#d4a73a]/30">{children}</body>
    </html>
  );
}
