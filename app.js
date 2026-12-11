// ============================================================================
// HouseClean ERP — Frontend conectado a Google Sheets (Apps Script) + Modo Demo
// ============================================================================

const CONFIG_KEY = "houseclean_erp_sheets_cfg";
const DEMO_KEY = "houseclean_erp_demo_db";

const state = {
  currentView: "dashboard",
  products: [],
  customers: [],
  suppliers: [],
  cart: [],
};

const VIEW_META = {
  dashboard: ["Resumen General", "Estado actual de inventario, ventas y caja"],
  pos: ["Punto de Venta (POS)", "Descuenta inventario y suma a caja automáticamente en Google Sheets"],
  inventory: ["Inventario y Kardex", "Control de productos, precios, alertas de stock y trazabilidad"],
  cash: ["Caja y Gastos", "Flujo de ingresos, egresos y saldo disponible del local"],
  contacts: ["Clientes y Proveedores", "Directorio comercial de tu local de aseo"],
};

const fmtCOP = (n) =>
  new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(n || 0));

const nowStr = () => new Date().toISOString().replace("T", " ").slice(0, 19);

function getConfig() {
  try {
    return JSON.parse(localStorage.getItem(CONFIG_KEY) || "{}");
  } catch {
    return {};
  }
}

function isLiveMode() {
  const cfg = getConfig();
  return Boolean(cfg.url && cfg.url.startsWith("http"));
}

function updateConnBadge() {
  const badge = document.getElementById("conn-badge");
  if (isLiveMode()) {
    badge.className = "conn-badge live";
    badge.textContent = "🟢 Conectado a Google Sheets";
  } else {
    badge.className = "conn-badge demo";
    badge.textContent = "🟡 Modo Demo Local";
  }
}

function showToast(msg, type = "success") {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = `toast ${type}`;
  setTimeout(() => el.classList.add("hidden"), 3400);
}

// ============================================================================
// CAPA DE DATOS: Google Apps Script (Live) o LocalStorage (Demo)
// ============================================================================
function getDemoDB() {
  const saved = localStorage.getItem(DEMO_KEY);
  if (saved) return JSON.parse(saved);
  const now = nowStr();
  const initial = {
    products: [
      { id: 1, sku: "DET-001", name: "Detergente Líquido Ropa x 1L", category: "Detergentes y Jabones", unit: "Litro", cost_price: 5500, sale_price: 9500, stock: 24, min_stock: 6, active: 1 },
      { id: 2, sku: "DET-002", name: "Detergente Líquido Ropa x Galón", category: "Detergentes y Jabones", unit: "Galón", cost_price: 17500, sale_price: 28000, stock: 12, min_stock: 4, active: 1 },
      { id: 3, sku: "DES-001", name: "Cloro / Hipoclorito al 5% x 1L", category: "Desinfectantes y Cloro", unit: "Litro", cost_price: 2200, sale_price: 4500, stock: 30, min_stock: 8, active: 1 },
      { id: 4, sku: "DES-003", name: "Amonio Cuaternario x 1L", category: "Desinfectantes y Cloro", unit: "Litro", cost_price: 5800, sale_price: 10500, stock: 4, min_stock: 5, active: 1 },
      { id: 5, sku: "ARO-001", name: "Limpiapisos Lavanda x 1L", category: "Aromatizantes", unit: "Litro", cost_price: 3200, sale_price: 6500, stock: 20, min_stock: 6, active: 1 },
      { id: 6, sku: "IMP-004", name: "Bolsas de Basura Industriales x 10", category: "Implementos de Aseo", unit: "Paquete", cost_price: 4200, sale_price: 7500, stock: 3, min_stock: 6, active: 1 },
      { id: 7, sku: "KIT-001", name: "Kit Aseo Básico Hogar (4 prod.)", category: "Kits de Aseo", unit: "Kit", cost_price: 18000, sale_price: 32000, stock: 6, min_stock: 2, active: 1 },
    ],
    movements: [
      { id: 1, product_id: 1, sku: "DET-001", product_name: "Detergente Líquido Ropa x 1L", movement_type: "ENTRADA", quantity: 24, stock_before: 0, stock_after: 24, reference: "INV-INICIAL", note: "Carga inicial demo", created_at: now },
    ],
    sales: [],
    cash: [
      { id: 1, movement_type: "INGRESO", category: "APERTURA_CAJA", amount: 200000, payment_method: "EFECTIVO", reference: "CAJA-001", description: "Base inicial de caja", created_at: now },
    ],
    customers: [
      { id: 1, name: "Cliente Mostrador", document: "000000000", phone: "", address: "Local" },
      { id: 2, name: "Edificio Los Pinos PH", document: "900456123-1", phone: "3012223344", address: "Calle 45 # 12-30" },
    ],
    suppliers: [
      { id: 1, name: "Químicos del Valle S.A.S.", contact: "Carlos Mendoza", phone: "3104558899", notes: "Entregas martes y viernes" },
    ],
  };
  localStorage.setItem(DEMO_KEY, JSON.stringify(initial));
  return initial;
}

function saveDemoDB(db) {
  localStorage.setItem(DEMO_KEY, JSON.stringify(db));
}

async function apiGet(action) {
  if (isLiveMode()) {
    const cfg = getConfig();
    const url = `${cfg.url}?action=${encodeURIComponent(action)}&pin=${encodeURIComponent(cfg.pin || "")}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data;
  }

  // Modo Demo Local
  const db = getDemoDB();
  if (action === "products") return db.products;
  if (action === "movements") return [...db.movements].reverse();
  if (action === "sales") return [...db.sales].reverse();
  if (action === "customers") return db.customers;
  if (action === "suppliers") return db.suppliers;
  if (action === "cash") {
    const total_in = db.cash.filter((c) => c.movement_type === "INGRESO").reduce((a, b) => a + b.amount, 0);
    const total_out = db.cash.filter((c) => c.movement_type === "EGRESO").reduce((a, b) => a + b.amount, 0);
    return { total_in, total_out, balance: total_in - total_out, movements: [...db.cash].reverse() };
  }
  if (action === "dashboard") {
    const cash = await apiGet("cash");
    const today = nowStr().slice(0, 10);
    const month = nowStr().slice(0, 7);
    const low = db.products.filter((p) => p.stock <= p.min_stock);
    const sToday = db.sales.filter((s) => s.created_at.startsWith(today));
    const sMonth = db.sales.filter((s) => s.created_at.startsWith(month));
    return {
      inventory: {
        total_products: db.products.length,
        inventory_cost_value: db.products.reduce((a, p) => a + p.stock * p.cost_price, 0),
        low_stock_count: low.length,
      },
      sales_today: { count: sToday.length, total: sToday.reduce((a, s) => a + s.total, 0) },
      sales_month: { count: sMonth.length, total: sMonth.reduce((a, s) => a + s.total, 0) },
      cash,
      low_stock_items: low,
      recent_sales: [...db.sales].reverse().slice(0, 8),
    };
  }
}

async function apiPost(action, payload) {
  if (isLiveMode()) {
    const cfg = getConfig();
    // text/plain evita preflight CORS en Google Apps Script
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, pin: cfg.pin || "", payload }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data;
  }

  // Modo Demo Local
  const db = getDemoDB();
  const now = nowStr();

  if (action === "create_product") {
    const sku = String(payload.sku).trim().toUpperCase();
    if (db.products.some((p) => p.sku === sku)) throw new Error(`Ya existe el SKU ${sku}`);
    const id = (db.products.at(-1)?.id || 0) + 1;
    const prod = { ...payload, id, sku, active: 1 };
    db.products.push(prod);
    if (prod.stock > 0) {
      db.movements.push({ id: db.movements.length + 1, product_id: id, sku, product_name: prod.name, movement_type: "ENTRADA", quantity: prod.stock, stock_before: 0, stock_after: prod.stock, reference: "ALTA", note: "Stock inicial", created_at: now });
    }
    saveDemoDB(db);
    return { ok: true, id };
  }

  if (action === "create_movement") {
    const prod = db.products.find((p) => p.id === payload.product_id);
    if (!prod) throw new Error("Producto no encontrado");
    const before = prod.stock;
    let delta = payload.quantity;
    if (payload.movement_type === "SALIDA") {
      if (before < payload.quantity) throw new Error("Stock insuficiente");
      delta = -payload.quantity;
    } else if (payload.movement_type === "AJUSTE") {
      delta = payload.quantity - before;
    }
    prod.stock = before + delta;
    const cost = payload.unit_cost || prod.cost_price;
    if (payload.movement_type === "ENTRADA" && payload.unit_cost) prod.cost_price = payload.unit_cost;
    db.movements.push({ id: db.movements.length + 1, product_id: prod.id, sku: prod.sku, product_name: prod.name, movement_type: payload.movement_type, quantity: delta, stock_before: before, stock_after: prod.stock, reference: payload.reference, note: payload.note, created_at: now });
    if (payload.movement_type === "ENTRADA" && payload.register_cash_expense) {
      db.cash.push({ id: db.cash.length + 1, movement_type: "EGRESO", category: "COMPRA_INVENTARIO", amount: cost * payload.quantity, payment_method: "EFECTIVO", description: `Compra ${payload.quantity} ${prod.unit} de ${prod.name}`, created_at: now });
    }
    saveDemoDB(db);
    return { ok: true };
  }

  if (action === "create_sale") {
    const cust = db.customers.find((c) => c.id === payload.customer_id);
    let subtotal = 0;
    const items = payload.items.map((i) => {
      const prod = db.products.find((p) => p.id === i.product_id);
      if (!prod || prod.stock < i.quantity) throw new Error(`Stock insuficiente para ${prod?.name || "producto"}`);
      subtotal += prod.sale_price * i.quantity;
      return { prod, quantity: i.quantity, unit_price: prod.sale_price };
    });
    const total = Math.max(0, subtotal - (payload.discount || 0));
    const saleId = db.sales.length + 1;
    const receipt = `V-${String(saleId).padStart(5, "0")}`;
    const status = payload.payment_method === "CREDITO" ? "PENDIENTE" : "PAGADA";

    items.forEach(({ prod, quantity }) => {
      const before = prod.stock;
      prod.stock -= quantity;
      db.movements.push({ id: db.movements.length + 1, product_id: prod.id, sku: prod.sku, product_name: prod.name, movement_type: "VENTA", quantity: -quantity, stock_before: before, stock_after: prod.stock, reference: receipt, note: `Venta ${receipt}`, created_at: now });
    });

    db.sales.push({
      id: saleId, receipt_number: receipt, customer_name: cust?.name || "Cliente Mostrador",
      payment_method: payload.payment_method, total, status, created_at: now,
      items: items.map((x) => ({ product_name: x.prod.name, quantity: x.quantity })),
    });
    if (status === "PAGADA" && total > 0) {
      db.cash.push({ id: db.cash.length + 1, movement_type: "INGRESO", category: "VENTA", amount: total, payment_method: payload.payment_method, reference: receipt, description: `Venta ${receipt}`, created_at: now });
    }
    saveDemoDB(db);
    return { ok: true, receipt_number: receipt, total };
  }

  if (action === "create_cash") {
    db.cash.push({ id: db.cash.length + 1, ...payload, created_at: now });
    saveDemoDB(db);
    return { ok: true };
  }
  if (action === "create_customer") {
    db.customers.push({ id: db.customers.length + 1, ...payload });
    saveDemoDB(db);
    return { ok: true };
  }
  if (action === "create_supplier") {
    db.suppliers.push({ id: db.suppliers.length + 1, ...payload });
    saveDemoDB(db);
    return { ok: true };
  }
}

// ============================================================================
// NAVEGACIÓN Y RENDERIZADO
// ============================================================================
function switchView(view) {
  state.currentView = view;
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
  document.getElementById(`view-${view}`).classList.add("active");
  document.querySelector(`.nav-btn[data-view="${view}"]`).classList.add("active");
  const [title, subtitle] = VIEW_META[view];
  document.getElementById("view-title").textContent = title;
  document.getElementById("view-subtitle").textContent = subtitle;
  refreshView(view);
}

async function refreshView(view = state.currentView) {
  try {
    if (view === "dashboard") await loadDashboard();
    if (view === "pos") {
      await Promise.all([loadProducts(), loadCustomers(), loadSalesHistory()]);
      renderPosProducts();
      renderCart();
    }
    if (view === "inventory") {
      await Promise.all([loadProducts(), loadKardex()]);
      renderInventory();
    }
    if (view === "cash") await loadCash();
    if (view === "contacts") await Promise.all([loadCustomers(), loadSuppliers()]);
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function loadDashboard() {
  const d = await apiGet("dashboard");
  document.getElementById("kpi-sales-today").textContent = fmtCOP(d.sales_today.total);
  document.getElementById("kpi-sales-today-count").textContent = `${d.sales_today.count} ventas hoy`;
  document.getElementById("kpi-sales-month").textContent = fmtCOP(d.sales_month.total);
  document.getElementById("kpi-sales-month-count").textContent = `${d.sales_month.count} ventas este mes`;
  document.getElementById("kpi-cash-balance").textContent = fmtCOP(d.cash.balance);
  document.getElementById("kpi-cash-detail").textContent = `Entradas ${fmtCOP(d.cash.total_in)} · Salidas ${fmtCOP(d.cash.total_out)}`;
  document.getElementById("kpi-inv-cost").textContent = fmtCOP(d.inventory.inventory_cost_value);
  document.getElementById("kpi-inv-low").textContent = `${d.inventory.low_stock_count} productos con stock bajo`;

  document.getElementById("dash-low-stock").innerHTML = d.low_stock_items.length
    ? d.low_stock_items.map((p) => `<tr><td><code>${p.sku}</code></td><td>${p.name}</td><td><span class="badge badge-low">${p.stock} ${p.unit}</span></td><td>${p.min_stock}</td></tr>`).join("")
    : `<tr><td colspan="4" class="muted">Todo el inventario está por encima del mínimo.</td></tr>`;

  document.getElementById("dash-recent-sales").innerHTML = d.recent_sales.length
    ? d.recent_sales.map((s) => `<tr><td><strong>${s.receipt_number}</strong></td><td>${s.customer_name}</td><td><span class="badge badge-info">${s.payment_method}</span></td><td><strong>${fmtCOP(s.total)}</strong></td></tr>`).join("")
    : `<tr><td colspan="4" class="muted">Aún no se han registrado ventas.</td></tr>`;
}

async function loadProducts() {
  state.products = await apiGet("products");
  document.getElementById("mov-product").innerHTML = state.products
    .map((p) => `<option value="${p.id}">${p.sku} — ${p.name} (Stock: ${p.stock})</option>`)
    .join("");
}

function renderInventory() {
  const term = (document.getElementById("inv-search").value || "").toLowerCase();
  const filtered = state.products.filter((p) => p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term));
  document.getElementById("inventory-body").innerHTML = filtered.map((p) => {
    const margin = p.sale_price > 0 ? Math.round(((p.sale_price - p.cost_price) / p.sale_price) * 100) : 0;
    const cls = Number(p.stock) <= Number(p.min_stock) ? "badge-low" : "badge-ok";
    return `<tr>
      <td><code>${p.sku}</code></td>
      <td><strong>${p.name}</strong><div class="muted">${p.unit}</div></td>
      <td>${p.category || "-"}</td>
      <td>${fmtCOP(p.cost_price)}</td>
      <td><strong>${fmtCOP(p.sale_price)}</strong></td>
      <td>${margin}%</td>
      <td><span class="badge ${cls}">${p.stock}</span> <span class="muted">/ min ${p.min_stock}</span></td>
    </tr>`;
  }).join("");
}

async function loadKardex() {
  const rows = await apiGet("movements");
  document.getElementById("kardex-body").innerHTML = rows.map((m) => {
    const cls = Number(m.quantity) >= 0 ? "badge-ok" : "badge-warn";
    const sign = Number(m.quantity) > 0 ? `+${m.quantity}` : m.quantity;
    return `<tr><td>${m.created_at}</td><td><code>${m.sku}</code> ${m.product_name}</td><td><span class="badge badge-info">${m.movement_type}</span></td><td><span class="badge ${cls}">${sign}</span></td><td>${m.stock_before} → <strong>${m.stock_after}</strong></td><td>${m.reference || "-"}</td><td>${m.note || "-"}</td></tr>`;
  }).join("");
}

function renderPosProducts() {
  const term = (document.getElementById("pos-search").value || "").toLowerCase();
  const filtered = state.products.filter((p) => p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term));
  document.getElementById("pos-products").innerHTML = filtered.map((p) => `
    <button type="button" class="pos-item-card ${Number(p.stock) <= 0 ? "out" : ""}" onclick="addToCart(${p.id})" ${Number(p.stock) <= 0 ? "disabled" : ""}>
      <span class="pos-item-sku">${p.sku}</span>
      <span class="pos-item-name">${p.name}</span>
      <span class="pos-item-price">${fmtCOP(p.sale_price)}</span>
      <span class="pos-item-stock">Stock: ${p.stock} ${p.unit}</span>
    </button>
  `).join("");
}

window.addToCart = (id) => {
  const prod = state.products.find((p) => Number(p.id) === Number(id));
  if (!prod || Number(prod.stock) <= 0) return;
  const ex = state.cart.find((c) => Number(c.product_id) === Number(id));
  if (ex) {
    if (ex.quantity + 1 > Number(prod.stock)) return showToast(`No hay más stock de ${prod.name}`, "error");
    ex.quantity += 1;
  } else {
    state.cart.push({ product_id: Number(prod.id), name: prod.name, unit_price: Number(prod.sale_price), quantity: 1, max: Number(prod.stock) });
  }
  renderCart();
};

window.changeCartQty = (id, delta) => {
  const idx = state.cart.findIndex((c) => c.product_id === id);
  if (idx === -1) return;
  const next = state.cart[idx].quantity + delta;
  if (next <= 0) state.cart.splice(idx, 1);
  else if (next <= state.cart[idx].max) state.cart[idx].quantity = next;
  else showToast("Supera el stock disponible", "error");
  renderCart();
};

function renderCart() {
  const list = document.getElementById("pos-cart-items");
  list.innerHTML = state.cart.length
    ? state.cart.map((c) => `<div class="cart-row"><div><strong>${c.name}</strong><div class="muted">${fmtCOP(c.unit_price)} c/u</div></div><div class="cart-qty"><button type="button" onclick="changeCartQty(${c.product_id}, -1)">-</button><strong>${c.quantity}</strong><button type="button" onclick="changeCartQty(${c.product_id}, 1)">+</button></div></div>`).join("")
    : `<p class="muted">Haz clic en un producto para agregarlo a la venta.</p>`;
  const subtotal = state.cart.reduce((a, c) => a + c.unit_price * c.quantity, 0);
  const discount = Number(document.getElementById("pos-discount").value || 0);
  document.getElementById("pos-subtotal").textContent = fmtCOP(subtotal);
  document.getElementById("pos-total").textContent = fmtCOP(Math.max(0, subtotal - discount));
}

async function loadSalesHistory() {
  const sales = await apiGet("sales");
  document.getElementById("sales-history-body").innerHTML = sales.length
    ? sales.map((s) => {
        const itemsTxt = (s.items || []).map((i) => `${i.quantity}x ${i.product_name}`).join(", ");
        const cls = s.status === "PAGADA" ? "badge-ok" : "badge-warn";
        return `<tr><td><strong>${s.receipt_number}</strong></td><td>${s.created_at}</td><td>${s.customer_name}</td><td>${itemsTxt}</td><td>${s.payment_method}</td><td><span class="badge ${cls}">${s.status}</span></td><td><strong>${fmtCOP(s.total)}</strong></td></tr>`;
      }).join("")
    : `<tr><td colspan="7" class="muted">Sin ventas registradas todavía.</td></tr>`;
}

async function loadCash() {
  const c = await apiGet("cash");
  document.getElementById("cash-in").textContent = fmtCOP(c.total_in);
  document.getElementById("cash-out").textContent = fmtCOP(c.total_out);
  document.getElementById("cash-balance").textContent = fmtCOP(c.balance);
  document.getElementById("cash-body").innerHTML = c.movements.map((m) => {
    const cls = m.movement_type === "INGRESO" ? "badge-ok" : "badge-low";
    return `<tr><td>${m.created_at}</td><td><span class="badge ${cls}">${m.movement_type}</span></td><td>${m.category}</td><td>${m.payment_method}</td><td>${m.description || m.reference || "-"}</td><td><strong>${fmtCOP(m.amount)}</strong></td></tr>`;
  }).join("");
}

async function loadCustomers() {
  state.customers = await apiGet("customers");
  document.getElementById("pos-customer").innerHTML = state.customers.map((c) => `<option value="${c.id}">${c.name}</option>`).join("");
  document.getElementById("customers-body").innerHTML = state.customers
    .map((c) => `<tr><td><strong>${c.name}</strong></td><td>${c.document || "-"}</td><td>${c.phone || "-"}</td><td>${c.address || "-"}</td></tr>`).join("");
}

async function loadSuppliers() {
  state.suppliers = await apiGet("suppliers");
  document.getElementById("suppliers-body").innerHTML = state.suppliers
    .map((s) => `<tr><td><strong>${s.name}</strong></td><td>${s.contact || "-"}</td><td>${s.phone || "-"}</td><td>${s.notes || "-"}</td></tr>`).join("");
}

// ============================================================================
// EVENTOS
// ============================================================================
document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.view)));
document.getElementById("btn-refresh").addEventListener("click", () => refreshView());
document.getElementById("pos-search").addEventListener("input", renderPosProducts);
document.getElementById("pos-discount").addEventListener("input", renderCart);
document.getElementById("inv-search").addEventListener("input", renderInventory);
document.getElementById("btn-clear-cart").addEventListener("click", () => { state.cart = []; renderCart(); });
document.getElementById("btn-toggle-new-product").addEventListener("click", () => document.getElementById("form-new-product").classList.toggle("hidden"));

// Modal configuración Google Sheets
const modal = document.getElementById("config-modal");
document.getElementById("btn-open-config").addEventListener("click", () => {
  const cfg = getConfig();
  document.getElementById("cfg-url").value = cfg.url || "";
  document.getElementById("cfg-pin").value = cfg.pin || "";
  modal.classList.remove("hidden");
});
document.getElementById("btn-close-config").addEventListener("click", () => modal.classList.add("hidden"));
document.getElementById("btn-use-demo").addEventListener("click", () => {
  localStorage.removeItem(CONFIG_KEY);
  updateConnBadge();
  modal.classList.add("hidden");
  showToast("Modo Demo Local activado");
  refreshView();
});
document.getElementById("form-config").addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = document.getElementById("cfg-url").value.trim();
  const pin = document.getElementById("cfg-pin").value.trim();
  if (!url) {
    localStorage.removeItem(CONFIG_KEY);
    updateConnBadge();
    modal.classList.add("hidden");
    return refreshView();
  }
  try {
    const testRes = await fetch(`${url}?action=ping&pin=${encodeURIComponent(pin)}`);
    const data = await testRes.json();
    if (data.error) throw new Error(data.error);
    localStorage.setItem(CONFIG_KEY, JSON.stringify({ url, pin }));
    updateConnBadge();
    modal.classList.add("hidden");
    showToast("¡Conectado a tu Google Sheet correctamente!");
    refreshView();
  } catch (err) {
    showToast("Error de conexión: " + err.message, "error");
  }
});

// Formularios ERP
document.getElementById("btn-complete-sale").addEventListener("click", async () => {
  if (!state.cart.length) return showToast("Agrega al menos un producto", "error");
  try {
    const res = await apiPost("create_sale", {
      customer_id: Number(document.getElementById("pos-customer").value) || null,
      payment_method: document.getElementById("pos-payment").value,
      discount: Number(document.getElementById("pos-discount").value || 0),
      items: state.cart.map((c) => ({ product_id: c.product_id, quantity: c.quantity })),
    });
    state.cart = [];
    document.getElementById("pos-discount").value = 0;
    showToast(`Venta ${res.receipt_number} registrada (${fmtCOP(res.total)})`);
    await refreshView("pos");
  } catch (err) { showToast(err.message, "error"); }
});

document.getElementById("form-new-product").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await apiPost("create_product", {
      sku: fd.get("sku"), name: fd.get("name"), category: fd.get("category"), unit: fd.get("unit"),
      cost_price: Number(fd.get("cost_price")), sale_price: Number(fd.get("sale_price")),
      stock: Number(fd.get("stock") || 0), min_stock: Number(fd.get("min_stock") || 5),
    });
    e.target.reset();
    e.target.classList.add("hidden");
    showToast("Producto guardado");
    await refreshView("inventory");
  } catch (err) { showToast(err.message, "error"); }
});

document.getElementById("form-movement").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await apiPost("create_movement", {
      product_id: Number(fd.get("product_id")), movement_type: fd.get("movement_type"),
      quantity: Number(fd.get("quantity")), unit_cost: fd.get("unit_cost") ? Number(fd.get("unit_cost")) : null,
      reference: fd.get("reference") || "", note: fd.get("note") || "",
      register_cash_expense: fd.get("register_cash_expense") === "on",
    });
    e.target.reset();
    showToast("Movimiento registrado en Kardex");
    await refreshView("inventory");
  } catch (err) { showToast(err.message, "error"); }
});

document.getElementById("form-cash").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await apiPost("create_cash", {
      movement_type: fd.get("movement_type"), category: fd.get("category"),
      amount: Number(fd.get("amount")), payment_method: fd.get("payment_method"),
      description: fd.get("description"),
    });
    e.target.reset();
    showToast("Movimiento de caja registrado");
    await loadCash();
  } catch (err) { showToast(err.message, "error"); }
});

document.getElementById("form-customer").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await apiPost("create_customer", { name: fd.get("name"), document: fd.get("document") || "", phone: fd.get("phone") || "", address: fd.get("address") || "" });
    e.target.reset();
    showToast("Cliente agregado");
    await loadCustomers();
  } catch (err) { showToast(err.message, "error"); }
});

document.getElementById("form-supplier").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await apiPost("create_supplier", { name: fd.get("name"), contact: fd.get("contact") || "", phone: fd.get("phone") || "", email: fd.get("email") || "" });
    e.target.reset();
    showToast("Proveedor agregado");
    await loadSuppliers();
  } catch (err) { showToast(err.message, "error"); }
});

// Inicio
updateConnBadge();
loadDashboard();
