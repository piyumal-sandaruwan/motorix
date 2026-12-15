import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Product } from '../../types/catalog';

interface SavedCart {
  quantities: Record<string, number>;
  favorites: string[];
}
interface CartState extends SavedCart {
  change: (product: Product, delta: number) => void;
  remove: (sku: string) => void;
  completeCheckout: (ordered: Record<string, number>) => void;
  toggleFavorite: (sku: string) => void;
}
const demoCodes: Record<string, string> = {
  p1: 'MX-BR-101',
  p2: 'MX-EN-204',
  p3: 'MX-EN-330',
  p4: 'MX-SU-410',
  p5: 'MX-LI-501',
  p6: 'MX-WH-602',
  p7: 'MX-BA-701',
};
export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      quantities: {},
      favorites: [],
      change: ({ sku, stock }, delta) =>
        set((state) => {
          const quantities = { ...state.quantities };
          const next = Math.min(
            stock,
            Math.max(0, (quantities[sku] || 0) + delta),
          );
          if (next) quantities[sku] = next;
          else delete quantities[sku];
          return { quantities };
        }),
      remove: (sku) => {
        const quantities = { ...get().quantities };
        delete quantities[sku];
        set({ quantities });
      },
      toggleFavorite: (sku) =>
        set((s) => ({
          favorites: s.favorites.includes(sku)
            ? s.favorites.filter((code) => code !== sku)
            : [...s.favorites, sku],
        })),
      completeCheckout: (ordered) =>
        set((state) => ({
          quantities: Object.fromEntries(
            Object.entries(state.quantities)
              .map(
                ([sku, quantity]) =>
                  [sku, Math.max(0, quantity - (ordered[sku] ?? 0))] as const,
              )
              .filter(([, quantity]) => quantity > 0),
          ),
        })),
    }),
    {
      name: 'motorix-demo-cart-v1',
      version: 1,
      migrate: (raw) => {
        const old = raw as SavedCart;
        const code = (id: string) => demoCodes[id] ?? id;
        return {
          quantities: Object.fromEntries(
            Object.entries(old.quantities).map(([id, n]) => [code(id), n]),
          ),
          favorites: old.favorites.map(code),
        };
      },
    },
  ),
);
