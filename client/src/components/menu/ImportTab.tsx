import { useRef, useState } from "react";
import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Link } from "wouter";
import { parseEuros } from "@/components/Field";
import { PageHeader, PanelCard, tableBody, tableHead } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { euro, plural } from "@/lib/format";
import { trpc } from "@/lib/trpc";

const EXAMPLE = `nom;prix;catégorie;description
Burger Classic;8,50;Burgers;Notre burger signature
Frites maison;3,50;Accompagnements;Frites fraîches
Cola;2,50;Boissons;33 cl`;

/** Une ligne par produit. Les lignes sans prix valide (comme l'en-tête) sont ignorées. */
function parse(text: string) {
  return text.split(/\r?\n/).flatMap(line => {
    const [name, price, category, description] = line.split(";").map(cell => cell.trim().replace(/^"|"$/g, "").trim());
    const cents = parseEuros(price ?? "");
    if (!name || cents === null || cents < 0) return [];
    return [{ name, price: cents, categoryName: category || "Divers", description: description || undefined, isAvailable: true }];
  });
}

/** Import d'une carte existante depuis un tableur. */
export function ImportTab() {
  const utils = trpc.useUtils();
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const rows = parse(text);
  const load = trpc.csvImport.products.useMutation({
    onSuccess: result => {
      utils.products.listAll.invalidate();
      utils.categories.listAll.invalidate();
      toast.success(`${plural(result.created, "produit importé", "produits importés")}`);
      if (result.errors.length > 0) toast.error(`${plural(result.errors.length, "erreur")} : ${result.errors.slice(0, 3).join(", ")}`);
      setText("");
    },
    onError: error => toast.error(error.message),
  });

  return (
    <>
      <PageHeader title="Importer une carte" description="Ajoutez tous vos produits d'un coup depuis un tableur. Les catégories manquantes sont créées.">
        <Button variant="outline" asChild><Link href="/manage">Retour aux produits</Link></Button>
      </PageHeader>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <PanelCard
          title="Vos produits"
          description="Fichier CSV séparé par des points-virgules, ou copier-coller"
          action={<Button size="sm" variant="outline" onClick={() => file.current?.click()}><FileSpreadsheet /> Choisir un fichier</Button>}
        >
          <input
            ref={file}
            type="file"
            accept=".csv,.txt"
            aria-label="Fichier CSV"
            className="hidden"
            onChange={async e => {
              const picked = e.target.files?.[0];
              if (picked) setText(await picked.text());
              e.target.value = "";
            }}
          />
          <Textarea aria-label="Produits à importer" rows={12} value={text} onChange={e => setText(e.target.value)} placeholder={EXAMPLE} className="font-mono text-[13px]" />
          <Button className="mt-4" disabled={rows.length === 0 || load.isPending} onClick={() => load.mutate({ rows })}>
            {load.isPending ? <Loader2 className="animate-spin" /> : <Upload />}
            {rows.length > 0 ? `Importer ${plural(rows.length, "produit")}` : "Importer"}
          </Button>
        </PanelCard>
        <PanelCard title="Aperçu" description={text && rows.length === 0 ? "Aucune ligne valide : vérifiez l'ordre nom ; prix ; catégorie ; description" : "Vérifiez avant d'importer"} bodyClassName="p-0 pt-4">
          <div className="max-h-[26rem] overflow-auto border-t">
            <table className="w-full">
              <thead className={tableHead}><tr><th>Nom</th><th>Catégorie</th><th className="text-right">Prix</th></tr></thead>
              <tbody className={tableBody}>
                {(rows.length > 0 ? rows : parse(EXAMPLE)).map((row, index) => (
                  <tr key={index} className={rows.length > 0 ? undefined : "text-muted-foreground opacity-60"}><td className="font-medium">{row.name}</td><td>{row.categoryName}</td><td className="text-right tabular-nums">{euro(row.price)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>
      </div>
    </>
  );
}
