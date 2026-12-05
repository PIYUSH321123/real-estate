import type { NextConfig } from "next";

const configuredDevOrigins = (process.env.ALLOWED_DEV_ORIGINS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  ...(configuredDevOrigins.length > 0 ? { allowedDevOrigins: configuredDevOrigins } : {}),
  turbopack: {
    root: process.cwd(),
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async redirects() {
    return [
      {
        source: "/c/:company/dashboard",
        destination: "/dashboard",
        permanent: true,
      },
      {
        source: "/c/:company/dashboard/:path*",
        destination: "/:path*",
        permanent: true,
      },
      {
        source: "/c/:company/login",
        destination: "/login",
        permanent: true,
      },
      {
        source: "/c/:company/home/login",
        destination: "/login",
        permanent: true,
      },
      {
        source: "/c/:company/home",
        destination: "/home",
        permanent: true,
      },
      {
        source: "/c/:company/home/:path*",
        destination: "/home/:path*",
        permanent: true,
      },
      {
        source: "/c/:company",
        destination: "/home",
        permanent: true,
      },
      {
        source: "/home/login",
        destination: "/login",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;

