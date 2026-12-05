// Server ordering on the phone: build an order from the Square menu, send it. Food goes to the kitchen iPad, drinks to the Bar screen.
// Also: My tabs (add more to a tab), the Bar screen (bartender) and manager tools. Plain steps, big targets, one hand.
import { api, esc, money, fmtTime, toast } from "./common.js";

const view = document.getElementById("posView"), nav = document.getElementById("posNav"), overlay = document.getElementById("posOverlay"), title = document.getElementById("posTitle");
const CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const ROUTE = { food: "Kitchen", drink: "Bar", none: "Square only" };
let access = null, menu = null, timer = null;
const cart = { lines: [], crid: null, who: { table: "", tab: "" }, cat: null, q: "" };
let addingTab = null; // { id, name } when adding a round to an existing tab

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}${Math.random().toString(16).slice(2)}`).replace(/[^A-Za-z0-9-]/g, "") .padEnd(20, "0");
const lineCents = (l) => (l.v.price_cents + l.mods.reduce((s, m) => s + m.price_cents, 0)) * l.qty;
const cartCents = () => cart.lines.reduce((s, l) => s + lineCents(l), 0);
const cartCount = () => cart.lines.reduce((s, l) => s + l.qty, 0);
const fromPrice = (it) => { const p = it.variations.filter((v) => !v.variable).map((v) => v.price_cents); return p.length ? (it.variations.length > 1 ? "from " : "") + money(Math.min(...p)) : "ask"; };
const asIso = (v) => (String(v).includes("T") ? String(v) : String(v).replace(" ", "T") + "Z");
const sinceMin = (v) => Math.max(0, Math.floor((Date.now() - new Date(asIso(v)).getTime()) / 60000));

function setNav(active, tabCount = 0) {
  const link = (h, label, extra = "") => `<a href="#${h}" class="${active === h ? "on" : ""}">${label}${extra}</a>`;
  nav.innerHTML = [
    access.server && link("order", addingTab ? "Add items" : "New order"),
    access.server && link("tabs", "My tabs", tabCount ? ` <span class="cnt">${tabCount}</span>` : ""),
    access.can_bar && link("bar", "Bar"),
    access.admin && link("tools", "Manager tools")
  ].filter(Boolean).join("");
}

function close() { overlay.innerHTML = ""; }
function sheet(html) {
  overlay.innerHTML = `<div class="pos-sheet-wrap"><button class="pos-sheet-bg" type="button" data-close aria-label="Close"></button><div class="pos-sheet" role="dialog" aria-modal="true">${html}</div></div>`;
  overlay.querySelector("[data-close]").addEventListener("click", close);
  return overlay.querySelector(".pos-sheet");
}

// ---------------- routing between screens ----------------
async function route() {
  clearInterval(timer); close();
  const [h, arg] = (location.hash.replace(/^#/, "") || "order").split("/");
  try {
    if (h === "tabs") return await showTabs();
    if (h === "bar") return await showBar();
    if (h === "tools") return await showTools();
    if (h === "order" && arg) addingTab = { id: Number(arg) }; else if (h === "order") addingTab = null;
    return await showOrder();
  } catch (e) { view.innerHTML = `<div class="pos-banner err">${esc(e.message)}</div>`; }
}

// ---------------- order screen ----------------
async function showOrder() {
  title.textContent = addingTab ? "Add to a tab" : "Take an order";
  setNav("order");
  if (!access.server) { view.innerHTML = `<div class="empty-state"><strong>Ordering is for servers</strong>Ask a manager to add you to the Server group.</div>`; return; }
  if (!access.enabled) { view.innerHTML = `<div class="empty-state"><strong>Ordering isn't turned on yet</strong>${access.admin ? "Turn it on under Manager tools." : "A manager will turn it on when it's ready."}</div>`; return; }
  if (!menu) menu = await api("/api/pos/menu");
  if (addingTab && !addingTab.name) {
    const t = (await api("/api/pos/tabs")).tabs.find((x) => x.id === addingTab.id);
    if (!t) { addingTab = null; location.hash = "#tabs"; toast("That tab is closed."); return; }
    addingTab.name = t.name;
  }
  if (!cart.crid) cart.crid = newKey();
  const rank = { food: 0, drink: 1, none: 2 };
  menu.categories = menu.categories.map((c, i) => ({ c, i })).sort((a, b) => rank[a.c.route] - rank[b.c.route] || a.i - b.i).map((x) => x.c);
  if (!cart.cat || !menu.categories.some((c) => c.name === cart.cat)) cart.cat = menu.categories[0]?.name || null;
  drawOrder();
}

function drawOrder() {
  const q = cart.q.trim().toLowerCase();
  const items = menu.items.filter((i) => (q ? i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q) : i.category === cart.cat));
  let html = "";
  if (menu.example) html += `<div class="pos-banner">EXAMPLE MENU: Square isn't connected yet, so this is a sample menu and orders stay in the app. Real Square items replace it once Square is connected.</div>`;
  if (menu.warning) html += `<div class="pos-banner err">${esc(menu.warning)}</div>`;
  html += `<div class="pos-card">${addingTab
    ? `<div class="pos-adding"><small>ADDING TO TAB</small>${esc(addingTab.name || "…")}<small><a href="#order">Start a new tab instead</a></small></div>`
    : `<div class="pos-who"><label class="pos-field"><span>Table</span><input id="posTable" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="6" value="${esc(cart.who.table)}" /></label>
         <label class="pos-field"><span>Name on tab (optional)</span><input id="posTab" autocomplete="off" maxlength="30" placeholder="Pat" value="${esc(cart.who.tab)}" /></label></div>`}</div>`;
  html += `<div class="pos-search"><input id="posQ" type="search" placeholder="Search the menu" value="${esc(cart.q)}" aria-label="Search the menu" /></div>`;
  if (!q) html += `<div class="pos-cats" role="tablist">${menu.categories.map((c) => `<button class="pos-cat${c.name === cart.cat ? " on" : ""}" type="button" data-cat="${esc(c.name)}" role="tab">${esc(c.name)}</button>`).join("")}</div>`;
  html += items.length ? `<div class="pos-items">${items.map((i) => {
    const out = i.variations.every((v) => v.sold_out || v.variable);
    return `<button class="pos-item" type="button" data-item="${esc(i.id)}"${out ? " disabled" : ""}><span class="pos-iname">${esc(i.name)}</span><span class="pos-iprice">${out ? (i.variations.every((v) => v.sold_out) ? "Sold out" : "On Square") : esc(fromPrice(i))}</span>
      <span class="pos-isub"><span class="pos-route ${i.route}">${ROUTE[i.route]}</span>${i.modifier_lists.some((l) => l.min > 0) ? "Needs a choice" : ""}</span></button>`;
  }).join("")}</div>` : `<div class="empty-state"><strong>Nothing found</strong>Try another word or category.</div>`;
  const n = cartCount();
  html += `<div class="pos-bottombar"><div class="inner"><button class="pos-big" type="button" id="posReview"${n ? "" : " disabled"}><span>Review order${n ? ` (${n})` : ""}</span><span>${n ? money(cartCents()) : "Add items"}</span></button></div></div>`;
  view.innerHTML = html;
  view.querySelector("#posTable")?.addEventListener("input", (e) => { cart.who.table = e.target.value; });
  view.querySelector("#posTab")?.addEventListener("input", (e) => { cart.who.tab = e.target.value; });
  view.querySelector("#posQ").addEventListener("input", (e) => { cart.q = e.target.value; const pos = e.target.selectionStart; drawOrder(); const el = view.querySelector("#posQ"); el.focus(); el.setSelectionRange(pos, pos); });
  view.querySelectorAll("[data-cat]").forEach((b) => b.addEventListener("click", () => { cart.cat = b.dataset.cat; drawOrder(); }));
  view.querySelectorAll("[data-item]").forEach((b) => b.addEventListener("click", () => openItem(menu.items.find((i) => i.id === b.dataset.item))));
  view.querySelector("#posReview").addEventListener("click", openReview);
}

function openItem(it, edit = null) {
  const sel = { v: edit ? edit.v.id : (it.variations.find((v) => !v.sold_out && !v.variable) || it.variations[0]).id, mods: new Set(edit ? edit.mods.map((m) => m.id) : []), qty: edit ? edit.qty : 1, note: edit ? edit.note : "" };
  if (!edit) for (const l of it.modifier_lists) if (l.min > 0) for (const m of l.modifiers) if (m.default && sel.mods.size < 99 && [...sel.mods].filter((id) => l.modifiers.some((x) => x.id === id)).length < l.max) sel.mods.add(m.id);
  const draw = () => {
    const v = it.variations.find((x) => x.id === sel.v);
    const modCents = [...sel.mods].reduce((s, id) => s + (it.modifier_lists.flatMap((l) => l.modifiers).find((m) => m.id === id)?.price_cents || 0), 0);
    const problems = it.modifier_lists.filter((l) => [...sel.mods].filter((id) => l.modifiers.some((m) => m.id === id)).length < l.min);
    const s = sheet(`<h2>${esc(it.name)}</h2>${it.description ? `<p class="desc">${esc(it.description)}</p>` : ""}<span class="pos-route ${it.route}">Goes to ${ROUTE[it.route]}</span>
      ${it.variations.length > 1 ? `<div class="pos-group"><h3>Size</h3>${it.variations.map((x) => `<label class="pos-opt${x.id === sel.v ? " on" : ""}"><input type="radio" name="var" value="${esc(x.id)}"${x.id === sel.v ? " checked" : ""}${x.sold_out || x.variable ? " disabled" : ""} /><span>${esc(x.name)}${x.sold_out ? " (sold out)" : ""}</span><span class="p">${x.variable ? "" : money(x.price_cents)}</span></label>`).join("")}</div>` : ""}
      ${it.modifier_lists.map((l) => `<div class="pos-group"><h3>${esc(l.name)}<em>${l.min > 0 ? "Required" : l.max < l.modifiers.length ? `Up to ${l.max}` : "Optional"}</em></h3>${l.modifiers.map((m) => `<label class="pos-opt${sel.mods.has(m.id) ? " on" : ""}"><input type="${l.selection === "single" ? "radio" : "checkbox"}" name="ml-${esc(l.id)}" data-mod="${esc(m.id)}" data-list="${esc(l.id)}"${sel.mods.has(m.id) ? " checked" : ""} /><span>${esc(m.name)}</span><span class="p">${m.price_cents ? "+" + money(m.price_cents) : ""}</span></label>`).join("")}</div>`).join("")}
      <div class="pos-qty"><button type="button" data-q="-1" aria-label="One less">−</button><b>${sel.qty}</b><button type="button" data-q="1" aria-label="One more">+</button></div>
      <label class="pos-field"><span>Note for the kitchen or bar</span><textarea id="posNote" maxlength="200" placeholder="Allergy, no onion, seat 2…">${esc(sel.note)}</textarea></label>
      ${problems.length ? `<p class="pos-err">Choose ${esc(problems.map((l) => l.name).join(", "))} first.</p>` : ""}
      <div class="pos-sticky"><button class="pos-big gold" type="button" id="posAdd"${problems.length || !v || v.sold_out ? " disabled" : ""}>${edit ? "Save changes" : "Add to order"} · ${money(((v?.price_cents || 0) + modCents) * sel.qty)}</button>
      <button class="pos-ghost" type="button" data-close2>Cancel</button></div>`);
    s.querySelectorAll('input[name="var"]').forEach((i) => i.addEventListener("change", () => { sel.v = i.value; sel.note = s.querySelector("#posNote").value; draw(); }));
    s.querySelectorAll("[data-mod]").forEach((i) => i.addEventListener("change", () => {
      const list = it.modifier_lists.find((l) => l.id === i.dataset.list);
      if (list.selection === "single") for (const m of list.modifiers) sel.mods.delete(m.id);
      if (i.checked) { sel.mods.add(i.dataset.mod); if (list.selection !== "single") { const n = [...sel.mods].filter((id) => list.modifiers.some((m) => m.id === id)); if (n.length > list.max) sel.mods.delete(n[0]); } } else sel.mods.delete(i.dataset.mod);
      sel.note = s.querySelector("#posNote").value; draw();
    }));
    s.querySelectorAll("[data-q]").forEach((b) => b.addEventListener("click", () => { sel.qty = Math.min(20, Math.max(1, sel.qty + Number(b.dataset.q))); sel.note = s.querySelector("#posNote").value; draw(); }));
    s.querySelector("[data-close2]").addEventListener("click", close);
    s.querySelector("#posAdd").addEventListener("click", () => {
      const line = { item: it, v, qty: sel.qty, note: s.querySelector("#posNote").value.trim(), mods: it.modifier_lists.flatMap((l) => l.modifiers).filter((m) => sel.mods.has(m.id)) };
      if (edit) cart.lines[cart.lines.indexOf(edit)] = line; else cart.lines.push(line);
      close(); drawOrder(); if (edit) openReview();
    });
  };
  draw();
}

function openReview(errMsg = "") {
  const split = { food: 0, drink: 0, none: 0 };
  for (const l of cart.lines) split[l.item.route] += l.qty;
  const s = sheet(`<h2>${addingTab ? `Add to ${esc(addingTab.name)}` : "Review order"}</h2>
    <p class="pos-small">${addingTab ? "" : `${cart.who.table ? `Table ${esc(cart.who.table)}` : ""}${cart.who.table && cart.who.tab ? " · " : ""}${esc(cart.who.tab)}` || "Add a table number or a name first."}</p>
    ${cart.lines.map((l, i) => `<div class="pos-line"><div><b>${l.qty}× ${esc(l.item.name)}</b></div><div class="price">${money(lineCents(l))}</div>
      <div class="sub">${esc([l.item.variations.length > 1 ? l.v.name : "", ...l.mods.map((m) => m.name)].filter(Boolean).join(" · "))}${l.note ? `<br />“${esc(l.note)}”` : ""}<br /><span class="pos-route ${l.item.route}">${ROUTE[l.item.route]}</span></div>
      <div class="acts"><button type="button" data-edit="${i}">Change</button><button type="button" data-minus="${i}" aria-label="One less">−</button><button type="button" data-plus="${i}" aria-label="One more">+</button><button type="button" class="rm" data-rm="${i}">Remove</button></div></div>`).join("")}
    <div class="pos-split">${split.food ? `<span class="pos-route food">Kitchen: ${split.food}</span>` : ""}${split.drink ? `<span class="pos-route drink">Bar: ${split.drink}</span>` : ""}${split.none ? `<span class="pos-route none">Square only: ${split.none}</span>` : ""}</div>
    <div class="pos-sum"><span>Estimate</span><span>${money(cartCents())}</span></div>
    <p class="pos-small">Tax and tip are added when the tab is paid in Square.</p>
    ${errMsg ? `<p class="pos-err" role="alert">${esc(errMsg)}</p>` : ""}
    <div class="pos-sticky"><button class="pos-big gold" type="button" id="posSend"${cart.lines.length ? "" : " disabled"}>Send order</button>
    <button class="pos-ghost" type="button" data-close2>Keep adding</button></div>`);
  s.querySelector("[data-close2]").addEventListener("click", close);
  s.querySelectorAll("[data-rm]").forEach((b) => b.addEventListener("click", () => { cart.lines.splice(Number(b.dataset.rm), 1); close(); drawOrder(); if (cart.lines.length) openReview(); }));
  s.querySelectorAll("[data-plus]").forEach((b) => b.addEventListener("click", () => { const l = cart.lines[Number(b.dataset.plus)]; l.qty = Math.min(20, l.qty + 1); openReview(); drawOrder(); }));
  s.querySelectorAll("[data-minus]").forEach((b) => b.addEventListener("click", () => { const l = cart.lines[Number(b.dataset.minus)]; l.qty = Math.max(1, l.qty - 1); openReview(); drawOrder(); }));
  s.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => { const l = cart.lines[Number(b.dataset.edit)]; openItem(l.item, l); }));
  s.querySelector("#posSend").addEventListener("click", send);
}

let sending = false;
async function send() {
  if (sending) return;
  const btn = overlay.querySelector("#posSend");
  if (!addingTab && !cart.who.table.trim() && !cart.who.tab.trim()) { openReview("Enter a table number or a name for the tab first."); return; }
  sending = true; btn.disabled = true; btn.textContent = "Sending…";
  try {
    const r = await api("/api/pos/orders", { method: "POST", body: {
      client_request_id: cart.crid, tab_id: addingTab?.id, tab_name: cart.who.tab, table: cart.who.table,
      items: cart.lines.map((l) => ({ variation_id: l.v.id, quantity: l.qty, modifier_ids: l.mods.map((m) => m.id), note: l.note }))
    } });
    cart.lines = []; cart.crid = null; cart.who = { table: "", tab: "" };
    close(); showSent(r);
  } catch (e) {
    sending = false; openReview(e.message); // the same request id is kept, so tapping Send again can never double the order
    return;
  }
  sending = false;
}

function showSent(r) {
  setNav("order");
  const bits = [];
  if (r.routed.kitchen) bits.push(`Kitchen iPad: ${r.routed.kitchen} item${r.routed.kitchen === 1 ? "" : "s"}${r.ticket_no ? ` (ticket #${r.ticket_no})` : ""}`);
  if (r.routed.bar) bits.push(`Bar screen: ${r.routed.bar} drink${r.routed.bar === 1 ? "" : "s"}`);
  if (r.routed.none) bits.push(`Square only: ${r.routed.none} item${r.routed.none === 1 ? "" : "s"}`);
  view.innerHTML = `<div class="pos-done"><div class="tick">${CHECK}</div><h2>Sent</h2><div class="pos-small">${esc(r.tab.name || "")}${r.tab.rounds > 1 ? ` · round ${r.tab.rounds}` : ""}${r.example ? " · example (not in Square)" : ""}</div>
    <ul>${bits.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
    ${(r.warnings || []).map((w) => `<div class="pos-banner err">${esc(w)}</div>`).join("")}
    <a class="pos-ghost" href="#order/${r.tab.id}" style="background:var(--gold-500);border-color:var(--gold-500)">Add more to this tab</a><a class="pos-ghost" href="#tabs">My tabs</a><a class="pos-ghost" href="#order" id="posNew">New order</a></div>`;
  view.querySelector("#posNew").addEventListener("click", () => { addingTab = null; });
}

// ---------------- my tabs ----------------
async function showTabs() {
  title.textContent = "My tabs";
  const draw = (d) => {
    setNav("tabs", d.tabs.filter((t) => t.mine).length);
    let html = "";
    if (d.tabs.some((t) => t.example)) html += `<div class="pos-banner">EXAMPLE DATA: these tabs are made up. Real Square tabs replace them once Square is connected.</div>`;
    if (d.admin) html += `<p class="pos-small"><label><input type="checkbox" id="posAll"${showAll ? " checked" : ""} /> Show every server's tabs</label></p>`;
    html += d.tabs.length ? d.tabs.map((t) => `<article class="pos-card pos-tab"><h3><span>${esc(t.name)}</span><span>${money(t.total_cents)}</span></h3>
      <div class="meta">${esc(t.server)} · ${t.rounds} round${t.rounds === 1 ? "" : "s"} · opened ${esc(fmtTime(asIso(t.created_at)))}${t.example ? " · example" : ""}</div>
      <ul>${t.items.map((i) => `<li><span>${esc(i.quantity)}× ${esc(i.name)}${i.variation ? ` <small>(${esc(i.variation)})</small>` : ""}${i.modifiers.length ? `<br /><small>${esc(i.modifiers.join(" · "))}</small>` : ""}</span><span class="pos-chip ${i.state}">${i.route === "food" ? { cooking: "Cooking", done: "Done", pending: "Sending" }[i.state] : i.route === "drink" ? { making: "At the bar", done: "Made", pending: "Sending" }[i.state] : "Square"}</span></li>`).join("")}</ul>
      ${d.can_order ? `<a class="pos-ghost" href="#order/${t.id}">Add items</a>` : ""}${d.admin ? `<button class="pos-ghost danger" type="button" data-cancel="${t.id}" data-name="${esc(t.name)}">Cancel tab (manager)</button>` : ""}</article>`).join("")
      : `<div class="empty-state"><strong>No open tabs</strong>Orders you send show up here. Pay them in Square when the guest is ready.</div>`;
    html += `<p class="pos-small">To pay: close the tab in Square. Once it's paid it drops off this list.</p>`;
    view.innerHTML = html;
    view.querySelector("#posAll")?.addEventListener("change", (e) => { showAll = e.target.checked; load(); });
    view.querySelectorAll("[data-cancel]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm(`Cancel “${b.dataset.name}”? Food and drinks on it are voided in Square and removed from the kitchen and bar screens.`)) return;
      try { await api(`/api/pos/tabs/${b.dataset.cancel}/cancel`, { method: "POST", body: {} }); toast("Tab canceled."); load(); } catch (e) { toast(e.message); }
    }));
  };
  const load = async () => draw(await api(`/api/pos/tabs${showAll ? "?all=1" : ""}`));
  await load();
  timer = setInterval(() => load().catch(() => {}), 8000);
}
let showAll = false;

// ---------------- bar screen ----------------
async function showBar() {
  title.textContent = "Bar";
  const draw = (d) => {
    setNav("bar");
    let html = d.open.some((t) => t.example) ? `<div class="pos-banner">EXAMPLE DATA: sample drink tickets. Real ones arrive when servers send orders.</div>` : "";
    html += `<p class="pos-small">Drinks servers send land here. Tap each drink when it's made. Square can't show an unpaid tab on the register, so this is the bar's list.</p>`;
    html += d.open.length ? d.open.map((t) => { const m = sinceMin(t.placed_at); return `<article class="pos-card bar-t${m >= 8 ? " late" : ""}">
      <div class="bar-head"><b>${t.table ? `Table ${esc(t.table)}` : esc(t.tab || "Tab")}</b><span class="bar-age">${m}m</span></div>
      <div class="bar-sub">${[t.table && t.tab ? esc(t.tab) : "", "from " + esc(t.server), t.round > 1 ? "round " + t.round : ""].filter(Boolean).join(" · ")}</div>
      ${t.items.map((i) => `<button class="bar-it${i.done ? " done" : ""}" type="button" data-t="${t.id}" data-u="${esc(i.uid)}" data-done="${i.done ? 0 : 1}"><span class="bar-box">${CHECK}</span><span class="nm">${i.quantity}× ${esc(i.name)}<small>${esc([i.variation, ...i.modifiers, i.note ? "“" + i.note + "”" : ""].filter(Boolean).join(" · "))}</small></span></button>`).join("")}
      <button class="pos-ghost" type="button" data-all="${t.id}">All made</button></article>`; }).join("") : `<div class="empty-state"><strong>No drinks waiting</strong>New orders appear here by themselves.</div>`;
    if (d.recent.length) html += `<h3 class="pos-small" style="margin-top:18px">Made in the last 2 hours</h3>` + d.recent.map((t) => `<div class="pos-small">✓ ${t.table ? "Table " + esc(t.table) : esc(t.tab || "Tab")} · ${t.items.map((i) => `${i.quantity}× ${esc(i.name)}`).join(", ")}</div>`).join("");
    view.innerHTML = html;
    view.querySelectorAll("[data-t]").forEach((b) => b.addEventListener("click", async () => { try { await api(`/api/pos/bar/${b.dataset.t}/items/${encodeURIComponent(b.dataset.u)}`, { method: "POST", body: { done: b.dataset.done === "1" } }); load(); } catch (e) { toast(e.message); } }));
    view.querySelectorAll("[data-all]").forEach((b) => b.addEventListener("click", async () => { try { await api(`/api/pos/bar/${b.dataset.all}/done`, { method: "POST", body: {} }); load(); } catch (e) { toast(e.message); } }));
  };
  const load = async () => draw(await api("/api/pos/bar"));
  await load();
  timer = setInterval(() => load().catch(() => {}), 5000);
}

// ---------------- manager tools ----------------
async function showTools() {
  title.textContent = "Ordering tools";
  const cfg = await api("/api/pos/config");
  setNav("tools");
  view.innerHTML = `${cfg.example ? `<div class="pos-banner">Square isn't connected, so this shows the sample menu. Connect Square to use your real items.</div>` : ""}
    <div class="pos-card"><label class="pos-switch"><span>Let servers order from the app</span><input type="checkbox" id="posOn" style="width:26px;height:26px"${cfg.enabled ? " checked" : ""} /></label>
      <p class="pos-small">Off until you're ready. Servers need to be in the Server group.</p></div>
    <div class="pos-card"><b>Where each Square category goes</b><p class="pos-small">Set from your Square categories. Change one here if it's wrong. “Square only” items (like merch) go to Square and nowhere else.</p>
      <table class="pos-table">${cfg.categories.map((c, i) => `<tr><td><b>${esc(c.name)}</b><br /><small>${c.count} items${c.overridden ? " · changed by you" : ""}</small></td>
        <td><select data-route="${i}" aria-label="Where ${esc(c.name)} goes"><option value="default"${c.overridden ? "" : " selected"}>Auto: ${ROUTE[c.default_route]}</option><option value="food"${c.overridden && c.route === "food" ? " selected" : ""}>Kitchen</option><option value="drink"${c.overridden && c.route === "drink" ? " selected" : ""}>Bar</option><option value="none"${c.overridden && c.route === "none" ? " selected" : ""}>Square only</option></select></td>
        <td><label><input type="checkbox" data-hide="${i}"${c.hidden ? " checked" : ""} /> Hide</label></td></tr>`).join("")}</table>
      <button class="pos-big gold" type="button" id="posSave" style="margin-top:12px">Save</button></div>
    <div class="pos-card"><b>Menu</b><p class="pos-small">${cfg.fetched_at ? "Last loaded " + esc(fmtTime(asIso(cfg.fetched_at))) + (cfg.stale ? " (Square didn't answer just now)" : "") + ". " : ""}It reloads by itself every 10 minutes.</p><button class="pos-ghost" type="button" id="posRefresh">Reload menu from Square now</button></div>`;
  view.querySelector("#posSave").addEventListener("click", async () => {
    const routes = {}, hidden = [];
    cfg.categories.forEach((c, i) => { routes[c.name] = view.querySelector(`[data-route="${i}"]`).value; if (view.querySelector(`[data-hide="${i}"]`).checked) hidden.push(c.name); });
    try { await api("/api/pos/config", { method: "PUT", body: { enabled: view.querySelector("#posOn").checked, routes, hidden_categories: hidden } }); access = await api("/api/pos/access"); menu = null; toast("Saved."); showTools(); } catch (e) { toast(e.message); }
  });
  view.querySelector("#posOn").addEventListener("change", async (e) => { try { await api("/api/pos/config", { method: "PUT", body: { enabled: e.target.checked } }); access = await api("/api/pos/access"); toast(e.target.checked ? "Ordering is on." : "Ordering is off."); } catch (er) { toast(er.message); } });
  view.querySelector("#posRefresh").addEventListener("click", async () => { try { await api("/api/pos/menu?refresh=1"); menu = null; toast("Menu reloaded."); showTools(); } catch (e) { toast(e.message); } });
}

(async () => {
  try {
    access = await api("/api/pos/access");
    if (access.admin) document.getElementById("backLink").href = "/";
    window.addEventListener("hashchange", route);
    await route();
  } catch (e) { view.innerHTML = `<div class="pos-banner err">${esc(e.message)}</div>`; }
})();
