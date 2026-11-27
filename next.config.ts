import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Internal app: every page is per-user, so we keep the classic dynamic
  // rendering model instead of Cache Components.
  serverExternalPackages: ["mongoose", "exceljs"],
  // Supplier payment screenshots (max 5 MB, lib/payments.ts MAX_PROOF_BYTES) are uploaded through a server action;
  // the default limit is 1 MB. Leaves room for the multipart overhead and the other form fields.
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
