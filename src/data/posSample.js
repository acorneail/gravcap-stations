// Sample Square catalog + a stand-in for Square's Orders API, used while Square isn't connected (fixture mode) and by tests.
// The catalog objects have the exact shape of Square's /v2/catalog/list, so the real menu code runs on them unchanged.
const money = (c) => ({ amount: c, currency: "USD" });
const cat = (id, name) => ({ type: "CATEGORY", id, category_data: { name, category_type: "REGULAR_CATEGORY" } });
const variation = (itemId, id, name, cents, extra = {}) => ({ type: "ITEM_VARIATION", id, item_variation_data: { item_id: itemId, name, pricing_type: "FIXED_PRICING", price_money: money(cents), ...extra } });
const modInfo = (id, min = -1, max = -1) => ({ modifier_list_id: id, enabled: true, min_selected_modifiers: min, max_selected_modifiers: max });
function item(id, name, categoryId, variations, { description = "", mods = [], extra = {} } = {}) {
  return {
    type: "ITEM", id, present_at_all_locations: true,
    item_data: { name, description, product_type: "REGULAR", reporting_category: { id: categoryId }, categories: [{ id: categoryId }], modifier_list_info: mods, variations: variations.map((v, i) => variation(id, v[0], v[1], v[2], { ordinal: i, ...(v[3] || {}) })), ...extra }
  };
}
const modList = (id, name, selection, mods) => ({
  type: "MODIFIER_LIST", id, modifier_list_data: { name, selection_type: selection, modifiers: mods.map((m, i) => ({ type: "MODIFIER", id: m[0], modifier_data: { name: m[1], price_money: money(m[2] || 0), on_by_default: !!m[3], ordinal: i, modifier_list_id: id } })) }
});

export const SAMPLE_CATALOG = [
  cat("C-starters", "Starters"), cat("C-burgers", "Burgers"), cat("C-sandwiches", "Sandwiches"), cat("C-sides", "Sides"),
  cat("C-draft", "Draft Beer"), cat("C-cocktails", "Cocktails"), cat("C-wine", "Wine"), cat("C-na", "Non-Alcoholic"), cat("C-retail", "Merch"),
  modList("M-temp", "Cook temperature", "SINGLE", [["MO-med", "Medium", 0, true], ["MO-mrare", "Medium rare"], ["MO-well", "Well done"]]),
  modList("M-burger-add", "Add-ons", "MULTIPLE", [["MO-bacon", "Add bacon", 200], ["MO-cheese", "Extra cheese", 100], ["MO-egg", "Fried egg", 150], ["MO-noonion", "No onion"], ["MO-gf", "Gluten-free bun", 200]]),
  modList("M-wing-sauce", "Wing sauce", "SINGLE", [["MO-buffalo", "Buffalo", 0, true], ["MO-bbq", "Honey BBQ"], ["MO-garlic", "Garlic parmesan"], ["MO-dry", "Dry rub"]]),
  modList("M-dressing", "Dressing", "SINGLE", [["MO-ranch", "Ranch"], ["MO-vin", "Balsamic vinaigrette"], ["MO-side", "Dressing on the side"]]),
  modList("M-side", "Choose a side", "SINGLE", [["MO-fries", "Fries", 0, true], ["MO-slaw", "Coleslaw"], ["MO-sub-rings", "Onion rings", 150]]),
  modList("M-proteins", "Add protein", "MULTIPLE", [["MO-chicken", "Add chicken", 400], ["MO-steak", "Add steak", 600]]),
  modList("M-glass", "Glass", "SINGLE", [["MO-rocks", "On the rocks"], ["MO-up", "Up"]]),
  item("I-burger", "Pub Smash Burger", "C-burgers", [["V-burger", "Regular", 1500]], { description: "Two smash patties, American cheese, pickles, house sauce.", mods: [modInfo("M-temp", 1, 1), modInfo("M-burger-add"), modInfo("M-side", 1, 1)] }),
  item("I-chicken-sand", "Crispy Chicken Sandwich", "C-sandwiches", [["V-chicken", "Regular", 1400]], { mods: [modInfo("M-burger-add"), modInfo("M-side", 1, 1)] }),
  item("I-club", "Club Sandwich", "C-sandwiches", [["V-club", "Regular", 1450]], { mods: [modInfo("M-side", 1, 1)] }),
  item("I-reuben", "Reuben", "C-sandwiches", [["V-reuben", "Regular", 1500]], { mods: [modInfo("M-side", 1, 1)] }),
  item("I-blt", "BLT", "C-sandwiches", [["V-blt", "Regular", 1300]], { mods: [modInfo("M-side", 1, 1)] }),
  item("I-wings", "Wings", "C-starters", [["V-wings6", "6 wings", 1000], ["V-wings10", "10 wings", 1500], ["V-wings20", "20 wings", 2700]], { mods: [modInfo("M-wing-sauce", 1, 1)] }),
  item("I-pretzel", "Soft Pretzel & Beer Cheese", "C-starters", [["V-pretzel", "Regular", 1100]]),
  item("I-soup", "Soup of the Day", "C-starters", [["V-soup-cup", "Cup", 600], ["V-soup-bowl", "Bowl", 900]]),
  item("I-caesar", "Caesar Salad", "C-starters", [["V-caesar", "Regular", 1200]], { mods: [modInfo("M-dressing", 0, 1), modInfo("M-proteins")] }),
  item("I-fries", "Basket of Fries", "C-sides", [["V-fries", "Regular", 600]]),
  item("I-rings", "Onion Rings", "C-sides", [["V-rings", "Regular", 800]]),
  item("I-ipa", "House IPA", "C-draft", [["V-ipa-16", "16 oz pint", 700], ["V-ipa-10", "10 oz", 500], ["V-ipa-crowler", "32 oz crowler", 1400]]),
  item("I-pils", "Gravel Pils", "C-draft", [["V-pils-16", "16 oz pint", 650], ["V-pils-10", "10 oz", 450]]),
  item("I-stout", "Oxford Stout", "C-draft", [["V-stout-16", "16 oz pint", 750], ["V-stout-10", "10 oz", 550]]),
  item("I-flight", "Beer Flight", "C-draft", [["V-flight", "Four 4 oz pours", 1200]]),
  item("I-oldf", "Oak & Gravel Old Fashioned", "C-cocktails", [["V-oldf", "Regular", 1200]], { mods: [modInfo("M-glass", 0, 1)] }),
  item("I-marg", "House Margarita", "C-cocktails", [["V-marg", "Regular", 1100]], { mods: [modInfo("M-glass", 0, 1)] }),
  item("I-cab", "House Cabernet", "C-wine", [["V-cab-gl", "Glass", 900], ["V-cab-btl", "Bottle", 3200]]),
  item("I-chard", "House Chardonnay", "C-wine", [["V-chard-gl", "Glass", 900], ["V-chard-btl", "Bottle", 3200]]),
  item("I-soda", "Fountain Soda", "C-na", [["V-soda", "Regular", 300]]),
  item("I-root", "Root Beer (house)", "C-na", [["V-root", "Regular", 400, { location_overrides: [{ location_id: "EX-LOC", sold_out: true }] }]]),
  item("I-shirt", "Gravcap T-Shirt", "C-retail", [["V-shirt-m", "Medium", 2500], ["V-shirt-l", "Large", 2500]]),
  item("I-market", "Market Price Special", "C-starters", [["V-market", "Ask server", 0, { pricing_type: "VARIABLE_PRICING", price_money: undefined }]])
];
SAMPLE_CATALOG.find((o) => o.id === "I-market").item_data.variations[0].item_variation_data.pricing_type = "VARIABLE_PRICING";
delete SAMPLE_CATALOG.find((o) => o.id === "I-market").item_data.variations[0].item_variation_data.price_money;

const byId = new Map(SAMPLE_CATALOG.map((o) => [o.id, o]));
const varIndex = new Map(), modIndex = new Map();
for (const o of SAMPLE_CATALOG) {
  if (o.type === "ITEM") for (const v of o.item_data.variations) varIndex.set(v.id, { item: o, v });
  if (o.type === "MODIFIER_LIST") for (const m of o.modifier_list_data.modifiers) modIndex.set(m.id, m);
}

/**
 * A stand-in for Square: `call(method, path, body)` with the few endpoints the ordering screen uses. Orders live in the
 * `pos_tabs.order_json` column, so updates and re-reads behave like the real thing (versions go up on every change).
 */
export function sampleSquare(env, { now = () => new Date() } = {}) {
  const buildLines = (lines, prefix) => (lines || []).map((l, i) => {
    const hit = varIndex.get(l.catalog_object_id);
    if (!hit) throw Object.assign(new Error("Square API /v2/orders: Catalog object not found"), { status: 502 });
    const price = hit.v.item_variation_data.price_money?.amount || 0;
    const mods = (l.modifiers || []).map((m) => { const d = modIndex.get(m.catalog_object_id); return { uid: `m${i}-${m.catalog_object_id}`, catalog_object_id: m.catalog_object_id, name: d.modifier_data.name, base_price_money: d.modifier_data.price_money, quantity: "1" }; });
    const qty = parseInt(l.quantity || "1", 10);
    const each = price + mods.reduce((s, m) => s + (m.base_price_money?.amount || 0), 0);
    return {
      uid: l.uid || `${prefix}-${i}`, catalog_object_id: l.catalog_object_id, name: hit.item.item_data.name, variation_name: hit.v.item_variation_data.name, quantity: String(qty),
      item_type: "ITEM", base_price_money: money(price), total_money: money(each * qty), ...(mods.length ? { modifiers: mods } : {}), ...(l.note ? { note: l.note } : {})
    };
  });
  const saved = async (id) => { const r = await env.DB.prepare("SELECT order_json FROM pos_tabs WHERE order_id = ?").bind(id).first(); return r?.order_json ? JSON.parse(r.order_json) : null; };
  return async function call(method, path, body) {
    const p = path.split("?")[0];
    if (method === "GET" && p === "/v2/locations") return { locations: [{ id: "EX-LOC", name: "Gravcap Brewing (example)", status: "ACTIVE" }] };
    if (method === "GET" && p === "/v2/catalog/list") return { objects: SAMPLE_CATALOG };
    if (method === "POST" && p === "/v2/orders") {
      const o = body.order, t = now().toISOString();
      const id = "EX-ORD-APP-" + body.idempotency_key.replace(/[^A-Za-z0-9]/g, "");
      const line_items = buildLines(o.line_items, "r1");
      const order = { id, location_id: o.location_id, state: "OPEN", version: 1, created_at: t, updated_at: t, ticket_name: o.ticket_name, reference_id: o.reference_id, metadata: o.metadata, source: { name: "Gravcap app (example)" }, line_items, total_money: money(line_items.reduce((s, l) => s + l.total_money.amount, 0)) };
      return { order };
    }
    const m = /^\/v2\/orders\/([^/]+)$/.exec(p);
    if (m && method === "GET") { const o = await saved(decodeURIComponent(m[1])); if (!o) throw Object.assign(new Error("Square API: order not found"), { status: 502 }); return { order: o }; }
    if (m && method === "PUT") {
      const cur = await saved(decodeURIComponent(m[1]));
      if (!cur) throw Object.assign(new Error("Square API: order not found"), { status: 502 });
      if (body.order.version !== undefined && body.order.version !== cur.version) throw Object.assign(new Error("Square API /v2/orders: version mismatch"), { status: 502, code: "VERSION_MISMATCH" });
      const next = { ...cur, version: cur.version + 1, updated_at: now().toISOString() };
      if (body.order.state) next.state = body.order.state;
      if (body.order.line_items) next.line_items = [...cur.line_items, ...buildLines(body.order.line_items, `r${cur.version + 1}`)];
      next.total_money = money(next.line_items.reduce((s, l) => s + (l.total_money?.amount || 0), 0));
      return { order: next };
    }
    throw new Error(`sample Square: ${method} ${path} isn't supported`);
  };
}
