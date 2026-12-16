import { useEffect } from "react";

/**
 * Dynamically updates PWA-related meta tags and manifest link
 * so that when a customer installs the PWA from a restaurant page,
 * the PWA gets the restaurant's name, logo, and theme color.
 */
export function useDynamicPWA(options: {
  name?: string;
  slug?: string;
  logoUrl?: string | null;
  themeColor?: string | null;
  description?: string | null;
}) {
  const { name, slug, logoUrl, themeColor, description } = options;

  useEffect(() => {
    if (!name || !slug) return;

    // Store originals for cleanup
    const origTitle = document.title;
    const origManifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const origManifestHref = origManifestLink?.href;

    // 1. Update page title
    document.title = `${name} — Commande en ligne`;

    // 2. Update manifest link to point to dynamic endpoint
    if (origManifestLink) {
      origManifestLink.href = `/api/manifest/${slug}`;
    } else {
      const link = document.createElement("link");
      link.rel = "manifest";
      link.href = `/api/manifest/${slug}`;
      document.head.appendChild(link);
    }

    // 3. Update theme-color meta tag
    if (themeColor) {
      let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (meta) {
        meta.content = themeColor;
      }
    }

    // 4. Update apple-mobile-web-app-title
    let appleTitleMeta = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (appleTitleMeta) {
      appleTitleMeta.content = name;
    }

    // 5. Update application-name
    let appNameMeta = document.querySelector<HTMLMetaElement>('meta[name="application-name"]');
    if (appNameMeta) {
      appNameMeta.content = name;
    }

    // 6. Update apple-touch-icon if restaurant has a logo
    if (logoUrl) {
      let appleIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
      if (appleIcon) {
        appleIcon.href = logoUrl;
      }
    }

    // 7. Update description meta
    if (description) {
      let descMeta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (descMeta) {
        descMeta.content = description;
      }
    }

    // Cleanup: restore original values when leaving the page
    return () => {
      document.title = origTitle;
      const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
      if (manifestLink && origManifestHref) {
        manifestLink.href = origManifestHref;
      }

      // Restore default theme-color
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (meta) meta.content = "#fb575d";

      // Restore default app names
      if (appleTitleMeta) appleTitleMeta.content = "SnackFlow";
      if (appNameMeta) appNameMeta.content = "SnackFlow";
    };
  }, [name, slug, logoUrl, themeColor, description]);
}
