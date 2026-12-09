import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mon PMS – ECLA Études",
  description: "Votre PMS dans la poche : fabrications, lots, relevés et étiquettes au même endroit, sur votre téléphone.",
  appleWebApp: { capable: true, title: "Mon PMS", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0e3d28",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
