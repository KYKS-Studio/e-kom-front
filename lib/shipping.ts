import { DeliveryEstimateBound, ShippingRate } from "@/types";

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

// Même règle que le checkout (e-kom-cms, order.ts) : le tarif dont le show_under
// est le plus petit au-dessus du montant.
function applicableRate(total: number, rates: ShippingRate[]): ShippingRate | undefined {
  return rates
    .map((rate) => ({ rate, under: rate.showUnder ?? Infinity }))
    .filter(({ under }) => total < under)
    .sort((a, b) => a.under - b.under)[0]?.rate;
}

// Livraison gratuite dès le seuil, sinon le tarif applicable.
export function shippingCostFor(total: number, rates: ShippingRate[]): number | null {
  const isFree = rates.some((r) => r.freeShippingThreshold != null && total >= r.freeShippingThreshold);
  if (isFree) return 0;
  return applicableRate(total, rates)?.fixedAmount?.amount ?? null;
}

export interface DayRange {
  min: number;
  max: number;
}

export interface DeliveryDays {
  handling: DayRange;
  transit: DayRange;
}

// Délais validés par la boutique (06/12/2026). Le transit vient du delivery_estimate
// du tarif Stripe quand il est renseigné ; la préparation n'existe pas côté Stripe.
const DEFAULT_HANDLING_DAYS: DayRange = { min: 0, max: 1 };
const DEFAULT_TRANSIT_DAYS: DayRange = { min: 2, max: 3 };

const DAYS_PER_UNIT: Record<DeliveryEstimateBound["unit"], number> = {
  hour: 1 / 24,
  day: 1,
  business_day: 1,
  week: 7,
  month: 30,
};

const toDays = ({ unit, value }: DeliveryEstimateBound): number => Math.ceil(value * DAYS_PER_UNIT[unit]);

export function deliveryDaysFor(total: number, rates: ShippingRate[]): DeliveryDays {
  const estimate =
    applicableRate(total, rates)?.deliveryEstimate ?? rates.find((r) => r.deliveryEstimate)?.deliveryEstimate;
  const low = estimate?.minimum ?? estimate?.maximum;
  const high = estimate?.maximum ?? estimate?.minimum;

  return {
    handling: DEFAULT_HANDLING_DAYS,
    transit: low && high ? { min: toDays(low), max: toDays(high) } : DEFAULT_TRANSIT_DAYS,
  };
}
