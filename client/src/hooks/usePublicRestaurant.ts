import { useState } from "react";
import { trpc } from "@/lib/trpc";

/**
 * Restaurant concerné par une page publique (fidélité, données personnelles…).
 * - lien avec « ?r=identifiant » : ce restaurant ;
 * - installation à un seul restaurant : celui-là ;
 * - sinon, le visiteur choisit dans la liste.
 */
export function usePublicRestaurant() {
  const fromQuery = new URLSearchParams(window.location.search).get("r") ?? "";
  const [chosenSlug, setChosenSlug] = useState(fromQuery);
  const { data: snacks = [], isLoading } = trpc.snacks.list.useQuery(undefined, { staleTime: 60_000 });

  const snack = snacks.find(s => s.slug === chosenSlug) ?? (snacks.length === 1 ? snacks[0] : undefined);
  return { snack, snacks, isLoading, chooseSlug: setChosenSlug, needsChoice: !snack && snacks.length > 1 };
}
