import { ShippingRate } from "@/types";

const STRAPI_URL = process.env.NEXT_PUBLIC_STRAPI_URL || "http://localhost:1337";

export async function getShippingRates(): Promise<ShippingRate[]> {
  try {
    const res = await fetch(`${STRAPI_URL}/api/shipping/rates`, { next: { revalidate: 3600 } });
    if (!res.ok) {
      console.error("Erreur API shipping rates:", res.status, res.statusText);
      return [];
    }
    const data = await res.json();
    return data.rates ?? [];
  } catch (error) {
    console.error("Erreur lors de la récupération des tarifs de livraison:", error);
    return [];
  }
}

// Même règle que le checkout (e-kom-cms, order.ts) : livraison gratuite dès le seuil,
// sinon le tarif dont le show_under est le plus petit au-dessus du montant.
export function shippingCostFor(total: number, rates: ShippingRate[]): number | null {
  const isFree = rates.some((r) => r.freeShippingThreshold != null && total >= r.freeShippingThreshold);
  if (isFree) return 0;

  const applicable = rates
    .map((rate) => ({ rate, under: rate.showUnder ?? Infinity }))
    .filter(({ under }) => total < under)
    .sort((a, b) => a.under - b.under);

  return applicable[0]?.rate.fixedAmount?.amount ?? null;
}
