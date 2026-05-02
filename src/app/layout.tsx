import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Providers } from "@/components/providers/Providers";
import { DevUserProvider } from "@/contexts/DevUserContext";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Duo — The Weekly Drop",
  description: "High-intent connections, real presence, thoughtful pace.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} h-full`}>
      <body
        className={`app-shell flex h-full justify-center overflow-hidden ${inter.className} text-zinc-100 antialiased`}
      >
        <DevUserProvider>
          <Providers>{children}</Providers>
        </DevUserProvider>
      </body>
    </html>
  );
}
