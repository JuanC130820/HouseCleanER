# HouseClean ERP (Google Sheets + GitHub Pages)

ERP ligero y gratuito para un local de productos de aseo, **100% en el navegador** y sin bases de datos SQL: todos tus datos viven en tu propio **Google Sheets** (en tu Google Drive) y la aplicación se publica gratis con **GitHub Pages**.

## Módulos incluidos

- **Resumen (Dashboard):** ventas del día y del mes, saldo de caja, valor del inventario y alertas de stock bajo.
- **Punto de Venta (POS):** carrito rápido con métodos de pago (Efectivo, Nequi, Daviplata, Transferencia, Tarjeta, Crédito) que descuenta inventario, registra en Kardex y suma a Caja automáticamente.
- **Inventario y Kardex:** catálogo con SKU, costo, precio de venta, margen y trazabilidad de cada entrada, salida o ajuste.
- **Caja y Gastos:** ingresos automáticos por ventas + registro manual de gastos (arriendo, servicios, compras, transporte, nómina).
- **Clientes y Proveedores:** directorio comercial del local.
- **Modo Demo Local:** funciona incluso antes de conectar Google Sheets para probar todo en segundos.

---

## Paso 1: Configurar tu base de datos en Google Sheets (3 minutos)

1. Abre [Google Sheets](https://sheets.new) y crea una hoja llamada **`HouseClean ERP - Base de Datos`**.
2. En el menú superior ve a **Extensiones → Apps Script**.
3. Borra el código de ejemplo y pega el contenido completo de [`google-apps-script/Code.gs`](./google-apps-script/Code.gs).
4. Cambia la línea `const DEFAULT_PIN = "1234";` por tu PIN secreto (ej. `"4829"`) y guarda (`Ctrl + S`).
5. En el selector de funciones arriba, elige **`setupDatabase`** y haz clic en **Ejecutar** (te pedirá autorizar permisos a tu propia cuenta de Google una sola vez).
   - Esto crea automáticamente las 7 pestañas (`Productos`, `Kardex`, `Ventas`, `DetalleVentas`, `Caja`, `Clientes`, `Proveedores`) con datos iniciales.
6. Haz clic en **Implementar → Nueva implementación**:
   - Tipo: **Aplicación web**
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier persona**
7. Haz clic en **Implementar** y copia la **URL de la aplicación web** (termina en `/exec`).

---

## Paso 2: Publicar en GitHub Pages (gratis para siempre)

1. Crea el repositorio vacío **`HouseCleanERP`** en tu cuenta de GitHub (`https://github.com/new`).
2. Sube este proyecto (`git push -u origin main`).
3. En GitHub ve a **Settings → Pages → Build and deployment**:
   - Source: **Deploy from a branch**
   - Branch: **`main`** y carpeta **`/ (root)`** → **Save**.
4. En ~1 minuto tu ERP estará en vivo en:
   `https://juanc130820.github.io/HouseCleanERP/`

---

## Paso 3: Conectar tu ERP con Google Sheets

1. Abre tu enlace del ERP en cualquier navegador (PC o celular).
2. Haz clic en **⚙️ Conectar Google Sheets** en la esquina inferior izquierda.
3. Pega tu **URL de Apps Script (`/exec`)** y tu **PIN**, y haz clic en **Probar y Conectar**.

¡Listo! Desde Chrome o Safari en tu celular también puedes darle **"Agregar a pantalla de inicio"** para usarlo como una app.
