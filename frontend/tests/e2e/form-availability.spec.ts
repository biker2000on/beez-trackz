import { expect, test, type Page } from "@playwright/test";

/**
 * Every data-entry form says what is available for the choice it offers,
 * states its units, and totals as the operator types.
 *
 * The rule came out of the "Jar honey" review and was then applied to every
 * form: a lot/size picker shows what is left for that choice and hides
 * choices with nothing left; a jar size shows its honey ounces and a weight
 * its unit; and jars · ounces ≈ pounds, units · dollars, and "what this
 * leaves behind" are computed live, never only on submit.
 *
 * Every `/api/v1/**` read is `page.route`-mocked to the API's shapes, the way
 * `journeys.spec.ts` does it: the shape is the contract, and this spec must
 * fail when the contract moves rather than when a database happens to be
 * empty. The four forms pinned here are the ones whose data paths differ —
 * bulk per lot (`/honey/lot-balances`), jars per location and per lot (the
 * stock inventory matrix), jars at home (`/honey/inventory`) and a batch's
 * draw against a lot.
 */

test.describe.configure({ mode: "serial" });

const HOME = "99999999-0000-4000-8000-000000000000";
const LOT_CLOVER = "bbbbbbbb-2222-2222-2222-222222222222";
const LOT_WILDFLOWER = "cccccccc-3333-3333-3333-333333333333";
const JAR_PINT = "dddddddd-4444-4444-4444-444444444444";
const JAR_QUART = "eeeeeeee-5555-5555-5555-555555555555";
const PRODUCT = "ffffffff-6666-6666-6666-666666666666";
const AS_OF = "2026-09-03T12:00:00Z";
const CUSTOMER = "abababab-7777-4777-8777-777777777777";

function customer() {
  return {
    id: CUSTOMER,
    name: "Jane Doe",
    companyName: "Carolina Pedal Works",
    email: "jane@example.com",
    phone: null,
    notes: null,
    emailOptIn: false,
    referralCode: null,
    referredBy: null,
    orderCount: 3,
    lifetimeRevenue: 180,
    lastOrderDate: "2026-08-20",
    reorderReminderDue: false,
  };
}

function harvestLot(id: string, lotCode: string, varietalName: string, lbs: number) {
  return {
    id,
    lotCode,
    publicSlug: lotCode.toLowerCase(),
    extractionDate: "2026-08-22",
    pulledOn: "2026-08-20",
    honeyWeightLbs: lbs,
    honeyWeightEntered: null,
    honeyWeightSource: "manual",
    derivedWeightLbs: 0,
    linkedHarvestCount: 0,
    varietalId: null,
    varietalName,
    claimSpecies: null,
    claimYear: 2026,
    claimApiaryId: null,
    claimApiaryName: null,
    claimElevationM: null,
    floralClaim: "",
    season: "Late summer 2026",
    apiaryRegion: null,
    bloomNotes: null,
    beekeeperStory: null,
    testingData: {},
    reorderUrl: null,
    isPublic: false,
    moisturePct: null,
    bottlingMoisturePct: null,
    moistureOverrideReason: null,
    moistureOverrideAt: null,
    lockout: null,
    sourceHarvestIds: [],
    sourceApiaries: [],
    photos: [],
    bottlingRuns: [],
    createdAt: AS_OF,
    updatedAt: AS_OF,
  };
}

/** Clover still holds bulk honey; Wildflower has all been jarred. */
function lotBalances() {
  return {
    lots: [
      {
        lotId: LOT_CLOVER,
        lotCode: "2026-CLOVER-01",
        varietalId: null,
        varietalName: "Clover",
        extractionDate: "2026-08-22",
        lotLbs: 60,
        jarredLbs: 17.75,
        bulkUsedLbs: 0,
        lossLbs: 0,
        onHandLbs: 42.25,
      },
      {
        lotId: LOT_WILDFLOWER,
        lotCode: "2026-WILDFLOWER-01",
        varietalId: null,
        varietalName: "Wildflower",
        extractionDate: "2026-08-22",
        lotLbs: 20,
        jarredLbs: 20,
        bulkUsedLbs: 0,
        lossLbs: 0,
        onHandLbs: 0,
      },
    ],
    unassigned: { lbs: 0, drawnLbs: 0, inLotsLbs: 0 },
    totals: {
      totalHarvestedLbs: 80,
      jarredLbs: 37.75,
      bulkUsedLbs: 0,
      lossLbs: 0,
      bulkOnHandLbs: 42.25,
    },
  };
}

/** Pints are on the shelf at home; every quart has been sold. */
function jarInventory() {
  return [
    {
      jarSizeId: JAR_PINT,
      label: "Pint",
      honeyOz: 22,
      defaultPrice: 10,
      jarred: 20,
      sold: 8,
      givenAway: 0,
      adjusted: 0,
      onHand: 12,
    },
    {
      jarSizeId: JAR_QUART,
      label: "Quart",
      honeyOz: 44,
      defaultPrice: 18,
      jarred: 6,
      sold: 6,
      givenAway: 0,
      adjusted: 0,
      onHand: 0,
    },
  ];
}

/**
 * The stock-locations matrix: the pints at home all came from the Clover
 * lot, so a sale from home can be pinned to Clover and never to Wildflower.
 */
function stockInventory() {
  return {
    locations: [
      {
        id: HOME,
        name: "Home",
        slug: "home",
        isHome: true,
        isConsignment: false,
        customerId: null,
        customerName: null,
        priceBasis: "retail",
        commissionBps: null,
        wholesalePriceListId: null,
        wholesalePriceListName: null,
        settlementCadence: "monthly",
        address: null,
        notes: null,
        isActive: true,
        createdAt: AS_OF,
        updatedAt: AS_OF,
        onHandUnits: 12,
        outstandingBalance: 0,
      },
    ],
    items: [
      {
        jarSizeId: JAR_PINT,
        productId: null,
        label: "Pint",
        kind: "jar",
        unitPrice: 10,
        total: 12,
        byLocation: { [HOME]: 12 },
        lots: [
          {
            harvestLotId: LOT_CLOVER,
            lotCode: "2026-CLOVER-01",
            varietalName: "Clover",
            total: 12,
            byLocation: { [HOME]: 12 },
          },
          {
            harvestLotId: LOT_WILDFLOWER,
            lotCode: "2026-WILDFLOWER-01",
            varietalName: "Wildflower",
            total: 0,
            byLocation: {},
          },
        ],
      },
      {
        jarSizeId: JAR_QUART,
        productId: null,
        label: "Quart",
        kind: "jar",
        unitPrice: 18,
        total: 0,
        byLocation: {},
        lots: [],
      },
    ],
  };
}

function catalog() {
  return {
    items: [
      {
        id: PRODUCT,
        name: "Creamed honey",
        kind: "creamed_honey",
        unit: "jar",
        defaultPrice: 12,
        sizeLabel: "8 oz",
        netGrams: null,
        isActive: true,
        made: 0,
        sold: 0,
        adjusted: 0,
        onHand: 0,
        inStock: false,
        createdAt: AS_OF,
        updatedAt: AS_OF,
      },
    ],
    propolisOnHandGrams: 0,
  };
}

interface Posted {
  path: string;
  body: unknown;
}

async function mockApp(page: Page, posted: Posted[] = []) {
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path.endsWith("/auth/status")) {
      return route.fulfill({
        json: {
          authenticated: true,
          setupComplete: true,
          oidcEnabled: false,
          passwordLogin: true,
          displayName: "Availability test",
          isAdmin: true,
        },
      });
    }
    if (path.endsWith("/access/me")) {
      return route.fulfill({
        json: {
          id: "user-1",
          displayName: "Availability test",
          email: null,
          isAdmin: true,
          memberships: [],
        },
      });
    }
    if (request.method() !== "GET") {
      posted.push({ path, body: request.postDataJSON() });
      return route.fulfill({ json: { success: true, id: "new" } });
    }
    if (path.endsWith("/market-day/reconciliation")) {
      return route.fulfill({
        json: { orderCount: 0, grossSales: 0, amountCollected: 0, balanceDue: 0, breakdown: [] },
      });
    }
    if (path.endsWith("/ops/units")) {
      return route.fulfill({ json: { units: "us", temperatureUnit: "f" } });
    }
    if (path.endsWith("/harvest-lots")) {
      return route.fulfill({
        json: [
          harvestLot(LOT_CLOVER, "2026-CLOVER-01", "Clover", 60),
          harvestLot(LOT_WILDFLOWER, "2026-WILDFLOWER-01", "Wildflower", 20),
        ],
      });
    }
    if (path.endsWith("/honey/lot-balances")) {
      return route.fulfill({ json: lotBalances() });
    }
    if (path.endsWith("/honey/inventory")) {
      return route.fulfill({ json: jarInventory() });
    }
    if (path.endsWith("/stock-locations/inventory")) {
      return route.fulfill({ json: stockInventory() });
    }
    if (path.endsWith("/stock-locations")) {
      return route.fulfill({ json: stockInventory().locations });
    }
    if (path.endsWith("/products")) {
      return route.fulfill({ json: catalog() });
    }
    if (path.endsWith("/customers")) {
      return route.fulfill({ json: [customer()] });
    }
    return route.fulfill({ json: [] });
  });
}

test("a bottling run shows each size's ounces and totals jars · oz ≈ lb against the lot's bulk", async ({
  page,
}) => {
  await mockApp(page);
  await page.goto("/production/lots");

  const clover = page.getByRole("row").filter({ hasText: "2026-CLOVER-01" }).first();
  await clover.getByRole("button", { name: "Add bottling run" }).click();
  const dialog = page.getByRole("dialog", { name: /Bottle 2026-CLOVER-01/ });
  await expect(dialog).toBeVisible();

  // The lot's bulk on hand is stated before anything is typed.
  await expect(dialog.getByText("42.25 lb of bulk honey left in 2026-CLOVER-01")).toBeVisible();

  // Each jar size names its honey ounces.
  await dialog.getByRole("combobox", { name: "Jar size" }).click();
  await expect(page.getByRole("option", { name: "Pint · 22 oz" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Quart · 44 oz" })).toBeVisible();
  await page.getByRole("option", { name: "Pint · 22 oz" }).click();

  // The weight field carries the operator's unit.
  await expect(dialog.getByLabel(/Honey used \(lb/)).toBeVisible();

  // Totals move with the count: 10 pints × 22 oz = 220 oz ≈ 13.75 lb, which
  // leaves 28.5 lb of the 42.25 lb in the lot.
  await dialog.getByLabel("Jars").fill("10");
  await expect(
    dialog.getByText("10 jars · 220 oz ≈ 13.75 lb · leaves 28.5 lb in 2026-CLOVER-01"),
  ).toBeVisible();

  // Over-draw is a warning in amber, never a block.
  await dialog.getByLabel("Jars").fill("40");
  await expect(dialog.getByText(/more than the 42.25 lb left in 2026-CLOVER-01/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Record bottling run" })).toBeEnabled();
});

test("a sale is lines of size and lot: empty sizes and lots hidden, a lone lot preselected, units · $ live", async ({
  page,
}) => {
  const posted: Posted[] = [];
  await mockApp(page, posted);
  await page.goto("/sales");

  await page.getByRole("button", { name: "Record" }).click();
  await page.getByRole("menuitem", { name: /Record sale/ }).click();
  const dialog = page.getByRole("dialog", { name: "Record a sale" });
  await expect(dialog).toBeVisible();

  // One empty line to start. Pints are at home with their ounces; quarts are
  // all gone, so they are not offered.
  await dialog.getByRole("combobox", { name: "Line 1 size" }).click();
  await expect(page.getByRole("option", { name: /Quart/ })).toHaveCount(0);
  await page.getByRole("option", { name: /Pint · 22 oz · 12 left at home/ }).click();

  // Only Clover has pints at home, so it is chosen; Wildflower is not offered.
  await expect(dialog.getByRole("combobox", { name: "Line 1 varietal" })).toHaveText(
    /Clover · 2026-CLOVER-01/,
  );
  await dialog.getByRole("combobox", { name: "Line 1 varietal" }).click();
  await expect(page.getByRole("option", { name: /2026-WILDFLOWER-01/ })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // The price comes from the size; units and dollars follow the quantity.
  await expect(dialog.getByRole("textbox", { name: "Line 1 unit price" })).toHaveValue("10");
  await dialog.getByRole("textbox", { name: "Line 1 quantity" }).fill("2");
  await expect(dialog.getByTestId("sale-total")).toHaveText(/2 jars · \$20\.00/);

  // Asking for more than the lot holds is refused before the server is asked.
  await dialog.getByRole("textbox", { name: "Line 1 quantity" }).fill("15");
  await expect(dialog.getByText(/Only 12 left at home after the other lines/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Record sale" })).toBeDisabled();

  await dialog.getByRole("textbox", { name: "Line 1 quantity" }).fill("2");
  await dialog.getByRole("button", { name: "Record sale" }).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0].path).toBe("/api/v1/sales");
  expect(posted[0].body).toMatchObject({
    orderStatus: "paid",
    // The dialog defaults to cash; Market day is where a payment is chosen.
    paymentMethod: "cash",
    lines: [{ kind: "jar", jarSizeId: JAR_PINT, harvestLotId: LOT_CLOVER, quantity: 2, unitPrice: 10 }],
  });
});

test("tapping a customer records a sale for them", async ({ page }) => {
  const posted: Posted[] = [];
  await mockApp(page, posted);
  await page.goto("/sales/customers");

  await page.getByRole("table", { name: "Customers" }).getByText("Carolina Pedal Works").click();
  const dialog = page.getByRole("dialog", {
    name: "Record a sale for Carolina Pedal Works — Jane Doe",
  });
  await expect(dialog).toBeVisible();

  await dialog.getByRole("combobox", { name: "Line 1 size" }).click();
  await page.getByRole("option", { name: /Pint/ }).click();
  await dialog.getByRole("textbox", { name: "Line 1 quantity" }).fill("1");
  await dialog.getByRole("button", { name: "Record sale" }).click();

  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0].path).toBe("/api/v1/sales");
  expect(posted[0].body).toMatchObject({ customerId: CUSTOMER });
});

test("giving jars away names the lot of every line and totals jars · oz", async ({
  page,
}) => {
  const posted: Posted[] = [];
  await mockApp(page, posted);
  await page.goto("/sales");

  await page.getByRole("button", { name: "Record" }).click();
  await page.getByRole("menuitem", { name: /Give away/ }).click();
  const dialog = page.getByRole("dialog", { name: "Record a give-away" });
  await expect(dialog).toBeVisible();

  await expect(dialog.getByTestId("give-total")).toHaveText("0 jars");
  await dialog.getByRole("combobox", { name: "Line 1 size" }).click();
  await expect(page.getByRole("option", { name: /Quart/ })).toHaveCount(0);
  await page.getByRole("option", { name: /Pint · 22 oz · 12 left at home/ }).click();
  await expect(dialog.getByRole("combobox", { name: "Line 1 varietal" })).toHaveText(
    /Clover · 2026-CLOVER-01/,
  );

  await dialog.getByRole("textbox", { name: "Line 1 quantity" }).fill("6");
  await expect(dialog.getByText("6 jars · 132 oz")).toBeVisible();

  await dialog.getByRole("textbox", { name: "Line 1 quantity" }).fill("13");
  await expect(dialog.getByText(/Only 12 left at home after the other lines/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Record give-away" })).toBeDisabled();

  await dialog.getByRole("textbox", { name: "Line 1 quantity" }).fill("6");
  await dialog.getByRole("button", { name: "Record give-away" }).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0].path).toBe("/api/v1/honey/give-away");
  expect(posted[0].body).toMatchObject({
    lines: [{ jarSizeId: JAR_PINT, harvestLotId: LOT_CLOVER, quantity: 6 }],
  });
});

/** Creamed honey standing at home, with the weight one jar holds. */
async function mockCreamedStock(page: Page, netGrams: number | null) {
  const stock = stockInventory();
  await page.route("**/api/v1/stock-locations/inventory*", (route) =>
    route.fulfill({
      json: {
        ...stock,
        items: [
          ...stock.items,
          {
            jarSizeId: null,
            productId: PRODUCT,
            label: "Creamed honey · half pint",
            kind: "creamed_honey",
            unitPrice: 12,
            total: 48,
            byLocation: { [HOME]: 48 },
            lots: [],
          },
        ],
      },
    }),
  );
  const base = catalog();
  await page.route(/\/api\/v1\/products(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        ...base,
        items: [{ ...base.items[0], sizeLabel: "half pint", netGrams, made: 48, onHand: 48, inStock: true }],
      },
    }),
  );
}

test("the sale and give-away forms offer the same shelf, creamed honey included", async ({
  page,
}) => {
  const posted: Posted[] = [];
  await mockApp(page, posted);
  await mockCreamedStock(page, 283.495);
  await page.goto("/sales");

  const offered: Record<string, string[]> = {};
  for (const [item, title] of [
    [/Record sale/, "Record a sale"],
    [/Give away/, "Record a give-away"],
  ] as const) {
    await page.getByRole("button", { name: "Record" }).click();
    await page.getByRole("menuitem", { name: item }).click();
    const dialog = page.getByRole("dialog", { name: title });
    await dialog.getByRole("combobox", { name: "Line 1 size" }).click();
    await expect(
      page.getByRole("option", { name: "Creamed honey · half pint · 10 oz · 48 left at home" }),
    ).toBeVisible();
    offered[title] = await page.getByRole("option").allInnerTexts();
    await page.keyboard.press("Escape");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
  }
  expect(offered["Record a give-away"]).toEqual(offered["Record a sale"]);

  // A pint and two jars of creamed honey go out in one entry.
  await page.getByRole("button", { name: "Record" }).click();
  await page.getByRole("menuitem", { name: /Give away/ }).click();
  const dialog = page.getByRole("dialog", { name: "Record a give-away" });
  await dialog.getByRole("combobox", { name: "Line 1 size" }).click();
  await page.getByRole("option", { name: /Creamed honey/ }).click();
  await dialog.getByRole("textbox", { name: "Line 1 quantity" }).fill("49");
  await expect(dialog.getByText(/Only 48 left at home/)).toBeVisible();
  await dialog.getByRole("textbox", { name: "Line 1 quantity" }).fill("2");
  await dialog.getByRole("button", { name: "Add a line" }).click();
  await dialog.getByRole("combobox", { name: "Line 2 size" }).click();
  await page.getByRole("option", { name: /Pint · 22 oz/ }).click();
  await dialog.getByRole("textbox", { name: "Line 2 quantity" }).fill("1");
  await expect(dialog.getByTestId("give-total")).toHaveText("3 jars · 42 oz");
  await dialog.getByLabel("Recipient / reason").fill("Neighbors");
  await dialog.getByRole("button", { name: "Record give-away" }).click();

  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0].path).toBe("/api/v1/honey/give-away");
  expect(posted[0].body).toMatchObject({
    purpose: "gift",
    reason: "Neighbors",
    lines: [
      { productId: PRODUCT, quantity: 2 },
      { jarSizeId: JAR_PINT, harvestLotId: LOT_CLOVER, quantity: 1 },
    ],
  });
});

test("a refused give-away says why in the form and keeps what was typed", async ({ page }) => {
  await mockApp(page);
  await mockCreamedStock(page, null);
  await page.route("**/api/v1/honey/give-away", (route) =>
    route.fulfill({
      status: 400,
      json: { error: "Not enough Creamed honey · half pint: need 2, have 1" },
    }),
  );
  await page.goto("/sales");
  await page.getByRole("button", { name: "Record" }).click();
  await page.getByRole("menuitem", { name: /Give away/ }).click();
  const dialog = page.getByRole("dialog", { name: "Record a give-away" });
  await dialog.getByRole("combobox", { name: "Line 1 size" }).click();
  // No weight on record: none is claimed.
  await page.getByRole("option", { name: "Creamed honey · half pint · 48 left at home" }).click();
  await dialog.getByRole("textbox", { name: "Line 1 quantity" }).fill("2");
  await expect(dialog.getByTestId("give-total")).toHaveText("2 jars");
  await dialog.getByRole("button", { name: "Record give-away" }).click();
  await expect(dialog.getByRole("alert")).toContainText("need 2, have 1");
  await expect(dialog.getByRole("textbox", { name: "Line 1 quantity" })).toHaveValue("2");
});

test("a creamed honey product carries an editable weight per jar", async ({ page }) => {
  const posted: Posted[] = [];
  await mockApp(page, posted);
  await mockCreamedStock(page, null);
  await page.goto("/production/products");

  const row = page.getByRole("row").filter({ hasText: "Creamed honey" }).first();
  await row.getByRole("button", { name: /Edit/ }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Creamed honey" });
  await dialog.getByLabel("Honey per jar (oz, optional)").fill("10");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0].path).toBe(`/api/v1/products/${PRODUCT}`);
  expect((posted[0].body as { netGrams: number }).netGrams).toBeCloseTo(283.495, 2);
});

test("a batch says what its cost is made of", async ({ page }) => {
  const id = "ba7c4ba7-0000-4000-8000-000000000001";
  await mockApp(page);
  await page.route("**/api/v1/product-batches", (route) =>
    route.fulfill({
      json: [
        {
          id, kind: "creamed_honey", productId: PRODUCT, productName: "Creamed honey",
          harvestLotId: LOT_WILDFLOWER, harvestLotCode: "2026-WILDFLOWER-01",
          startedAt: "2026-12-13T00:00:00Z", finishedAt: "2026-12-20T00:00:00Z",
          honeyLbs: 27, waterLiters: null, yeast: null, vessel: null,
          propolisHarvestId: null, propolisAmount: null, propolisUnit: null,
          seedLbs: 3, seedSource: "Store brand", holdTempC: 12.8, holdDays: 7,
          quantityOut: 48, notes: null, voidedAt: null, voidReason: null, expenseIds: [],
          honeyCost: 92.1, honeyCostYear: 2026, ingredientCost: 26.43, totalCost: 118.53, costPerUnit: 2.47,
          createdAt: AS_OF,
        },
      ],
    }),
  );
  await page.goto(`/production/products/batches/${id}`);
  await expect(page.getByText("$92.10 for 27 lb of your honey, at $3.41/lb")).toBeVisible();
  await expect(page.getByText("$26.43 of expenses linked to this batch")).toBeVisible();
  await expect(page.getByText(/not money spent on this batch: all 2026 expenses/)).toBeVisible();
});

test("market day lists one row per varietal × size × lot with stock and posts each row's lot", async ({
  page,
}) => {
  const posted: Posted[] = [];
  await mockApp(page, posted);
  await page.goto("/sales/market-day");

  // Clover pints have stock; Wildflower (0 left) and quarts (none) never show.
  // Sizes read short on the stall ("Pt"); the accessible names keep the
  // catalog's word.
  const row = page.getByTestId("market-row").filter({ hasText: "Clover · Pt" });
  await expect(row).toContainText("2026-CLOVER-01 · 12 left");
  await expect(page.getByTestId("market-row")).toHaveCount(1);
  await expect(page.getByText(/Wildflower/)).toHaveCount(0);
  await expect(page.getByText(/Quart|Qt/)).toHaveCount(0);

  await row.getByRole("button", { name: /Add one Clover · Pint/ }).click();
  await row.getByRole("button", { name: "Add one more Clover · Pint" }).click();
  await expect(page.getByTestId("market-total")).toHaveText(/2 items · \$20\.00/);

  // Complete needs a payment, then confirms the sale back before posting.
  const complete = page.getByRole("button", { name: "Complete sale" });
  await expect(complete).toBeDisabled();
  await page.getByRole("radio", { name: "Card" }).click();
  await complete.click();
  const sheet = page.getByRole("dialog", { name: "Complete this sale?" });
  await expect(sheet).toContainText("2 × Clover · Pt");
  await expect(sheet).toContainText("paid by Card");
  await sheet.getByRole("button", { name: "Complete sale" }).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0].body).toMatchObject({
    lines: [{ kind: "jar", jarSizeId: JAR_PINT, harvestLotId: LOT_CLOVER, quantity: 2, unitPrice: 10 }],
  });
});

test("a product batch picks a lot by pounds left and says what it leaves", async ({
  page,
}) => {
  await mockApp(page);
  await page.goto("/production/products");

  await page.getByRole("button", { name: "Record batch" }).click();
  const dialog = page.getByRole("dialog", { name: "Record a batch" });
  await expect(dialog).toBeVisible();

  // Quantity out names the product's unit and size.
  await expect(dialog.getByLabel("Quantity out (jar · 8 oz)")).toBeVisible();

  // Lots are offered with their bulk left; the empty one is not offered.
  await dialog.getByRole("combobox", { name: "Harvest lot" }).click();
  await expect(page.getByRole("option", { name: "2026-CLOVER-01 · Clover · 42.25 lb left" })).toBeVisible();
  await expect(page.getByRole("option", { name: /2026-WILDFLOWER-01/ })).toHaveCount(0);
  await page.getByRole("option", { name: /2026-CLOVER-01/ }).click();

  await dialog.getByLabel("Honey (lb)", { exact: true }).fill("10");
  await expect(dialog.getByText("Uses 10 lb · leaves 32.25 lb in 2026-CLOVER-01")).toBeVisible();

  await dialog.getByLabel("Honey (lb)", { exact: true }).fill("50");
  await expect(dialog.getByText(/more than the 42.25 lb left in that lot/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Save batch" })).toBeEnabled();
});

/** The product and batch endpoints, stateful, over the shared mocks. */
async function mockProducts(
  page: Page,
  products: Record<string, unknown>[],
  batches: Record<string, unknown>[] = [],
) {
  const writes: { method: string; path: string; body: Record<string, unknown> }[] = [];
  await mockApp(page);
  await page.route(/\/api\/v1\/(products|product-batches|expenses)(\/[^/?]+)?(\?.*)?$/, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, "");
    if (request.method() === "GET") {
      if (path === "/products") {
        return route.fulfill({ json: { items: products, propolisOnHandGrams: 0 } });
      }
      if (path === "/product-batches") return route.fulfill({ json: batches });
      return route.fulfill({
        json: [
          {
            id: "expense-seed",
            expenseDate: "2026-08-23",
            category: "grocery",
            description: "Creamed honey seed",
            amount: 26.43,
          },
        ],
      });
    }
    const body = request.postDataJSON() as Record<string, unknown>;
    writes.push({ method: request.method(), path, body });
    if (request.method() === "POST" && path === "/products") {
      products.push({ ...catalog().items[0], sizeLabel: null, ...body, id: "product-new" });
      return route.fulfill({ status: 201, json: { id: "product-new" } });
    }
    return route.fulfill({ json: { success: true, id: "new" } });
  });
  return writes;
}

test("a creamed honey batch starts from an empty catalog and records its seed and hold", async ({
  page,
}) => {
  const writes = await mockProducts(page, []);
  await page.goto("/production/products");
  await page.getByRole("button", { name: "Record batch" }).click();
  const dialog = page.getByRole("dialog", { name: "Record a batch" });
  await expect(dialog.getByText("There is no creamed honey product yet.")).toBeVisible();

  // Saving an incomplete batch says what is missing instead of doing nothing.
  await dialog.getByRole("button", { name: "Save batch" }).click();
  await expect(dialog.getByText("Add a creamed honey product first.")).toBeVisible();
  await expect(dialog.getByText("Enter how much honey you used.")).toBeVisible();
  await expect(dialog.getByText("Choose the harvest lot it came from.")).toBeVisible();
  await expect(dialog.getByText("Enter how many you made, as a whole number.")).toBeVisible();
  expect(writes).toHaveLength(0);

  await dialog.getByLabel("Started").fill("2026-12-13");
  await dialog.getByLabel("Honey (lb)", { exact: true }).fill("27");

  // The product is added without leaving the batch, and is picked for it.
  await dialog.getByRole("button", { name: "Add product" }).click();
  const product = page.getByRole("dialog", { name: "Add catalog product" });
  await expect(product.getByLabel("Kind")).toHaveValue("Creamed honey");
  await product.getByLabel("Name").fill("Creamed Honey");
  await product.getByRole("button", { name: "Save product" }).click();
  await expect(product.getByText("Enter a price, 0 or more.")).toBeVisible();
  await product.getByLabel("Default price").fill("12");
  await product.getByLabel("Size (optional)").fill("half pint");
  await product.getByRole("button", { name: "Save product" }).click();
  await expect(product).toBeHidden();
  await expect(dialog.getByRole("combobox", { name: "Product" })).toHaveText("Creamed Honey · half pint");
  expect(writes.map((write) => write.path)).toEqual(["/products"]);

  // Back closes only the dialog on top.
  await dialog.getByRole("button", { name: "Add product" }).click();
  await expect(product).toBeVisible();
  await page.goBack();
  await expect(product).toBeHidden();
  await expect(dialog).toBeVisible();

  // What was typed before adding the product is still there.
  await expect(dialog.getByLabel("Honey (lb)", { exact: true })).toHaveValue("27");
  await dialog.getByRole("combobox", { name: "Harvest lot" }).click();
  await page.getByRole("option", { name: /2026-CLOVER-01/ }).click();
  await dialog.getByLabel("Seed honey (lb)").fill("3");
  await dialog.getByLabel("Seed source").fill("Store brand");
  await dialog.getByLabel("Held at (°F)").fill("55");
  await dialog.getByLabel("Days held").fill("7");
  await expect(dialog.getByLabel("Finished (optional)")).toHaveValue("2026-12-20");
  await dialog.getByRole("combobox", { name: /Seed and ingredient expenses/ }).click();
  await page.getByRole("option", { name: /Creamed honey seed/ }).click();
  await expect(dialog.getByRole("button", { name: "Unlink Creamed honey seed" })).toBeVisible();
  await dialog.getByLabel("Quantity out (jar · half pint)").fill("48");
  await dialog.getByRole("button", { name: "Save batch" }).click();
  await expect(dialog).toBeHidden();

  expect(writes[1]).toMatchObject({
    method: "POST",
    path: "/product-batches",
    body: {
      kind: "creamed_honey",
      productId: "product-new",
      harvestLotId: LOT_CLOVER,
      startedAt: "2026-12-13",
      finishedAt: "2026-12-20",
      honeyLbs: 27,
      seedLbs: 3,
      seedSource: "Store brand",
      holdDays: 7,
      quantityOut: 48,
      expenseIds: ["expense-seed"],
    },
  });
  expect(writes[1].body.holdTempC).toBeCloseTo(12.78, 2);
});

test("a product can be edited and retired, and a retired one is not offered to a batch", async ({
  page,
}) => {
  const products = [{ ...catalog().items[0] }];
  const writes = await mockProducts(page, products);
  await page.goto("/production/products");
  const grid = page.getByRole("grid", { name: "Product catalog" }).or(
    page.getByRole("table", { name: "Product catalog" }),
  );
  await grid.getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Creamed honey" });
  await expect(dialog.getByLabel("Name")).toHaveValue("Creamed honey");
  await expect(dialog.getByLabel("Default price")).toHaveValue("12.00");
  await expect(dialog.getByLabel("Kind")).toBeDisabled();
  await dialog.getByLabel("Default price").fill("14.5");
  await dialog.getByLabel("Size (optional)").fill("");
  await dialog.getByRole("checkbox", { name: "Active" }).click();
  products[0].isActive = false;
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([
    {
      method: "PATCH",
      path: `/products/${PRODUCT}`,
      body: { name: "Creamed honey", unit: "jar", defaultPrice: 14.5, sizeLabel: "", isActive: false },
    },
  ]);

  await expect(grid.getByText("inactive")).toBeVisible();
  await page.getByRole("button", { name: "Record batch" }).click();
  await expect(
    page.getByRole("dialog", { name: "Record a batch" }).getByText("There is no creamed honey product yet."),
  ).toBeVisible();
});

test("editing a batch sends back only what changed", async ({ page }) => {
  const writes = await mockProducts(
    page,
    [{ ...catalog().items[0] }],
    [
      {
        id: "batch-1",
        kind: "creamed_honey",
        productId: PRODUCT,
        productName: "Creamed honey",
        harvestLotId: LOT_CLOVER,
        harvestLotCode: "2026-CLOVER-01",
        startedAt: "2026-06-01T00:00:00Z",
        finishedAt: null,
        honeyLbs: 27,
        waterLiters: null,
        yeast: null,
        vessel: null,
        // Half a pound: shown in the input's own unit, never as a bare "8".
        seedLbs: 0.5,
        seedSource: null,
        holdTempC: 12.777777777777779,
        holdDays: null,
        propolisHarvestId: null,
        propolisAmount: null,
        propolisUnit: null,
        quantityOut: 48,
        notes: null,
        expenseIds: ["expense-seed"],
        createdAt: AS_OF,
        voidedAt: null,
        voidReason: null,
        ingredientCost: 26.43,
        honeyCost: 0,
        totalCost: 26.43,
        costPerUnit: 0.55,
      },
    ],
  );
  await page.goto("/production/products/batches/batch-1");
  await expect(page.getByText("In progress", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("Seed: 8 oz creamed honey")).toBeVisible();
  await expect(page.getByText("Held at 55 °F")).toBeVisible();

  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit batch details" });
  await expect(dialog.getByLabel("Seed honey (lb)")).toHaveValue("0.5");
  await expect(dialog.getByLabel("Held at (°F)")).toHaveValue("55");
  await dialog.getByLabel("Days held").fill("0");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog.getByText("Enter whole days, 1 or more.")).toBeVisible();
  expect(writes).toHaveLength(0);

  await dialog.getByLabel("Days held").fill("7");
  await dialog.getByLabel("Seed source").fill("Store brand");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([
    {
      method: "PATCH",
      path: "/product-batches/batch-1",
      body: { finishedAt: "2026-06-08", holdDays: 7, seedSource: "Store brand" },
    },
  ]);
});
