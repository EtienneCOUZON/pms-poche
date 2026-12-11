import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaSetup from "@/components/PwaSetup";
import InstallPrompt from "@/components/InstallPrompt";

export const metadata: Metadata = {
  title: "Mon PMS (Ecla Études)",
  description: "Votre PMS dans la poche : fabrications, lots, relevés et étiquettes au même endroit, sur votre téléphone.",
  appleWebApp: { capable: true, title: "Mon PMS", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0e3d28",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <PwaSetup />
        <InstallPrompt />
        {children}
      </body>
    </html>
  );
}
