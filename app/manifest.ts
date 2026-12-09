import type { MetadataRoute } from "next";

// Permet d'installer l'outil sur l'écran d'accueil du téléphone
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mon PMS – ECLA Études",
    short_name: "Mon PMS",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f8f7",
    theme_color: "#0e3d28",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
