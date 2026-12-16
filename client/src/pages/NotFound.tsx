import { Home, SearchX } from "lucide-react";
import { Link } from "wouter";
import { EmptyState } from "@/components/panel";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-panel p-4">
      <div className="w-full max-w-md rounded-xl border bg-card">
        <EmptyState icon={SearchX} title="Page introuvable">
          <p>Cette page n'existe pas ou a été déplacée.</p>
          <Button className="mt-5" asChild><Link href="/"><Home /> Retour à l'accueil</Link></Button>
        </EmptyState>
      </div>
    </main>
  );
}
