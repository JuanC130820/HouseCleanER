// ============================================================================
// HouseClean ERP — Frontend conectado a Google Sheets (Apps Script) + Modo Demo
// ============================================================================

const THEME_KEY = "houseclean_theme";
function getActiveTheme() {
  return document.documentElement.getAttribute("data-theme") || "dark";
}
function applyTheme(theme, rerender = true) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem(THEME_KEY, next);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", next === "dark" ? "#09090b" : "#0e4a3d");
  if (rerender && state.currentView === "dashboard" && dashState.optionsInitialized) {
    renderDashboard();
  }
}
applyTheme(localStorage.getItem(THEME_KEY) || "dark", false);

const DEMO_KEY = "houseclean_erp_demo_db_v3";
const AUTH_KEY = "houseclean_erp_auth";
const AUTH_DIGEST = "db786223-ad862611";
const SHEETS_API_URL = "https://script.google.com/macros/s/AKfycbyjffIaaBd9Lg0yafwV0KqD_TF_WA-QAk32aWwygylr3QbLzxL0hCyJIXXbghb4FD0rZA/exec";
const SHEETS_API_PIN = "150324";

const MONTH_NAMES = [
  "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const MONTH_SHORT = ["", "Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

const dashState = {
  mode: "period",
  year: "2026",
  month: "all",
  range: "all",
  compareA: "",
  compareB: "",
  series: "all",
  rightTab: "summary",
  sales: [],
  cash: { total_in: 0, total_out: 0, balance: 0, movements: [] },
  products: [],
  optionsInitialized: false,
};

function computeAuthDigest(str) {
  let h1 = 0x811c9dc5;
  let h2 = 5381;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2, 33) ^ c;
  }
  return `${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}`;
}

function isAuthenticated() {
  return (
    sessionStorage.getItem(AUTH_KEY) === AUTH_DIGEST ||
    localStorage.getItem(AUTH_KEY) === AUTH_DIGEST
  );
}

function showLoginScreen() {
  document.getElementById("login-screen")?.classList.remove("hidden");
  document.getElementById("app-shell")?.classList.add("hidden");
  requestAnimationFrame(resizeAgFields);
  const userInput = document.getElementById("login-user");
  if (userInput) userInput.focus();
}

function enterERP() {
  document.getElementById("login-screen")?.classList.add("hidden");
  document.getElementById("app-shell")?.classList.remove("hidden");
  updateGreeting();
  updateConnBadge();
  requestAnimationFrame(resizeAgFields);
  refreshView(state.currentView);
}

function updateGreeting() {
  const el = document.getElementById("hero-eyebrow");
  if (!el) return;
  const h = new Date().getHours();
  const saludo = h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
  el.textContent = `${saludo}, ADMIN`;
}

window.openQuickCashTab = () => {
  document.querySelectorAll("#dash-right-menu .right-menu-btn").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".rtab-pane").forEach((p) => p.classList.remove("active"));
  const btn = document.querySelector('#dash-right-menu .right-menu-btn[data-rtab="new-cash"]');
  btn?.classList.add("active");
  document.getElementById("rtab-new-cash")?.classList.add("active");
  dashState.rightTab = "new-cash";
  document.getElementById("rtab-new-cash")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
};

const state = {
  currentView: "pos",
  posCategory: "ALL",
  posStatus: "ALL",
  invCategory: "ALL",
  invStatus: "ALL",
  products: [],
  customers: [],
  suppliers: [],
  cart: [],
};

// Contador persistente de unidades vendidas por SKU para ordenar por más vendidos
const SOLD_COUNTS_KEY = "houseclean_erp_sold_counts";
function getSoldCounts() {
  try { return JSON.parse(localStorage.getItem(SOLD_COUNTS_KEY) || "{}"); } catch { return {}; }
}
function recordSoldItems(items) {
  const counts = getSoldCounts();
  (items || []).forEach((it) => {
    const key = String(it.sku || it.product_id || "").trim();
    if (!key) return;
    counts[key] = (Number(counts[key]) || 0) + Number(it.quantity || 0);
  });
  localStorage.setItem(SOLD_COUNTS_KEY, JSON.stringify(counts));
}
function getProductSoldCount(prod, counts) {
  return Number(counts[String(prod.sku || "").trim()] || counts[String(prod.id || "")] || 0);
}

const VIEW_META = {
  pos: ["Ventas", ""],
  inventory: ["Inventario", ""],
  customers: ["Clientes", ""],
  suppliers: ["Proveedores", ""],
  pricing: ["Precios", ""],
  dashboard: ["Tablero", ""],
};

const fmtCOP = (n) =>
  new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(n || 0));

const nowStr = () => new Date().toISOString().replace("T", " ").slice(0, 19);

function getConfig() {
  return { url: SHEETS_API_URL, pin: SHEETS_API_PIN };
}

function isLiveMode() {
  return Boolean(SHEETS_API_URL && SHEETS_API_URL.startsWith("http"));
}

function updateConnBadge() {
  // Conexión 100% automática a 001.Inventario (sin botón ni modal manual)
}

function showToast(msg, type = "success") {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = `toast ${type}`;
  setTimeout(() => el.classList.add("hidden"), 3400);
}

let celebrateTimer = null;
function showCelebrateToast(title, subtitle) {
  const box = document.getElementById("celebrate-toast");
  if (!box) return showToast(`${title} · ${subtitle}`);
  const tEl = document.getElementById("celebrate-title");
  const sEl = document.getElementById("celebrate-sub");
  if (tEl) tEl.textContent = title;
  if (sEl) sEl.textContent = subtitle;
  box.classList.remove("hidden");
  clearTimeout(celebrateTimer);
  celebrateTimer = setTimeout(() => box.classList.add("hidden"), 4200);
  triggerHeroMascotCelebrate();
}

let heroMascotTimer = null;
function triggerHeroMascotCelebrate() {
  const img = document.getElementById("hero-mascot-img");
  if (!img) return;
  img.src = "./assets/hc-celebrate.webp?v=2";
  clearTimeout(heroMascotTimer);
  heroMascotTimer = setTimeout(() => {
    img.src = "./assets/hc-wave.webp?v=2";
  }, 2400);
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
      { id: 2, sku: "00001", name: "JABON REY", category: "Detergente", unit: "500 ML", cost_price: 0, sale_price: 3500, stock: 100, min_stock: 10, active: 1 },
      { id: 3, sku: "00002", name: "JABON REY", category: "Detergente", unit: "1 L", cost_price: 0, sale_price: 6000, stock: 100, min_stock: 10, active: 1 },
      { id: 4, sku: "00003", name: "JABON REY", category: "Detergente", unit: "2 L", cost_price: 0, sale_price: 12000, stock: 100, min_stock: 10, active: 1 },
      { id: 5, sku: "00004", name: "JABON REY", category: "Detergente", unit: "3 L", cost_price: 0, sale_price: 17900, stock: 100, min_stock: 10, active: 1 },
      { id: 6, sku: "00005", name: "JABON REY", category: "Detergente", unit: "3.8 L", cost_price: 0, sale_price: 21300, stock: 100, min_stock: 10, active: 1 },
      { id: 7, sku: "00006", name: "TIPO ARIEL", category: "Detergente", unit: "500 ML", cost_price: 0, sale_price: 3500, stock: 100, min_stock: 10, active: 1 },
      { id: 8, sku: "00007", name: "TIPO ARIEL", category: "Detergente", unit: "1 L", cost_price: 0, sale_price: 6000, stock: 100, min_stock: 10, active: 1 },
      { id: 9, sku: "00008", name: "TIPO ARIEL", category: "Detergente", unit: "2 L", cost_price: 0, sale_price: 12000, stock: 100, min_stock: 10, active: 1 },
      { id: 10, sku: "00009", name: "TIPO ARIEL", category: "Detergente", unit: "3 L", cost_price: 0, sale_price: 17900, stock: 100, min_stock: 10, active: 1 },
      { id: 11, sku: "00010", name: "TIPO ARIEL", category: "Detergente", unit: "3.8 L", cost_price: 0, sale_price: 21300, stock: 100, min_stock: 10, active: 1 },
    ],
    movements: [
      { id: 1, product_id: 2, sku: "00001", product_name: "JABON REY · 500 ML", movement_type: "ENTRADA", quantity: 100, stock_before: 0, stock_after: 100, reference: "001.Inventario", note: "Carga inicial inventario", created_at: now },
    ],
    sales: [
      { id: 1, receipt_number: "V-00001", customer_name: "Edificio Los Pinos PH", payment_method: "TRANSFERENCIA", total: 215000, status: "PAGADA", created_at: "2025-11-18 10:15:00", items: [{ product_name: "Detergente Líquido Ropa x Galón", quantity: 5 }, { product_name: "Cloro / Hipoclorito al 5% x 1L", quantity: 10 }, { product_name: "Bolsas de Basura Industriales x 10", quantity: 4 }] },
      { id: 2, receipt_number: "V-00002", customer_name: "Cliente Mostrador", payment_method: "EFECTIVO", total: 148000, status: "PAGADA", created_at: "2025-12-12 15:40:00", items: [{ product_name: "Kit Aseo Básico Hogar (4 prod.)", quantity: 3 }, { product_name: "Limpiapisos Lavanda x 1L", quantity: 8 }] },
      { id: 3, receipt_number: "V-00003", customer_name: "Edificio Los Pinos PH", payment_method: "TRANSFERENCIA", total: 312000, status: "PAGADA", created_at: "2026-07-14 09:30:00", items: [{ product_name: "Detergente Líquido Ropa x Galón", quantity: 8 }, { product_name: "Amonio Cuaternario x 1L", quantity: 6 }, { product_name: "Cloro / Hipoclorito al 5% x 1L", quantity: 5 }] },
      { id: 4, receipt_number: "V-00004", customer_name: "Cliente Mostrador", payment_method: "NEQUI", total: 185500, status: "PAGADA", created_at: "2026-08-09 14:20:00", items: [{ product_name: "Detergente Líquido Ropa x 1L", quantity: 10 }, { product_name: "Limpiapisos Lavanda x 1L", quantity: 9 }, { product_name: "Kit Aseo Básico Hogar (4 prod.)", quantity: 1 }] },
      { id: 5, receipt_number: "V-00005", customer_name: "Edificio Los Pinos PH", payment_method: "TRANSFERENCIA", total: 420000, status: "PAGADA", created_at: "2026-09-16 11:05:00", items: [{ product_name: "Detergente Líquido Ropa x Galón", quantity: 10 }, { product_name: "Kit Aseo Básico Hogar (4 prod.)", quantity: 3 }, { product_name: "Bolsas de Basura Industriales x 10", quantity: 6 }] },
      { id: 6, receipt_number: "V-00006", customer_name: "Cliente Mostrador", payment_method: "EFECTIVO", total: 264000, status: "PAGADA", created_at: "2026-10-11 16:45:00", items: [{ product_name: "Detergente Líquido Ropa x 1L", quantity: 12 }, { product_name: "Cloro / Hipoclorito al 5% x 1L", quantity: 12 }, { product_name: "Kit Aseo Básico Hogar (4 prod.)", quantity: 3 }] },
      { id: 7, receipt_number: "V-00007", customer_name: "Edificio Los Pinos PH", payment_method: "NEQUI", total: 389000, status: "PAGADA", created_at: "2026-10-24 10:10:00", items: [{ product_name: "Detergente Líquido Ropa x Galón", quantity: 9 }, { product_name: "Amonio Cuaternario x 1L", quantity: 8 }, { product_name: "Limpiapisos Lavanda x 1L", quantity: 8 }] },
      { id: 8, receipt_number: "V-00008", customer_name: "Cliente Mostrador", payment_method: "EFECTIVO", total: 298000, status: "PAGADA", created_at: "2026-11-08 13:15:00", items: [{ product_name: "Kit Aseo Básico Hogar (4 prod.)", quantity: 5 }, { product_name: "Detergente Líquido Ropa x 1L", quantity: 10 }, { product_name: "Cloro / Hipoclorito al 5% x 1L", quantity: 9 }] },
      { id: 9, receipt_number: "V-00009", customer_name: "Edificio Los Pinos PH", payment_method: "TRANSFERENCIA", total: 456000, status: "PAGADA", created_at: "2026-11-22 09:50:00", items: [{ product_name: "Detergente Líquido Ropa x Galón", quantity: 12 }, { product_name: "Bolsas de Basura Industriales x 10", quantity: 16 }] },
      { id: 10, receipt_number: "V-00010", customer_name: "Cliente Mostrador", payment_method: "DAVIPLATA", total: 342000, status: "PAGADA", created_at: "2026-12-03 11:30:00", items: [{ product_name: "Detergente Líquido Ropa x Galón", quantity: 7 }, { product_name: "Kit Aseo Básico Hogar (4 prod.)", quantity: 4 }, { product_name: "Limpiapisos Lavanda x 1L", quantity: 3 }] },
      { id: 11, receipt_number: "V-00011", customer_name: "Edificio Los Pinos PH", payment_method: "TRANSFERENCIA", total: 518000, status: "PAGADA", created_at: "2026-12-09 16:05:00", items: [{ product_name: "Detergente Líquido Ropa x Galón", quantity: 14 }, { product_name: "Amonio Cuaternario x 1L", quantity: 12 }] },
    ],
    cash: [
      { id: 1, movement_type: "INGRESO", category: "VENTA", amount: 215000, payment_method: "TRANSFERENCIA", reference: "V-00001", description: "Venta V-00001", created_at: "2025-11-18 10:15:00" },
      { id: 2, movement_type: "EGRESO", category: "COMPRA_INVENTARIO", amount: 120000, payment_method: "EFECTIVO", reference: "FAC-2501", description: "Reposición insumos noviembre", created_at: "2025-11-20 09:00:00" },
      { id: 3, movement_type: "INGRESO", category: "VENTA", amount: 148000, payment_method: "EFECTIVO", reference: "V-00002", description: "Venta V-00002", created_at: "2025-12-12 15:40:00" },
      { id: 4, movement_type: "EGRESO", category: "SERVICIOS", amount: 85000, payment_method: "TRANSFERENCIA", reference: "SRV-2512", description: "Servicios públicos local", created_at: "2025-12-15 10:00:00" },
      { id: 5, movement_type: "INGRESO", category: "VENTA", amount: 312000, payment_method: "TRANSFERENCIA", reference: "V-00003", description: "Venta V-00003", created_at: "2026-07-14 09:30:00" },
      { id: 6, movement_type: "EGRESO", category: "COMPRA_INVENTARIO", amount: 175000, payment_method: "TRANSFERENCIA", reference: "FAC-2607", description: "Compra Químicos del Valle", created_at: "2026-07-18 11:00:00" },
      { id: 7, movement_type: "INGRESO", category: "VENTA", amount: 185500, payment_method: "NEQUI", reference: "V-00004", description: "Venta V-00004", created_at: "2026-08-09 14:20:00" },
      { id: 8, movement_type: "EGRESO", category: "ARRIENDO", amount: 140000, payment_method: "TRANSFERENCIA", reference: "ARR-08", description: "Aporte arriendo local", created_at: "2026-08-05 08:30:00" },
      { id: 9, movement_type: "INGRESO", category: "VENTA", amount: 420000, payment_method: "TRANSFERENCIA", reference: "V-00005", description: "Venta V-00005", created_at: "2026-09-16 11:05:00" },
      { id: 10, movement_type: "EGRESO", category: "COMPRA_INVENTARIO", amount: 210000, payment_method: "TRANSFERENCIA", reference: "FAC-2609", description: "Pedido galones y cloro", created_at: "2026-09-19 10:15:00" },
      { id: 11, movement_type: "INGRESO", category: "VENTA", amount: 264000, payment_method: "EFECTIVO", reference: "V-00006", description: "Venta V-00006", created_at: "2026-10-11 16:45:00" },
      { id: 12, movement_type: "INGRESO", category: "VENTA", amount: 389000, payment_method: "NEQUI", reference: "V-00007", description: "Venta V-00007", created_at: "2026-10-24 10:10:00" },
      { id: 13, movement_type: "EGRESO", category: "COMPRA_INVENTARIO", amount: 295000, payment_method: "TRANSFERENCIA", reference: "FAC-2610", description: "Reposición inventario octubre", created_at: "2026-10-25 14:00:00" },
      { id: 14, movement_type: "INGRESO", category: "VENTA", amount: 298000, payment_method: "EFECTIVO", reference: "V-00008", description: "Venta V-00008", created_at: "2026-11-08 13:15:00" },
      { id: 15, movement_type: "INGRESO", category: "VENTA", amount: 456000, payment_method: "TRANSFERENCIA", reference: "V-00009", description: "Venta V-00009", created_at: "2026-11-22 09:50:00" },
      { id: 16, movement_type: "EGRESO", category: "ARRIENDO", amount: 220000, payment_method: "TRANSFERENCIA", reference: "ARR-11", description: "Arriendo y servicios noviembre", created_at: "2026-11-05 09:00:00" },
      { id: 17, movement_type: "EGRESO", category: "TRANSPORTE", amount: 65000, payment_method: "EFECTIVO", reference: "DOM-11", description: "Domicilios y fletes noviembre", created_at: "2026-11-26 17:00:00" },
      { id: 18, movement_type: "INGRESO", category: "APERTURA_CAJA", amount: 200000, payment_method: "EFECTIVO", reference: "CAJA-001", description: "Base de caja diciembre", created_at: "2026-12-01 08:00:00" },
      { id: 19, movement_type: "INGRESO", category: "VENTA", amount: 342000, payment_method: "DAVIPLATA", reference: "V-00010", description: "Venta V-00010", created_at: "2026-12-03 11:30:00" },
      { id: 20, movement_type: "INGRESO", category: "VENTA", amount: 518000, payment_method: "TRANSFERENCIA", reference: "V-00011", description: "Venta V-00011", created_at: "2026-12-09 16:05:00" },
      { id: 21, movement_type: "EGRESO", category: "COMPRA_INVENTARIO", amount: 310000, payment_method: "TRANSFERENCIA", reference: "FAC-2612", description: "Compra mayorista diciembre", created_at: "2026-12-04 10:30:00" },
      { id: 22, movement_type: "EGRESO", category: "SERVICIOS", amount: 78000, payment_method: "NEQUI", reference: "SRV-12", description: "Agua y energía diciembre", created_at: "2026-12-08 09:15:00" },
    ],
    customers: [
      { id: 1, name: "Cliente Mostrador", document: "000000000", phone: "", address: "Local", notes: "Ventas rápidas de mostrador" },
      { id: 2, name: "Edificio Los Pinos PH", document: "900456123-1", phone: "3012223344", address: "Calle 45 # 12-30", notes: "Compra mensual" },
    ],
    suppliers: [
      { id: 1, name: "Químicos del Valle S.A.S.", contact: "Carlos Mendoza", phone: "3104558899", email: "ventas@quimicosvalle.co", notes: "Entregas martes y viernes" },
    ],
  };
  localStorage.setItem(DEMO_KEY, JSON.stringify(initial));
  return initial;
}

function saveDemoDB(db) {
  localStorage.setItem(DEMO_KEY, JSON.stringify(db));
}

// Costos locales opcionales (hasta que se cree la hoja de Costos del ERP)
const COST_OVERRIDES_KEY = "houseclean_erp_local_costs";
function getLocalCosts() {
  try { return JSON.parse(localStorage.getItem(COST_OVERRIDES_KEY) || "{}"); } catch { return {}; }
}
function setLocalCost(sku, cost) {
  const costs = getLocalCosts();
  costs[String(sku)] = Number(cost || 0);
  localStorage.setItem(COST_OVERRIDES_KEY, JSON.stringify(costs));
}

async function apiGet(action) {
  // En modo conectado a 001.Inventario, el inventario (products) viene 100% en vivo de Google Sheets.
  // Los demás módulos (ventas, caja, clientes, proveedores) se almacenan localmente hasta agregar sus hojas.
  if (isLiveMode() && action === "products") {
    const cfg = getConfig();
    const url = `${cfg.url}?action=products&pin=${encodeURIComponent(cfg.pin || SHEETS_API_PIN)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    const localCosts = getLocalCosts();
    return data.map((p) => ({
      ...p,
      cost_price: localCosts[String(p.sku)] !== undefined ? localCosts[String(p.sku)] : Number(p.cost_price || 0),
    }));
  }

  const db = getDemoDB();
  if (action === "products") {
    const localCosts = getLocalCosts();
    return db.products.map((p) => ({
      ...p,
      cost_price: localCosts[String(p.sku)] !== undefined ? localCosts[String(p.sku)] : Number(p.cost_price || 0),
    }));
  }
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

async function postToSheets(action, payload) {
  const cfg = getConfig();
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, pin: cfg.pin || SHEETS_API_PIN, payload }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
}

async function apiPost(action, payload) {
  const db = getDemoDB();
  const now = nowStr();

  // Acciones que escriben directamente en 001.Inventario (Google Sheets) cuando está conectado
  if (isLiveMode()) {
    if (action === "create_sale") {
      const sheetRes = await postToSheets("create_sale", payload);
      const cust = db.customers.find((c) => c.id === payload.customer_id);
      const saleId = db.sales.length + 1;
      const receipt = `V-${String(saleId).padStart(5, "0")}`;
      const status = payload.payment_method === "CREDITO" ? "PENDIENTE" : "PAGADA";

      (sheetRes.updated_items || []).forEach((u) => {
        db.movements.push({
          id: db.movements.length + 1,
          sku: u.sku,
          product_name: `${u.name} · ${u.unit}`,
          movement_type: "VENTA",
          quantity: -u.quantity,
          stock_before: u.stock_before,
          stock_after: u.stock_after,
          reference: receipt,
          note: `Descontado en 001.Inventario (${receipt})`,
          created_at: now,
        });
      });

      db.sales.push({
        id: saleId,
        receipt_number: receipt,
        customer_id: cust?.id || payload.customer_id || null,
        customer_name: cust?.name || "Cliente Mostrador",
        payment_method: payload.payment_method,
        discount: Number(payload.discount || 0),
        total: sheetRes.total,
        status,
        created_at: now,
        items: (sheetRes.updated_items || []).map((u) => ({
          product_id: u.product_id || null,
          sku: u.sku || "",
          product_name: `${u.name} (${u.unit})`,
          quantity: u.quantity,
        })),
      });

      if (status === "PAGADA" && sheetRes.total > 0) {
        db.cash.push({
          id: db.cash.length + 1,
          movement_type: "INGRESO",
          category: "VENTA",
          amount: sheetRes.total,
          payment_method: payload.payment_method,
          reference: receipt,
          description: `Venta ${receipt}`,
          created_at: now,
        });
      }
      recordSoldItems(sheetRes.updated_items || []);
      saveDemoDB(db);
      return { ok: true, receipt_number: receipt, total: sheetRes.total };
    }

    if (action === "create_product") {
      const res = await postToSheets("create_product", payload);
      if (payload.cost_price) setLocalCost(res.sku || payload.sku, payload.cost_price);
      return res;
    }

    if (action === "create_movement") {
      const prod = state.products.find((p) => Number(p.id) === Number(payload.product_id));
      const res = await postToSheets("create_movement", { ...payload, sku: prod?.sku });
      db.movements.push({
        id: db.movements.length + 1,
        sku: res.sku,
        product_name: prod ? `${prod.name} · ${prod.unit}` : res.sku,
        movement_type: payload.movement_type,
        quantity: res.stock_after - res.stock_before,
        stock_before: res.stock_before,
        stock_after: res.stock_after,
        reference: payload.reference || "001.Inventario",
        note: payload.note || "Actualizado en Google Sheets",
        created_at: now,
      });
      saveDemoDB(db);
      return res;
    }

    if (action === "update_product_price") {
      const prod = state.products.find((p) => Number(p.id) === Number(payload.product_id));
      const res = await postToSheets("update_product_price", { ...payload, sku: prod?.sku });
      if (prod?.sku) setLocalCost(prod.sku, payload.cost_price);
      return res;
    }

    if (action === "bulk_update_prices") {
      return postToSheets("bulk_update_prices", payload);
    }
  }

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

  if (action === "update_product_price") {
    const prod = db.products.find((p) => Number(p.id) === Number(payload.product_id));
    if (!prod) throw new Error("Producto no encontrado");
    const cost = Number(payload.cost_price);
    const sale = Number(payload.sale_price);
    if (cost < 0 || sale < 0) throw new Error("Los precios no pueden ser negativos");
    prod.cost_price = cost;
    prod.sale_price = sale;
    saveDemoDB(db);
    return { ok: true };
  }

  if (action === "bulk_update_prices") {
    const pct = Number(payload.percent);
    if (!pct || Number.isNaN(pct)) throw new Error("Ingresa un porcentaje válido");
    const factor = 1 + pct / 100;
    let updated = 0;
    db.products.forEach((p) => {
      if (!payload.category || p.category === payload.category) {
        p.sale_price = Math.max(0, Math.round((Number(p.sale_price) * factor) / 100) * 100);
        updated += 1;
      }
    });
    saveDemoDB(db);
    return { ok: true, updated };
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
      id: saleId, receipt_number: receipt,
      customer_id: cust?.id || payload.customer_id || null,
      customer_name: cust?.name || "Cliente Mostrador",
      payment_method: payload.payment_method,
      discount: Number(payload.discount || 0),
      total, status, created_at: now,
      items: items.map((x) => ({
        product_id: x.prod.id,
        sku: x.prod.sku,
        product_name: x.prod.name,
        quantity: x.quantity,
        unit_price: x.unit_price,
      })),
    });
    if (status === "PAGADA" && total > 0) {
      db.cash.push({ id: db.cash.length + 1, movement_type: "INGRESO", category: "VENTA", amount: total, payment_method: payload.payment_method, reference: receipt, description: `Venta ${receipt}`, created_at: now });
    }
    recordSoldItems(items.map((x) => ({ sku: x.prod.sku, product_id: x.prod.id, quantity: x.quantity })));
    saveDemoDB(db);
    return { ok: true, receipt_number: receipt, total };
  }

  if (action === "return_sale") {
    const sale = db.sales.find((s) => Number(s.id) === Number(payload.sale_id));
    if (!sale) throw new Error("Venta no encontrada");
    if (sale.status === "ANULADA") throw new Error("Esta venta ya fue devuelta");

    const normalizeName = (str) => String(str || "").toLowerCase().replace(/\s*\([^)]*\)\s*$/, "").trim();
    const restoredItems = [];
    const catalog = isLiveMode() ? state.products : db.products;

    for (const item of sale.items || []) {
      const prod =
        catalog.find((p) => item.product_id && Number(p.id) === Number(item.product_id)) ||
        catalog.find((p) => item.sku && String(p.sku).toUpperCase() === String(item.sku).toUpperCase()) ||
        catalog.find((p) => normalizeName(p.name) === normalizeName(item.product_name)) ||
        catalog.find((p) => normalizeName(item.product_name).includes(normalizeName(p.name)));

      if (prod) {
        if (isLiveMode()) {
          const res = await postToSheets("create_movement", {
            product_id: prod.id,
            sku: prod.sku,
            movement_type: "ENTRADA",
            quantity: Number(item.quantity),
            reference: `DEV-${sale.receipt_number}`,
            note: `Devolución de venta ${sale.receipt_number}`,
          });
          db.movements.push({
            id: db.movements.length + 1,
            product_id: prod.id,
            sku: prod.sku,
            product_name: `${prod.name} · ${prod.unit}`,
            movement_type: "DEVOLUCION",
            quantity: Number(item.quantity),
            stock_before: res.stock_before,
            stock_after: res.stock_after,
            reference: `DEV-${sale.receipt_number}`,
            note: `Devolución ${sale.receipt_number} en 001.Inventario`,
            created_at: now,
          });
        } else {
          const before = prod.stock;
          prod.stock += Number(item.quantity);
          db.movements.push({
            id: db.movements.length + 1,
            product_id: prod.id,
            sku: prod.sku,
            product_name: prod.name,
            movement_type: "DEVOLUCION",
            quantity: Number(item.quantity),
            stock_before: before,
            stock_after: prod.stock,
            reference: `DEV-${sale.receipt_number}`,
            note: `Devolución de venta ${sale.receipt_number}`,
            created_at: now,
          });
        }
        restoredItems.push({ product_id: prod.id, sku: prod.sku, quantity: Number(item.quantity) });
      }
    }

    const wasPaid = sale.status === "PAGADA";
    sale.status = "ANULADA";
    sale.returned_at = now;

    if (wasPaid && Number(sale.total) > 0) {
      db.cash.push({
        id: db.cash.length + 1,
        movement_type: "EGRESO",
        category: "DEVOLUCION",
        amount: Number(sale.total),
        payment_method: sale.payment_method,
        reference: `DEV-${sale.receipt_number}`,
        description: `Devolución venta ${sale.receipt_number}`,
        created_at: now,
      });
    }

    saveDemoDB(db);
    return { ok: true, sale, restored_items: restoredItems };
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
  document.getElementById("app-shell")?.setAttribute("data-view", view);
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.querySelectorAll(".nav-btn[data-view]").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === view);
  });
  document.getElementById(`view-${view}`).classList.add("active");
  const [title, subtitle] = VIEW_META[view];
  document.getElementById("view-title").textContent = title;
  document.getElementById("view-subtitle").textContent = subtitle;
  closeMobileMenu();
  requestAnimationFrame(resizeAgFields);
  refreshView(view);
}

async function refreshView(view = state.currentView) {
  try {
    if (view === "pos") {
      await Promise.all([loadProducts(), loadCustomers()]);
      renderPosCategories();
      renderPosProducts();
      renderCart();
    }
    if (view === "inventory") {
      await Promise.all([loadProducts(), loadKardex()]);
      renderInventory();
    }
    if (view === "customers") {
      await loadCustomers();
    }
    if (view === "suppliers") {
      await loadSuppliers();
    }
    if (view === "pricing") {
      await loadProducts();
      populatePricingCategories();
      renderPricing();
    }
    if (view === "dashboard") {
      await loadDashboard();
    }
  } catch (err) {
    showToast(err.message, "error");
  }
}

// ============================================================================
// TABLERO ANALÍTICO (FECHAS, AÑOS, COMPARATIVO ENTRE MESES Y MENÚ DERECHO)
// ============================================================================
function parseYM(dateStr) {
  const s = String(dateStr || "");
  return s.length >= 7 ? s.slice(0, 7) : "";
}

function formatYM(ym) {
  if (!ym || ym.length < 7) return ym;
  const [y, m] = ym.split("-");
  return `${MONTH_NAMES[Number(m)] || m} ${y}`;
}

function formatShortYM(ym) {
  if (!ym || ym.length < 7) return ym;
  const [y, m] = ym.split("-");
  return `${MONTH_SHORT[Number(m)] || m} ${y.slice(2)}`;
}

function fmtCompactCOP(n) {
  const abs = Math.abs(n);
  if (abs >= 1000000) return `$${(n / 1000000).toFixed(1)}M`;
  if (abs >= 1000) return `$${Math.round(n / 1000)}k`;
  return `$${Math.round(n)}`;
}

async function loadDashboard() {
  const [sales, cash, products] = await Promise.all([
    apiGet("sales"),
    apiGet("cash"),
    apiGet("products"),
  ]);
  dashState.sales = (sales || []).filter((s) => s.status !== "ANULADA");
  dashState.cash = cash || { total_in: 0, total_out: 0, balance: 0, movements: [] };
  dashState.products = products || [];
  populateDashboardPeriodOptions();
  renderDashboard();
}

function populateDashboardPeriodOptions() {
  const yearsSet = new Set();
  const monthsSet = new Set();
  dashState.sales.forEach((s) => {
    const ym = parseYM(s.created_at);
    if (ym) { yearsSet.add(ym.slice(0, 4)); monthsSet.add(ym); }
  });
  (dashState.cash.movements || []).forEach((m) => {
    const ym = parseYM(m.created_at);
    if (ym) { yearsSet.add(ym.slice(0, 4)); monthsSet.add(ym); }
  });

  const currentYear = String(new Date().getFullYear());
  yearsSet.add(currentYear);
  const years = [...yearsSet].sort().reverse();
  const months = [...monthsSet].sort();

  const yearSel = document.getElementById("dash-year");
  const prevYear = dashState.optionsInitialized ? yearSel.value : years[0];
  yearSel.innerHTML =
    `<option value="all">Todos</option>` +
    years.map((y) => `<option value="${y}">${y}</option>`).join("");
  yearSel.value = years.includes(prevYear) || prevYear === "all" ? prevYear : years[0];
  dashState.year = yearSel.value;

  const cmpA = document.getElementById("dash-compare-a");
  const cmpB = document.getElementById("dash-compare-b");
  const optsHtml = months.length
    ? months.slice().reverse().map((ym) => `<option value="${ym}">${formatYM(ym)}</option>`).join("")
    : `<option value="${nowStr().slice(0, 7)}">${formatYM(nowStr().slice(0, 7))}</option>`;
  const prevA = dashState.compareA;
  const prevB = dashState.compareB;
  cmpA.innerHTML = optsHtml;
  cmpB.innerHTML = optsHtml;

  if (months.length >= 2) {
    dashState.compareB = months.includes(prevB) ? prevB : months[months.length - 1];
    dashState.compareA = months.includes(prevA) ? prevA : months[months.length - 2];
  } else if (months.length === 1) {
    dashState.compareA = months[0];
    dashState.compareB = months[0];
  }
  cmpA.value = dashState.compareA;
  cmpB.value = dashState.compareB;
  dashState.optionsInitialized = true;
}

function filterByPeriod(records) {
  const { year, month, range } = dashState;
  const allDates = records.map((r) => String(r.created_at || "")).filter(Boolean).sort();
  const refDateStr = allDates.length ? allDates[allDates.length - 1].slice(0, 10) : nowStr().slice(0, 10);
  const refDate = new Date(`${refDateStr}T23:59:59`);

  return records.filter((r) => {
    const dt = String(r.created_at || "");
    if (!dt) return false;
    if (range !== "all") {
      const d = new Date(dt.replace(" ", "T"));
      if (Number.isNaN(d.getTime())) return false;
      const daysDiff = (refDate - d) / (1000 * 60 * 60 * 24);
      if (range === "30d" && daysDiff > 30) return false;
      if (range === "3m" && daysDiff > 92) return false;
      if (range === "6m" && daysDiff > 185) return false;
      return true;
    }
    if (year !== "all" && !dt.startsWith(year)) return false;
    if (month !== "all" && dt.slice(5, 7) !== month) return false;
    return true;
  });
}

function summarizeMonth(ym) {
  const sales = dashState.sales.filter((s) => parseYM(s.created_at) === ym);
  const cashMovs = (dashState.cash.movements || []).filter((m) => parseYM(m.created_at) === ym);
  const ventas = sales.reduce((a, s) => a + Number(s.total || 0), 0);
  const ingresos = cashMovs.filter((m) => m.movement_type === "INGRESO").reduce((a, m) => a + Number(m.amount || 0), 0);
  const gastos = cashMovs.filter((m) => m.movement_type === "EGRESO").reduce((a, m) => a + Number(m.amount || 0), 0);
  return { ym, salesCount: sales.length, ventas, ingresos, gastos, balance: ingresos - gastos, sales, cashMovs };
}

function calcDeltaPct(baseVal, targetVal) {
  if (baseVal === 0) return targetVal === 0 ? 0 : 100;
  return Math.round(((targetVal - baseVal) / Math.abs(baseVal)) * 100);
}

function renderDashboard() {
  const isCompare = dashState.mode === "compare";
  document.getElementById("dash-period-controls").classList.toggle("hidden", isCompare);
  document.getElementById("dash-compare-controls").classList.toggle("hidden", !isCompare);
  document.getElementById("dash-compare-table-wrap").classList.toggle("hidden", !isCompare);

  if (isCompare) {
    renderCompareMode();
  } else {
    renderPeriodMode();
  }
  renderRightPanel();
}

function setKpiPill(id, text, styleClass) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!text) {
    el.classList.add("hidden");
    return;
  }
  el.textContent = text;
  el.className = `kpi-pill ${styleClass}`;
}

function renderPeriodMode() {
  const sales = filterByPeriod(dashState.sales);
  const cashMovs = filterByPeriod(dashState.cash.movements || []);
  const ventasTotal = sales.reduce((a, s) => a + Number(s.total || 0), 0);
  const ingresosTotal = cashMovs.filter((m) => m.movement_type === "INGRESO").reduce((a, m) => a + Number(m.amount || 0), 0);
  const gastosTotal = cashMovs.filter((m) => m.movement_type === "EGRESO").reduce((a, m) => a + Number(m.amount || 0), 0);
  const balance = ingresosTotal - gastosTotal;
  const marginPct = ingresosTotal > 0 ? Math.round((balance / ingresosTotal) * 100) : 0;

  document.getElementById("kpi-sales-total").textContent = fmtCOP(ventasTotal);
  document.getElementById("kpi-sales-sub").textContent = `${sales.length} ventas`;
  document.getElementById("kpi-income-total").textContent = fmtCOP(ingresosTotal);
  document.getElementById("kpi-income-sub").textContent = `${cashMovs.filter((m) => m.movement_type === "INGRESO").length} entradas`;
  document.getElementById("kpi-expense-total").textContent = fmtCOP(gastosTotal);
  document.getElementById("kpi-expense-sub").textContent = `${cashMovs.filter((m) => m.movement_type === "EGRESO").length} salidas`;
  document.getElementById("kpi-net-balance").textContent = fmtCOP(balance);
  document.getElementById("kpi-net-sub").textContent = "Ingresos - gastos";

  setKpiPill("kpi-sales-pill", `${sales.length} ops`, "pill-emerald");
  setKpiPill("kpi-income-pill", `${cashMovs.filter((m) => m.movement_type === "INGRESO").length} ent`, "pill-emerald");
  setKpiPill("kpi-expense-pill", ingresosTotal > 0 ? `${Math.round((gastosTotal / ingresosTotal) * 100)}%` : "", "pill-amber");
  setKpiPill("kpi-net-pill", `${marginPct >= 0 ? "+" : ""}${marginPct}%`, balance >= 0 ? "pill-emerald" : "pill-amber");

  // Agrupar por mes (o por día si hay un solo mes filtrado)
  const byDay = dashState.month !== "all" || dashState.range === "30d";
  const bucketKey = (dt) => (byDay ? String(dt || "").slice(0, 10) : parseYM(dt));
  const buckets = new Map();
  const ensure = (k) => {
    if (!k) return null;
    if (!buckets.has(k)) buckets.set(k, { key: k, ventas: 0, ingresos: 0, gastos: 0 });
    return buckets.get(k);
  };
  sales.forEach((s) => { const b = ensure(bucketKey(s.created_at)); if (b) b.ventas += Number(s.total || 0); });
  cashMovs.forEach((m) => {
    const b = ensure(bucketKey(m.created_at));
    if (!b) return;
    if (m.movement_type === "INGRESO") b.ingresos += Number(m.amount || 0);
    else b.gastos += Number(m.amount || 0);
  });

  const sortedBuckets = [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
  const seriesLabels = { all: "Flujo", ventas: "Ventas", ingresos: "Ingresos", gastos: "Gastos" };
  document.getElementById("dash-chart-title").textContent = seriesLabels[dashState.series];
  document.getElementById("dash-chart-subtitle").textContent = byDay ? "Por día" : "Por mes";

  const isDark = getActiveTheme() === "dark";
  const activeSeriesDefs = [
    { key: "ventas", label: "Ventas", color: isDark ? "#34d399" : "#0e4a3d" },
    { key: "ingresos", label: "Ingresos", color: isDark ? "#059669" : "#2b8a72" },
    { key: "gastos", label: "Gastos", color: isDark ? "#f87171" : "#dc2626" },
  ].filter((s) => dashState.series === "all" || dashState.series === s.key);

  renderChartLegend(activeSeriesDefs);
  renderBarChart(
    sortedBuckets.map((b) => ({
      label: byDay ? b.key.slice(5) : formatShortYM(b.key),
      values: activeSeriesDefs.map((s) => ({ label: s.label, color: s.color, value: b[s.key] })),
    }))
  );

  renderDetailTable(sales, cashMovs);
  renderPaymentAndTop(sales);
}

function renderCompareMode() {
  const a = summarizeMonth(dashState.compareA);
  const b = summarizeMonth(dashState.compareB);
  const labelA = formatYM(a.ym);
  const labelB = formatYM(b.ym);

  const dSales = calcDeltaPct(a.ventas, b.ventas);
  const dInc = calcDeltaPct(a.ingresos, b.ingresos);
  const dExp = calcDeltaPct(a.gastos, b.gastos);
  const dBal = calcDeltaPct(a.balance, b.balance);

  document.getElementById("kpi-sales-total").textContent = fmtCOP(b.ventas);
  document.getElementById("kpi-sales-sub").textContent = `vs ${labelA}`;
  document.getElementById("kpi-income-total").textContent = fmtCOP(b.ingresos);
  document.getElementById("kpi-income-sub").textContent = `vs ${labelA}`;
  document.getElementById("kpi-expense-total").textContent = fmtCOP(b.gastos);
  document.getElementById("kpi-expense-sub").textContent = `vs ${labelA}`;
  document.getElementById("kpi-net-balance").textContent = fmtCOP(b.balance);
  document.getElementById("kpi-net-sub").textContent = `vs ${labelA}`;

  setKpiPill("kpi-sales-pill", `${dSales >= 0 ? "+" : ""}${dSales}%`, dSales >= 0 ? "pill-emerald" : "pill-amber");
  setKpiPill("kpi-income-pill", `${dInc >= 0 ? "+" : ""}${dInc}%`, dInc >= 0 ? "pill-emerald" : "pill-amber");
  setKpiPill("kpi-expense-pill", `${dExp >= 0 ? "+" : ""}${dExp}%`, dExp <= 0 ? "pill-emerald" : "pill-amber");
  setKpiPill("kpi-net-pill", `${dBal >= 0 ? "+" : ""}${dBal}%`, dBal >= 0 ? "pill-emerald" : "pill-amber");

  document.getElementById("dash-chart-title").textContent = `${labelA} vs ${labelB}`;
  document.getElementById("dash-chart-subtitle").textContent = "";

  const metrics = [
    { key: "ventas", label: "Ventas", valA: a.ventas, valB: b.ventas },
    { key: "ingresos", label: "Ingresos", valA: a.ingresos, valB: b.ingresos },
    { key: "gastos", label: "Gastos", valA: a.gastos, valB: b.gastos },
  ].filter((m) => dashState.series === "all" || dashState.series === m.key);

  const isDark = getActiveTheme() === "dark";
  const colA = isDark ? "#52525b" : "#9cb5ae";
  const colB = isDark ? "#34d399" : "#0e4a3d";
  renderChartLegend([
    { label: labelA, color: colA },
    { label: labelB, color: colB },
  ]);

  renderBarChart(
    metrics.map((m) => ({
      label: m.label,
      values: [
        { label: labelA, color: colA, value: m.valA },
        { label: labelB, color: colB, value: m.valB },
      ],
    }))
  );

  document.getElementById("cmp-col-a").textContent = labelA;
  document.getElementById("cmp-col-b").textContent = labelB;
  const rows = [
    ...metrics,
    ...(dashState.series === "all" ? [{ key: "balance", label: "Balance", valA: a.balance, valB: b.balance }] : []),
  ];
  document.getElementById("dash-compare-body").innerHTML = rows.map((r) => {
    const diff = r.valB - r.valA;
    const pct = calcDeltaPct(r.valA, r.valB);
    const positiveGood = r.key !== "gastos";
    const isGood = positiveGood ? diff >= 0 : diff <= 0;
    const cls = diff === 0 ? "badge-info" : isGood ? "badge-ok" : "badge-low";
    return `<tr>
      <td><strong>${r.label}</strong></td>
      <td>${fmtCOP(r.valA)}</td>
      <td><strong>${fmtCOP(r.valB)}</strong></td>
      <td>${diff >= 0 ? "+" : ""}${fmtCOP(diff)}</td>
      <td><span class="badge ${cls}">${pct >= 0 ? "+" : ""}${pct}%</span></td>
    </tr>`;
  }).join("");

  const combinedSales = [...b.sales, ...a.sales];
  const combinedCash = [...b.cashMovs, ...a.cashMovs];
  renderDetailTable(combinedSales, combinedCash);
  renderPaymentAndTop(b.sales);
}

function renderChartLegend(items) {
  document.getElementById("dash-chart-legend").innerHTML = items
    .map((i) => `<span class="legend-item"><span class="legend-swatch" style="background:${i.color}"></span>${i.label}</span>`)
    .join("");
}

function renderBarChart(groups) {
  const box = document.getElementById("dash-chart");
  if (!groups.length) {
    box.innerHTML = `<div class="chart-empty">Sin datos.</div>`;
    return;
  }

  const width = Math.max(520, groups.length * 92);
  const height = 260;
  const pad = { top: 20, right: 16, bottom: 36, left: 58 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(10000, ...groups.flatMap((g) => g.values.map((v) => v.value)));
  const niceMax = Math.ceil(maxVal / 50000) * 50000 || maxVal;
  const ticks = 4;

  let svg = `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet">`;
  for (let i = 0; i <= ticks; i++) {
    const val = (niceMax / ticks) * i;
    const y = pad.top + plotH - (val / niceMax) * plotH;
    svg += `<line class="chart-grid-line" x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" />`;
    svg += `<text class="chart-axis-text" x="${pad.left - 8}" y="${y + 4}" text-anchor="end">${fmtCompactCOP(val)}</text>`;
  }

  const groupW = plotW / groups.length;
  groups.forEach((g, gi) => {
    const bars = g.values.length;
    const barGap = 4;
    const maxGroupBarsW = Math.min(groupW * 0.68, bars * 32);
    const barW = Math.max(10, (maxGroupBarsW - barGap * (bars - 1)) / bars);
    const startX = pad.left + gi * groupW + (groupW - (barW * bars + barGap * (bars - 1))) / 2;

    g.values.forEach((v, vi) => {
      const h = Math.max(2, (v.value / niceMax) * plotH);
      const x = startX + vi * (barW + barGap);
      const y = pad.top + plotH - h;
      svg += `<rect class="chart-bar" x="${x}" y="${y}" width="${barW}" height="${h}" rx="4" fill="${v.color}"><title>${g.label} · ${v.label}: ${fmtCOP(v.value)}</title></rect>`;
    });

    const labelX = pad.left + gi * groupW + groupW / 2;
    svg += `<text class="chart-axis-text" x="${labelX}" y="${height - 12}" text-anchor="middle">${g.label}</text>`;
  });

  svg += `</svg>`;
  box.innerHTML = svg;
}

function renderDetailTable(sales, cashMovs) {
  const rows = [];
  if (dashState.series === "all" || dashState.series === "ventas") {
    sales.forEach((s) => rows.push({
      date: s.created_at,
      kind: "VENTA",
      badge: "badge-ok",
      meta: s.payment_method,
      desc: `${s.receipt_number} · ${s.customer_name}`,
      amount: Number(s.total || 0),
    }));
  }
  if (dashState.series === "all" || dashState.series === "ingresos") {
    cashMovs.filter((m) => m.movement_type === "INGRESO").forEach((m) => {
      if (dashState.series === "all" && m.category === "VENTA") return; // evitar duplicar ventas en vista Todos
      rows.push({
        date: m.created_at,
        kind: "INGRESO",
        badge: "badge-ok",
        meta: `${m.category} · ${m.payment_method}`,
        desc: m.description || m.reference || "-",
        amount: Number(m.amount || 0),
      });
    });
  }
  if (dashState.series === "all" || dashState.series === "gastos") {
    cashMovs.filter((m) => m.movement_type === "EGRESO").forEach((m) => rows.push({
      date: m.created_at,
      kind: "GASTO",
      badge: "badge-low",
      meta: `${m.category} · ${m.payment_method}`,
      desc: m.description || m.reference || "-",
      amount: Number(m.amount || 0),
    }));
  }

  rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const titleMap = {
    all: "Movimientos",
    ventas: "Ventas",
    ingresos: "Ingresos",
    gastos: "Gastos",
  };
  document.getElementById("dash-detail-title").textContent = titleMap[dashState.series];
  document.getElementById("dash-detail-count").textContent = `${rows.length}`;

  document.getElementById("dash-detail-body").innerHTML = rows.length
    ? rows.slice(0, 30).map((r) => `<tr>
        <td>${String(r.date).slice(0, 16)}</td>
        <td><span class="badge ${r.badge}">${r.kind}</span></td>
        <td>${r.meta}</td>
        <td>${r.desc}</td>
        <td><strong>${fmtCOP(r.amount)}</strong></td>
      </tr>`).join("")
    : `<tr><td colspan="5" class="muted">Sin registros.</td></tr>`;
}

function renderPaymentAndTop(sales) {
  // Métodos de pago con barra multi-segmento esmeralda (estilo Employment Status)
  const byPay = {};
  let totalSales = 0;
  sales.forEach((s) => {
    const pm = s.payment_method || "OTRO";
    const val = Number(s.total || 0);
    byPay[pm] = (byPay[pm] || 0) + val;
    totalSales += val;
  });
  const payEntries = Object.entries(byPay).sort((a, b) => b[1] - a[1]);
  const isDark = getActiveTheme() === "dark";
  const shades = isDark
    ? ["#34d399", "#10b981", "#059669", "#6ee7b7", "#a7f3d0"]
    : ["#0e4a3d", "#1e6e5c", "#4d9484", "#8db8ae", "#c3dbd5"];
  const payTotalEl = document.getElementById("dash-pay-total-label");
  if (payTotalEl) payTotalEl.textContent = fmtCOP(totalSales);

  document.getElementById("dash-payment-breakdown").innerHTML = payEntries.length
    ? `<div class="multi-seg-bar">${payEntries
        .map(([pm, val], idx) => {
          const pct = totalSales > 0 ? Math.max(4, Math.round((val / totalSales) * 100)) : 0;
          return `<span class="multi-seg-piece" style="flex:${pct};background:${shades[idx % shades.length]}" title="${pm}: ${fmtCOP(val)}"></span>`;
        })
        .join("")}</div>
      <div class="pay-legend-list">${payEntries
        .map(([pm, val], idx) => {
          const pct = totalSales > 0 ? Math.round((val / totalSales) * 100) : 0;
          return `<div class="pay-legend-row">
            <span class="pay-legend-left"><span class="pay-dot" style="background:${shades[idx % shades.length]}"></span>${pm}</span>
            <strong>${fmtCOP(val)} <span class="muted">(${pct}%)</span></strong>
          </div>`;
        })
        .join("")}</div>`
    : `<p class="muted">Sin ventas.</p>`;

  // Top 5 productos
  const byProd = {};
  sales.forEach((s) => {
    (s.items || []).forEach((it) => {
      const name = it.product_name || "Producto";
      byProd[name] = (byProd[name] || 0) + Number(it.quantity || 0);
    });
  });
  const topProds = Object.entries(byProd).sort((a, b) => b[1] - a[1]).slice(0, 5);
  document.getElementById("dash-top-products").innerHTML = topProds.length
    ? topProds.map(([name, qty]) => `<div class="compact-row">
        <div class="compact-row-main"><strong>${name}</strong></div>
        <span class="badge badge-ok">${qty} uds</span>
      </div>`).join("")
    : `<p class="muted">Sin ventas.</p>`;
}

function renderRightPanel() {
  // Stock bajo
  const low = dashState.products.filter((p) => Number(p.stock) <= Number(p.min_stock));
  document.getElementById("dash-low-stock").innerHTML = low.length
    ? low.map((p) => `<div class="compact-row">
        <div class="compact-row-main">
          <strong>${p.name}</strong>
          <span class="compact-row-sub">${p.sku} · Mín: ${p.min_stock}</span>
        </div>
        <span class="badge badge-low">${p.stock} ${p.unit}</span>
      </div>`).join("")
    : `<div class="stock-ok-mascot"><img src="./assets/hc-celebrate.webp?v=2" alt="Stock al día" /><span class="muted">Stock al día.</span></div>`;

  // Subpanel Caja
  const c = dashState.cash;
  document.getElementById("dash-cash-total").textContent = fmtCOP(c.balance);
  document.getElementById("cash-summary-inline").textContent = `Ingresos ${fmtCOP(c.total_in)} · Egresos ${fmtCOP(c.total_out)}`;
  const movs = c.movements || [];
  document.getElementById("cash-body").innerHTML = movs.length
    ? movs.slice(0, 20).map((m) => {
        const cls = m.movement_type === "INGRESO" ? "badge-ok" : "badge-low";
        return `<div class="compact-row">
          <div class="compact-row-main">
            <strong>${m.description || m.category}</strong>
            <span class="compact-row-sub">${String(m.created_at).slice(0, 10)} · ${m.payment_method}</span>
          </div>
          <span class="badge ${cls}">${fmtCOP(m.amount)}</span>
        </div>`;
      }).join("")
    : `<p class="muted">Sin movimientos.</p>`;
}

async function loadProducts() {
  state.products = await apiGet("products");
  document.getElementById("mov-product").innerHTML = state.products
    .map((p) => `<option value="${p.id}">${p.sku} — ${formatCatalogLabel(p.name)} (${formatUnitFullName(p.unit)}) · Stock: ${p.stock}</option>`)
    .join("");
  const catList = document.getElementById("inv-category-list");
  if (catList) {
    const cats = [...new Set(state.products.map((p) => String(p.category || "").trim()).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, "es")
    );
    catList.innerHTML = cats.map((c) => `<option value="${c}"></option>`).join("");
  }
}

const INV_LOW_THRESHOLD = 20;
const fmtNumCO = (n) => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(Number(n || 0));

function formatCatalogLabel(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const isAllUpper = s === s.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(s);
  if (!isAllUpper) return s;
  const minor = new Set(["de", "del", "la", "el", "los", "las", "con", "en", "y", "por", "para"]);
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w, idx) => {
      if (idx > 0 && minor.has(w)) return w;
      if (/^x\d+$/i.test(w)) return w.toLowerCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

function getInvUnitSortKey(unit) {
  const u = String(unit || "").toUpperCase().replace(",", ".").trim();
  const mlMatch = u.match(/(\d+(?:\.\d+)?)\s*ML/);
  if (mlMatch) return { group: 1, val: parseFloat(mlMatch[1]), raw: u };
  const lMatch = u.match(/(\d+(?:\.\d+)?)\s*L\b/);
  if (lMatch) return { group: 1, val: parseFloat(lMatch[1]) * 1000, raw: u };
  if (u.includes("GAL")) return { group: 1, val: 3800, raw: u };
  const gMatch = u.match(/(\d+(?:\.\d+)?)\s*(?:G|GR)\b/);
  if (gMatch) return { group: 2, val: parseFloat(gMatch[1]), raw: u };
  const kgMatch = u.match(/(\d+(?:\.\d+)?)\s*KG\b/);
  if (kgMatch) return { group: 2, val: parseFloat(kgMatch[1]) * 1000, raw: u };
  if (/PEQUE|CHIC|MINI|\bS\b/.test(u)) return { group: 3, val: 1, raw: u };
  if (/MEDIA|\bM\b/.test(u)) return { group: 3, val: 2, raw: u };
  if (/GRAND|\bL\b/.test(u)) return { group: 3, val: 3, raw: u };
  if (/EXTRA|XL|JUMBO/.test(u)) return { group: 3, val: 4, raw: u };
  if (/^UNID|^UND|^U$|^PZA/.test(u)) return { group: 4, val: 1, raw: u };
  return { group: 5, val: 0, raw: u };
}

function compareInvUnits(a, b) {
  const ka = getInvUnitSortKey(a);
  const kb = getInvUnitSortKey(b);
  if (ka.group !== kb.group) return ka.group - kb.group;
  if (ka.val !== kb.val) return ka.val - kb.val;
  return ka.raw.localeCompare(kb.raw, "es", { numeric: true });
}

function formatUnitFullName(raw) {
  const s = String(raw || "").trim();
  if (!s) return "Unidad";
  const norm = s.replace(",", ".");
  const mlMatch = norm.match(/^(\d+(?:\.\d+)?)\s*ml\.?$/i);
  if (mlMatch) {
    const num = mlMatch[1];
    return `${num} ${Number(num) === 1 ? "Mililitro" : "Mililitros"}`;
  }
  const lMatch = norm.match(/^(\d+(?:\.\d+)?)\s*(?:l|lt|lts)\.?$/i);
  if (lMatch) {
    const num = lMatch[1];
    return `${num} ${Number(num) === 1 ? "Litro" : "Litros"}`;
  }
  const gMatch = norm.match(/^(\d+(?:\.\d+)?)\s*(?:g|gr|grs)\.?$/i);
  if (gMatch) {
    const num = gMatch[1];
    return `${num} ${Number(num) === 1 ? "Gramo" : "Gramos"}`;
  }
  const kgMatch = norm.match(/^(\d+(?:\.\d+)?)\s*(?:kg|kgs)\.?$/i);
  if (kgMatch) {
    const num = kgMatch[1];
    return `${num} ${Number(num) === 1 ? "Kilogramo" : "Kilogramos"}`;
  }
  const galMatch = norm.match(/^(\d+(?:\.\d+)?)?\s*gal\.?$/i);
  if (galMatch) {
    const num = galMatch[1] || "1";
    return `${num} ${Number(num) === 1 ? "Galón" : "Galones"}`;
  }
  return formatCatalogLabel(s);
}

function getInvPillClass(unit, colIdx, totalCols) {
  const u = String(unit || "").toUpperCase().replace(",", ".").trim();
  if (totalCols === 1 && (/^UNID|^UND|^U$|^PZA/.test(u) || !/\d/.test(u))) return "inv-pill-neutral";
  const vol = parseUnitVolumeMl(u);
  if (vol !== Number.MAX_SAFE_INTEGER) {
    if (vol < 1000) return "inv-pill-1";
    if (vol <= 1200) return "inv-pill-2";
    if (vol <= 2200) return "inv-pill-3";
    if (vol <= 3300) return "inv-pill-4";
    return "inv-pill-5";
  }
  if (/PEQUE|CHIC|MINI/.test(u)) return "inv-pill-1";
  if (/MEDIA/.test(u)) return "inv-pill-3";
  if (/GRAND|EXTRA|JUMBO/.test(u)) return "inv-pill-5";
  if (/^UNID|^UND|^U$|^PZA/.test(u)) return "inv-pill-neutral";
  const palette = ["inv-pill-1", "inv-pill-2", "inv-pill-3", "inv-pill-4", "inv-pill-5"];
  return palette[colIdx % palette.length];
}

function getInvCategoryHint(units) {
  if (units.length === 1 && /^UNID|^UND|^U$|^PZA/i.test(units[0])) return "sin variantes";
  if (units.length > 1 && units.every((u) => /PEQUE|CHIC|MEDIA|GRAND|EXTRA|MINI/i.test(u))) return "por tamaño";
  return "";
}

window.selectInvCategory = (cat) => {
  state.invCategory = cat;
  if (cat === "ALL") state.invStatus = "ALL";
  renderInventory();
};

window.toggleInvStatus = (status) => {
  state.invStatus = state.invStatus === status ? "ALL" : status;
  renderInventory();
};

window.selectInventoryVariant = (productId) => {
  const sel = document.getElementById("mov-product");
  const card = document.getElementById("inv-movement-card");
  if (sel) sel.value = String(productId);
  if (card) {
    card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    card.classList.remove("inv-highlight-pulse");
    void card.offsetWidth;
    card.classList.add("inv-highlight-pulse");
  }
  const qtyInput = document.querySelector('#form-movement input[name="quantity"]');
  if (qtyInput) setTimeout(() => qtyInput.focus({ preventScroll: true }), 220);
};

function renderInventory() {
  const matrixEl = document.getElementById("inv-matrix");
  const filterBar = document.getElementById("inv-filter-bar");
  const summaryMeta = document.getElementById("inv-summary-meta");
  if (!matrixEl || !filterBar) return;

  const term = (document.getElementById("inv-search")?.value || "").toLowerCase().trim();

  // Agrupar todo el catálogo por Categoría -> Nombre de producto -> Presentaciones
  const allCatsMap = new Map();
  let totalLowCount = 0;
  let totalOutCount = 0;

  state.products.forEach((p) => {
    const stock = Number(p.stock || 0);
    if (stock <= 0) totalOutCount += 1;
    else if (stock < INV_LOW_THRESHOLD) totalLowCount += 1;

    const catRaw = String(p.category || "General").trim() || "General";
    const catKey = catRaw.toUpperCase();
    if (!allCatsMap.has(catKey)) {
      allCatsMap.set(catKey, { key: catKey, label: catRaw, productsMap: new Map(), unitsSet: new Set() });
    }
    const catObj = allCatsMap.get(catKey);
    const unitLabel = String(p.unit || "Unidad").trim() || "Unidad";
    catObj.unitsSet.add(unitLabel);

    const prodNameRaw = String(p.name || "").trim() || "(Sin nombre)";
    const prodKey = prodNameRaw.toLowerCase();
    if (!catObj.productsMap.has(prodKey)) {
      catObj.productsMap.set(prodKey, {
        name: formatCatalogLabel(prodNameRaw),
        rawName: prodNameRaw,
        variants: new Map(),
        allItems: [],
      });
    }
    const prodObj = catObj.productsMap.get(prodKey);
    prodObj.variants.set(unitLabel, p);
    prodObj.allItems.push(p);
  });

  const sortedCats = [...allCatsMap.values()].sort((a, b) => a.label.localeCompare(b.label, "es"));
  const totalUniqueProducts = sortedCats.reduce((acc, c) => acc + c.productsMap.size, 0);
  const totalPresentations = state.products.length;

  if (summaryMeta) {
    summaryMeta.textContent = `${totalUniqueProducts} ${totalUniqueProducts === 1 ? "producto" : "productos"} · ${totalPresentations} ${totalPresentations === 1 ? "presentación" : "presentaciones"}`;
  }

  if (state.invCategory !== "ALL" && !allCatsMap.has(state.invCategory)) {
    state.invCategory = "ALL";
  }

  // Barra de filtros: Todos + Categorías | Stock bajo + Agotado
  const escAttr = (v) => String(v).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const isTodosActive = state.invCategory === "ALL" && state.invStatus === "ALL";
  const catButtonsHtml = [
    `<button type="button" class="inv-pill-btn ${isTodosActive ? "active" : ""}" onclick="selectInvCategory('ALL')">Todos <span class="inv-pill-count">${totalUniqueProducts}</span></button>`,
    ...sortedCats.map((c) => {
      const active = state.invCategory === c.key;
      return `<button type="button" class="inv-pill-btn ${active ? "active" : ""}" onclick="selectInvCategory('${escAttr(c.key)}')">${formatCatalogLabel(c.label)} <span class="inv-pill-count">${c.productsMap.size}</span></button>`;
    }),
  ].join("");

  const statusButtonsHtml = `
    <span class="inv-filter-divider" aria-hidden="true"></span>
    <button type="button" class="inv-pill-btn inv-status-pill ${state.invStatus === "LOW" ? "active-low" : ""}" onclick="toggleInvStatus('LOW')">
      <i class="inv-dot dot-low"></i>Stock bajo <span class="inv-pill-count">${totalLowCount}</span>
    </button>
    <button type="button" class="inv-pill-btn inv-status-pill ${state.invStatus === "OUT" ? "active-out" : ""}" onclick="toggleInvStatus('OUT')">
      <i class="inv-dot dot-out"></i>Agotado <span class="inv-pill-count">${totalOutCount}</span>
    </button>
  `;
  filterBar.innerHTML = catButtonsHtml + statusButtonsHtml;

  // Renderizar secciones de categoría con sus columnas dinámicas
  const sectionsHtml = sortedCats
    .filter((c) => state.invCategory === "ALL" || c.key === state.invCategory)
    .map((c) => {
      const units = [...c.unitsSet].sort(compareInvUnits);
      const hint = getInvCategoryHint(units);

      const rows = [...c.productsMap.values()]
        .filter((prod) => {
          const matchesSearch =
            !term ||
            prod.rawName.toLowerCase().includes(term) ||
            prod.name.toLowerCase().includes(term) ||
            c.label.toLowerCase().includes(term) ||
            prod.allItems.some(
              (it) =>
                String(it.sku || "").toLowerCase().includes(term) ||
                String(it.unit || "").toLowerCase().includes(term)
            );
          if (!matchesSearch) return false;
          if (state.invStatus === "LOW") {
            return prod.allItems.some((it) => Number(it.stock || 0) > 0 && Number(it.stock || 0) < INV_LOW_THRESHOLD);
          }
          if (state.invStatus === "OUT") {
            return prod.allItems.some((it) => Number(it.stock || 0) <= 0);
          }
          return true;
        })
        .sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }));

      if (!rows.length) return "";

      const colHeadersHtml = units
        .map((u, idx) => `<div class="inv-col-head"><span class="inv-unit-pill ${getInvPillClass(u, idx, units.length)}">${formatUnitFullName(u)}</span></div>`)
        .join("");

      const rowsHtml = rows
        .map((prod) => {
          const totalStock = prod.allItems.reduce((acc, it) => acc + Number(it.stock || 0), 0);
          const isSingleUnitCat = units.length === 1 && prod.allItems.length === 1;
          const subLine = isSingleUnitCat
            ? (prod.allItems[0].sku ? `SKU ${prod.allItems[0].sku}` : "")
            : `${fmtNumCO(totalStock)} u en total`;

          const cellsHtml = units
            .map((u) => {
              const item = prod.variants.get(u);
              if (!item) return `<div class="inv-cell-empty">—</div>`;

              const stock = Number(item.stock || 0);
              const isOut = stock <= 0;
              const isLow = !isOut && stock < INV_LOW_THRESHOLD;
              const dimmed =
                (state.invStatus === "LOW" && !isLow) ||
                (state.invStatus === "OUT" && !isOut);

              const stockHtml = isOut
                ? `<span class="inv-cell-stock is-out"><i class="inv-dot dot-out"></i>Agotado</span>`
                : isLow
                  ? `<span class="inv-cell-stock is-low"><i class="inv-dot dot-low"></i>${fmtNumCO(stock)} u</span>`
                  : `<span class="inv-cell-stock">${fmtNumCO(stock)} u</span>`;

              const tooltip = `${prod.name} · ${formatUnitFullName(u)} · SKU ${item.sku} · Venta ${fmtCOP(item.sale_price)} · Stock ${stock} (clic para ajustar)`;
              return `<button type="button" class="inv-cell-btn ${isOut ? "is-out" : ""} ${dimmed ? "is-dimmed" : ""}" onclick="selectInventoryVariant(${item.id})" title="${tooltip}">
                <span class="inv-cell-price"><span class="inv-curr">$</span>${fmtNumCO(item.sale_price)}</span>
                ${stockHtml}
              </button>`;
            })
            .join("");

          return `<div class="inv-grid-row inv-prod-row" style="--inv-cols:${units.length}">
            <div class="inv-prod-info">
              <strong class="inv-prod-name">${prod.name}</strong>
              ${subLine ? `<span class="inv-prod-sub">${subLine}</span>` : ""}
            </div>
            ${cellsHtml}
          </div>`;
        })
        .join("");

      return `<div class="inv-cat-block">
        <div class="inv-grid-row inv-cat-head" style="--inv-cols:${units.length}">
          <div class="inv-cat-title">
            <span>${c.label.toUpperCase()}</span>
            ${hint ? `<span class="inv-cat-hint">· ${hint}</span>` : ""}
          </div>
          ${colHeadersHtml}
        </div>
        <div class="inv-cat-rows">${rowsHtml}</div>
      </div>`;
    })
    .filter(Boolean)
    .join("");

  matrixEl.innerHTML = sectionsHtml || `<div class="inv-matrix-empty">Sin resultados para este filtro.</div>`;
}

async function loadKardex() {
  const rows = await apiGet("movements");
  document.getElementById("kardex-body").innerHTML = rows.map((m) => {
    const cls = Number(m.quantity) >= 0 ? "badge-ok" : "badge-warn";
    const sign = Number(m.quantity) > 0 ? `+${m.quantity}` : m.quantity;
    return `<tr><td>${m.created_at}</td><td><code>${m.sku}</code> ${m.product_name}</td><td><span class="badge badge-info">${m.movement_type}</span></td><td><span class="badge ${cls}">${sign}</span></td><td>${m.stock_before} → <strong>${m.stock_after}</strong></td><td>${m.reference || "-"}</td><td>${m.note || "-"}</td></tr>`;
  }).join("");
}

// ---------- GESTIÓN DE PRECIOS ----------
function populatePricingCategories() {
  const cats = [...new Set(state.products.map((p) => p.category).filter(Boolean))].sort();
  const filterSel = document.getElementById("pricing-category");
  const bulkSel = document.getElementById("bulk-category");
  const prevFilter = filterSel.value;
  const prevBulk = bulkSel.value;

  filterSel.innerHTML = `<option value="">Todas</option>` + cats.map((c) => `<option value="${c}">${c}</option>`).join("");
  bulkSel.innerHTML = `<option value="">Todos</option>` + cats.map((c) => `<option value="${c}">${c}</option>`).join("");
  filterSel.value = cats.includes(prevFilter) ? prevFilter : "";
  bulkSel.value = cats.includes(prevBulk) ? prevBulk : "";
}

function renderPricing() {
  const term = (document.getElementById("pricing-search").value || "").toLowerCase();
  const cat = document.getElementById("pricing-category").value;

  // KPIs globales de precios
  let sumMargin = 0;
  let saleValue = 0;
  let costValue = 0;
  let lowMarginCount = 0;
  state.products.forEach((p) => {
    const cost = Number(p.cost_price || 0);
    const sale = Number(p.sale_price || 0);
    const stock = Number(p.stock || 0);
    const margin = sale > 0 ? ((sale - cost) / sale) * 100 : 0;
    sumMargin += margin;
    saleValue += sale * stock;
    costValue += cost * stock;
    if (margin < 25) lowMarginCount += 1;
  });
  const avgMargin = state.products.length ? Math.round(sumMargin / state.products.length) : 0;
  document.getElementById("pricing-avg-margin").textContent = `${avgMargin}%`;
  document.getElementById("pricing-sale-value").textContent = fmtCOP(saleValue);
  document.getElementById("pricing-potential-profit").textContent = fmtCOP(Math.max(0, saleValue - costValue));
  document.getElementById("pricing-low-margin-count").textContent = `${lowMarginCount} margen < 25%`;

  const filtered = state.products.filter((p) => {
    const matchText = p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term);
    const matchCat = !cat || p.category === cat;
    return matchText && matchCat;
  });

  document.getElementById("pricing-body").innerHTML = filtered.length
    ? filtered.map((p) => {
        const cost = Number(p.cost_price || 0);
        const sale = Number(p.sale_price || 0);
        const profit = sale - cost;
        const margin = sale > 0 ? Math.round((profit / sale) * 100) : 0;
        const cls = margin < 25 ? "badge-warn" : "badge-ok";
        return `<tr>
          <td><code>${p.sku}</code></td>
          <td><strong>${formatCatalogLabel(p.name)}</strong><div class="muted">${formatCatalogLabel(p.category || "-")} · ${formatUnitFullName(p.unit)}</div></td>
          <td><input type="number" min="0" step="100" class="input price-input" id="cost-${p.id}" value="${cost}" oninput="previewRowMargin(${p.id})" /></td>
          <td><input type="number" min="0" step="100" class="input price-input" id="sale-${p.id}" value="${sale}" oninput="previewRowMargin(${p.id})" /></td>
          <td id="profit-${p.id}"><strong>${fmtCOP(profit)}</strong></td>
          <td id="margin-${p.id}"><span class="badge ${cls}">${margin}%</span></td>
          <td><button type="button" class="btn btn-outline btn-sm" onclick="saveProductPrice(${p.id})">Guardar</button></td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="7" class="muted">Sin resultados.</td></tr>`;
}

window.previewRowMargin = (id) => {
  const cost = Number(document.getElementById(`cost-${id}`)?.value || 0);
  const sale = Number(document.getElementById(`sale-${id}`)?.value || 0);
  const profit = sale - cost;
  const margin = sale > 0 ? Math.round((profit / sale) * 100) : 0;
  const cls = margin < 0 ? "badge-low" : margin < 25 ? "badge-warn" : "badge-ok";
  const profitEl = document.getElementById(`profit-${id}`);
  const marginEl = document.getElementById(`margin-${id}`);
  if (profitEl) profitEl.innerHTML = `<strong>${fmtCOP(profit)}</strong>`;
  if (marginEl) marginEl.innerHTML = `<span class="badge ${cls}">${margin}%</span>`;
};

window.saveProductPrice = async (id) => {
  const cost = Number(document.getElementById(`cost-${id}`)?.value || 0);
  const sale = Number(document.getElementById(`sale-${id}`)?.value || 0);
  try {
    await apiPost("update_product_price", { product_id: id, cost_price: cost, sale_price: sale });
    showToast("Guardado");
    await refreshView("pricing");
  } catch (err) {
    showToast(err.message, "error");
  }
};

// ---------- POS (MATRIZ POR CATEGORÍA Y PRESENTACIÓN) ----------
function buildCatalogGroups(products) {
  const allCatsMap = new Map();
  let totalLowCount = 0;
  let totalOutCount = 0;

  products.forEach((p) => {
    const stock = Number(p.stock || 0);
    if (stock <= 0) totalOutCount += 1;
    else if (stock < INV_LOW_THRESHOLD) totalLowCount += 1;

    const catRaw = String(p.category || "General").trim() || "General";
    const catKey = catRaw.toUpperCase();
    if (!allCatsMap.has(catKey)) {
      allCatsMap.set(catKey, { key: catKey, label: catRaw, productsMap: new Map(), unitsSet: new Set() });
    }
    const catObj = allCatsMap.get(catKey);
    const unitLabel = String(p.unit || "Unidad").trim() || "Unidad";
    catObj.unitsSet.add(unitLabel);

    const prodNameRaw = String(p.name || "").trim() || "(Sin nombre)";
    const prodKey = prodNameRaw.toLowerCase();
    if (!catObj.productsMap.has(prodKey)) {
      catObj.productsMap.set(prodKey, {
        name: formatCatalogLabel(prodNameRaw),
        rawName: prodNameRaw,
        variants: new Map(),
        allItems: [],
      });
    }
    const prodObj = catObj.productsMap.get(prodKey);
    prodObj.variants.set(unitLabel, p);
    prodObj.allItems.push(p);
  });

  const sortedCats = [...allCatsMap.values()].sort((a, b) => a.label.localeCompare(b.label, "es"));
  const totalUniqueProducts = sortedCats.reduce((acc, c) => acc + c.productsMap.size, 0);
  return { allCatsMap, sortedCats, totalUniqueProducts, totalPresentations: products.length, totalLowCount, totalOutCount };
}

function renderPosCategories() {
  const bar = document.getElementById("pos-category-bar");
  const summaryMeta = document.getElementById("pos-summary-meta");
  if (!bar) return;

  const { allCatsMap, sortedCats, totalUniqueProducts, totalPresentations, totalLowCount, totalOutCount } = buildCatalogGroups(state.products);

  if (summaryMeta) {
    summaryMeta.textContent = `${totalUniqueProducts} ${totalUniqueProducts === 1 ? "producto" : "productos"} · ${totalPresentations} ${totalPresentations === 1 ? "presentación" : "presentaciones"}`;
  }

  if (state.posCategory !== "ALL" && !allCatsMap.has(state.posCategory)) {
    state.posCategory = "ALL";
  }

  const escAttr = (v) => String(v).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const isTodosActive = state.posCategory === "ALL" && state.posStatus === "ALL";
  const catButtonsHtml = [
    `<button type="button" class="inv-pill-btn ${isTodosActive ? "active" : ""}" onclick="selectPosCategory('ALL')">Todos <span class="inv-pill-count">${totalUniqueProducts}</span></button>`,
    ...sortedCats.map((c) => {
      const active = state.posCategory === c.key;
      return `<button type="button" class="inv-pill-btn ${active ? "active" : ""}" onclick="selectPosCategory('${escAttr(c.key)}')">${formatCatalogLabel(c.label)} <span class="inv-pill-count">${c.productsMap.size}</span></button>`;
    }),
  ].join("");

  const statusButtonsHtml = `
    <span class="inv-filter-divider" aria-hidden="true"></span>
    <button type="button" class="inv-pill-btn inv-status-pill ${state.posStatus === "LOW" ? "active-low" : ""}" onclick="togglePosStatus('LOW')">
      <i class="inv-dot dot-low"></i>Stock bajo <span class="inv-pill-count">${totalLowCount}</span>
    </button>
    <button type="button" class="inv-pill-btn inv-status-pill ${state.posStatus === "OUT" ? "active-out" : ""}" onclick="togglePosStatus('OUT')">
      <i class="inv-dot dot-out"></i>Agotado <span class="inv-pill-count">${totalOutCount}</span>
    </button>
  `;
  bar.innerHTML = catButtonsHtml + statusButtonsHtml;
}

window.selectPosCategory = (cat) => {
  state.posCategory = cat;
  if (cat === "ALL") state.posStatus = "ALL";
  renderPosCategories();
  renderPosProducts();
};

window.togglePosStatus = (status) => {
  state.posStatus = state.posStatus === status ? "ALL" : status;
  renderPosCategories();
  renderPosProducts();
};

function parseUnitVolumeMl(unit) {
  const u = String(unit || "").toUpperCase().replace(",", ".").trim();
  const mlMatch = u.match(/(\d+(?:\.\d+)?)\s*ML/);
  if (mlMatch) return parseFloat(mlMatch[1]);
  const lMatch = u.match(/(\d+(?:\.\d+)?)\s*L\b/);
  if (lMatch) return parseFloat(lMatch[1]) * 1000;
  if (u.includes("GAL")) return 3800;
  return Number.MAX_SAFE_INTEGER;
}

function getUnitBadgeClass(unit) {
  const ml = parseUnitVolumeMl(unit);
  if (ml === Number.MAX_SAFE_INTEGER) return "unit-other";
  if (ml < 1000) return "unit-ml";
  if (ml <= 1200) return "unit-1l";
  if (ml <= 2200) return "unit-2l";
  if (ml <= 3300) return "unit-3l";
  return "unit-gal";
}

function renderPosProducts() {
  const container = document.getElementById("pos-products");
  if (!container) return;

  const term = (document.getElementById("pos-search")?.value || "").toLowerCase().trim();
  const soldCounts = getSoldCounts();
  const cartQtyById = new Map();
  state.cart.forEach((c) => cartQtyById.set(Number(c.product_id), Number(c.quantity || 0)));

  const { sortedCats } = buildCatalogGroups(state.products);

  const sectionsHtml = sortedCats
    .filter((c) => state.posCategory === "ALL" || c.key === state.posCategory)
    .map((c) => {
      const units = [...c.unitsSet].sort(compareInvUnits);
      const hint = getInvCategoryHint(units);

      const rows = [...c.productsMap.values()]
        .filter((prod) => {
          const matchesSearch =
            !term ||
            prod.rawName.toLowerCase().includes(term) ||
            prod.name.toLowerCase().includes(term) ||
            c.label.toLowerCase().includes(term) ||
            prod.allItems.some(
              (it) =>
                String(it.sku || "").toLowerCase().includes(term) ||
                String(it.unit || "").toLowerCase().includes(term) ||
                formatUnitFullName(it.unit).toLowerCase().includes(term)
            );
          if (!matchesSearch) return false;
          if (state.posStatus === "LOW") {
            return prod.allItems.some((it) => Number(it.stock || 0) > 0 && Number(it.stock || 0) < INV_LOW_THRESHOLD);
          }
          if (state.posStatus === "OUT") {
            return prod.allItems.some((it) => Number(it.stock || 0) <= 0);
          }
          return true;
        })
        .sort((a, b) => {
          const soldA = a.allItems.reduce((acc, it) => acc + getProductSoldCount(it, soldCounts), 0);
          const soldB = b.allItems.reduce((acc, it) => acc + getProductSoldCount(it, soldCounts), 0);
          if (soldB !== soldA) return soldB - soldA;
          return a.name.localeCompare(b.name, "es", { sensitivity: "base" });
        });

      if (!rows.length) return "";

      const colHeadersHtml = units
        .map((u, idx) => `<div class="inv-col-head"><span class="inv-unit-pill ${getInvPillClass(u, idx, units.length)}">${formatUnitFullName(u)}</span></div>`)
        .join("");

      const rowsHtml = rows
        .map((prod) => {
          const totalStock = prod.allItems.reduce((acc, it) => acc + Number(it.stock || 0), 0);
          const isSingleUnitCat = units.length === 1 && prod.allItems.length === 1;
          const subLine = isSingleUnitCat
            ? (prod.allItems[0].sku ? `SKU ${prod.allItems[0].sku}` : "")
            : `${fmtNumCO(totalStock)} u en total`;

          const cellsHtml = units
            .map((u) => {
              const item = prod.variants.get(u);
              if (!item) return `<div class="inv-cell-empty">—</div>`;

              const stock = Number(item.stock || 0);
              const isOut = stock <= 0;
              const isLow = !isOut && stock < INV_LOW_THRESHOLD;
              const inCartQty = cartQtyById.get(Number(item.id)) || 0;
              const dimmed =
                (state.posStatus === "LOW" && !isLow) ||
                (state.posStatus === "OUT" && !isOut);

              const stockHtml = isOut
                ? `<span class="inv-cell-stock is-out"><i class="inv-dot dot-out"></i>Agotado</span>`
                : isLow
                  ? `<span class="inv-cell-stock is-low"><i class="inv-dot dot-low"></i>${fmtNumCO(stock)} u</span>`
                  : `<span class="inv-cell-stock">${fmtNumCO(stock)} u</span>`;

              const cartTag = inCartQty > 0 ? `<span class="pos-cell-qty">×${inCartQty}</span>` : "";
              const tooltip = `${prod.name} · ${formatUnitFullName(u)} · SKU ${item.sku} · ${fmtCOP(item.sale_price)} (clic para agregar)`;
              return `<button type="button" class="inv-cell-btn pos-cell-btn ${isOut ? "is-out" : ""} ${inCartQty > 0 ? "in-cart" : ""} ${dimmed ? "is-dimmed" : ""}" onclick="addToCart(${item.id})" title="${tooltip}" ${isOut ? "disabled" : ""}>
                ${cartTag}
                <span class="inv-cell-price"><span class="inv-curr">$</span>${fmtNumCO(item.sale_price)}</span>
                ${stockHtml}
              </button>`;
            })
            .join("");

          return `<div class="inv-grid-row inv-prod-row" style="--inv-cols:${units.length}">
            <div class="inv-prod-info">
              <strong class="inv-prod-name">${prod.name}</strong>
              ${subLine ? `<span class="inv-prod-sub">${subLine}</span>` : ""}
            </div>
            ${cellsHtml}
          </div>`;
        })
        .join("");

      return `<div class="inv-cat-block">
        <div class="inv-grid-row inv-cat-head" style="--inv-cols:${units.length}">
          <div class="inv-cat-title">
            <span>${c.label.toUpperCase()}</span>
            ${hint ? `<span class="inv-cat-hint">· ${hint}</span>` : ""}
          </div>
          ${colHeadersHtml}
        </div>
        <div class="inv-cat-rows">${rowsHtml}</div>
      </div>`;
    })
    .filter(Boolean)
    .join("");

  container.innerHTML = sectionsHtml || `<div class="inv-matrix-empty">Sin resultados para este filtro.</div>`;
}

window.addToCart = (id) => {
  const prod = state.products.find((p) => Number(p.id) === Number(id));
  if (!prod || Number(prod.stock) <= 0) return;
  const ex = state.cart.find((c) => Number(c.product_id) === Number(id));
  if (ex) {
    if (ex.quantity + 1 > Number(prod.stock)) return showToast(`No hay más stock de ${formatCatalogLabel(prod.name)} (${formatUnitFullName(prod.unit)})`, "error");
    ex.quantity += 1;
  } else {
    state.cart.push({
      product_id: Number(prod.id),
      sku: prod.sku,
      name: `${formatCatalogLabel(prod.name)} · ${formatUnitFullName(prod.unit)}`,
      unit_price: Number(prod.sale_price),
      quantity: 1,
      max: Number(prod.stock),
    });
  }
  renderCart();
  const countBadge = document.getElementById("pos-cart-count");
  if (countBadge) {
    countBadge.classList.remove("cart-bump");
    void countBadge.offsetWidth;
    countBadge.classList.add("cart-bump");
  }
};

window.changeCartQty = (id, delta) => {
  const idx = state.cart.findIndex((c) => c.product_id === id);
  if (idx === -1) return;
  const next = state.cart[idx].quantity + delta;
  if (next <= 0) state.cart.splice(idx, 1);
  else if (next <= state.cart[idx].max) state.cart[idx].quantity = next;
  else showToast("Supera el stock disponible", "error");
  renderCart();
  const countBadge = document.getElementById("pos-cart-count");
  if (countBadge) {
    countBadge.classList.remove("cart-bump");
    void countBadge.offsetWidth;
    countBadge.classList.add("cart-bump");
  }
};

window.setCartQty = (id, rawVal) => {
  const idx = state.cart.findIndex((c) => c.product_id === id);
  if (idx === -1) return;
  const qty = Math.floor(Number(rawVal));
  if (!qty || qty <= 0) {
    state.cart.splice(idx, 1);
  } else if (qty > state.cart[idx].max) {
    state.cart[idx].quantity = state.cart[idx].max;
    showToast(`Stock máximo disponible: ${state.cart[idx].max}`, "error");
  } else {
    state.cart[idx].quantity = qty;
  }
  renderCart();
  const countBadge = document.getElementById("pos-cart-count");
  if (countBadge) {
    countBadge.classList.remove("cart-bump");
    void countBadge.offsetWidth;
    countBadge.classList.add("cart-bump");
  }
};

window.removeCartItem = (id) => {
  state.cart = state.cart.filter((c) => c.product_id !== id);
  renderCart();
  const countBadge = document.getElementById("pos-cart-count");
  if (countBadge) {
    countBadge.classList.remove("cart-bump");
    void countBadge.offsetWidth;
    countBadge.classList.add("cart-bump");
  }
};

window.scrollToCart = () => {
  document.getElementById("pos-cart-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
};

function renderCart() {
  const list = document.getElementById("pos-cart-items");
  const totalUnits = state.cart.reduce((a, c) => a + c.quantity, 0);
  const countBadge = document.getElementById("pos-cart-count");
  if (countBadge) countBadge.textContent = `${totalUnits} ${totalUnits === 1 ? "ud" : "uds"}`;

  const itemsSummary = document.getElementById("pos-items-summary");
  if (itemsSummary) {
    itemsSummary.textContent = `${state.cart.length} ${state.cart.length === 1 ? "producto" : "productos"} · ${totalUnits} uds`;
  }

  list.innerHTML = state.cart.length
    ? state.cart
        .map(
          (c) => `<div class="cart-row">
            <div class="cart-row-info">
              <span class="cart-row-name">${c.name}</span>
              <div class="cart-row-sub">
                <span>${fmtCOP(c.unit_price)} c/u</span>
                <span>·</span>
                <span class="cart-row-line-total">${fmtCOP(c.unit_price * c.quantity)}</span>
              </div>
            </div>
            <div class="cart-qty">
              <button type="button" onclick="changeCartQty(${c.product_id}, -1)" aria-label="Restar">-</button>
              <input type="number" class="cart-qty-input" min="1" max="${c.max}" value="${c.quantity}" onchange="setCartQty(${c.product_id}, this.value)" aria-label="Cantidad" />
              <button type="button" onclick="changeCartQty(${c.product_id}, 1)" aria-label="Sumar">+</button>
              <button type="button" class="cart-remove-btn" onclick="removeCartItem(${c.product_id})" aria-label="Quitar" title="Quitar">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M18 6 6 18" /><path d="m6 6 12 12" />
                </svg>
              </button>
            </div>
          </div>`
        )
        .join("")
    : `<div class="cart-empty">
        <img src="./assets/hc-cart.webp?v=2" alt="House Clean" class="cart-empty-mascot" draggable="false" />
        <span>Agrega productos</span>
      </div>`;

  const subtotal = state.cart.reduce((a, c) => a + c.unit_price * c.quantity, 0);
  const discount = Number(document.getElementById("pos-discount").value || 0);
  const total = Math.max(0, subtotal - discount);
  document.getElementById("pos-subtotal").textContent = fmtCOP(subtotal);
  document.getElementById("pos-total").textContent = fmtCOP(total);

  // Barra flotante móvil de acceso rápido al carrito
  const mobileBar = document.getElementById("mobile-cart-bar");
  if (mobileBar) {
    mobileBar.classList.toggle("hidden", state.cart.length === 0);
    const barTxt = document.getElementById("mobile-cart-bar-text");
    const barTot = document.getElementById("mobile-cart-bar-total");
    if (barTxt) barTxt.textContent = `Carrito (${totalUnits})`;
    if (barTot) barTot.textContent = fmtCOP(total);
  }
  if (state.currentView === "pos" && state.products.length) {
    renderPosProducts();
  }
}

async function loadSalesHistory() {
  const tbody = document.getElementById("sales-history-body");
  if (!tbody) return;
  const sales = await apiGet("sales");
  tbody.innerHTML = sales.length
    ? sales.map((s) => {
        const itemsTxt = (s.items || []).map((i) => `${i.quantity}x ${i.product_name}`).join(", ");
        const cls = s.status === "PAGADA" ? "badge-ok" : "badge-warn";
        return `<tr><td><strong>${s.receipt_number}</strong></td><td>${s.created_at}</td><td>${s.customer_name}</td><td>${itemsTxt}</td><td>${s.payment_method}</td><td><span class="badge ${cls}">${s.status}</span></td><td><strong>${fmtCOP(s.total)}</strong></td></tr>`;
      }).join("")
    : `<tr><td colspan="7" class="muted">Sin ventas.</td></tr>`;
}

// ---------- CLIENTES Y PROVEEDORES ----------
async function loadCustomers() {
  state.customers = await apiGet("customers");
  document.getElementById("pos-customer").innerHTML = state.customers.map((c) => `<option value="${c.id}">${c.name}</option>`).join("");
  renderCustomers();
}

function renderCustomers() {
  const term = (document.getElementById("customers-search")?.value || "").toLowerCase();
  const filtered = state.customers.filter(
    (c) => (c.name || "").toLowerCase().includes(term) || (c.document || "").toLowerCase().includes(term)
  );
  document.getElementById("customers-body").innerHTML = filtered.length
    ? filtered.map((c) => `<tr><td><strong>${c.name}</strong></td><td>${c.document || "-"}</td><td>${c.phone || "-"}</td><td>${c.address || "-"}</td><td>${c.notes || "-"}</td></tr>`).join("")
    : `<tr><td colspan="5" class="muted">Sin clientes.</td></tr>`;
}

async function loadSuppliers() {
  state.suppliers = await apiGet("suppliers");
  renderSuppliers();
}

function renderSuppliers() {
  const term = (document.getElementById("suppliers-search")?.value || "").toLowerCase();
  const filtered = state.suppliers.filter(
    (s) => (s.name || "").toLowerCase().includes(term) || (s.contact || "").toLowerCase().includes(term)
  );
  document.getElementById("suppliers-body").innerHTML = filtered.length
    ? filtered.map((s) => `<tr><td><strong>${s.name}</strong></td><td>${s.contact || "-"}</td><td>${s.phone || "-"}</td><td>${s.email || "-"}</td><td>${s.notes || "-"}</td></tr>`).join("")
    : `<tr><td colspan="5" class="muted">Sin proveedores.</td></tr>`;
}

// ============================================================================
// EVENTOS
// ============================================================================
const SIDEBAR_KEY = "houseclean_sidebar_expanded";
const sidebarEl = document.getElementById("sidebar");
const toggleBtn = document.getElementById("btn-toggle-sidebar");

function applySidebar(expanded) {
  if (!sidebarEl || !toggleBtn) return;
  sidebarEl.classList.toggle("expanded", expanded);
  const label = expanded ? "Contraer menú" : "Expandir menú";
  toggleBtn.setAttribute("aria-label", label);
  toggleBtn.title = label;
  localStorage.setItem(SIDEBAR_KEY, expanded ? "1" : "0");
}

toggleBtn?.addEventListener("click", () => applySidebar(!sidebarEl.classList.contains("expanded")));
applySidebar(localStorage.getItem(SIDEBAR_KEY) === "1");

// Menú móvil deslizable (drawer)
const mobileBackdrop = document.getElementById("mobile-backdrop");
function openMobileMenu() {
  sidebarEl?.classList.add("mobile-open");
  mobileBackdrop?.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}
function closeMobileMenu() {
  sidebarEl?.classList.remove("mobile-open");
  mobileBackdrop?.classList.add("hidden");
  document.body.style.overflow = "";
}
document.getElementById("btn-mobile-menu")?.addEventListener("click", openMobileMenu);
document.getElementById("btn-close-mobile-menu")?.addEventListener("click", closeMobileMenu);
mobileBackdrop?.addEventListener("click", closeMobileMenu);

document.querySelectorAll(".nav-btn[data-view]").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.view)));
document.getElementById("btn-refresh").addEventListener("click", () => {
  triggerHeroMascotCelebrate();
  refreshView();
});
document.getElementById("hero-mascot-btn")?.addEventListener("click", () => {
  showCelebrateToast("House Clean", "Inventario sincronizado");
});
const posSearchEl = document.getElementById("pos-search");
const posSearchClearBtn = document.getElementById("btn-clear-pos-search");
const posSearchKbd = document.getElementById("pos-search-kbd");
posSearchEl.addEventListener("input", () => {
  const hasVal = Boolean(posSearchEl.value);
  posSearchClearBtn?.classList.toggle("hidden", !hasVal);
  posSearchKbd?.classList.toggle("hidden", hasVal);
  renderPosProducts();
});
posSearchClearBtn?.addEventListener("click", () => {
  posSearchEl.value = "";
  posSearchClearBtn.classList.add("hidden");
  posSearchKbd?.classList.remove("hidden");
  renderPosProducts();
  posSearchEl.focus();
});
document.getElementById("pos-discount").addEventListener("input", renderCart);
document.getElementById("inv-search").addEventListener("input", renderInventory);
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = (document.activeElement?.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (state.currentView === "inventory") {
    e.preventDefault();
    document.getElementById("inv-search")?.focus();
  } else if (state.currentView === "pos") {
    e.preventDefault();
    document.getElementById("pos-search")?.focus();
  }
});
document.getElementById("customers-search").addEventListener("input", renderCustomers);
document.getElementById("suppliers-search").addEventListener("input", renderSuppliers);
document.getElementById("pricing-search").addEventListener("input", renderPricing);
document.getElementById("pricing-category").addEventListener("change", renderPricing);
document.getElementById("btn-clear-cart").addEventListener("click", () => {
  state.cart = [];
  document.getElementById("pos-editing-banner")?.classList.add("hidden");
  renderCart();
});

// Devolución / Corregir venta
let cachedReturnSales = [];

function renderReturnSalesList() {
  const list = document.getElementById("return-sales-list");
  if (!list) return;
  const term = (document.getElementById("return-search")?.value || "").trim().toLowerCase();
  const filtered = cachedReturnSales.filter((s) => {
    if (!term) return true;
    const itemsTxt = (s.items || []).map((i) => i.product_name).join(" ");
    return `${s.receipt_number} ${s.customer_name} ${s.payment_method} ${itemsTxt}`.toLowerCase().includes(term);
  });

  if (!filtered.length) {
    list.innerHTML = `<div class="return-empty muted">Sin ventas.</div>`;
    return;
  }

  list.innerHTML = filtered
    .map((s) => {
      const itemsTxt = (s.items || []).map((i) => `${i.quantity}x ${i.product_name}`).join(", ");
      const isReturned = s.status === "ANULADA";
      const badgeCls = isReturned ? "badge-danger" : s.status === "PAGADA" ? "badge-ok" : "badge-warn";
      return `<div class="return-sale-item ${isReturned ? "is-returned" : ""}">
        <div class="return-sale-top">
          <div class="return-sale-id">
            <strong>${s.receipt_number}</strong>
            <span class="badge ${badgeCls}">${s.status}</span>
            <span class="muted">${s.created_at}</span>
          </div>
          <strong class="return-sale-total">${fmtCOP(s.total)}</strong>
        </div>
        <div class="return-sale-meta">${s.customer_name} · ${s.payment_method}</div>
        <div class="return-sale-items">${itemsTxt}</div>
        ${
          isReturned
            ? `<div class="return-sale-note">Venta anulada.</div>`
            : `<div class="return-sale-actions">
                <button type="button" class="btn btn-sm btn-primary" onclick="processSaleReturn(${s.id}, true)">Corregir</button>
                <button type="button" class="btn btn-sm btn-outline" onclick="processSaleReturn(${s.id}, false)">Devolver</button>
              </div>`
        }
      </div>`;
    })
    .join("");
}

async function openReturnModal() {
  const modal = document.getElementById("return-modal");
  if (!modal) return;
  cachedReturnSales = await apiGet("sales");
  const search = document.getElementById("return-search");
  if (search) search.value = "";
  renderReturnSalesList();
  modal.classList.remove("hidden");
  setTimeout(() => search?.focus(), 60);
}

function closeReturnModal() {
  document.getElementById("return-modal")?.classList.add("hidden");
}

window.processSaleReturn = async (saleId, loadIntoCart) => {
  const sale = cachedReturnSales.find((s) => Number(s.id) === Number(saleId));
  if (!sale) return;
  const msg = loadIntoCart
    ? `¿Devolver ${sale.receipt_number} (${fmtCOP(sale.total)}) y cargar al carrito?`
    : `¿Anular ${sale.receipt_number} (${fmtCOP(sale.total)}) y restaurar stock?`;
  if (!window.confirm(msg)) return;

  try {
    const res = await apiPost("return_sale", { sale_id: saleId });
    await loadProducts();
    renderPosCategories();
    renderPosProducts();

    if (loadIntoCart) {
      state.cart = [];
      (res.restored_items || []).forEach((it) => {
        const prod = state.products.find((p) => Number(p.id) === Number(it.product_id));
        if (!prod) return;
        const maxStock = Math.max(Number(prod.stock || 0), Number(it.quantity || 1));
        state.cart.push({
          product_id: prod.id,
          sku: prod.sku,
          name: `${formatCatalogLabel(prod.name)} · ${formatUnitFullName(prod.unit)}`,
          unit_price: prod.sale_price,
          quantity: Math.min(Number(it.quantity), maxStock),
          max: maxStock,
        });
      });

      const custSelect = document.getElementById("pos-customer");
      if (custSelect) {
        const matchCust =
          state.customers.find((c) => sale.customer_id && Number(c.id) === Number(sale.customer_id)) ||
          state.customers.find((c) => c.name === sale.customer_name);
        if (matchCust) custSelect.value = matchCust.id;
      }
      const paySelect = document.getElementById("pos-payment");
      if (paySelect && sale.payment_method) paySelect.value = sale.payment_method;
      const discInput = document.getElementById("pos-discount");
      if (discInput) discInput.value = Number(sale.discount || 0);

      const banner = document.getElementById("pos-editing-banner");
      const bannerTxt = document.getElementById("pos-editing-text");
      if (banner && bannerTxt) {
        bannerTxt.textContent = `Corrigiendo ${sale.receipt_number}`;
        banner.classList.remove("hidden");
      }

      renderCart();
      closeReturnModal();
      showToast(`${sale.receipt_number} en carrito`, "success");
    } else {
      cachedReturnSales = await apiGet("sales");
      renderReturnSalesList();
      showToast(`Devolución ${sale.receipt_number} aplicada`, "success");
    }
  } catch (err) {
    showToast(err.message || "Error al procesar devolución", "error");
  }
};

document.getElementById("btn-open-return")?.addEventListener("click", openReturnModal);
document.getElementById("btn-close-return")?.addEventListener("click", closeReturnModal);
document.getElementById("return-search")?.addEventListener("input", renderReturnSalesList);
document.getElementById("btn-cancel-edit-sale")?.addEventListener("click", () => {
  document.getElementById("pos-editing-banner")?.classList.add("hidden");
});
document.getElementById("return-modal")?.addEventListener("click", (e) => {
  if (e.target.id === "return-modal") closeReturnModal();
});
document.getElementById("btn-toggle-new-product").addEventListener("click", () => document.getElementById("form-new-product").classList.toggle("hidden"));

// Controles del Tablero (fechas, años, comparativo, apartados y menú derecho)
document.getElementById("dash-mode").addEventListener("change", (e) => {
  dashState.mode = e.target.value;
  renderDashboard();
});
document.getElementById("dash-year").addEventListener("change", (e) => {
  dashState.year = e.target.value;
  dashState.range = "all";
  document.getElementById("dash-range").value = "all";
  renderDashboard();
});
document.getElementById("dash-month").addEventListener("change", (e) => {
  dashState.month = e.target.value;
  dashState.range = "all";
  document.getElementById("dash-range").value = "all";
  renderDashboard();
});
document.getElementById("dash-range").addEventListener("change", (e) => {
  dashState.range = e.target.value;
  renderDashboard();
});
document.getElementById("dash-compare-a").addEventListener("change", (e) => {
  dashState.compareA = e.target.value;
  renderDashboard();
});
document.getElementById("dash-compare-b").addEventListener("change", (e) => {
  dashState.compareB = e.target.value;
  renderDashboard();
});

document.querySelectorAll("#dash-series-filters .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#dash-series-filters .seg-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    dashState.series = btn.dataset.series;
    renderDashboard();
  });
});

document.querySelectorAll("#dash-right-menu .right-menu-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#dash-right-menu .right-menu-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".rtab-pane").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    dashState.rightTab = btn.dataset.rtab;
    document.getElementById(`rtab-${btn.dataset.rtab}`)?.classList.add("active");
  });
});

// Ajuste masivo de precios
document.getElementById("form-bulk-price").addEventListener("submit", async (e) => {
  e.preventDefault();
  const category = document.getElementById("bulk-category").value;
  const percent = Number(document.getElementById("bulk-percent").value);
  if (!percent) return showToast("Ingresa un porcentaje distinto de 0", "error");
  try {
    const res = await apiPost("bulk_update_prices", { category, percent });
    document.getElementById("bulk-percent").value = "";
    showToast(`Actualizados: ${res.updated || 0}`);
    await refreshView("pricing");
  } catch (err) {
    showToast(err.message, "error");
  }
});

// Formularios ERP
document.getElementById("btn-complete-sale").addEventListener("click", async () => {
  if (!state.cart.length) return showToast("Agrega al menos un producto", "error");
  const btn = document.getElementById("btn-complete-sale");
  btn.disabled = true;
  btn.textContent = "Guardando...";
  try {
    const res = await apiPost("create_sale", {
      customer_id: Number(document.getElementById("pos-customer").value) || null,
      payment_method: document.getElementById("pos-payment").value,
      discount: Number(document.getElementById("pos-discount").value || 0),
      items: state.cart.map((c) => ({ product_id: c.product_id, sku: c.sku, quantity: c.quantity })),
    });
    state.cart = [];
    document.getElementById("pos-discount").value = 0;
    document.getElementById("pos-editing-banner")?.classList.add("hidden");
    const syncedTxt = isLiveMode() ? "Stock actualizado" : "Guardado local";
    showCelebrateToast(`${res.receipt_number} · ${fmtCOP(res.total)}`, syncedTxt);
    await refreshView("pos");
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Confirmar";
  }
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
    showToast("Movimiento guardado");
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
    showToast("Movimiento guardado");
    await refreshView("dashboard");
  } catch (err) { showToast(err.message, "error"); }
});

document.getElementById("form-customer").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await apiPost("create_customer", {
      name: fd.get("name"), document: fd.get("document") || "",
      phone: fd.get("phone") || "", address: fd.get("address") || "", notes: fd.get("notes") || "",
    });
    e.target.reset();
    showToast("Cliente agregado");
    await loadCustomers();
  } catch (err) { showToast(err.message, "error"); }
});

document.getElementById("form-supplier").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await apiPost("create_supplier", {
      name: fd.get("name"), contact: fd.get("contact") || "",
      phone: fd.get("phone") || "", email: fd.get("email") || "", notes: fd.get("notes") || "",
    });
    e.target.reset();
    showToast("Proveedor agregado");
    await loadSuppliers();
  } catch (err) { showToast(err.message, "error"); }
});

// Inicio de sesión y cierre de sesión
document.getElementById("btn-toggle-pass")?.addEventListener("click", () => {
  const input = document.getElementById("login-pass");
  const btn = document.getElementById("btn-toggle-pass");
  const showing = input.type === "text";
  input.type = showing ? "password" : "text";
  btn.setAttribute("aria-label", showing ? "Mostrar contraseña" : "Ocultar contraseña");
  btn.title = showing ? "Mostrar contraseña" : "Ocultar contraseña";
});

document.getElementById("form-login")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const user = (document.getElementById("login-user").value || "").trim().toUpperCase();
  const pass = document.getElementById("login-pass").value || "";
  const remember = document.getElementById("login-remember").checked;
  const errorBox = document.getElementById("login-error");

  if (computeAuthDigest(`${user}:${pass}`) === AUTH_DIGEST) {
    errorBox.classList.add("hidden");
    sessionStorage.setItem(AUTH_KEY, AUTH_DIGEST);
    if (remember) {
      localStorage.setItem(AUTH_KEY, AUTH_DIGEST);
    } else {
      localStorage.removeItem(AUTH_KEY);
    }
    e.target.reset();
    enterERP();
  } else {
    errorBox.classList.remove("hidden");
    document.getElementById("login-pass").value = "";
    document.getElementById("login-pass").focus();
  }
});

document.querySelectorAll('[data-action="logout"]').forEach((btn) => {
  btn.addEventListener("click", () => {
    closeMobileMenu();
    sessionStorage.removeItem(AUTH_KEY);
    localStorage.removeItem(AUTH_KEY);
    document.getElementById("login-error")?.classList.add("hidden");
    showLoginScreen();
  });
});

document.querySelectorAll('[data-action="toggle-theme"]').forEach((btn) => {
  btn.addEventListener("click", () => {
    applyTheme(getActiveTheme() === "dark" ? "light" : "dark");
  });
});

// ============================================================================
// EFECTO ANTIGRAVITY: PUNTOS QUE SOLO APARECEN AL PASAR EL CURSOR (TRAIL)
// ============================================================================
function createAntigravityField(canvasId, options) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const spacing = options.spacing || 26;
  const radius = options.radius || 165;
  const force = options.force || 24;
  const minSize = options.minSize || 0.75;
  const maxSize = options.maxSize || 3.0;
  const getPalette = options.getPalette || (() => ({
    baseColor: options.baseColor || [110, 231, 183],
    activeColor: options.activeColor || [250, 250, 250],
    activeAlpha: options.activeAlpha || 0.9,
  }));

  let width = 0;
  let height = 0;
  let dots = [];
  const pointer = { x: -9999, y: -9999, active: false, lastMove: 0 };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (Math.abs(rect.width - width) < 1 && Math.abs(rect.height - height) < 1 && dots.length > 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    dots = [];
    const cols = Math.ceil(width / spacing) + 1;
    const rows = Math.ceil(height / spacing) + 1;
    const offsetX = (width - (cols - 1) * spacing) / 2;
    const offsetY = (height - (rows - 1) * spacing) / 2;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ox = offsetX + c * spacing;
        const oy = offsetY + r * spacing;
        dots.push({ ox, oy, x: ox, y: oy, vx: 0, vy: 0, glow: 0 });
      }
    }
  }

  function updatePointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (Math.abs(rect.width - width) > 2 || Math.abs(rect.height - height) > 2) resize();
    pointer.x = clientX - rect.left;
    pointer.y = clientY - rect.top;
    pointer.lastMove = performance.now();
    pointer.active =
      pointer.x >= -radius &&
      pointer.x <= rect.width + radius &&
      pointer.y >= -radius &&
      pointer.y <= rect.height + radius;
  }

  window.addEventListener("pointermove", (e) => updatePointer(e.clientX, e.clientY), { passive: true });
  window.addEventListener("mousemove", (e) => updatePointer(e.clientX, e.clientY), { passive: true });
  window.addEventListener("touchmove", (e) => {
    if (e.touches && e.touches[0]) updatePointer(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  window.addEventListener("mouseleave", () => { pointer.active = false; });
  window.addEventListener("touchend", () => { pointer.active = false; });
  window.addEventListener("resize", resize, { passive: true });

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => resize());
    ro.observe(canvas);
  }

  function step() {
    if (canvas.getClientRects().length > 0 && width > 0 && height > 0) {
      ctx.clearRect(0, 0, width, height);
      const recentlyMoved = pointer.active && performance.now() - pointer.lastMove < 1600;
      const { baseColor, activeColor, activeAlpha } = getPalette();

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        let targetX = d.ox;
        let targetY = d.oy;
        let influence = 0;

        if (recentlyMoved) {
          const dx = d.ox - pointer.x;
          const dy = d.oy - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < radius && dist > 0.001) {
            influence = 1 - dist / radius;
            const smooth = influence * influence;
            const push = smooth * force;
            const nx = dx / dist;
            const ny = dy / dist;
            targetX += nx * push - ny * push * 0.25;
            targetY += ny * push + nx * push * 0.25;
          }
        }

        // Glow solo aparece donde pasa el cursor y se desvanece suavemente al alejarse
        if (influence > d.glow) {
          d.glow += (influence - d.glow) * 0.38;
        } else {
          d.glow *= 0.91;
        }

        if (d.glow < 0.015 && Math.abs(d.x - d.ox) < 0.15 && Math.abs(d.y - d.oy) < 0.15) {
          d.glow = 0;
          d.x = d.ox;
          d.y = d.oy;
          d.vx = 0;
          d.vy = 0;
          continue; // Invisible cuando el cursor no está pasando por aquí
        }

        d.vx = (d.vx + (targetX - d.x) * 0.14) * 0.78;
        d.vy = (d.vy + (targetY - d.y) * 0.14) * 0.78;
        d.x += d.vx;
        d.y += d.vy;

        const g = Math.min(1, d.glow);
        const rCol = Math.round(baseColor[0] + (activeColor[0] - baseColor[0]) * g);
        const gCol = Math.round(baseColor[1] + (activeColor[1] - baseColor[1]) * g);
        const bCol = Math.round(baseColor[2] + (activeColor[2] - baseColor[2]) * g);
        const alpha = activeAlpha * g;
        const size = minSize + (maxSize - minSize) * g;

        ctx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    requestAnimationFrame(step);
  }

  resize();
  requestAnimationFrame(step);
  return { resize };
}

const agFields = [
  createAntigravityField("ag-login-canvas", {
    spacing: 25,
    radius: 195,
    force: 28,
    minSize: 0.9,
    maxSize: 3.4,
    getPalette: () =>
      getActiveTheme() === "dark"
        ? { baseColor: [52, 211, 153], activeColor: [250, 250, 250], activeAlpha: 0.95 }
        : { baseColor: [244, 245, 240], activeColor: [255, 255, 255], activeAlpha: 0.92 },
  }),
  createAntigravityField("ag-hero-canvas", {
    spacing: 24,
    radius: 175,
    force: 24,
    minSize: 0.8,
    maxSize: 3.1,
    getPalette: () =>
      getActiveTheme() === "dark"
        ? { baseColor: [52, 211, 153], activeColor: [250, 250, 250], activeAlpha: 0.92 }
        : { baseColor: [167, 243, 208], activeColor: [255, 255, 255], activeAlpha: 0.92 },
  }),
  createAntigravityField("ag-page-canvas", {
    spacing: 26,
    radius: 170,
    force: 22,
    minSize: 0.8,
    maxSize: 2.7,
    getPalette: () =>
      getActiveTheme() === "dark"
        ? { baseColor: [16, 185, 129], activeColor: [167, 243, 208], activeAlpha: 0.62 }
        : { baseColor: [14, 74, 61], activeColor: [31, 130, 108], activeAlpha: 0.68 },
  }),
];

function resizeAgFields() {
  if (typeof agFields !== "undefined") {
    agFields.forEach((f) => f && f.resize());
  }
}

// ============================================================================
// INTERACCIÓN 3D EN PORTADA (IMAGEN + TARJETA) Y MICRO-INTERACCIONES DEL ERP
// ============================================================================
function initInteractiveMotion() {
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion) return;

  const loginScreen = document.getElementById("login-screen");
  const sideCards = Array.from(document.querySelectorAll(".login-side-card"));

  if (loginScreen && sideCards.length > 0) {
    const items = sideCards.map((el) => ({
      el,
      glare: el.querySelector(".poster-glare"),
      baseRot: parseFloat(el.dataset.tiltBase || "0"),
      tx: 0, ty: 0, rx: 0, ry: 0,
      cx: 0, cy: 0, crx: 0, cry: 0,
    }));

    loginScreen.addEventListener("mousemove", (e) => {
      const sw = window.innerWidth || 1;
      const sh = window.innerHeight || 1;
      const nx = (e.clientX / sw - 0.5) * 2;
      const ny = (e.clientY / sh - 0.5) * 2;

      items.forEach((it) => {
        const dir = it.baseRot < 0 ? 1 : -1;
        it.tx = nx * 12 * dir;
        it.ty = ny * 9;
        it.ry = nx * 10;
        it.rx = -ny * 8;

        if (it.glare) {
          const rect = it.el.getBoundingClientRect();
          if (rect.width > 0) {
            const gx = ((e.clientX - rect.left) / rect.width) * 100;
            const gy = ((e.clientY - rect.top) / rect.height) * 100;
            it.glare.style.setProperty("--gx", `${gx.toFixed(1)}%`);
            it.glare.style.setProperty("--gy", `${gy.toFixed(1)}%`);
          }
        }
      });
    }, { passive: true });

    loginScreen.addEventListener("mouseleave", () => {
      items.forEach((it) => { it.tx = 0; it.ty = 0; it.rx = 0; it.ry = 0; });
    });

    function animateLoginMotion() {
      if (loginScreen.getClientRects().length > 0) {
        items.forEach((it) => {
          it.cx += (it.tx - it.cx) * 0.1;
          it.cy += (it.ty - it.cy) * 0.1;
          it.crx += (it.rx - it.crx) * 0.1;
          it.cry += (it.ry - it.cry) * 0.1;
          it.el.style.transform = `translate3d(${it.cx.toFixed(2)}px, ${it.cy.toFixed(2)}px, 0) rotate(${it.baseRot}deg) rotateX(${it.crx.toFixed(2)}deg) rotateY(${it.cry.toFixed(2)}deg)`;
        });
      }
      requestAnimationFrame(animateLoginMotion);
    }
    requestAnimationFrame(animateLoginMotion);
  }

  // Halo de luz y micro-inclinación 3D al pasar el cursor sobre tarjetas KPI y productos del ERP
  document.addEventListener("mousemove", (e) => {
    const target = e.target.closest(".kpi-card, .pos-item-card");
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    target.style.setProperty("--mx", `${x.toFixed(0)}px`);
    target.style.setProperty("--my", `${y.toFixed(0)}px`);

    if (target.classList.contains("kpi-card")) {
      const rx = ((y / rect.height) - 0.5) * -5;
      const ry = ((x / rect.width) - 0.5) * 5;
      target.style.transform = `perspective(700px) translateY(-3px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    }
  }, { passive: true });

  document.addEventListener("mouseout", (e) => {
    const target = e.target.closest(".kpi-card");
    if (!target) return;
    if (!target.contains(e.relatedTarget)) {
      target.style.transform = "";
    }
  }, { passive: true });
}

initInteractiveMotion();

// Inicio: exige inicio de sesión antes de entrar al ERP
if (isAuthenticated()) {
  enterERP();
} else {
  showLoginScreen();
}
requestAnimationFrame(resizeAgFields);
