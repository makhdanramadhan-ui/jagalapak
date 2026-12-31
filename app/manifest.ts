import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: "JagaLapak",
    short_name: "JagaLapak",
    description: "Pesanan dan chat toko kue Anda",
    lang: "id",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#fbe8e8",
    theme_color: "#a1264b",
    icons: [
      { src: "/ikon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/ikon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/ikon-penuh-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
