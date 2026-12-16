import { useState } from "react";

/** Déplace un élément de la liste, sans la modifier. */
export function move<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Réorganisation d'une liste à la souris : l'ordre n'est enregistré qu'au relâchement. */
export function useDragList<T>(list: readonly T[], onReorder: (list: T[]) => void) {
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);

  return (index: number) => ({
    draggable: true,
    "data-dragging": drag?.from === index || undefined,
    "data-drop": drag && drag.over === index && drag.from !== index ? (drag.from > index ? "before" : "after") : undefined,
    onDragStart: () => setDrag({ from: index, over: index }),
    onDragOver: (event: React.DragEvent) => {
      if (!drag) return;
      event.preventDefault();
      if (drag.over !== index) setDrag({ ...drag, over: index });
    },
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      if (drag && drag.from !== index) onReorder(move(list, drag.from, index));
      setDrag(null);
    },
    onDragEnd: () => setDrag(null),
  });
}

/** Trait indiquant où l'élément sera déposé. */
export const dropLine = "data-[dragging]:opacity-40 data-[drop=before]:shadow-[inset_0_2px_0_var(--brand)] data-[drop=after]:shadow-[inset_0_-2px_0_var(--brand)]";
