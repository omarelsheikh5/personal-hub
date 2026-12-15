import type { MetadataRoute } from "next";

function resolveSiteUrl(): string {
  const configured =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim();

  if (!configured) {
    return "http://localhost:3000";
  }

  const normalized = /^https?:\/\//i.test(configured)
    ? configured
    : `https://${configured}`;

  return normalized.replace(/\/+$/, "");
}

export default function robots(): MetadataRoute.Robots {
  const siteUrl = resolveSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard", "/login", "/auth", "/api"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
