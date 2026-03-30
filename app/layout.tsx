import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "カロリー換算 | ごはんでも走りでも",
  description:
    "消費カロリーを食べ物に、摂取カロリーをランニングに。毎日ちょっと楽しく把握できるアプリ。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-gradient-to-b from-[#ecfdf5] via-[#fff7ed] to-[#fff1e6] text-stone-800">
        {children}
      </body>
    </html>
  );
}
