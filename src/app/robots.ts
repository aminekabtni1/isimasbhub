import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/attendance/"],
      disallow: ["/workspace/", "/api/", "/auth/", "/login"],
    },
  };
}
