import { supabase } from './coneccion.js';
import { jsPDF } from 'https://esm.sh/jspdf@2.5.1';

const btnLogout = document.getElementById('btn-logout');
const listaEl = document.getElementById('historial-lista');
const estadoEl = document.getElementById('historial-estado');
const btnRecargar = document.getElementById('btn-recargar-historial');
const filtroFechaDesde = document.getElementById('filtro-fecha-desde');
const filtroFechaHasta = document.getElementById('filtro-fecha-hasta');
const filtroCliente = document.getElementById('filtro-cliente');
const btnLimpiarFiltros = document.getElementById('btn-limpiar-filtros');

const LOGO_URL = 'imagenes/logo_provincia.png';
let logoDataUrl = null;
let pedidosCache = [];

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
  if (!estadoEl) return;
  estadoEl.textContent = texto;
  estadoEl.className = `mensaje mensaje-${tipo} visible`;
}

function limpiarEstado() {
  if (!estadoEl) return;
  estadoEl.textContent = '';
  estadoEl.className = 'mensaje';
}

function aNumero(valor) {
  if (valor === null || valor === undefined || valor === '') return 0;
  const n = Number(String(valor).replace(',', '.').trim());
  return Number.isFinite(n) ? n : 0;
}

function formatearCantidad(valor) {
  return aNumero(valor).toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function formatearMoneda(valor) {
  return aNumero(valor).toLocaleString('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function escapeHtml(texto) {
  return String(texto ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function normalizarCliente(cliente) {
  if (!cliente) return 'Sin cliente';
  if (typeof cliente === 'string') return cliente;
  if (typeof cliente === 'object') return cliente.nombre || cliente.cliente || cliente.name || 'Sin cliente';
  return String(cliente);
}

function claveCliente(nombre) {
  return String(nombre || '').trim().toLowerCase();
}

function normalizarProductos(valor) {
  if (Array.isArray(valor)) return valor.map((p) => String(p).trim()).filter(Boolean);
  if (valor && typeof valor === 'object') return Object.keys(valor);
  if (typeof valor === 'string') {
    try { return normalizarProductos(JSON.parse(valor)); } catch { return []; }
  }
  return [];
}

function obtenerValorMapa(mapa, producto) {
  if (mapa === null || mapa === undefined) return 0;
  if (typeof mapa === 'number') return mapa;
  if (typeof mapa === 'string') {
    try { return obtenerValorMapa(JSON.parse(mapa), producto); } catch { return aNumero(mapa); }
  }
  if (Array.isArray(mapa)) return 0;
  if (typeof mapa === 'object') {
    if (Object.prototype.hasOwnProperty.call(mapa, producto)) return aNumero(mapa[producto]);
    const key = Object.keys(mapa).find((k) => String(k).trim().toUpperCase() === producto.toUpperCase());
    if (key) return aNumero(mapa[key]);
  }
  return 0;
}

function obtenerTotal(pedido) {
  const totales = pedido.totales_pedido;
  if (totales && typeof totales === 'object') {
    if (totales.total !== undefined) return aNumero(totales.total);
  }
  if (typeof totales === 'number') return aNumero(totales);
  return 0;
}

function obtenerSubtotal(pedido, producto) {
  const totales = pedido.totales_pedido;
  if (totales && typeof totales === 'object') {
    const mapa = totales.subtotal_por_producto || totales.subtotales || {};
    const val = obtenerValorMapa(mapa, producto);
    if (val) return val;
  }
  const peso = obtenerValorMapa(pedido.peso, producto);
  const precio = obtenerValorMapa(pedido.precio_producto, producto);
  return peso * precio;
}

function obtenerItemsPedido(pedido) {
  const productos = normalizarProductos(pedido.producto);
  return productos.map((producto) => {
    const peso = obtenerValorMapa(pedido.peso, producto);
    const bultos = obtenerValorMapa(pedido.bultos, producto);
    const precioKg = obtenerValorMapa(pedido.precio_producto, producto);
    const subtotal = obtenerSubtotal(pedido, producto) || (peso * precioKg);
    return { producto, peso, bultos, precioKg, subtotal };
  });
}

function formatearFecha(valor) {
  if (!valor) return 'Sin fecha';
  const texto = String(valor);
  const soloFecha = texto.slice(0, 10);
  const partes = soloFecha.split('-');
  if (partes.length === 3) {
    const [y, m, d] = partes;
    return `${d}/${m}/${y}`;
  }
  const fecha = new Date(texto);
  if (Number.isNaN(fecha.getTime())) return texto;
  return fecha.toLocaleDateString('es-CO');
}

function formatearFechaLarga(valor) {
  if (!valor) return 'Sin fecha';
  const texto = String(valor);
  const soloFecha = texto.slice(0, 10);
  const fecha = new Date(`${soloFecha}T00:00:00`);
  if (Number.isNaN(fecha.getTime())) return formatearFecha(valor);
  return fecha.toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
}

function estadoNormalizado(estado) {
  return String(estado || 'pendiente').trim().toLowerCase();
}

function esDespachado(estado) {
  const e = estadoNormalizado(estado);
  return e === 'despachado' || e === 'despachada';
}

function estadoClase(estado) {
  const e = estadoNormalizado(estado);
  if (e === 'entregado' || e === 'completado' || e === 'despachado' || e === 'despachada') return 'status-ok';
  if (e === 'cancelado' || e === 'cancelada') return 'status-bad';
  return 'status-pending';
}

function estadoTexto(estado) {
  const e = String(estado || '').trim();
  return e || 'pendiente';
}

function fechaPedidoISO(pedido) {
  const raw = pedido.fecha_pedido || pedido.created_at || '';
  const txt = String(raw);
  if (!txt) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(txt)) return txt.slice(0, 10);
  const d = new Date(txt);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function obtenerPedidosVisibles() {
  return pedidosCache.filter((p) => !esDespachado(p.estado));
}

function poblarFiltroClientes(pedidos) {
  if (!filtroCliente) return;
  const valorActual = filtroCliente.value;
  const clientes = [];
  const vistos = new Set();

  for (const pedido of pedidos) {
    const nombre = normalizarCliente(pedido.cliente);
    const key = claveCliente(nombre);
    if (!key || vistos.has(key)) continue;
    vistos.add(key);
    clientes.push(nombre);
  }

  clientes.sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  filtroCliente.innerHTML = '<option value="">Todos los clientes</option>';
  for (const nombre of clientes) {
    const option = document.createElement('option');
    option.value = nombre;
    option.textContent = nombre;
    filtroCliente.appendChild(option);
  }

  if (valorActual && vistos.has(claveCliente(valorActual))) {
    filtroCliente.value = clientes.find((c) => claveCliente(c) === claveCliente(valorActual)) || '';
  }
}

function aplicarFiltros() {
  const desde = filtroFechaDesde?.value || '';
  const hasta = filtroFechaHasta?.value || '';
  const clienteSeleccionado = filtroCliente?.value?.trim() || '';
  const clienteKey = claveCliente(clienteSeleccionado);

  let filtrados = obtenerPedidosVisibles();

  if (clienteKey) {
    filtrados = filtrados.filter((p) => claveCliente(normalizarCliente(p.cliente)) === clienteKey);
  }
  if (desde) {
    filtrados = filtrados.filter((p) => {
      const fecha = fechaPedidoISO(p);
      return fecha && fecha >= desde;
    });
  }
  if (hasta) {
    filtrados = filtrados.filter((p) => {
      const fecha = fechaPedidoISO(p);
      return fecha && fecha <= hasta;
    });
  }

  renderPedidos(filtrados);
}

function renderPedidos(pedidos) {
  if (!listaEl) return;
  if (!pedidos.length) {
    const hayBase = obtenerPedidosVisibles().length > 0;
    listaEl.innerHTML = `<div class="inventory-loading">${hayBase ? '🔎 No hay pedidos para los filtros seleccionados.' : '📭 No hay pedidos pendientes en el historial.'}</div>`;
    return;
  }

  listaEl.innerHTML = pedidos.map((pedido) => {
    const cliente = normalizarCliente(pedido.cliente);
    const fecha = formatearFecha(pedido.fecha_pedido || pedido.created_at);
    const total = obtenerTotal(pedido);
    const items = obtenerItemsPedido(pedido);
    const resumenItems = items.map((i) => `${etiquetaProducto(i.producto)} (${formatearCantidad(i.peso)} kg)`).join(', ');

    return `
      <article class="history-card">
        <div class="history-card-top">
          <div class="history-card-main">
            <p class="history-date">📅 ${escapeHtml(fecha)}</p>
            <h3 class="history-client">👤 ${escapeHtml(cliente)}</h3>
            <p class="history-meta">🧾 Pedido #${pedido.id} · ${items.length} producto${items.length === 1 ? '' : 's'}${resumenItems ? ` · ${resumenItems}` : ''}</p>
          </div>
          <div class="history-card-side">
            <span class="status-badge ${estadoClase(pedido.estado)}">${escapeHtml(estadoTexto(pedido.estado))}</span>
            <p class="history-total">💰 ${formatearMoneda(total)}</p>
          </div>
        </div>
        <div class="history-card-actions">
          <button type="button" class="btn-secondary btn-small" data-action="pdf" data-id="${pedido.id}">📄 Descargar PDF</button>
        </div>
      </article>
    `;
  }).join('');

  listaEl.querySelectorAll('[data-action="pdf"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const pedido = pedidosCache.find((p) => String(p.id) === String(id));
      if (!pedido) return;
      const original = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Generando...';
      try {
        await generarPdfPedido(pedido);
      } catch (err) {
        console.error('Error generando PDF:', err);
        mostrarEstado('No se pudo generar el PDF del pedido.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = original;
      }
    });
  });
}

async function cargarPedidos() {
  if (!listaEl) return;
  limpiarEstado();
  listaEl.innerHTML = '<div class="inventory-loading">⏳ Cargando pedidos...</div>';

  let data = null;
  let error = null;

  ({ data, error } = await supabase
    .from('pedidos')
    .select('*')
    .order('fecha_pedido', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false, nullsFirst: false })
    .limit(200));

  if (error) {
    ({ data, error } = await supabase
      .from('pedidos')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200));
  }

  if (error) {
    ({ data, error } = await supabase
      .from('pedidos')
      .select('*')
      .limit(200));
  }

  if (error) {
    console.error('Error cargando historial:', error);
    listaEl.innerHTML = '';
    mostrarEstado('No se pudo cargar el historial de pedidos.', 'error');
    return;
  }

  pedidosCache = Array.isArray(data) ? data : [];
  poblarFiltroClientes(obtenerPedidosVisibles());
  aplicarFiltros();
}

async function cargarLogoDataUrl() {
  if (logoDataUrl) return logoDataUrl;
  try {
    const resp = await fetch(LOGO_URL);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    logoDataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return logoDataUrl;
  } catch {
    return null;
  }
}

function nombreArchivoPedido(pedido) {
  const fecha = String(pedido.fecha_pedido || pedido.created_at || '').slice(0, 10) || 'pedido';
  const cliente = normalizarCliente(pedido.cliente)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 30) || 'cliente';
  return `pedido-${fecha}-${cliente}.pdf`;
}

export async function generarPdfPedido(pedido) {
  const doc = new jsPDF({ unit: 'mm', format: [140, 180], orientation: 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const fondo = [255, 243, 215];
  const verdeFondoLogo = [35, 61, 32];
  const gris = [90, 106, 96];
  const linea = [211, 197, 165];
  const texto = [26, 42, 31];

  function pintarFondo() {
    doc.setFillColor(...fondo);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
  }

  pintarFondo();

  const logo = await cargarLogoDataUrl();
  if (logo) {
    try {
      doc.addImage(logo, 'PNG', margin, 6, 24, 24);
    } catch {
      // continuar sin logo
    }
  }

  const textX = logo ? margin + 28 : margin;
  doc.setTextColor(...verdeFondoLogo);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('LA PROVINCIA', textX, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...gris);
  doc.text('Granja - Procesado y marinado de pollos', textX, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...verdeFondoLogo);
  doc.text('COMPROBANTE DE PEDIDO', textX, 26);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...texto);
  doc.text(`Pedido #${pedido.id ?? '-'}   |   Emisión: ${new Date().toLocaleDateString('es-CO')}`, textX, 31);

  doc.setDrawColor(...linea);
  doc.setLineWidth(0.4);
  doc.line(margin, 36, pageWidth - margin, 36);

  const cliente = normalizarCliente(pedido.cliente);
  const fecha = formatearFechaLarga(pedido.fecha_pedido || pedido.created_at);
  const estado = estadoTexto(pedido.estado);
  const total = obtenerTotal(pedido);
  const items = obtenerItemsPedido(pedido);

  let y = 50;
  doc.setTextColor(...verdeFondoLogo);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Resumen del pedido', margin, y);
  y += 6;

  const resumenCols = [
    { label: 'Cliente', x: margin, w: 46 },
    { label: 'Fecha', x: margin + 46, w: 36 },
    { label: 'Estado', x: margin + 82, w: 30 },
  ];

  doc.setFillColor(...verdeFondoLogo);
  doc.rect(margin, y - 4.5, contentWidth, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  resumenCols.forEach((col) => doc.text(col.label, col.x + 2, y));
  y += 7;

  doc.setFillColor(252, 246, 231);
  doc.setDrawColor(...linea);
  doc.rect(margin, y - 4.5, contentWidth, 10, 'FD');
  doc.setTextColor(...texto);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const resumenValores = [cliente, fecha, String(estado).toUpperCase()];
  resumenCols.forEach((col, i) => {
    const valor = doc.splitTextToSize(String(resumenValores[i] ?? '-'), col.w - 4)[0];
    doc.text(String(valor), col.x + 2, y + 1.5);
  });
  y += 16;

  doc.setTextColor(...verdeFondoLogo);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Detalle de productos', margin, y);
  y += 6;

  const cols = [
    { label: 'Producto', x: margin, w: 42, align: 'left' },
    { label: 'Precio/kg', x: margin + 42, w: 24, align: 'right' },
    { label: 'Peso (kg)', x: margin + 66, w: 20, align: 'right' },
    { label: 'Subtotal', x: margin + 86, w: 26, align: 'right' },
  ];

  function dibujarEncabezadoTabla(posY) {
    doc.setFillColor(...verdeFondoLogo);
    doc.rect(margin, posY - 4.5, contentWidth, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    cols.forEach((col) => {
      if (col.align === 'right') {
        doc.text(col.label, col.x + col.w - 2, posY, { align: 'right' });
      } else {
        doc.text(col.label, col.x + 2, posY);
      }
    });
    return posY + 7;
  }

  y = dibujarEncabezadoTabla(y);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...texto);
  doc.setFontSize(9.5);

  const filas = items.length ? items : [{ producto: 'Sin productos', peso: 0, precioKg: 0, subtotal: 0 }];
  filas.forEach((item, index) => {
    if (y > pageHeight - 34) {
      doc.addPage();
      pintarFondo();
      y = 20;
      y = dibujarEncabezadoTabla(y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...texto);
      doc.setFontSize(9.5);
    }

    if (index % 2 === 0) {
      doc.setFillColor(252, 246, 231);
      doc.rect(margin, y - 4.5, contentWidth, 7.5, 'F');
    }

    const valores = [
      String(item.producto || '-'),
      formatearMoneda(item.precioKg),
      `${formatearCantidad(item.peso)} kg`,
      formatearMoneda(item.subtotal),
    ];

    valores.forEach((valor, i) => {
      const col = cols[i];
      const txt = col.align === 'left' ? doc.splitTextToSize(valor, col.w - 4)[0] : valor;
      if (col.align === 'right') {
        doc.text(String(txt), col.x + col.w - 2, y, { align: 'right' });
      } else {
        doc.text(String(txt), col.x + 2, y);
      }
    });

    doc.setDrawColor(...linea);
    doc.setLineWidth(0.2);
    doc.line(margin, y + 2.8, pageWidth - margin, y + 2.8);
    y += 7.5;
  });

  const footerReserve = 26;
  let totalY = pageHeight - footerReserve;
  if (y > totalY - 10) {
    doc.addPage();
    pintarFondo();
    totalY = pageHeight - footerReserve;
  }

  doc.setDrawColor(...linea);
  doc.setLineWidth(0.3);
  doc.line(margin, totalY - 10, pageWidth - margin, totalY - 10);

  const boxW = 86;
  const boxX = pageWidth - margin - boxW;
  doc.setFillColor(...verdeFondoLogo);
  doc.roundedRect(boxX, totalY - 6, boxW, 14, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('TOTAL DEL PEDIDO', boxX + 4, totalY + 2.5);
  doc.setFontSize(11);
  doc.text(formatearMoneda(total), boxX + boxW - 4, totalY + 2.5, { align: 'right' });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    const footerY = pageHeight - 10;
    doc.setDrawColor(...linea);
    doc.setLineWidth(0.3);
    doc.line(margin, footerY - 5, pageWidth - margin, footerY - 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...gris);
    doc.text('La Provincia - Documento generado desde la app de toma de pedidos', margin, footerY);
    doc.text(`Pedido #${pedido.id ?? '-'} · Página ${i} de ${totalPages}`, pageWidth - margin, footerY, { align: 'right' });
  }

  doc.save(nombreArchivoPedido(pedido));
}

async function inicializar() {
  await protegerPagina();

  if (btnLogout) {
    btnLogout.addEventListener('click', async () => {
      btnLogout.disabled = true;
      btnLogout.textContent = '⏳ Saliendo...';
      await supabase.auth.signOut();
      window.location.replace('index.html');
    });
  }

  if (btnRecargar) {
    btnRecargar.addEventListener('click', async () => {
      btnRecargar.disabled = true;
      try {
        await cargarPedidos();
      } finally {
        btnRecargar.disabled = false;
      }
    });
  }

  [filtroFechaDesde, filtroFechaHasta, filtroCliente].forEach((el) => {
    if (!el) return;
    el.addEventListener('change', aplicarFiltros);
    el.addEventListener('input', aplicarFiltros);
  });

  if (btnLimpiarFiltros) {
    btnLimpiarFiltros.addEventListener('click', () => {
      if (filtroFechaDesde) filtroFechaDesde.value = '';
      if (filtroFechaHasta) filtroFechaHasta.value = '';
      if (filtroCliente) filtroCliente.value = '';
      aplicarFiltros();
    });
  }

  await cargarPedidos();
}

if (document.getElementById('historial-lista')) {
  inicializar();
}
