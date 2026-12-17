import { supabase } from './coneccion.js';

const userNameEl = document.getElementById('user-name');
const btnLogout = document.getElementById('btn-logout');
const inventarioGrid = document.getElementById('inventario-grid');
const inventarioEstado = document.getElementById('inventario-estado');
const btnRecargarInventario = document.getElementById('btn-recargar-inventario');

const PRODUCTOS_BASE = ['PECHUGA', 'PERNIL', 'ALA ESP', 'ALA HUESO', 'HUESO'];

function emojiProducto(nombre) {
  const key = String(nombre || '').trim().toUpperCase();
  const map = {
    'PECHUGA': '🍗',
    'PERNIL': '🍖',
    'ALA ESP': '🪽',
    'ALA HUESO': '🪽',
    'HUESO': '🦴',
  };
  return map[key] || '📦';
}

function etiquetaProducto(nombre) {
  const n = String(nombre || '').trim();
  return `${emojiProducto(n)} ${n}`.trim();
}

async function protegerPagina() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    window.location.replace('index.html');
    return null;
  }
  return session;
}

function mostrarEstado(texto, tipo = 'info') {
  if (!inventarioEstado) return;
  inventarioEstado.textContent = texto;
  inventarioEstado.className = `mensaje mensaje-${tipo} visible`;
}

function limpiarEstado() {
  if (!inventarioEstado) return;
  inventarioEstado.textContent = '';
  inventarioEstado.className = 'mensaje';
}

function aNumero(valor) {
  if (valor === null || valor === undefined || valor === '') return 0;
  const n = Number(String(valor).replace(',', '.').trim());
  return Number.isFinite(n) ? n : 0;
}

function formatearCantidad(valor) {
  const n = aNumero(valor);
  return n.toLocaleString('es-CO', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 0,
    maximumFractionDigits: 2,
  });
}

function normalizarProductos(valor) {
  if (Array.isArray(valor)) return valor.map((p) => String(p).trim()).filter(Boolean);
  if (valor && typeof valor === 'object') return Object.values(valor).map((p) => String(p).trim()).filter(Boolean);
  if (typeof valor === 'string') {
    try {
      const parsed = JSON.parse(valor);
      return normalizarProductos(parsed);
    } catch {
      return [];
    }
  }
  return [];
}

function obtenerValorPorProducto(mapa, producto, indice, productosFila) {
  if (Array.isArray(mapa)) {
    if (indice >= 0 && indice < mapa.length) return mapa[indice];
    return 0;
  }
  if (mapa && typeof mapa === 'object') {
    if (Object.prototype.hasOwnProperty.call(mapa, producto)) return mapa[producto];
    if (Object.prototype.hasOwnProperty.call(mapa, String(indice))) return mapa[String(indice)];
    const key = Object.keys(mapa).find((k) => String(k).trim().toUpperCase() === producto.toUpperCase());
    if (key) return mapa[key];
    return 0;
  }
  if (typeof mapa === 'string') {
    try {
      return obtenerValorPorProducto(JSON.parse(mapa), producto, indice, productosFila);
    } catch {
      return 0;
    }
  }
  return 0;
}

function crearTotalesBase() {
  const totales = new Map();
  for (const p of PRODUCTOS_BASE) {
    totales.set(p, { producto: p, peso: 0, bultos: 0 });
  }
  return totales;
}

function acumularInventario(registros) {
  const totales = crearTotalesBase();

  for (const row of registros) {
    const productosFila = normalizarProductos(row.producto);
    const productos = productosFila.length ? productosFila : PRODUCTOS_BASE;

    productos.forEach((producto, indice) => {
      const nombre = String(producto).trim();
      if (!nombre) return;
      const clave = PRODUCTOS_BASE.find((p) => p.toUpperCase() === nombre.toUpperCase()) || nombre;
      if (!totales.has(clave)) {
        totales.set(clave, { producto: clave, peso: 0, bultos: 0 });
      }
      const item = totales.get(clave);
      item.peso += aNumero(obtenerValorPorProducto(row.peso, nombre, indice, productos));
      item.bultos += aNumero(obtenerValorPorProducto(row.bultos, nombre, indice, productos));
    });
  }

  const ordenados = [];
  for (const p of PRODUCTOS_BASE) {
    const item = totales.get(p);
    if (item) ordenados.push(item);
  }
  for (const [k, v] of totales.entries()) {
    if (!PRODUCTOS_BASE.includes(k)) ordenados.push(v);
  }
  return ordenados;
}

function renderInventario(totales) {
  if (!inventarioGrid) return;
  inventarioGrid.innerHTML = '';

  for (const item of totales) {
    const card = document.createElement('article');
    card.className = 'inventory-card';
    card.innerHTML = `
      <div class="inventory-card-head">
        <h3 class="inventory-name">${escapeHtml(etiquetaProducto(item.producto))}</h3>
      </div>
      <div class="inventory-metrics">
        <div class="inventory-metric">
          <span class="inventory-metric-label">⚖️ Peso total</span>
          <span class="inventory-metric-value">${formatearCantidad(item.peso)} kg</span>
        </div>
        <div class="inventory-metric">
          <span class="inventory-metric-label">📦 Bultos total</span>
          <span class="inventory-metric-value">${formatearCantidad(item.bultos)}</span>
        </div>
      </div>
    `;
    inventarioGrid.appendChild(card);
  }
}

function escapeHtml(texto) {
  return String(texto)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function cargarInventario() {
  if (!inventarioGrid) return;
  limpiarEstado();
  inventarioGrid.innerHTML = '<div class="inventory-loading">⏳ Cargando inventario…</div>';

  const { data, error } = await supabase
    .from('inventario')
    .select('producto, peso, bultos');

  if (error) {
    console.error('Error cargando inventario:', error);
    inventarioGrid.innerHTML = '';
    mostrarEstado('No se pudo cargar el inventario. Revisa la conexión o los permisos.', 'error');
    return;
  }

  const registros = Array.isArray(data) ? data : [];
  const totales = acumularInventario(registros);
  renderInventario(totales);

  if (registros.length === 0) {
    mostrarEstado('No hay registros de inventario todavía. Se muestran los productos en 0.', 'info');
  }
}

const session = await protegerPagina();

if (session) {
  const meta = session.user.user_metadata || {};
  const nombre = meta.full_name || meta.name || session.user.email || 'Usuario';
  if (userNameEl) userNameEl.textContent = nombre;
}

if (btnLogout) {
  btnLogout.addEventListener('click', async () => {
    btnLogout.disabled = true;
    btnLogout.textContent = '⏳ Saliendo…';
    await supabase.auth.signOut();
    window.location.replace('index.html');
  });
}

if (btnRecargarInventario) {
  btnRecargarInventario.addEventListener('click', async () => {
    btnRecargarInventario.disabled = true;
    try {
      await cargarInventario();
    } finally {
      btnRecargarInventario.disabled = false;
    }
  });
}

await cargarInventario();

