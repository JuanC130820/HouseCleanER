/**
 * ============================================================================
 * HouseClean ERP — Conector Directo para 001.Inventario (Google Sheets)
 * ============================================================================
 * Diseñado específicamente para tu hoja actual ("Hoja 1") con 6 columnas:
 *   Agrupador | Codigo | Nombre | Precio | Presentación | Stock
 *
 * NO crea pestañas extra ni modifica tu estructura actual.
 * Cuando se confirma una venta en el Módulo de Ventas del ERP,
 * este script descuenta automáticamente la cantidad vendida de la columna Stock.
 *
 * INSTALACIÓN (1 sola vez):
 * 1. Abre tu archivo "001.Inventario" en Google Sheets.
 * 2. Ve a: Extensiones -> Apps Script.
 * 3. Borra todo lo que aparece y pega TODO este código. Guarda (Ctrl + S).
 * 4. Haz clic en: Implementar -> Nueva implementación -> Aplicación web
 *    - Descripción: HouseClean ERP Inventario
 *    - Ejecutar como: Yo
 *    - Quién tiene acceso: Cualquier persona
 * 5. Autoriza el permiso a tu cuenta de Google y copia la URL que termina en /exec.
 * 6. Pega esa URL en el ERP (ícono de enlace en la barra superior) con PIN 150324.
 */

const DEFAULT_PIN = "150324";
const PREFERRED_SHEET_NAMES = ["Hoja 1", "Inventario", "Productos"];

// ============================================================================
// ENDPOINTS HTTP (GET y POST)
// ============================================================================
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    verifyPin(params.pin);
    const action = params.action || "ping";

    if (action === "ping") {
      const sheet = getInventorySheet();
      const rows = readInventoryRows(sheet);
      return jsonResponse({
        ok: true,
        spreadsheet: SpreadsheetApp.getActiveSpreadsheet().getName(),
        sheet: sheet.getName(),
        products_count: rows.length,
        timestamp: nowStr(),
      });
    }

    if (action === "products") {
      const sheet = getInventorySheet();
      return jsonResponse(readInventoryRows(sheet));
    }

    return jsonResponse({ error: "Acción GET no soportada: " + action });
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
      case "create_sale":
        return jsonResponse(deductStockForSale(payload));
      case "create_product":
        return jsonResponse(addProductRow(payload));
      case "create_movement":
        return jsonResponse(applyInventoryMovement(payload));
      case "update_product_price":
        return jsonResponse(updateProductPriceRow(payload));
      case "bulk_update_prices":
        return jsonResponse(bulkUpdatePriceRows(payload));
      default:
        return jsonResponse({ error: "Acción POST no soportada: " + action });
    }
  } catch (err) {
    return jsonResponse({ error: err.message || String(err) });
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// LECTURA Y MAPEO DE COLUMNAS DE 001.Inventario
// ============================================================================
function getInventorySheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  for (let i = 0; i < PREFERRED_SHEET_NAMES.length; i++) {
    const found = ss.getSheetByName(PREFERRED_SHEET_NAMES[i]);
    if (found) return found;
  }
  return ss.getSheets()[0];
}

function normalizeHeader(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function getColumnMap(sheet) {
  const lastCol = Math.max(sheet.getLastColumn(), 6);
  const headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  const map = {};
  headers.forEach((h, idx) => {
    const key = normalizeHeader(h);
    if (key.includes("agrupador") || key.includes("categoria")) map.category = idx;
    else if (key.includes("codigo") || key.includes("sku")) map.sku = idx;
    else if (key.includes("nombre") || key.includes("producto")) map.name = idx;
    else if (key.includes("precio")) map.price = idx;
    else if (key.includes("presentacion") || key.includes("unidad")) map.unit = idx;
    else if (key.includes("stock") || key.includes("cantidad")) map.stock = idx;
  });

  // Respaldo por posición estándar A..F si algún encabezado cambia
  if (map.category === undefined) map.category = 0;
  if (map.sku === undefined) map.sku = 1;
  if (map.name === undefined) map.name = 2;
  if (map.price === undefined) map.price = 3;
  if (map.unit === undefined) map.unit = 4;
  if (map.stock === undefined) map.stock = 5;
  return map;
}

function parseNumber(val) {
  if (typeof val === "number") return val;
  const cleaned = String(val || "").replace(/[^0-9.-]/g, "");
  const n = Number(cleaned);
  return isNaN(n) ? 0 : n;
}

function readInventoryRows(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const lastCol = Math.max(sheet.getLastColumn(), 6);
  const displayRows = sheet.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues();
  const rawRows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  const cols = getColumnMap(sheet);

  const products = [];
  for (let i = 0; i < displayRows.length; i++) {
    const dRow = displayRows[i];
    const rRow = rawRows[i];
    const sku = String(dRow[cols.sku] || "").trim();
    const name = String(dRow[cols.name] || "").trim();
    if (!sku && !name) continue;

    products.push({
      id: i + 2, // Número de fila real en Google Sheets (fila 2 en adelante)
      row: i + 2,
      sku: sku,
      name: name,
      category: String(dRow[cols.category] || "").trim() || "General",
      unit: String(dRow[cols.unit] || "").trim() || "Unidad",
      sale_price: parseNumber(rRow[cols.price]),
      cost_price: 0, // El costo se manejará luego en una hoja aparte
      stock: parseNumber(rRow[cols.stock]),
      min_stock: 10,
      active: 1,
    });
  }
  return products;
}

function findProduct(products, productId, sku) {
  let found = null;
  if (sku) {
    const targetSku = String(sku).trim().toUpperCase();
    found = products.find((p) => String(p.sku).trim().toUpperCase() === targetSku);
  }
  if (!found && productId !== undefined && productId !== null) {
    found = products.find((p) => Number(p.id) === Number(productId));
  }
  return found;
}

// ============================================================================
// OPERACIONES DE ESCRITURA SOBRE 001.Inventario (Hoja 1)
// ============================================================================

/**
 * Descuenta el stock de los productos vendidos directamente en la columna Stock.
 */
function deductStockForSale(payload) {
  if (!payload.items || !payload.items.length) {
    throw new Error("Agrega al menos un producto a la venta.");
  }

  const sheet = getInventorySheet();
  const cols = getColumnMap(sheet);
  const products = readInventoryRows(sheet);

  // 1. Validar stock disponible de TODOS los productos antes de descontar
  const updates = payload.items.map((item) => {
    const prod = findProduct(products, item.product_id, item.sku);
    if (!prod) {
      throw new Error("Producto no encontrado en 001.Inventario (ID/SKU: " + (item.sku || item.product_id) + ")");
    }
    const qty = Number(item.quantity || 0);
    if (qty <= 0) throw new Error("Cantidad inválida para " + prod.name);
    if (prod.stock < qty) {
      throw new Error("Stock insuficiente para " + prod.name + " (" + prod.unit + "). Disponible: " + prod.stock);
    }
    const unitPrice = item.unit_price !== undefined ? Number(item.unit_price) : prod.sale_price;
    return {
      prod,
      qty,
      unitPrice,
      stockBefore: prod.stock,
      stockAfter: prod.stock - qty,
      lineTotal: Math.round(unitPrice * qty),
    };
  });

  // 2. Aplicar descuentos en la columna Stock de Google Sheets
  updates.forEach((u) => {
    sheet.getRange(u.prod.row, cols.stock + 1).setValue(u.stockAfter);
  });
  SpreadsheetApp.flush();

  const subtotal = updates.reduce((acc, u) => acc + u.lineTotal, 0);
  const discount = Number(payload.discount || 0);
  const total = Math.max(0, subtotal - discount);

  return {
    ok: true,
    total: total,
    subtotal: subtotal,
    updated_items: updates.map((u) => ({
      sku: u.prod.sku,
      name: u.prod.name,
      unit: u.prod.unit,
      quantity: u.qty,
      stock_before: u.stockBefore,
      stock_after: u.stockAfter,
    })),
    timestamp: nowStr(),
  };
}

/**
 * Agrega un nuevo producto respetando las 6 columnas exactas de Hoja 1.
 */
function addProductRow(p) {
  const sheet = getInventorySheet();
  const cols = getColumnMap(sheet);
  const products = readInventoryRows(sheet);
  const sku = String(p.sku || "").trim();
  const name = String(p.name || "").trim();
  if (!sku || !name) throw new Error("Código y Nombre son obligatorios.");
  if (products.some((x) => x.sku.toUpperCase() === sku.toUpperCase())) {
    throw new Error("Ya existe un producto con el código " + sku);
  }

  const nextRow = sheet.getLastRow() + 1;
  const rowWidth = Math.max(sheet.getLastColumn(), 6);
  const values = new Array(rowWidth).fill("");
  values[cols.category] = String(p.category || "Detergente").trim();
  values[cols.sku] = sku;
  values[cols.name] = name;
  values[cols.price] = Number(p.sale_price || 0);
  values[cols.unit] = String(p.unit || "Unidad").trim();
  values[cols.stock] = Number(p.stock || 0);

  // Guardar Código como texto para conservar ceros a la izquierda (ej. 00011)
  sheet.getRange(nextRow, cols.sku + 1).setNumberFormat("@");
  sheet.getRange(nextRow, 1, 1, rowWidth).setValues([values]);
  SpreadsheetApp.flush();

  return { ok: true, id: nextRow, sku: sku };
}

/**
 * Movimiento manual de inventario (ENTRADA, SALIDA, AJUSTE) sobre la columna Stock.
 */
function applyInventoryMovement(m) {
  const sheet = getInventorySheet();
  const cols = getColumnMap(sheet);
  const products = readInventoryRows(sheet);
  const prod = findProduct(products, m.product_id, m.sku);
  if (!prod) throw new Error("Producto no encontrado en 001.Inventario.");

  const qty = Number(m.quantity || 0);
  if (qty <= 0) throw new Error("La cantidad debe ser mayor a 0.");

  let stockAfter = prod.stock;
  if (m.movement_type === "ENTRADA") {
    stockAfter = prod.stock + qty;
  } else if (m.movement_type === "SALIDA") {
    if (prod.stock < qty) throw new Error("Stock insuficiente. Disponible: " + prod.stock);
    stockAfter = prod.stock - qty;
  } else {
    stockAfter = qty;
  }

  sheet.getRange(prod.row, cols.stock + 1).setValue(stockAfter);
  SpreadsheetApp.flush();

  return {
    ok: true,
    sku: prod.sku,
    stock_before: prod.stock,
    stock_after: stockAfter,
  };
}

/**
 * Actualiza el Precio de venta en la columna Precio de Hoja 1.
 */
function updateProductPriceRow(p) {
  const sheet = getInventorySheet();
  const cols = getColumnMap(sheet);
  const products = readInventoryRows(sheet);
  const prod = findProduct(products, p.product_id, p.sku);
  if (!prod) throw new Error("Producto no encontrado en 001.Inventario.");

  const salePrice = Number(p.sale_price);
  if (isNaN(salePrice) || salePrice < 0) throw new Error("Precio inválido.");

  sheet.getRange(prod.row, cols.price + 1).setValue(salePrice);
  SpreadsheetApp.flush();

  return { ok: true, sku: prod.sku, sale_price: salePrice };
}

/**
 * Ajuste porcentual masivo sobre la columna Precio de Hoja 1.
 */
function bulkUpdatePriceRows(p) {
  const pct = Number(p.percent);
  if (!pct || isNaN(pct)) throw new Error("Porcentaje inválido.");

  const sheet = getInventorySheet();
  const cols = getColumnMap(sheet);
  const products = readInventoryRows(sheet);
  const factor = 1 + pct / 100;
  let updated = 0;

  products.forEach((prod) => {
    if (!p.category || prod.category === p.category) {
      const nextPrice = Math.max(0, Math.round((prod.sale_price * factor) / 100) * 100);
      sheet.getRange(prod.row, cols.price + 1).setValue(nextPrice);
      updated++;
    }
  });
  SpreadsheetApp.flush();

  return { ok: true, updated: updated };
}

// ============================================================================
// UTILIDADES
// ============================================================================
function verifyPin(pin) {
  const expected = PropertiesService.getScriptProperties().getProperty("ACCESS_PIN") || DEFAULT_PIN;
  if (expected && String(pin || "") !== String(expected)) {
    throw new Error("PIN de acceso incorrecto.");
  }
}

function nowStr() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "America/Bogota", "yyyy-MM-dd HH:mm:ss");
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
