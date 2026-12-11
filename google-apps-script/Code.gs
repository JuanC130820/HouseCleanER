/**
 * ============================================================================
 * HouseClean ERP — Backend en Google Apps Script (Base de datos: Google Sheets)
 * ============================================================================
 * INSTRUCCIONES RÁPIDAS:
 * 1. Crea una hoja nueva en Google Sheets (ej. "HouseClean ERP - Base de Datos").
 * 2. Ve a: Extensiones -> Apps Script.
 * 3. Borra el código que aparece y pega TODO este archivo.
 * 4. Cambia DEFAULT_PIN abajo por tu clave personal (ej. "4829").
 * 5. Selecciona la función "setupDatabase" arriba y haz clic en "Ejecutar" (una sola vez).
 *    Esto crea automáticamente las 7 pestañas y carga productos de ejemplo.
 * 6. Haz clic en: Implementar -> Nueva implementación -> Aplicación web
 *    - Ejecutar como: Yo
 *    - Quién tiene acceso: Cualquier persona
 * 7. Copia la URL de la aplicación web y pégala en el ERP (botón "Conectar Google Sheets").
 */

const DEFAULT_PIN = "150324"; // <-- Cambia este PIN antes de implementar

const SHEETS = {
  PRODUCTS: "Productos",
  MOVEMENTS: "Kardex",
  SALES: "Ventas",
  SALE_ITEMS: "DetalleVentas",
  CASH: "Caja",
  CUSTOMERS: "Clientes",
  SUPPLIERS: "Proveedores",
};

const HEADERS = {
  Productos: ["id", "sku", "name", "category", "unit", "cost_price", "sale_price", "stock", "min_stock", "active", "updated_at"],
  Kardex: ["id", "product_id", "sku", "product_name", "movement_type", "quantity", "stock_before", "stock_after", "unit_cost", "reference", "note", "created_at"],
  Ventas: ["id", "receipt_number", "customer_id", "customer_name", "payment_method", "subtotal", "discount", "total", "status", "notes", "created_at"],
  DetalleVentas: ["id", "sale_id", "receipt_number", "product_id", "sku", "product_name", "quantity", "unit_price", "unit_cost", "line_total"],
  Caja: ["id", "movement_type", "category", "amount", "payment_method", "reference", "description", "created_at"],
  Clientes: ["id", "name", "document", "phone", "address", "notes", "created_at"],
  Proveedores: ["id", "name", "contact", "phone", "email", "notes", "created_at"],
};

// ============================================================================
// 1. INICIALIZACIÓN AUTOMÁTICA DE LA HOJA DE CÁLCULO
// ============================================================================
function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const now = nowStr();

  Object.keys(HEADERS).forEach((sheetName) => {
    let sh = ss.getSheetByName(sheetName);
    if (!sh) {
      sh = ss.insertSheet(sheetName);
    }
    if (sh.getLastRow() === 0) {
      sh.appendRow(HEADERS[sheetName]);
      const headerRange = sh.getRange(1, 1, 1, HEADERS[sheetName].length);
      headerRange.setFontWeight("bold").setBackground("#0f172a").setFontColor("#ffffff");
      sh.setFrozenRows(1);
    }
  });

  // Cargar datos iniciales si la pestaña Productos está vacía
  const prodSheet = ss.getSheetByName(SHEETS.PRODUCTS);
  if (prodSheet.getLastRow() <= 1) {
    const sampleProducts = [
      [1, "DET-001", "Detergente Líquido Ropa x 1L", "Detergentes y Jabones", "Litro", 5500, 9500, 24, 6, 1, now],
      [2, "DET-002", "Detergente Líquido Ropa x Galón", "Detergentes y Jabones", "Galón", 17500, 28000, 12, 4, 1, now],
      [3, "DET-003", "Jabón Lavaloza Limón x 1L", "Detergentes y Jabones", "Litro", 4800, 8500, 18, 5, 1, now],
      [4, "DES-001", "Cloro / Hipoclorito al 5% x 1L", "Desinfectantes y Cloro", "Litro", 2200, 4500, 30, 8, 1, now],
      [5, "DES-002", "Desengrasante Industrial x 1L", "Desinfectantes y Cloro", "Litro", 6200, 11000, 14, 5, 1, now],
      [6, "DES-003", "Amonio Cuaternario x 1L", "Desinfectantes y Cloro", "Litro", 5800, 10500, 4, 5, 1, now],
      [7, "ARO-001", "Limpiapisos Lavanda x 1L", "Aromatizantes", "Litro", 3200, 6500, 20, 6, 1, now],
      [8, "ARO-002", "Ambientador Spray Citronela x 500ml", "Aromatizantes", "Unidad", 4500, 9000, 10, 4, 1, now],
      [9, "IMP-001", "Trapero Microfibra con Palo", "Implementos de Aseo", "Unidad", 9500, 16500, 8, 3, 1, now],
      [10, "IMP-002", "Escoba Cerda Suave", "Implementos de Aseo", "Unidad", 7500, 13500, 9, 3, 1, now],
      [11, "IMP-003", "Paño Microfibra x 3 Unidades", "Implementos de Aseo", "Paquete", 5000, 9500, 15, 5, 1, now],
      [12, "IMP-004", "Bolsas de Basura Industriales x 10", "Implementos de Aseo", "Paquete", 4200, 7500, 3, 6, 1, now],
      [13, "KIT-001", "Kit Aseo Básico Hogar (4 productos)", "Kits de Aseo", "Kit", 18000, 32000, 6, 2, 1, now],
    ];
    prodSheet.getRange(2, 1, sampleProducts.length, sampleProducts[0].length).setValues(sampleProducts);

    // Registrar inventario inicial en Kardex
    const movSheet = ss.getSheetByName(SHEETS.MOVEMENTS);
    const initialMovs = sampleProducts.map((p, i) => [
      i + 1, p[0], p[1], p[2], "ENTRADA", p[7], 0, p[7], p[5], "INV-INICIAL", "Carga inicial de inventario", now,
    ]);
    movSheet.getRange(2, 1, initialMovs.length, initialMovs[0].length).setValues(initialMovs);
  }

  const custSheet = ss.getSheetByName(SHEETS.CUSTOMERS);
  if (custSheet.getLastRow() <= 1) {
    custSheet.getRange(2, 1, 3, 7).setValues([
      [1, "Cliente Mostrador", "000000000", "", "Local", "Ventas rápidas de mostrador", now],
      [2, "Edificio Los Pinos PH", "900456123-1", "3012223344", "Calle 45 # 12-30", "Compra mensual", now],
      [3, "Restaurante El Buen Sabor", "901234567-8", "3128889900", "Carrera 15 # 28-10", "Compra semanal", now],
    ]);
  }

  const supSheet = ss.getSheetByName(SHEETS.SUPPLIERS);
  if (supSheet.getLastRow() <= 1) {
    supSheet.getRange(2, 1, 2, 7).setValues([
      [1, "Químicos del Valle S.A.S.", "Carlos Mendoza", "3104558899", "ventas@quimicosvalle.co", "Entregas martes y viernes", now],
      [2, "Distribuidora Aseo Hogar", "Laura Gómez", "3157782211", "pedidos@aseohogar.co", "Implementos y bolsas", now],
    ]);
  }

  const cashSheet = ss.getSheetByName(SHEETS.CASH);
  if (cashSheet.getLastRow() <= 1) {
    cashSheet.appendRow([1, "INGRESO", "APERTURA_CAJA", 200000, "EFECTIVO", "CAJA-001", "Base inicial de caja del local", now]);
  }

  // Eliminar "Hoja 1" / "Sheet1" vacía si existe
  ["Hoja 1", "Sheet1"].forEach((defaultName) => {
    const def = ss.getSheetByName(defaultName);
    if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) {
      ss.deleteSheet(def);
    }
  });
}

// ============================================================================
// 2. ENDPOINTS HTTP (doGet / doPost)
// ============================================================================
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    verifyPin(params.pin);
    const action = params.action || "ping";

    switch (action) {
      case "ping":
        return jsonResponse({ ok: true, app: "HouseClean ERP (Google Sheets)", timestamp: nowStr() });
      case "dashboard":
        return jsonResponse(getDashboard());
      case "products":
        return jsonResponse(getSheetObjects(SHEETS.PRODUCTS).filter((p) => Number(p.active) === 1));
      case "movements":
        return jsonResponse(getSheetObjects(SHEETS.MOVEMENTS).reverse().slice(0, 80));
      case "sales":
        return jsonResponse(getSalesWithItems());
      case "cash":
        return jsonResponse(getCashSummary());
      case "customers":
        return jsonResponse(getSheetObjects(SHEETS.CUSTOMERS));
      case "suppliers":
        return jsonResponse(getSheetObjects(SHEETS.SUPPLIERS));
      default:
        return jsonResponse({ error: "Acción no reconocida: " + action }, 400);
    }
  } catch (err) {
    return jsonResponse({ error: err.message || String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    verifyPin(body.pin);
    const action = body.action;
    const payload = body.payload || {};

    switch (action) {
      case "create_product":
        return jsonResponse(createProduct(payload));
      case "update_product_price":
        return jsonResponse(updateProductPrice(payload));
      case "bulk_update_prices":
        return jsonResponse(bulkUpdatePrices(payload));
      case "create_movement":
        return jsonResponse(createMovement(payload));
      case "create_sale":
        return jsonResponse(createSale(payload));
      case "create_cash":
        return jsonResponse(createCashMovement(payload));
      case "create_customer":
        return jsonResponse(createCustomer(payload));
      case "create_supplier":
        return jsonResponse(createSupplier(payload));
      default:
        return jsonResponse({ error: "Acción POST no reconocida: " + action });
    }
  } catch (err) {
    return jsonResponse({ error: err.message || String(err) });
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// 3. LÓGICA DE NEGOCIO ERP
// ============================================================================
function getDashboard() {
  const products = getSheetObjects(SHEETS.PRODUCTS).filter((p) => Number(p.active) === 1);
  const sales = getSheetObjects(SHEETS.SALES).filter((s) => s.status !== "ANULADA");
  const cash = getCashSummary();

  const todayPrefix = nowStr().slice(0, 10);
  const monthPrefix = nowStr().slice(0, 7);

  let invCost = 0;
  let invSale = 0;
  let totalUnits = 0;
  const lowStock = [];

  products.forEach((p) => {
    const st = Number(p.stock || 0);
    const min = Number(p.min_stock || 0);
    totalUnits += st;
    invCost += st * Number(p.cost_price || 0);
    invSale += st * Number(p.sale_price || 0);
    if (st <= min) lowStock.push(p);
  });

  const salesToday = sales.filter((s) => String(s.created_at).startsWith(todayPrefix));
  const salesMonth = sales.filter((s) => String(s.created_at).startsWith(monthPrefix));

  return {
    inventory: {
      total_products: products.length,
      total_units: totalUnits,
      inventory_cost_value: invCost,
      inventory_sale_value: invSale,
      low_stock_count: lowStock.length,
    },
    sales_today: {
      count: salesToday.length,
      total: salesToday.reduce((a, b) => a + Number(b.total || 0), 0),
    },
    sales_month: {
      count: salesMonth.length,
      total: salesMonth.reduce((a, b) => a + Number(b.total || 0), 0),
    },
    cash: {
      total_in: cash.total_in,
      total_out: cash.total_out,
      balance: cash.balance,
    },
    low_stock_items: lowStock.slice(0, 10),
    recent_sales: sales.slice(-8).reverse(),
  };
}

function createProduct(p) {
  const sh = getSheet(SHEETS.PRODUCTS);
  const existing = getSheetObjects(SHEETS.PRODUCTS);
  const sku = String(p.sku || "").trim().toUpperCase();
  if (!sku || !p.name) throw new Error("SKU y nombre son obligatorios.");
  if (existing.some((x) => String(x.sku).toUpperCase() === sku)) {
    throw new Error("Ya existe un producto con el SKU " + sku);
  }

  const id = nextId(existing);
  const stock = Number(p.stock || 0);
  const cost = Number(p.cost_price || 0);
  const now = nowStr();

  sh.appendRow([
    id, sku, String(p.name).trim(), String(p.category || "General").trim(),
    String(p.unit || "Unidad").trim(), cost, Number(p.sale_price || 0),
    stock, Number(p.min_stock || 5), 1, now,
  ]);

  if (stock > 0) {
    const movSh = getSheet(SHEETS.MOVEMENTS);
    const movId = nextId(getSheetObjects(SHEETS.MOVEMENTS));
    movSh.appendRow([movId, id, sku, String(p.name).trim(), "ENTRADA", stock, 0, stock, cost, "ALTA-PRODUCTO", "Stock inicial", now]);
  }
  return { ok: true, id, sku };
}

function updateProductPrice(p) {
  const prodSh = getSheet(SHEETS.PRODUCTS);
  const products = getSheetObjects(SHEETS.PRODUCTS);
  const idx = products.findIndex((x) => Number(x.id) === Number(p.product_id));
  if (idx === -1) throw new Error("Producto no encontrado.");
  const cost = Number(p.cost_price);
  const sale = Number(p.sale_price);
  if (cost < 0 || sale < 0) throw new Error("Los precios no pueden ser negativos.");
  const rowNumber = idx + 2;
  prodSh.getRange(rowNumber, 6).setValue(cost);
  prodSh.getRange(rowNumber, 7).setValue(sale);
  prodSh.getRange(rowNumber, 11).setValue(nowStr());
  return { ok: true };
}

function bulkUpdatePrices(p) {
  const pct = Number(p.percent);
  if (!pct || isNaN(pct)) throw new Error("Porcentaje inválido.");
  const factor = 1 + pct / 100;
  const prodSh = getSheet(SHEETS.PRODUCTS);
  const products = getSheetObjects(SHEETS.PRODUCTS);
  const now = nowStr();
  let updated = 0;
  products.forEach((prod, idx) => {
    if (!p.category || prod.category === p.category) {
      const nextSale = Math.max(0, Math.round((Number(prod.sale_price || 0) * factor) / 100) * 100);
      prodSh.getRange(idx + 2, 7).setValue(nextSale);
      prodSh.getRange(idx + 2, 11).setValue(now);
      updated++;
    }
  });
  return { ok: true, updated };
}

function createMovement(m) {
  const prodSh = getSheet(SHEETS.PRODUCTS);
  const products = getSheetObjects(SHEETS.PRODUCTS);
  const idx = products.findIndex((x) => Number(x.id) === Number(m.product_id));
  if (idx === -1) throw new Error("Producto no encontrado.");

  const prod = products[idx];
  const rowNumber = idx + 2;
  const stockBefore = Number(prod.stock || 0);
  const qty = Number(m.quantity || 0);
  if (qty <= 0) throw new Error("La cantidad debe ser mayor a 0.");

  const unitCost = m.unit_cost !== null && m.unit_cost !== undefined && m.unit_cost !== ""
    ? Number(m.unit_cost)
    : Number(prod.cost_price || 0);

  let delta = 0;
  let stockAfter = stockBefore;
  if (m.movement_type === "ENTRADA") {
    delta = qty;
    stockAfter = stockBefore + qty;
  } else if (m.movement_type === "SALIDA") {
    if (stockBefore < qty) throw new Error("Stock insuficiente. Disponible: " + stockBefore);
    delta = -qty;
    stockAfter = stockBefore - qty;
  } else {
    stockAfter = qty;
    delta = stockAfter - stockBefore;
  }

  const now = nowStr();
  // Columna 6 = cost_price, Columna 8 = stock, Columna 11 = updated_at
  if (m.movement_type === "ENTRADA") {
    prodSh.getRange(rowNumber, 6).setValue(unitCost);
  }
  prodSh.getRange(rowNumber, 8).setValue(stockAfter);
  prodSh.getRange(rowNumber, 11).setValue(now);

  const movSh = getSheet(SHEETS.MOVEMENTS);
  const movId = nextId(getSheetObjects(SHEETS.MOVEMENTS));
  movSh.appendRow([
    movId, prod.id, prod.sku, prod.name, m.movement_type, delta,
    stockBefore, stockAfter, unitCost, m.reference || "", m.note || "", now,
  ]);

  if (m.movement_type === "ENTRADA" && m.register_cash_expense && unitCost > 0) {
    const cashSh = getSheet(SHEETS.CASH);
    const cashId = nextId(getSheetObjects(SHEETS.CASH));
    cashSh.appendRow([
      cashId, "EGRESO", "COMPRA_INVENTARIO", unitCost * qty,
      m.payment_method || "EFECTIVO", m.reference || ("MOV-" + movId),
      "Compra de " + qty + " " + prod.unit + " de " + prod.name, now,
    ]);
  }

  return { ok: true, id: movId, stock_before: stockBefore, stock_after: stockAfter };
}

function createSale(s) {
  if (!s.items || !s.items.length) throw new Error("Agrega al menos un producto.");
  const prodSh = getSheet(SHEETS.PRODUCTS);
  const products = getSheetObjects(SHEETS.PRODUCTS);
  const customers = getSheetObjects(SHEETS.CUSTOMERS);

  const cust = customers.find((c) => Number(c.id) === Number(s.customer_id));
  const customerName = cust ? cust.name : "Cliente Mostrador";

  let subtotal = 0;
  const prepared = s.items.map((item) => {
    const idx = products.findIndex((p) => Number(p.id) === Number(item.product_id));
    if (idx === -1) throw new Error("Producto ID " + item.product_id + " no encontrado.");
    const prod = products[idx];
    const qty = Number(item.quantity || 0);
    if (qty <= 0) throw new Error("Cantidad inválida.");
    if (Number(prod.stock) < qty) {
      throw new Error("Stock insuficiente para " + prod.name + " (disponible: " + prod.stock + ")");
    }
    const price = item.unit_price !== undefined ? Number(item.unit_price) : Number(prod.sale_price);
    const lineTotal = Math.round(price * qty);
    subtotal += lineTotal;
    return { idx, prod, qty, price, cost: Number(prod.cost_price || 0), lineTotal };
  });

  const discount = Number(s.discount || 0);
  const total = Math.max(0, subtotal - discount);
  const salesSh = getSheet(SHEETS.SALES);
  const saleId = nextId(getSheetObjects(SHEETS.SALES));
  const receipt = "V-" + String(saleId).padStart(5, "0");
  const status = s.payment_method === "CREDITO" ? "PENDIENTE" : "PAGADA";
  const now = nowStr();

  salesSh.appendRow([
    saleId, receipt, s.customer_id || "", customerName,
    s.payment_method || "EFECTIVO", subtotal, discount, total, status, s.notes || "", now,
  ]);

  const itemsSh = getSheet(SHEETS.SALE_ITEMS);
  let itemId = nextId(getSheetObjects(SHEETS.SALE_ITEMS));
  const movSh = getSheet(SHEETS.MOVEMENTS);
  let movId = nextId(getSheetObjects(SHEETS.MOVEMENTS));

  prepared.forEach((entry) => {
    const rowNumber = entry.idx + 2;
    const stockBefore = Number(entry.prod.stock);
    const stockAfter = stockBefore - entry.qty;

    itemsSh.appendRow([
      itemId++, saleId, receipt, entry.prod.id, entry.prod.sku,
      entry.prod.name, entry.qty, entry.price, entry.cost, entry.lineTotal,
    ]);
    prodSh.getRange(rowNumber, 8).setValue(stockAfter);
    prodSh.getRange(rowNumber, 11).setValue(now);

    movSh.appendRow([
      movId++, entry.prod.id, entry.prod.sku, entry.prod.name, "VENTA", -entry.qty,
      stockBefore, stockAfter, entry.cost, receipt, "Venta " + receipt, now,
    ]);
  });

  if (status === "PAGADA" && total > 0) {
    const cashSh = getSheet(SHEETS.CASH);
    const cashId = nextId(getSheetObjects(SHEETS.CASH));
    cashSh.appendRow([
      cashId, "INGRESO", "VENTA", total, s.payment_method || "EFECTIVO",
      receipt, "Venta " + receipt + " (" + customerName + ")", now,
    ]);
  }

  return { ok: true, id: saleId, receipt_number: receipt, total, status };
}

function getSalesWithItems() {
  const sales = getSheetObjects(SHEETS.SALES).reverse().slice(0, 50);
  const allItems = getSheetObjects(SHEETS.SALE_ITEMS);
  return sales.map((s) => ({
    ...s,
    items: allItems.filter((i) => Number(i.sale_id) === Number(s.id)),
  }));
}

function getCashSummary() {
  const movs = getSheetObjects(SHEETS.CASH);
  let totalIn = 0;
  let totalOut = 0;
  movs.forEach((m) => {
    const amt = Number(m.amount || 0);
    if (m.movement_type === "INGRESO") totalIn += amt;
    else totalOut += amt;
  });
  return {
    total_in: totalIn,
    total_out: totalOut,
    balance: totalIn - totalOut,
    movements: movs.reverse().slice(0, 100),
  };
}

function createCashMovement(c) {
  const amt = Number(c.amount || 0);
  if (amt <= 0) throw new Error("El monto debe ser mayor a 0.");
  const sh = getSheet(SHEETS.CASH);
  const id = nextId(getSheetObjects(SHEETS.CASH));
  sh.appendRow([
    id, c.movement_type || "EGRESO", String(c.category || "OTRO").toUpperCase(),
    amt, String(c.payment_method || "EFECTIVO").toUpperCase(),
    c.reference || "", c.description || "", nowStr(),
  ]);
  return { ok: true, id };
}

function createCustomer(c) {
  if (!c.name) throw new Error("El nombre es obligatorio.");
  const sh = getSheet(SHEETS.CUSTOMERS);
  const id = nextId(getSheetObjects(SHEETS.CUSTOMERS));
  sh.appendRow([id, c.name, c.document || "", c.phone || "", c.address || "", c.notes || "", nowStr()]);
  return { ok: true, id };
}

function createSupplier(s) {
  if (!s.name) throw new Error("El nombre es obligatorio.");
  const sh = getSheet(SHEETS.SUPPLIERS);
  const id = nextId(getSheetObjects(SHEETS.SUPPLIERS));
  sh.appendRow([id, s.name, s.contact || "", s.phone || "", s.email || "", s.notes || "", nowStr()]);
  return { ok: true, id };
}

// ============================================================================
// 4. UTILIDADES
// ============================================================================
function verifyPin(pin) {
  const expected = PropertiesService.getScriptProperties().getProperty("ACCESS_PIN") || DEFAULT_PIN;
  if (expected && String(pin || "") !== String(expected)) {
    throw new Error("PIN de acceso incorrecto.");
  }
}

function getSheet(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw new Error("No existe la pestaña '" + name + "'. Ejecuta setupDatabase() primero.");
  return sh;
}

function getSheetObjects(name) {
  const sh = getSheet(name);
  const values = sh.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = values[0];
  return values.slice(1).filter((r) => r.some((cell) => cell !== "")).map((row) => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = row[i];
    });
    return obj;
  });
}

function nextId(rows) {
  if (!rows.length) return 1;
  return Math.max(...rows.map((r) => Number(r.id || 0))) + 1;
}

function nowStr() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "America/Bogota", "yyyy-MM-dd HH:mm:ss");
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
