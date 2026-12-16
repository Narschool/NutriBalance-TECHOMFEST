import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NutriBalance — Nutrisi Personal AKG 2019 & Kesejahteraan Mahasiswa",
  description:
    "Pendamping nutrisi personal dan kesejahteraan digital yang menyesuaikan rekomendasi makanan lokal hemat biaya dengan kondisi stres dan jadwal kuliahmu.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#365B48",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#F8FAF7] text-[#26372F] antialiased">
        {children}
      </body>
    </html>
  );
}
