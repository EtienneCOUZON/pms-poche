import type { MetadataRoute } from "next";

// Permet d'installer l'outil comme une appli sur l'écran d'accueil du téléphone
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Mon PMS – ECLA Études",
    short_name: "Mon PMS",
    description: "Votre PMS dans la poche : relevés, lots, étiquettes et registre.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    lang: "fr",
    background_color: "#f6f8f7",
    theme_color: "#0e3d28",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
