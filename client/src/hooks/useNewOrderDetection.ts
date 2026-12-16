import { useEffect, useRef, useState } from "react";

interface Order {
  id: number;
  orderNumber: string;
  customerName: string;
  status: string;
  [key: string]: any;
}

interface UseNewOrderDetectionResult {
  newOrder: Order | null;
  clearNewOrder: () => void;
}

/**
 * Hook pour détecter les nouvelles commandes en comparant avec les commandes précédentes
 * @param orders Liste actuelle des commandes
 * @param enabled Activer ou désactiver la détection
 * @returns L'objet de la nouvelle commande détectée et une fonction pour la réinitialiser
 */
export function useNewOrderDetection(
  orders: Order[] | undefined,
  enabled: boolean = true
): UseNewOrderDetectionResult {
  const previousOrderIdsRef = useRef<Set<number>>(new Set());
  const [newOrder, setNewOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!enabled || !orders || orders.length === 0) {
      return;
    }

    // Créer un Set avec les IDs actuels
    const currentOrderIds = new Set(orders.map(order => order.id));

    // Si c'est la première fois, on initialise juste la référence sans notifier
    if (previousOrderIdsRef.current.size === 0) {
      previousOrderIdsRef.current = currentOrderIds;
      return;
    }

    // Trouver les nouvelles commandes (IDs présents maintenant mais pas avant)
    const newOrderIds: number[] = [];
    currentOrderIds.forEach(id => {
      if (!previousOrderIdsRef.current.has(id)) {
        newOrderIds.push(id);
      }
    });

    // Si on a détecté de nouvelles commandes
    if (newOrderIds.length > 0) {
      // Prendre la plus récente (on suppose que les IDs sont croissants)
      const latestNewOrderId = Math.max(...newOrderIds);
      const foundNewOrder = orders.find(order => order.id === latestNewOrderId);
      
      if (foundNewOrder) {
        setNewOrder(foundNewOrder);
      }
    }

    // Mettre à jour la référence avec les IDs actuels
    previousOrderIdsRef.current = currentOrderIds;
  }, [orders, enabled]);

  const clearNewOrder = () => {
    setNewOrder(null);
  };

  return {
    newOrder,
    clearNewOrder,
  };
}
