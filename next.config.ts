import type { NextConfig } from "next";

// Her uploaded product photos live in Supabase Storage (bucket "product-photos").
const photoPath = "/storage/v1/object/public/product-photos/**";
const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // Photos are pre-optimized by scripts/process-images.mjs and served through the custom
    // loaders in src/components/ui/Img.tsx; these widths line up with what the script generates.
    deviceSizes: [640, 828, 1080, 1600, 2048],
    imageSizes: [],
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co", pathname: photoPath },
      ...(supabaseHost && !supabaseHost.endsWith(".supabase.co")
        ? [{ protocol: "https" as const, hostname: supabaseHost, pathname: photoPath }]
        : []),
    ],
  },
  experimental: {
    // Dashboard photo uploads are shrunk in the browser first; this leaves room under Vercel's 4.5 MB cap.
    serverActions: { bodySizeLimit: "4mb" },
  },
  async redirects() {
    // Short link for her Instagram and Facebook bios and the QR code at the stand.
    return [{ source: "/order", destination: "/pre-order", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/images/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
