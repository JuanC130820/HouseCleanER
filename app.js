// ============================================================================
// HouseClean ERP — Frontend conectado a Google Sheets (Apps Script) + Modo Demo
// ============================================================================

const CONFIG_KEY = "houseclean_erp_sheets_cfg";
const DEMO_KEY = "houseclean_erp_demo_db_v2";
const AUTH_KEY = "houseclean_erp_auth";
const AUTH_DIGEST = "db786223-ad862611";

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
  const userInput = document.getElementById("login-user");
  if (userInput) userInput.focus();
}

function enterERP() {
  document.getElementById("login-screen")?.classList.add("hidden");
  document.getElementById("app-shell")?.classList.remove("hidden");
  updateConnBadge();
  refreshView(state.currentView);
}

const state = {
  currentView: "pos",
  products: [],
  customers: [],
  suppliers: [],
  cart: [],
};

const VIEW_META = {
  pos: ["Módulo de Ventas", "Punto de venta con descuento automático de inventario e ingreso a caja"],
  inventory: ["Inventario", "Control de productos, alertas de stock y trazabilidad en Kardex"],
  customers: ["Clientes", "Directorio comercial de clientes del local"],
  suppliers: ["Proveedores", "Directorio de proveedores e insumos de aseo"],
  pricing: ["Gestión de Precios", "Control de costos, precios de venta, márgenes y ajustes masivos"],
  dashboard: ["Tablero", "Resumen general de ventas, inventario, stock bajo y movimientos de caja"],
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
  if (!badge) return;
  if (isLiveMode()) {
    badge.className = "conn-badge live";
    badge.innerHTML = '<span class="dot"></span>Conectado a Google Sheets';
  } else {
    badge.className = "conn-badge demo";
    badge.innerHTML = '<span class="dot"></span>Modo demo local';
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

async function apiGet(action) {
  if (isLiveMode()) {
    const cfg = getConfig();
    const url = `${cfg.url}?action=${encodeURIComponent(action)}&pin=${encodeURIComponent(cfg.pin || "")}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data;
  }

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
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, pin: cfg.pin || "", payload }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data;
  }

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
  document.querySelectorAll(".nav-btn[data-view]").forEach((b) => b.classList.remove("active"));
  document.getElementById(`view-${view}`).classList.add("active");
  document.querySelector(`.nav-btn[data-view="${view}"]`).classList.add("active");
  const [title, subtitle] = VIEW_META[view];
  document.getElementById("view-title").textContent = title;
  document.getElementById("view-subtitle").textContent = subtitle;
  closeMobileMenu();
  refreshView(view);
}

async function refreshView(view = state.currentView) {
  try {
    if (view === "pos") {
      await Promise.all([loadProducts(), loadCustomers(), loadSalesHistory()]);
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
    `<option value="all">Todos los años</option>` +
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

function renderPeriodMode() {
  const sales = filterByPeriod(dashState.sales);
  const cashMovs = filterByPeriod(dashState.cash.movements || []);
  const ventasTotal = sales.reduce((a, s) => a + Number(s.total || 0), 0);
  const ingresosTotal = cashMovs.filter((m) => m.movement_type === "INGRESO").reduce((a, m) => a + Number(m.amount || 0), 0);
  const gastosTotal = cashMovs.filter((m) => m.movement_type === "EGRESO").reduce((a, m) => a + Number(m.amount || 0), 0);
  const balance = ingresosTotal - gastosTotal;

  document.getElementById("kpi-sales-total").textContent = fmtCOP(ventasTotal);
  document.getElementById("kpi-sales-sub").textContent = `${sales.length} ventas en el período`;
  document.getElementById("kpi-income-total").textContent = fmtCOP(ingresosTotal);
  document.getElementById("kpi-income-sub").textContent = `${cashMovs.filter((m) => m.movement_type === "INGRESO").length} entradas de caja`;
  document.getElementById("kpi-expense-total").textContent = fmtCOP(gastosTotal);
  document.getElementById("kpi-expense-sub").textContent = `${cashMovs.filter((m) => m.movement_type === "EGRESO").length} egresos registrados`;
  document.getElementById("kpi-net-balance").textContent = fmtCOP(balance);
  document.getElementById("kpi-net-sub").textContent = "Ingresos menos gastos";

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
  const seriesLabels = { all: "Ventas, ingresos y gastos", ventas: "Ventas", ingresos: "Ingresos", gastos: "Gastos" };
  document.getElementById("dash-chart-title").textContent = `Comportamiento: ${seriesLabels[dashState.series]}`;
  document.getElementById("dash-chart-subtitle").textContent = byDay
    ? "Desglose por fecha dentro del período seleccionado"
    : "Evolución mensual según año y rango seleccionados";

  const activeSeriesDefs = [
    { key: "ventas", label: "Ventas", color: "#15803d" },
    { key: "ingresos", label: "Ingresos", color: "#22c55e" },
    { key: "gastos", label: "Gastos", color: "#dc2626" },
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
  document.getElementById("kpi-sales-sub").textContent = `${dSales >= 0 ? "+" : ""}${dSales}% vs ${labelA}`;
  document.getElementById("kpi-income-total").textContent = fmtCOP(b.ingresos);
  document.getElementById("kpi-income-sub").textContent = `${dInc >= 0 ? "+" : ""}${dInc}% vs ${labelA}`;
  document.getElementById("kpi-expense-total").textContent = fmtCOP(b.gastos);
  document.getElementById("kpi-expense-sub").textContent = `${dExp >= 0 ? "+" : ""}${dExp}% vs ${labelA}`;
  document.getElementById("kpi-net-balance").textContent = fmtCOP(b.balance);
  document.getElementById("kpi-net-sub").textContent = `${dBal >= 0 ? "+" : ""}${dBal}% vs ${labelA}`;

  document.getElementById("dash-chart-title").textContent = `Comparativo: ${labelA} vs ${labelB}`;
  document.getElementById("dash-chart-subtitle").textContent = "Contraste directo por apartado entre los dos meses elegidos";

  const metrics = [
    { key: "ventas", label: "Ventas", valA: a.ventas, valB: b.ventas },
    { key: "ingresos", label: "Ingresos", valA: a.ingresos, valB: b.ingresos },
    { key: "gastos", label: "Gastos", valA: a.gastos, valB: b.gastos },
  ].filter((m) => dashState.series === "all" || dashState.series === m.key);

  renderChartLegend([
    { label: labelA, color: "#94a3b8" },
    { label: labelB, color: "#15803d" },
  ]);

  renderBarChart(
    metrics.map((m) => ({
      label: m.label,
      values: [
        { label: labelA, color: "#94a3b8", value: m.valA },
        { label: labelB, color: "#15803d", value: m.valB },
      ],
    }))
  );

  document.getElementById("cmp-col-a").textContent = labelA;
  document.getElementById("cmp-col-b").textContent = labelB;
  const rows = [
    ...metrics,
    ...(dashState.series === "all" ? [{ key: "balance", label: "Balance neto", valA: a.balance, valB: b.balance }] : []),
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
    box.innerHTML = `<div class="chart-empty">No hay movimientos registrados para este período.</div>`;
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
    all: "Detalle general del período",
    ventas: "Detalle de ventas del período",
    ingresos: "Detalle de ingresos del período",
    gastos: "Detalle de gastos del período",
  };
  document.getElementById("dash-detail-title").textContent = titleMap[dashState.series];
  document.getElementById("dash-detail-count").textContent = `${rows.length} registros`;

  document.getElementById("dash-detail-body").innerHTML = rows.length
    ? rows.slice(0, 30).map((r) => `<tr>
        <td>${String(r.date).slice(0, 16)}</td>
        <td><span class="badge ${r.badge}">${r.kind}</span></td>
        <td>${r.meta}</td>
        <td>${r.desc}</td>
        <td><strong>${fmtCOP(r.amount)}</strong></td>
      </tr>`).join("")
    : `<tr><td colspan="5" class="muted">Sin registros para este filtro y período.</td></tr>`;
}

function renderPaymentAndTop(sales) {
  // Métodos de pago
  const byPay = {};
  let totalSales = 0;
  sales.forEach((s) => {
    const pm = s.payment_method || "OTRO";
    const val = Number(s.total || 0);
    byPay[pm] = (byPay[pm] || 0) + val;
    totalSales += val;
  });
  const payEntries = Object.entries(byPay).sort((a, b) => b[1] - a[1]);
  document.getElementById("dash-payment-breakdown").innerHTML = payEntries.length
    ? payEntries.map(([pm, val]) => {
        const pct = totalSales > 0 ? Math.round((val / totalSales) * 100) : 0;
        return `<div class="bar-item">
          <div class="bar-item-head"><span>${pm}</span><strong>${fmtCOP(val)} (${pct}%)</strong></div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
        </div>`;
      }).join("")
    : `<p class="muted">Sin ventas en este período.</p>`;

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
    : `<p class="muted">Sin productos vendidos en este período.</p>`;
}

function renderRightPanel() {
  // Stock bajo
  const low = dashState.products.filter((p) => Number(p.stock) <= Number(p.min_stock));
  document.getElementById("dash-low-stock").innerHTML = low.length
    ? low.map((p) => `<div class="compact-row">
        <div class="compact-row-main">
          <strong>${p.name}</strong>
          <span class="compact-row-sub">${p.sku} · Mínimo: ${p.min_stock}</span>
        </div>
        <span class="badge badge-low">${p.stock} ${p.unit}</span>
      </div>`).join("")
    : `<p class="muted">Todo el inventario está por encima del mínimo.</p>`;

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
    : `<p class="muted">Sin movimientos de caja.</p>`;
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

// ---------- GESTIÓN DE PRECIOS ----------
function populatePricingCategories() {
  const cats = [...new Set(state.products.map((p) => p.category).filter(Boolean))].sort();
  const filterSel = document.getElementById("pricing-category");
  const bulkSel = document.getElementById("bulk-category");
  const prevFilter = filterSel.value;
  const prevBulk = bulkSel.value;

  filterSel.innerHTML = `<option value="">Todas las categorías</option>` + cats.map((c) => `<option value="${c}">${c}</option>`).join("");
  bulkSel.innerHTML = `<option value="">Todos los productos</option>` + cats.map((c) => `<option value="${c}">${c}</option>`).join("");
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
  document.getElementById("pricing-low-margin-count").textContent = `${lowMarginCount} productos con margen menor al 25%`;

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
          <td><strong>${p.name}</strong><div class="muted">${p.category || "-"} · ${p.unit}</div></td>
          <td><input type="number" min="0" step="100" class="input price-input" id="cost-${p.id}" value="${cost}" oninput="previewRowMargin(${p.id})" /></td>
          <td><input type="number" min="0" step="100" class="input price-input" id="sale-${p.id}" value="${sale}" oninput="previewRowMargin(${p.id})" /></td>
          <td id="profit-${p.id}"><strong>${fmtCOP(profit)}</strong></td>
          <td id="margin-${p.id}"><span class="badge ${cls}">${margin}%</span></td>
          <td><button type="button" class="btn btn-outline btn-sm" onclick="saveProductPrice(${p.id})">Guardar</button></td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="7" class="muted">No hay productos que coincidan con el filtro.</td></tr>`;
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
    showToast("Precios actualizados correctamente");
    await refreshView("pricing");
  } catch (err) {
    showToast(err.message, "error");
  }
};

// ---------- POS ----------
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
    : `<p class="muted">Selecciona productos para agregarlos a la venta.</p>`;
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
    : `<tr><td colspan="5" class="muted">Sin clientes registrados.</td></tr>`;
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
    : `<tr><td colspan="5" class="muted">Sin proveedores registrados.</td></tr>`;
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
document.getElementById("btn-refresh").addEventListener("click", () => refreshView());
document.getElementById("pos-search").addEventListener("input", renderPosProducts);
document.getElementById("pos-discount").addEventListener("input", renderCart);
document.getElementById("inv-search").addEventListener("input", renderInventory);
document.getElementById("customers-search").addEventListener("input", renderCustomers);
document.getElementById("suppliers-search").addEventListener("input", renderSuppliers);
document.getElementById("pricing-search").addEventListener("input", renderPricing);
document.getElementById("pricing-category").addEventListener("change", renderPricing);
document.getElementById("btn-clear-cart").addEventListener("click", () => { state.cart = []; renderCart(); });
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
    showToast(`Precios actualizados (${res.updated || 0} productos)`);
    await refreshView("pricing");
  } catch (err) {
    showToast(err.message, "error");
  }
});

// Modal configuración Google Sheets
const modal = document.getElementById("config-modal");
document.getElementById("btn-open-config")?.addEventListener("click", () => {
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
  showToast("Modo demo local activado");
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
    showToast("Conectado a Google Sheets correctamente");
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

document.getElementById("btn-logout")?.addEventListener("click", () => {
  closeMobileMenu();
  sessionStorage.removeItem(AUTH_KEY);
  localStorage.removeItem(AUTH_KEY);
  document.getElementById("login-error")?.classList.add("hidden");
  showLoginScreen();
});

// Inicio: exige inicio de sesión antes de entrar al ERP
if (isAuthenticated()) {
  enterERP();
} else {
  showLoginScreen();
}
