import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'StickShorts Studio — Automated 9:16 Stick-Figure Video Pipeline',
  description:
    'Local Node.js + FFmpeg studio for generating stick-figure Shorts/TikToks with synced voiceover, karaoke captions, and Ken Burns motion.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-[#fafaf7] text-[#111111]">
        {children}
      </body>
    </html>
  );
}
