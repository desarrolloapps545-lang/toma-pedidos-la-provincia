import { supabase } from './coneccion.js';

const btnLogout = document.getElementById('btn-logout');
const inventarioGrid = document.getElementById('inventario-grid');
const inventarioEstado = document.getElementById('inventario-estado');
const btnRecargarInventario = document.getElementById('btn-recargar-inventario');
const clienteSelect = document.getElementById('cliente');
const pedidoForm = document.getElementById('pedido-form');
const btnAgregarItem = document.getElementById('btn-agregar-item');
const pedidoMensaje = document.getElementById('pedido-mensaje');
const btnGuardarPedido = document.getElementById('btn-guardar-pedido');
const pedidoResumenContenido = document.getElementById('pedido-resumen-contenido');
const nuevoClienteInput = document.getElementById('nuevo-cliente');
const btnGuardarCliente = document.getElementById('btn-guardar-cliente');
const clienteMensaje = document.getElementById('cliente-mensaje');

const productoSelect = document.getElementById('producto');
const pesoInput = document.getElementById('peso');
const bultosInput = document.getElementById('bultos');
const precioKgPreview = document.getElementById('precio-kg-preview');
const subtotalPreview = document.getElementById('subtotal-preview');

const PRODUCTOS_BASE = ['PECHUGA', 'PERNIL', 'ALA ESP', 'ALA HUESO', 'HUESO'];
const MAX_ITEMS = 5;
let preciosPorProducto = {};
let itemsPedido = [];

async function protegerPagina() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    window.location.replace('index.html');
    return null;
  }
  return session;
}

function mostrarEstadoInventario(texto, tipo = 'info') {
  if (!inventarioEstado) return;
  inventarioEstado.textContent = texto;
  inventarioEstado.className = `mensaje mensaje-${tipo} visible`;
}

function limpiarEstadoInventario() {
  if (!inventarioEstado) return;
  inventarioEstado.textContent = '';
  inventarioEstado.className = 'mensaje';
}

function mostrarMensajePedido(texto, tipo = 'info') {
  if (!pedidoMensaje) return;
  pedidoMensaje.textContent = texto;
  pedidoMensaje.className = `mensaje mensaje-${tipo} visible`;
}

function limpiarMensajePedido() {
  if (!pedidoMensaje) return;
  pedidoMensaje.textContent = '';
  pedidoMensaje.className = 'mensaje';
}

function mostrarMensajeCliente(texto, tipo = 'info') {
  if (!clienteMensaje) return;
  clienteMensaje.textContent = texto;
  clienteMensaje.className = `mensaje mensaje-${tipo} visible`;
}

function limpiarMensajeCliente() {
  if (!clienteMensaje) return;
  clienteMensaje.textContent = '';
  clienteMensaje.className = 'mensaje';
}

function setGuardando(guardando) {
  if (!btnGuardarPedido) return;
  btnGuardarPedido.disabled = guardando;
  btnGuardarPedido.classList.toggle('is-loading', guardando);
}

function aNumero(valor) {
  if (valor === null || valor === undefined || valor === '') return 0;
  const n = Number(String(valor).replace(',', '.').trim());
  return Number.isFinite(n) ? n : 0;
}

function formatearCantidad(valor) {
  const n = aNumero(valor);
  return n.toLocaleString('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function formatearMoneda(valor) {
  const n = aNumero(valor);
  return n.toLocaleString('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function normalizarProductos(valor) {
  if (Array.isArray(valor)) return valor.map((p) => String(p).trim()).filter(Boolean);
  if (valor && typeof valor === 'object') return Object.values(valor).map((p) => String(p).trim()).filter(Boolean);
  if (typeof valor === 'string') {
    try {
      return normalizarProductos(JSON.parse(valor));
    } catch {
      return [];
    }
  }
  return [];
}

function obtenerValorPorProducto(mapa, producto, indice) {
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
      return obtenerValorPorProducto(JSON.parse(mapa), producto, indice);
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
      item.peso += aNumero(obtenerValorPorProducto(row.peso, nombre, indice));
      item.bultos += aNumero(obtenerValorPorProducto(row.bultos, nombre, indice));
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

function escapeHtml(texto) {
  return String(texto)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderInventario(totales) {
  if (!inventarioGrid) return;
  inventarioGrid.innerHTML = '';

  for (const item of totales) {
    const card = document.createElement('article');
    card.className = 'inventory-card';
    card.innerHTML = `
      <div class="inventory-card-head">
        <h3 class="inventory-name">${escapeHtml(item.producto)}</h3>
      </div>
      <div class="inventory-metrics">
        <div class="inventory-metric">
          <span class="inventory-metric-label">Peso total</span>
          <span class="inventory-metric-value">${formatearCantidad(item.peso)}</span>
        </div>
        <div class="inventory-metric">
          <span class="inventory-metric-label">Bultos total</span>
          <span class="inventory-metric-value">${formatearCantidad(item.bultos)}</span>
        </div>
      </div>
    `;
    inventarioGrid.appendChild(card);
  }
}

async function cargarInventario() {
  if (!inventarioGrid) return;
  limpiarEstadoInventario();
  inventarioGrid.innerHTML = '<div class="inventory-loading">Cargando inventario...</div>';

  const { data, error } = await supabase
    .from('inventario')
    .select('producto, peso, bultos');

  if (error) {
    console.error('Error cargando inventario:', error);
    inventarioGrid.innerHTML = '';
    mostrarEstadoInventario('No se pudo cargar el inventario.', 'error');
    return;
  }

  const registros = Array.isArray(data) ? data : [];
  const totales = acumularInventario(registros);
  renderInventario(totales);

  if (registros.length === 0) {
    mostrarEstadoInventario('No hay registros de inventario todavía. Se muestran los productos en 0.', 'info');
  }
}

function setClientesLoading() {
  if (!clienteSelect) return;
  clienteSelect.innerHTML = '<option value="">Cargando clientes...</option>';
  clienteSelect.disabled = true;
}

async function cargarClientes(seleccionar = '', { silencioso = false } = {}) {
  if (!clienteSelect) return;
  const valorPrevio = clienteSelect.value || '';
  if (!silencioso) setClientesLoading();

  const { data, error } = await supabase
    .from('clientes')
    .select('cliente')
    .order('cliente', { ascending: true });

  if (error) {
    console.error('Error cargando clientes:', error);
    if (!silencioso) {
      clienteSelect.innerHTML = '<option value="">No se pudieron cargar los clientes</option>';
      clienteSelect.disabled = false;
    }
    return;
  }

  const clientes = (Array.isArray(data) ? data : [])
    .map((row) => String(row.cliente ?? '').trim())
    .filter(Boolean);

  const vistos = new Set();
  const unicos = [];
  for (const nombre of clientes) {
    const key = nombre.toLowerCase();
    if (vistos.has(key)) continue;
    vistos.add(key);
    unicos.push(nombre);
  }

  clienteSelect.innerHTML = '<option value="">Selecciona un cliente</option>';
  for (const nombre of unicos) {
    const option = document.createElement('option');
    option.value = nombre;
    option.textContent = nombre;
    clienteSelect.appendChild(option);
  }
  clienteSelect.disabled = false;

  if (unicos.length === 0) {
    clienteSelect.innerHTML = '<option value="">No hay clientes registrados</option>';
    return;
  }

  const objetivo = seleccionar || valorPrevio;
  if (objetivo) {
    const match = unicos.find((n) => n.toLowerCase() === objetivo.toLowerCase());
    if (match) clienteSelect.value = match;
  }
}

async function guardarCliente() {
  limpiarMensajeCliente();
  const nombre = nuevoClienteInput?.value?.trim() || '';
  if (!nombre) {
    mostrarMensajeCliente('Escribe el nombre del cliente.', 'error');
    nuevoClienteInput?.focus();
    return;
  }

  if (btnGuardarCliente) btnGuardarCliente.disabled = true;
  try {
    const { data: existentes, error: errorExistente } = await supabase
      .from('clientes')
      .select('cliente')
      .ilike('cliente', nombre)
      .limit(1);

    if (errorExistente) {
      console.error('Error validando cliente:', errorExistente);
      mostrarMensajeCliente(`No se pudo validar el cliente: ${errorExistente.message}`, 'error');
      return;
    }

    if (Array.isArray(existentes) && existentes.length > 0) {
      const nombreExistente = String(existentes[0].cliente || nombre).trim();
      await cargarClientes(nombreExistente, { silencioso: true });
      if (nuevoClienteInput) nuevoClienteInput.value = '';
      return;
    }

    const { error } = await supabase
      .from('clientes')
      .insert([{ cliente: nombre }]);

    if (error) {
      console.error('Error guardando cliente:', error);
      mostrarMensajeCliente(`No se pudo guardar el cliente: ${error.message}`, 'error');
      return;
    }

    if (nuevoClienteInput) nuevoClienteInput.value = '';
    await cargarClientes(nombre, { silencioso: true });
  } catch (err) {
    console.error('Error inesperado guardando cliente:', err);
    mostrarMensajeCliente('Ocurrió un error al guardar el cliente.', 'error');
  } finally {
    if (btnGuardarCliente) btnGuardarCliente.disabled = false;
  }
}

function normalizarMapaPrecios(valor) {
  if (valor && typeof valor === 'object' && !Array.isArray(valor)) return valor;
  if (typeof valor === 'string') {
    try {
      const parsed = JSON.parse(valor);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {
      return {};
    }
  }
  return {};
}

function obtenerPrecioProducto(producto) {
  if (!producto) return 0;
  if (Object.prototype.hasOwnProperty.call(preciosPorProducto, producto)) {
    return aNumero(preciosPorProducto[producto]);
  }
  const key = Object.keys(preciosPorProducto).find((k) => String(k).trim().toUpperCase() === producto.toUpperCase());
  return key ? aNumero(preciosPorProducto[key]) : 0;
}

async function cargarPrecios() {
  const intentos = [
    () => supabase.from('kardex').select('precio_venta, created_at').order('created_at', { ascending: false }).limit(50),
    () => supabase.from('kardex').select('precio_venta, fecha').order('fecha', { ascending: false }).limit(50),
    () => supabase.from('kardex').select('precio_venta, id').order('id', { ascending: false }).limit(50),
    () => supabase.from('kardex').select('precio_venta').limit(50),
  ];

  let filas = null;
  let ultimoError = null;

  for (const ejecutar of intentos) {
    const { data, error } = await ejecutar();
    if (!error) {
      filas = Array.isArray(data) ? data : [];
      ultimoError = null;
      break;
    }
    ultimoError = error;
  }

  if (ultimoError) {
    console.warn('No se pudieron cargar precios desde kardex:', ultimoError);
    preciosPorProducto = {};
    mostrarMensajePedido('No se pudieron cargar los precios del kardex. Puedes tomar el pedido, pero el total quedará en 0.', 'info');
    return;
  }

  const precios = {};
  for (const row of (filas || [])) {
    const mapa = normalizarMapaPrecios(row.precio_venta);
    for (const [k, v] of Object.entries(mapa)) {
      const nombre = String(k).trim();
      if (!nombre) continue;
      const clave = PRODUCTOS_BASE.find((p) => p.toUpperCase() === nombre.toUpperCase()) || nombre;
      if (precios[clave] === undefined) {
        precios[clave] = aNumero(v);
      }
    }
  }

  preciosPorProducto = precios;
}

function llenarSelectProductos() {
  if (!productoSelect) return;
  productoSelect.innerHTML = ['<option value="">Selecciona un producto</option>']
    .concat(PRODUCTOS_BASE.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`))
    .join('');
}

function actualizarEstadoBotonAgregar() {
  if (!btnAgregarItem) return;
  const lleno = itemsPedido.length >= MAX_ITEMS;
  btnAgregarItem.disabled = lleno;
  btnAgregarItem.textContent = lleno ? 'Máximo 5 productos' : '+ Agregar producto';
}

function leerEntradaProducto() {
  const producto = productoSelect?.value?.trim() || '';
  const pesoRaw = pesoInput?.value ?? '';
  const bultosRaw = bultosInput?.value ?? '';
  const peso = aNumero(pesoRaw);
  const bultos = aNumero(bultosRaw);
  const precioKg = obtenerPrecioProducto(producto);
  const subtotal = peso * precioKg;
  return {
    producto,
    peso,
    bultos,
    pesoRaw: String(pesoRaw).trim(),
    bultosRaw: String(bultosRaw).trim(),
    precio_kg: precioKg,
    subtotal,
  };
}

function actualizarPreviewEntrada() {
  const entrada = leerEntradaProducto();
  if (precioKgPreview) {
    precioKgPreview.textContent = entrada.producto ? `${formatearMoneda(entrada.precio_kg)} / kg` : '—';
  }
  if (subtotalPreview) {
    subtotalPreview.textContent = formatearMoneda(entrada.subtotal);
  }
}

function resetearEntradaProducto() {
  if (productoSelect) productoSelect.value = '';
  if (pesoInput) pesoInput.value = '';
  if (bultosInput) bultosInput.value = '';
  actualizarPreviewEntrada();
  productoSelect?.focus();
}

function renderResumenPedido() {
  if (!pedidoResumenContenido) return;

  if (itemsPedido.length === 0) {
    pedidoResumenContenido.innerHTML = '<p class="resumen-vacio">Agrega productos para ver el resumen.</p>';
    return;
  }

  const total = itemsPedido.reduce((acc, item) => acc + aNumero(item.subtotal), 0);
  const filas = itemsPedido.map((item, index) => `
    <tr>
      <td>${escapeHtml(item.producto)}</td>
      <td>${formatearMoneda(item.precio_kg)}</td>
      <td>${formatearCantidad(item.peso)} kg</td>
      <td>${formatearCantidad(item.bultos)}</td>
      <td>${formatearMoneda(item.subtotal)}</td>
      <td class="resumen-col-accion">
        <button type="button" class="btn-icon-remove" data-action="quitar" data-index="${index}" aria-label="Quitar ${escapeHtml(item.producto)}">Quitar</button>
      </td>
    </tr>
  `).join('');

  pedidoResumenContenido.innerHTML = `
    <div class="resumen-table-wrap">
      <table class="resumen-table resumen-table-editable">
        <thead>
          <tr>
            <th>Producto</th>
            <th>Precio/kg</th>
            <th>Peso (kg)</th>
            <th>Bultos</th>
            <th>Subtotal</th>
            <th></th>
          </tr>
        </thead>
        <tbody>${filas}</tbody>
      </table>
    </div>
    <div class="resumen-total">
      <span>Total del pedido</span>
      <strong>${formatearMoneda(total)}</strong>
    </div>
  `;

  pedidoResumenContenido.querySelectorAll('[data-action="quitar"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const index = Number(btn.getAttribute('data-index'));
      if (!Number.isInteger(index) || index < 0 || index >= itemsPedido.length) return;
      itemsPedido.splice(index, 1);
      renderResumenPedido();
      actualizarEstadoBotonAgregar();
      limpiarMensajePedido();
    });
  });
}

function validarEntrada(entrada) {
  if (itemsPedido.length >= MAX_ITEMS) return 'Solo puedes agregar hasta 5 productos por pedido.';
  if (!entrada.producto) return 'Selecciona un producto.';
  if (!PRODUCTOS_BASE.includes(entrada.producto)) return 'El producto seleccionado no es válido.';
  if (itemsPedido.some((item) => item.producto === entrada.producto)) return `El producto ${entrada.producto} ya fue agregado.`;
  if (entrada.pesoRaw === '' || entrada.bultosRaw === '') return 'Completa peso y bultos.';
  if (entrada.peso < 0 || entrada.bultos < 0) return 'Peso y bultos deben ser mayores o iguales a 0.';
  if (entrada.peso === 0 && entrada.bultos === 0) return 'Ingresa un peso o cantidad de bultos mayor a 0.';
  return null;
}

function agregarProductoAlPedido() {
  limpiarMensajePedido();
  const entrada = leerEntradaProducto();
  const error = validarEntrada(entrada);
  if (error) {
    mostrarMensajePedido(error, 'error');
    return;
  }

  itemsPedido.push({
    producto: entrada.producto,
    peso: entrada.peso,
    bultos: entrada.bultos,
    precio_kg: entrada.precio_kg,
    subtotal: entrada.subtotal,
  });

  renderResumenPedido();
  resetearEntradaProducto();
  actualizarEstadoBotonAgregar();
}

function construirPayloadPedido(cliente) {
  const detalle = itemsPedido.map((item) => ({
    producto: item.producto,
    peso_kg: item.peso,
    bultos: item.bultos,
    precio_kg: item.precio_kg,
    subtotal: item.subtotal,
  }));
  const total = detalle.reduce((acc, d) => acc + aNumero(d.subtotal), 0);

  return {
    created_at: new Date().toISOString(),
    fecha_pedido: new Date().toISOString().slice(0, 10),
    cliente: { nombre: cliente },
    producto: detalle.map((d) => d.producto),
    peso: Object.fromEntries(detalle.map((d) => [d.producto, d.peso_kg])),
    bultos: Object.fromEntries(detalle.map((d) => [d.producto, d.bultos])),
    precio_producto: Object.fromEntries(detalle.map((d) => [d.producto, d.precio_kg])),
    totales_pedido: {
      total,
      subtotal_por_producto: Object.fromEntries(detalle.map((d) => [d.producto, d.subtotal])),
    },
    estado: 'pendiente',
  };
}

async function guardarPedido(payload) {
  const { error } = await supabase.from('pedidos').insert([payload]);
  return error;
}

async function onSubmitPedido(event) {
  event.preventDefault();
  limpiarMensajePedido();

  const cliente = clienteSelect?.value?.trim() || '';
  if (!cliente) {
    mostrarMensajePedido('Selecciona un cliente.', 'error');
    return;
  }
  if (itemsPedido.length < 1) {
    mostrarMensajePedido('Agrega al menos un producto al pedido.', 'error');
    return;
  }
  if (itemsPedido.length > MAX_ITEMS) {
    mostrarMensajePedido('Solo puedes agregar hasta 5 productos por pedido.', 'error');
    return;
  }

  const payload = construirPayloadPedido(cliente);
  setGuardando(true);

  try {
    const error = await guardarPedido(payload);
    if (error) {
      console.error('Error guardando pedido:', error);
      mostrarMensajePedido(`No se pudo guardar el pedido: ${error.message}`, 'error');
      return;
    }

    mostrarMensajePedido('Pedido guardado correctamente.', 'ok');
    pedidoForm.reset();
    itemsPedido = [];
    renderResumenPedido();
    resetearEntradaProducto();
    actualizarEstadoBotonAgregar();
    clienteSelect.focus();
  } catch (err) {
    console.error('Error inesperado guardando pedido:', err);
    mostrarMensajePedido('Ocurrió un error inesperado al guardar el pedido.', 'error');
  } finally {
    setGuardando(false);
  }
}

async function inicializar() {
  await protegerPagina();

  if (btnLogout) {
    btnLogout.addEventListener('click', async () => {
      btnLogout.disabled = true;
      btnLogout.textContent = 'Saliendo…';
      await supabase.auth.signOut();
      window.location.replace('index.html');
    });
  }

  llenarSelectProductos();

  if (btnAgregarItem) {
    btnAgregarItem.addEventListener('click', agregarProductoAlPedido);
  }

  const clienteForm = document.getElementById('cliente-form');
  if (clienteForm) {
    clienteForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await guardarCliente();
    });
  }

  [productoSelect, pesoInput, bultosInput].forEach((el) => {
    if (!el) return;
    el.addEventListener('input', actualizarPreviewEntrada);
    el.addEventListener('change', actualizarPreviewEntrada);
  });

  if (pedidoForm) {
    pedidoForm.addEventListener('submit', onSubmitPedido);
  }

  if (btnRecargarInventario) {
    btnRecargarInventario.addEventListener('click', async () => {
      btnRecargarInventario.disabled = true;
      try {
        await Promise.all([cargarInventario(), cargarPrecios()]);
        actualizarPreviewEntrada();
        renderResumenPedido();
      } finally {
        btnRecargarInventario.disabled = false;
      }
    });
  }

  await Promise.all([cargarClientes(), cargarInventario(), cargarPrecios()]);

  // Actualizacion silenciosa para reflejar clientes registrados desde otros dispositivos.
  setInterval(() => {
    cargarClientes(undefined, { silencioso: true });
  }, 15000);
  actualizarPreviewEntrada();
  renderResumenPedido();
  actualizarEstadoBotonAgregar();
}

inicializar();







