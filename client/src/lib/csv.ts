/** Une cellule qui commence par = + - @ serait exécutée comme une formule par le tableur. */
function cell(value: unknown): string {
  const text = String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
}

/** Télécharge un fichier lisible directement par Excel et LibreOffice. */
export function downloadCsv(fileName: string, headers: string[], rows: unknown[][]): void {
  const csv = [headers, ...rows].map(row => row.map(cell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileName}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Montant en centimes au format attendu par un tableur français : « 8,50 ». */
export const csvAmount = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
