/** Response shapes for the honey ledger API (routes_honey.go & friends). */

export interface JarSize {
  id: string;
  label: string;
  honeyOz: number | null;
  defaultPrice: number | null;
  sortOrder: number;
  isActive: boolean;
}

export interface HoneyInventoryRow {
  jarSizeId: string;
  label: string;
  honeyOz: number | null;
  defaultPrice: number | null;
  jarred: number;
  sold: number;
  givenAway: number;
  adjusted: number;
  onHand: number;
  /** False for deactivated sizes that still hold stock (kept visible). */
  isActive?: boolean;
}

export interface HoneyOverview {
  totalHarvestedLbs: number;
  jarredLbs: number;
  bulkUsedLbs: number;
  lossLbs: number;
  bulkOnHandLbs: number;
  totalRevenue: number;
  jarsSold: number;
  inventory: HoneyInventoryRow[];
}

export type TimelineKind =
  | "jarring"
  | "sale"
  | "bulk_use"
  | "loss"
  | "give_away"
  | "jar_adjustment"
  | "receipt"
  /** A location-to-location move: the ledger's raw kind, not a registered activity type. */
  | "transfer";

export interface TimelineEntry {
  id: string;
  date: string;
  type: TimelineKind;
  description: string;
  amountLbs: number | null;
  quantity: number | null;
  totalAmount: number | null;
  notes: string | null;
  /** Movement rows: this entry negates an earlier one. */
  isReversal?: boolean;
  reversesMovementId?: string | null;
  /** Sale rows: the sale was cancelled (record kept). */
  cancelled?: boolean;
}

export type SaleLineKind =
  | "jar"
  | "colony"
  | "equipment"
  | "creamed_honey"
  | "hot_honey"
  | "mead"
  | "propolis"
  | "tincture";

export type CatalogProductKind =
  | "creamed_honey"
  | "hot_honey"
  | "mead"
  | "propolis"
  | "tincture";

export interface SaleLineItem {
  saleId: string;
  kind?: SaleLineKind;
  jarSizeId: string | null;
  hiveId: string | null;
  // itemId replaces equipmentStockId on equipment lines: equipment_stock
  // dissolves into the inventory ledger's items, and an item is what a sale
  // line consumes.
  itemId: string | null;
  /** @deprecated the API stopped sending this when the ledger landed. */
  equipmentStockId?: string | null;
  productId?: string | null;
  quantity: number;
  unitPrice: number;
  costBasisCents: number | null;
  label: string;
  bottlingRunId: string | null;
  lotId: string | null;
  lotCode: string | null;
}

export interface CatalogProduct {
  id: string;
  name: string;
  kind: CatalogProductKind;
  unit: string;
  defaultPrice: number;
  sizeLabel: string | null;
  /**
   * Net grams per unit: propolis for propolis (required) and tincture, honey
   * for creamed and hot honey.
   */
  netGrams: number | null;
  isActive: boolean;
  made: number;
  sold: number;
  /** Net of the adjustment ledger: shrink is negative, found stock positive. */
  adjusted: number;
  /** Left at $0: gifts and own use. */
  givenAway: number;
  onHand: number;
  inStock: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCatalogResponse {
  items: CatalogProduct[];
  propolisOnHandGrams: number;
}

export interface PropolisHarvest {
  id: string;
  hiveId: string | null;
  apiaryId: string | null;
  date: string;
  amount: number;
  unit: "grams" | "ounces";
  notes: string | null;
  hiveName: string | null;
  apiaryName: string | null;
  createdAt: string;
}

export interface ProductBatch {
  id: string;
  kind: "creamed_honey" | "hot_honey" | "mead" | "tincture";
  productId: string;
  productName: string;
  harvestLotId: string | null;
  harvestLotCode: string | null;
  startedAt: string;
  finishedAt: string | null;
  honeyLbs: number | null;
  waterLiters: number | null;
  yeast: string | null;
  vessel: string | null;
  /** Bought-in creamed honey stirred in; not drawn from any harvest lot. */
  seedLbs: number | null;
  seedSource: string | null;
  holdTempC: number | null;
  holdDays: number | null;
  propolisHarvestId: string | null;
  propolisAmount: number | null;
  propolisUnit: "grams" | "ounces" | null;
  quantityOut: number;
  notes: string | null;
  expenseIds: string[];
  createdAt: string;
  voidedAt: string | null;
  voidReason: string | null;
  /** Linked product_batch_expenses. */
  ingredientCost: number;
  /** Consumed pounds valued at the cost per harvested pound. */
  honeyCost: number;
  /** The harvest year whose cost per pound priced the honey. */
  honeyCostYear: number | null;
  totalCost: number;
  costPerUnit: number;
}

export interface ProductAdjustment {
  id: string;
  productId: string;
  productName: string;
  date: string;
  delta: number;
  reason: string | null;
  notes: string | null;
  locationId: string | null;
  locationName: string | null;
  settlementId: string | null;
  createdAt: string;
}

export interface HoneySale {
  physicalAppliedAt?: string | null;
  id: string;
  date: string;
  customerId: string | null;
  harvestLotId: string | null;
  harvestLotCode: string | null;
  customerName: string | null;
  location: string | null;
  stockLocationId: string | null;
  channel: "farm_stand" | "farmers_market" | "wholesale" | "pickup" | "online" | "gift" | "consignment" | "direct";
  paymentMethod: "cash" | "card" | "check" | "venmo" | "paypal" | "invoice" | "other";
  totalAmount: number;
  discountAmount: number;
  amountPaid: number;
  /** Sales tax collected. Recorded alongside the sale, not folded into totalAmount. */
  tax: number | null;
  orderStatus: "draft" | "pending" | "paid" | "fulfilled" | "cancelled";
  orderNumber: string | null;
  dueDate: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
  lineItems: SaleLineItem[];
}

/** A give-away's purpose: a gift, or kept for the beekeeper's own use. */
export type GiveAwayPurpose = "gift" | "own_use";

/** A jar size or a hive product; exactly one id is set. */
export interface RegisterGiveAwayLine {
  jarSizeId: string | null;
  productId: string | null;
  label: string;
  harvestLotId: string | null;
  lotCode: string | null;
  varietal: string | null;
  quantity: number;
  /** The size's or product's default price; null when it has none. */
  unitRetailPrice: number | null;
  /** quantity × default price — value given, never revenue. */
  retailValue: number | null;
}

export interface RegisterGiveAway {
  id: string;
  date: string;
  purpose: GiveAwayPurpose;
  recipient: string | null;
  notes: string | null;
  lines: RegisterGiveAwayLine[];
  totalJars: number;
  /** Sum of the priced lines at default prices (value given, not revenue). */
  retailValue: number;
  /** Jars whose size has no default price, so retailValue is a floor. */
  unpricedJars: number;
  reversed: boolean;
  reversedAt: string | null;
}

export type SalesRegisterEntry =
  | { type: "sale"; id: string; date: string; sale: HoneySale; giveAway: null }
  | {
      type: "give_away" | "own_use";
      id: string;
      date: string;
      sale: null;
      giveAway: RegisterGiveAway;
    };

/** What GET /sales/register?kind= shows. */
export type SalesRegisterKind = "all" | "sales" | "giveaways";

export interface SalesRegister {
  entries: SalesRegisterEntry[];
  /** Totals over the whole register, whatever kind is shown. */
  totals: {
    /** Invoiced total of non-cancelled sales. Give-aways never count. */
    revenue: number;
    salesCount: number;
    givenAwayJars: number;
    ownUseJars: number;
    retailValueGiven: number;
  };
}

export interface HarvestRow {
  id: string;
  hiveId: string;
  sessionId: string | null;
  date: string;
  superWeightBefore: number;
  superWeightAfter: number;
  calculatedHoneyWeight: number;
  directWeight: boolean;
  notes: string | null;
  hiveName: string;
  apiaryName: string;
}

export interface HarvestSessionRow {
  closedAt?: string | null;
  id: string;
  date: string;
  totalExtractedWeight: number | null;
  notes: string | null;
  moisturePct: number | null;
  apiaryName: string;
  entryCount: number;
  calculatedTotal: number;
}

export interface HarvestSessionEntry {
  id: string;
  hiveId: string;
  superWeightBefore: number;
  superWeightAfter: number;
  calculatedHoneyWeight: number;
  directWeight: boolean;
  notes: string | null;
  hiveName: string;
}

export interface SessionTrueUp {
  id: string;
  previousWeightLbs: number | null;
  newWeightLbs: number;
  reason: string | null;
  recordedAt: string;
  recordedBy: string | null;
}

export interface HarvestSessionDetail {
  closedAt?: string | null;
  id: string;
  apiaryId: string;
  date: string;
  totalExtractedWeight: number | null;
  notes: string | null;
  moisturePct: number | null;
  createdAt: string;
  entries: HarvestSessionEntry[];
  calculatedTotal: number;
  difference: number | null;
  trueUpHistory: SessionTrueUp[];
}

/** Minimal hive shape used for select lists (GET /hives). */
export interface HiveOption {
  id: string;
  apiaryId: string;
  apiaryName: string;
  positionLabel: string;
  status: string;
  lockout?: {
    locked: boolean;
    message: string;
    lockoutUntil: string | null;
  } | null;
}

/** Minimal apiary shape used for select lists (GET /apiaries). */
export interface ApiaryOption {
  id: string;
  name: string;
}

/** One harvest lot's slice of the bulk pool (GET /honey/lot-balances). */
export interface HoneyLotBalance {
  lotId: string;
  lotCode: string;
  /** The varietal is the honey's name; both are null for an unassigned lot. */
  varietalId: string | null;
  varietalName: string | null;
  extractionDate: string;
  lotLbs: number;
  jarredLbs: number;
  bulkUsedLbs: number;
  lossLbs: number;
  onHandLbs: number;
}

export interface HoneyLotBalances {
  lots: HoneyLotBalance[];
  /** The residual bulk honey no lot claims — only history lands here now. */
  unassigned: { lbs: number; drawnLbs: number; inLotsLbs: number };
  totals: {
    totalHarvestedLbs: number;
    jarredLbs: number;
    bulkUsedLbs: number;
    lossLbs: number;
    bulkOnHandLbs: number;
  };
}

/** A canonical varietal with its rollup over the lots that carry it. */
export interface HoneyVarietal {
  id: string;
  name: string;
  notes: string | null;
  lotCount: number;
  lotLbs: number;
  jarredLbs: number;
  bulkUsedLbs: number;
  lossLbs: number;
  onHandLbs: number;
}
