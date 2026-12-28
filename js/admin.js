/* ==========================================================================
   PANEL DE ADMINISTRACIÓN (admin.html)
   Consulta public.invitados, muestra métricas/filtros y permite gestionar
   pases (borrar pase, generar nuevo QR, borrar invitado) y exportar CSV.
   ========================================================================== */

const cuerpoTabla = document.getElementById('cuerpoTabla');
const buscador = document.getElementById('buscador');
const botonesFiltro = Array.from(document.querySelectorAll('.btn-filtro'));
const modalConfirmOverlay = document.getElementById('modalConfirmOverlay');
const confirmTitulo = document.getElementById('confirmTitulo');
const confirmTexto = document.getElementById('confirmTexto');
const confirmAceptar = document.getElementById('confirmAceptar');
const confirmCancelar = document.getElementById('confirmCancelar');

let registros = [];
let filtroActual = 'todos';
let resolverConfirmacion = null;

/* -------------------- PWA (instalación) -------------------- */
let deferredInstallPrompt = null;
const btnInstalarApp = document.getElementById('btnInstalarApp');
const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const esStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

function mostrarBotonInstalar() {
  if (btnInstalarApp && !esStandalone) btnInstalarApp.classList.remove('oculto');
}
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  mostrarBotonInstalar();
});
if (esIOS && !esStandalone) mostrarBotonInstalar();
window.addEventListener('appinstalled', () => {
  if (btnInstalarApp) btnInstalarApp.classList.add('oculto');
  mostrarToast('Aplicación instalada correctamente.', 'ok');
});
if (btnInstalarApp) {
  btnInstalarApp.addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      try { await deferredInstallPrompt.userChoice; } catch (_) {}
      deferredInstallPrompt = null;
      btnInstalarApp.classList.add('oculto');
      return;
    }
    if (esIOS) {
      mostrarToast('En iPhone: toca Compartir y luego "Agregar a pantalla de inicio".', 'info');
      return;
    }
    mostrarToast('Usa el menú del navegador: "Instalar app" o "Agregar a pantalla de inicio".', 'info');
  });
}

/* -------------------- Confirmación visual -------------------- */
function pedirConfirmacion({ titulo, texto, textoAceptar = 'Confirmar', peligro = true }) {
  confirmTitulo.textContent = titulo;
  confirmTexto.textContent = texto;
  confirmAceptar.textContent = textoAceptar;
  confirmAceptar.classList.toggle('btn-peligro', peligro);
  modalConfirmOverlay.classList.add('visible');
  modalConfirmOverlay.setAttribute('aria-hidden', 'false');

  return new Promise((resolve) => {
    resolverConfirmacion = resolve;
  });
}

function cerrarConfirmacion(resultado) {
  if (!resolverConfirmacion) return;
  const resolver = resolverConfirmacion;
  resolverConfirmacion = null;
  modalConfirmOverlay.classList.remove('visible');
  modalConfirmOverlay.setAttribute('aria-hidden', 'true');
  resolver(resultado);
}

confirmAceptar.addEventListener('click', () => cerrarConfirmacion(true));
confirmCancelar.addEventListener('click', () => cerrarConfirmacion(false));
modalConfirmOverlay.addEventListener('click', (e) => {
  if (e.target === modalConfirmOverlay) cerrarConfirmacion(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && resolverConfirmacion) cerrarConfirmacion(false);
});

/* -------------------- Datos y métricas -------------------- */
/** Estado derivado de token_qr / usado / estado del esquema. */
function estadoDeRegistro(r) {
  if (!r.token_qr) return 'sin-pase';
  if (r.usado === true || r.estado === 'ingresado') return 'ingresado';
  return 'pendiente';
}

function etiquetaEstado(r) {
  const estado = estadoDeRegistro(r);
  if (estado === 'sin-pase') return 'Sin pase';
  if (estado === 'ingresado') return 'Ingresó';
  return 'Pendiente';
}

function claseEstado(r) {
  const estado = estadoDeRegistro(r);
  if (estado === 'sin-pase') return 'badge-sin-pase';
  if (estado === 'ingresado') return 'badge-ingreso';
  return 'badge-pendiente';
}

async function cargarPanel() {
  const { data, error } = await supabaseClient
    .from('invitados')
    .select('id, tipo, apellido_familia, pases_asignados, telefono, token_qr, estado, usado, fecha_uso, created_at')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error al cargar invitados:', error);
    cuerpoTabla.innerHTML = `<tr><td class="tabla-vacia" colspan="6">Error al cargar: ${escapeHtml(error.message)}</td></tr>`;
    mostrarToast('No se pudo cargar el panel. Revisa la conexión o permisos RLS.', 'error');
    return;
  }

  registros = data || [];
  actualizarMetricas();
  renderTabla();
}

function actualizarMetricas() {
  const totalInvitados = registros.length;
  const totalPases = registros.reduce((acc, r) => acc + (Number(r.pases_asignados) || 0), 0);
  const ingresados = registros.filter((r) => estadoDeRegistro(r) === 'ingresado').length;
  const pendientes = registros.filter((r) => estadoDeRegistro(r) === 'pendiente').length;
  const sinPase = registros.filter((r) => estadoDeRegistro(r) === 'sin-pase').length;

  document.getElementById('mTotalInvitados').textContent = totalInvitados;
  document.getElementById('mTotalPases').textContent = totalPases;
  document.getElementById('mPendientes').textContent = pendientes;
  document.getElementById('mIngresados').textContent = ingresados;
  document.getElementById('mSinPase').textContent = sinPase;
}

function renderTabla() {
  const q = buscador.value.trim().toLowerCase();
  const lista = registros.filter((r) => {
    const coincideNombre = (r.apellido_familia || '').toLowerCase().includes(q);
    const coincideFiltro = filtroActual === 'todos' || estadoDeRegistro(r) === filtroActual;
    return coincideNombre && coincideFiltro;
  });

  if (!lista.length) {
    cuerpoTabla.innerHTML = '<tr><td class="tabla-vacia" colspan="6">No hay invitados que coincidan con la búsqueda.</td></tr>';
    return;
  }

  cuerpoTabla.innerHTML = lista.map((r) => {
    const id = escapeHtml(r.id);
    const nombre = escapeHtml(r.apellido_familia || '—');
    const tipo = r.tipo === 'amigo' ? 'Amigo' : 'Familia';
    const badgeTipo = r.tipo === 'amigo' ? 'badge-amigo' : 'badge-familia';
    const pases = escapeHtml(r.pases_asignados ?? 0);
    const telefono = escapeHtml(r.telefono || '—');
    const enlace = construirEnlaceBoleto(r.token_qr);
    const tienePase = !!r.token_qr;
    const fechaUsoHtml = (r.usado === true || r.estado === 'ingresado') && r.fecha_uso
      ? `<span class="fecha-uso">${escapeHtml(formatearFechaHora(r.fecha_uso))}</span>`
      : '';

    return `
      <tr>
        <td><span class="badge ${badgeTipo}">${tipo}</span></td>
        <td><strong>${nombre}</strong></td>
        <td>${pases}</td>
        <td>${telefono}</td>
        <td>
          <span class="badge ${claseEstado(r)}">${etiquetaEstado(r)}</span>
          ${fechaUsoHtml}
        </td>
        <td class="celda-acciones">
          <button type="button" class="btn-tabla" data-accion="copiar" data-id="${id}" ${tienePase ? '' : 'disabled title="Sin pase asignado"'}>Copiar enlace</button>
          <button type="button" class="btn-tabla btn-tabla--wa" data-accion="whatsapp" data-id="${id}" ${tienePase ? '' : 'disabled title="Sin pase asignado"'}>WhatsApp</button>
          ${tienePase
            ? `<a class="btn-tabla" href="${escapeHtml(enlace)}" target="_blank" rel="noopener noreferrer">Ver boleto</a>`
            : `<button type="button" class="btn-tabla" disabled title="Sin pase asignado">Ver boleto</button>`
          }
          ${tienePase
            ? `<button type="button" class="btn-tabla btn-tabla--peligro" data-accion="borrar-pase" data-id="${id}">Borrar pase</button>`
            : `<button type="button" class="btn-tabla btn-tabla--nuevo" data-accion="nuevo-qr" data-id="${id}">Generar nuevo QR</button>`
          }
          <button type="button" class="btn-tabla btn-tabla--peligro" data-accion="borrar-invitado" data-id="${id}">Borrar invitado</button>
        </td>
      </tr>
    `;
  }).join('');
}

function obtenerPorId(id) {
  return registros.find((r) => r.id === id) || null;
}

/* -------------------- Acciones sobre registros -------------------- */
async function copiarEnlace(id) {
  const r = obtenerPorId(id);
  if (!r?.token_qr) return;
  const enlace = construirEnlaceBoleto(r.token_qr);
  try {
    const ok = await copiarAlPortapapeles(enlace);
    mostrarToast(ok ? `Enlace de ${r.apellido_familia} copiado.` : 'No se pudo copiar el enlace.', ok ? 'ok' : 'error');
  } catch (err) {
    console.error(err);
    mostrarToast('No se pudo copiar el enlace.', 'error');
  }
}

function enviarWhatsApp(id) {
  const r = obtenerPorId(id);
  if (!r?.token_qr) return;
  abrirWhatsApp({
    telefono: r.telefono,
    nombre: r.apellido_familia,
    tipo: r.tipo,
    pases: r.pases_asignados,
    enlace: construirEnlaceBoleto(r.token_qr)
  });
}

async function borrarPase(id) {
  const r = obtenerPorId(id);
  if (!r) return;

  const ok = await pedirConfirmacion({
    titulo: 'Borrar pase',
    texto: `Se revocará el QR de ${r.apellido_familia}. El invitado quedará "Sin pase" y su enlace dejará de funcionar. ¿Continuar?`,
    textoAceptar: 'Sí, borrar pase'
  });
  if (!ok) return;

  const { error } = await supabaseClient
    .from('invitados')
    .update({
      token_qr: null,
      usado: false,
      fecha_uso: null,
      estado: 'confirmado'
    })
    .eq('id', id);

  if (error) {
    console.error('Error al borrar pase:', error);
    mostrarToast('No se pudo borrar el pase. Revisa permisos/RLS.', 'error');
    return;
  }

  mostrarToast(`Pase de ${r.apellido_familia} revocado.`, 'ok');
  await cargarPanel();
}

async function generarNuevoQR(id) {
  const r = obtenerPorId(id);
  if (!r) return;

  const ok = await pedirConfirmacion({
    titulo: 'Generar nuevo QR',
    texto: `Se asignará un nuevo código QR de un solo uso a ${r.apellido_familia}. ¿Continuar?`,
    textoAceptar: 'Generar QR',
    peligro: false
  });
  if (!ok) return;

  const { error } = await supabaseClient
    .from('invitados')
    .update({
      token_qr: crypto.randomUUID(),
      usado: false,
      fecha_uso: null,
      estado: 'confirmado'
    })
    .eq('id', id);

  if (error) {
    console.error('Error al generar nuevo QR:', error);
    mostrarToast('No se pudo generar el nuevo QR. Revisa permisos/RLS.', 'error');
    return;
  }

  mostrarToast(`Nuevo QR generado para ${r.apellido_familia}.`, 'ok');
  await cargarPanel();
}

async function borrarInvitado(id) {
  const r = obtenerPorId(id);
  if (!r) return;

  const ok = await pedirConfirmacion({
    titulo: 'Borrar invitado',
    texto: `Se eliminará definitivamente a ${r.apellido_familia} y su pase de la base de datos. Esta acción no se puede deshacer.`,
    textoAceptar: 'Sí, eliminar'
  });
  if (!ok) return;

  const { error } = await supabaseClient
    .from('invitados')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Error al borrar invitado:', error);
    mostrarToast('No se pudo eliminar el invitado. Revisa permisos/RLS.', 'error');
    return;
  }

  mostrarToast(`Invitado ${r.apellido_familia} eliminado.`, 'ok');
  await cargarPanel();
}

cuerpoTabla.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-accion]');
  if (!btn || btn.disabled) return;
  const id = btn.getAttribute('data-id');
  switch (btn.getAttribute('data-accion')) {
    case 'copiar': copiarEnlace(id); break;
    case 'whatsapp': enviarWhatsApp(id); break;
    case 'borrar-pase': borrarPase(id); break;
    case 'nuevo-qr': generarNuevoQR(id); break;
    case 'borrar-invitado': borrarInvitado(id); break;
  }
});

/* -------------------- Filtros, búsqueda y CSV -------------------- */
botonesFiltro.forEach((btn) => {
  btn.addEventListener('click', () => {
    filtroActual = btn.getAttribute('data-filtro');
    botonesFiltro.forEach((b) => b.classList.toggle('activo', b === btn));
    renderTabla();
  });
});
buscador.addEventListener('input', renderTabla);
document.getElementById('btnRefrescar').addEventListener('click', cargarPanel);

document.getElementById('btnCsv').addEventListener('click', () => {
  if (!registros.length) {
    mostrarToast('No hay registros para exportar.', 'info');
    return;
  }
  const encabezados = ['Nombre', 'Tipo', 'Pases', 'Teléfono', 'Estado', 'Enlace_Boleto'];
  const filas = registros.map((r) => [
    r.apellido_familia || '',
    r.tipo === 'amigo' ? 'Amigo' : 'Familia',
    r.pases_asignados ?? 0,
    r.telefono || '',
    etiquetaEstado(r),
    construirEnlaceBoleto(r.token_qr)
  ]);
  const csv = [encabezados, ...filas]
    .map((f) => f.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'invitados_xv_gabriela_aguayo.csv';
  a.click();
  URL.revokeObjectURL(url);
  mostrarToast('CSV exportado correctamente.', 'ok');
});

cargarPanel();
