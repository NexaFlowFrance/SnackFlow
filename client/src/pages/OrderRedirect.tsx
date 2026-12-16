import { useEffect } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Loader2 } from "lucide-react";

/**
 * Page de redirection:
 * - /order → Standalone: redirige vers /{slug} du restaurant
 * - /order/:slug → Redirige vers /:slug (rétrocompatibilité)
 */
export default function OrderRedirect({ params }: { params?: { slug?: string } }) {
  const [, setLocation] = useLocation();
  const { data: systemInfo } = trpc.system.info.useQuery();
  const { data: snacks, isLoading } = trpc.snacks.list.useQuery();

  useEffect(() => {
    // Rétrocompatibilité: /order/:slug → /:slug
    if (params?.slug) {
      setLocation(`/${params.slug}`, { replace: true });
      return;
    }

    if (systemInfo?.isStandaloneMode && snacks && snacks.length > 0) {
      const snack = snacks[0];
      if (snack.slug && snack.slug.trim() !== "") {
        setLocation(`/${snack.slug}`);
      } else {
        // Restaurant not configured, redirect to setup
        setLocation("/setup-standalone");
      }
    } else if (systemInfo?.isStandaloneMode === false) {
      // Plusieurs restaurants : retour à la liste
      setLocation("/");
    }
  }, [systemInfo, snacks, setLocation]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-panel">
        <Loader2 className="h-8 w-8 animate-spin text-[#fb575d]" />
      </div>
    );
  }

  return null;
}
