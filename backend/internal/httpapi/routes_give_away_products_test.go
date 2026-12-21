package httpapi

import (
	"net/http"
	"net/url"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func catalogRow(t *testing.T, server *Server, id uuid.UUID) productInventoryRow {
	t.Helper()
	rows, err := productInventoryQuery(t.Context(), server.pool)
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range rows {
		if row.ID == id {
			return row
		}
	}
	t.Fatalf("product %s is not in the catalog", id)
	return productInventoryRow{}
}

// Honey products carry the honey in one jar, the way a jar size does.
func TestHoneyProductsCarryAWeightPerJar(t *testing.T) {
	server := honeyTestServer(t)
	productID := seedCreamedProduct(t, server)
	patch := func(id uuid.UUID, body map[string]any) (int, map[string]any) {
		response, decoded := call(t, server.productUpdate, adminRequest(
			http.MethodPatch, "/api/v1/products/"+id.String(), body, "id", id.String()))
		return response.Code, decoded
	}

	if code, body := patch(productID, map[string]any{"netGrams": 283.495}); code != http.StatusOK {
		t.Fatalf("set weight = %d %v", code, body)
	}
	if got := catalogRow(t, server, productID).NetGrams; got == nil || *got != 283.495 {
		t.Errorf("weight = %v, want 283.495", got)
	}
	if code, _ := patch(productID, map[string]any{"netGrams": 0}); code != http.StatusBadRequest {
		t.Errorf("zero weight = %d, want 400", code)
	}
	if code, body := patch(productID, map[string]any{"clearNetGrams": true}); code != http.StatusOK {
		t.Fatalf("clear weight = %d %v", code, body)
	}
	if got := catalogRow(t, server, productID).NetGrams; got != nil {
		t.Errorf("weight after clearing = %v, want none", *got)
	}

	response, _ := call(t, server.productCreate, adminRequest(
		http.MethodPost, "/api/v1/products", map[string]any{
			"name": "Mead", "kind": "mead", "unit": "bottle", "defaultPrice": 20, "netGrams": 100,
		}))
	if response.Code != http.StatusBadRequest {
		t.Errorf("weight on mead = %d, want 400", response.Code)
	}
}

// Creamed honey is given away like a jar: in the same entry, off the home
// shelf, in the register and the movement ledger, and back again when undone.
func TestGiveAwayTakesProductsAlongsideJars(t *testing.T) {
	server := honeyTestServer(t)
	jarSizeID := seedJarSize(t, server, "Pint", 22, 1000)
	seedHarvest(t, server, 100)
	lotID := seedFixtureLot(t, server, 40)
	jarStockFromLot(t, server, lotID, jarSizeID, 12)
	productID := seedCreamedProduct(t, server)
	response, body := call(t, server.productBatchCreate, adminRequest(
		http.MethodPost, "/api/v1/product-batches", map[string]any{
			"kind": "creamed_honey", "productId": productID.String(), "harvestLotId": lotID.String(),
			"startedAt": "2026-12-13", "finishedAt": "2026-12-20", "honeyLbs": 5, "quantityOut": 8,
		}))
	if response.Code != http.StatusCreated {
		t.Fatalf("create batch = %d %v", response.Code, body)
	}
	give := func(purpose string, lines ...map[string]any) (int, map[string]any) {
		response, decoded := call(t, server.honeyRecordGiveAway, adminRequest(
			http.MethodPost, "/api/v1/honey/give-away", map[string]any{
				"date": "2026-12-21", "reason": "Neighbors", "purpose": purpose, "lines": lines,
			}))
		return response.Code, decoded
	}
	creamed := func(quantity int) map[string]any {
		return map[string]any{"productId": productID.String(), "quantity": quantity}
	}

	// More than is on the shelf is refused by name, and nothing moves.
	code, body := give("gift", creamed(5), creamed(4))
	if message, _ := body["error"].(string); code != http.StatusBadRequest ||
		!strings.Contains(message, "Not enough Creamed Honey · half pint: need 9, have 8") {
		t.Errorf("over-asking = %d %v", code, body)
	}
	if code, body = give("gift", map[string]any{"productId": uuid.NewString(), "quantity": 1}); code != http.StatusBadRequest {
		t.Errorf("unknown product = %d %v", code, body)
	}
	response, body = call(t, server.productCreate, adminRequest(
		http.MethodPost, "/api/v1/products", map[string]any{
			"name": "Raw propolis", "kind": "propolis", "unit": "each", "defaultPrice": 5, "netGrams": 10,
		}))
	if response.Code != http.StatusCreated {
		t.Fatalf("create propolis = %d %v", response.Code, body)
	}
	if code, body = give("gift", map[string]any{"productId": body["id"], "quantity": 1}); code != http.StatusBadRequest {
		t.Errorf("raw propolis = %d %v, want 400", code, body)
	}
	if got := productOnHand(t, server, productID); got != 8 {
		t.Fatalf("refused give-aways moved stock: %d on hand, want 8", got)
	}

	if code, body = give("gift", creamed(3), map[string]any{
		"jarSizeId": jarSizeID.String(), "harvestLotId": lotID.String(), "quantity": 2,
	}); code != http.StatusOK {
		t.Fatalf("give-away = %d %v", code, body)
	}
	row := catalogRow(t, server, productID)
	if row.OnHand != 5 || row.GivenAway != 3 || row.Adjusted != 0 {
		t.Errorf("on hand %d, given %d, adjusted %d; want 5, 3, 0", row.OnHand, row.GivenAway, row.Adjusted)
	}

	register := fetchSalesRegister(t, server, "giveaways")
	if len(register.Entries) != 1 {
		t.Fatalf("register entries = %d, want 1", len(register.Entries))
	}
	gift := register.Entries[0].GiveAway
	if gift.TotalJars != 5 || gift.RetailValue != 2*1000+3*1200 || len(gift.Lines) != 2 {
		t.Fatalf("gift = %+v", gift)
	}
	jars, product := gift.Lines[0], gift.Lines[1]
	if jars.JarSizeID == nil || *jars.JarSizeID != jarSizeID || jars.ProductID != nil || jars.Quantity != 2 {
		t.Errorf("jar line = %+v", jars)
	}
	if product.ProductID == nil || *product.ProductID != productID || product.JarSizeID != nil ||
		product.Label != "Creamed Honey · half pint" || product.Quantity != 3 {
		t.Errorf("product line = %+v", product)
	}

	response, body = call(t, server.honeyReverseMovement, adminRequest(
		http.MethodDelete, "/api/v1/honey/movements/"+gift.ID.String(), nil, "id", gift.ID.String()))
	if response.Code != http.StatusOK {
		t.Fatalf("undo = %d %v", response.Code, body)
	}
	if row = catalogRow(t, server, productID); row.OnHand != 8 || row.GivenAway != 0 {
		t.Errorf("after undo: on hand %d, given %d; want 8, 0", row.OnHand, row.GivenAway)
	}

	// A product on its own still shows in the ledger, and the batch that made
	// it stays the one bulk-honey row it was.
	if code, body = give("own_use", creamed(1)); code != http.StatusOK {
		t.Fatalf("own use = %d %v", code, body)
	}
	page := fetchHoneyActivity(t, server, url.Values{"type": {"give_away"}})
	var found bool
	for _, entry := range page.Entries {
		if entry.Description == "Kept for own use 1 × Creamed Honey · half pint" {
			found = entry.Qty == -1 && entry.QtyUnit == "items" && entry.Item == "Creamed Honey · half pint"
		}
	}
	if !found {
		t.Errorf("own use of a product is missing from the ledger: %+v", page.Entries)
	}
	if page = fetchHoneyActivity(t, server, url.Values{"type": {"bulk_use"}}); len(page.Entries) != 1 {
		t.Errorf("bulk use rows = %d, want the one batch", len(page.Entries))
	}
}
