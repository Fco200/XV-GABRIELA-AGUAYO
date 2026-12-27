const cuerpoTabla = document.getElementById('cuerpoTabla');
const filtroTabla = document.getElementById('filtroTabla');
const LIMITE = typeof LIMITE_INVITACIONES !== 'undefined' ? LIMITE_INVITACIONES : 100;
let registros = [];

// PWA install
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

if (esIOS && !esStandalone) {
  mostrarBotonInstalar();
}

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
      mostrarToast('En iPhone: en Safari toca Compartir (↑) y luego "Agregar a pantalla de inicio".', 'info');
      return;
    }
    mostrarToast('Usa el menú del navegador: "Instalar app" o "Agregar a pantalla de inicio".', 'info');
  });
}
window.addEventListener('appinstalled', () => {
  if (btnInstalarApp) btnInstalarApp.classList.add('oculto');
  mostrarToast('Aplicación instalada.', 'ok');
});

function mostrarToast(mensaje, tipo = 'info') {
  const contenedor = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast--${tipo}`;
  toast.innerHTML = `
    <span class="toast-icono">${tipo === 'error' ? '!' : tipo === 'ok' ? '✓' : 'i'}</span>
    <span class="toast-texto">${escapeHtml(mensaje)}</span>
  `;
  contenedor.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('toast--visible'));
  setTimeout(() => {
    toast.classList.remove('toast--visible');
    setTimeout(() => toast.remove(), 300);
  }, 3800);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pedirConfirmacion({ titulo, texto, textoAceptar = 'Eliminar' }) {
  const modal = document.getElementById('modalConfirm');
  const tituloEl = document.getElementById('confirmTitulo');
  const textoEl = document.getElementById('confirmTexto');
  const btnCancelar = document.getElementById('confirmCancelar');
  const btnAceptar = document.getElementById('confirmAceptar');

  // Fallback si el navegador no soporta <dialog>
  if (!modal || typeof modal.showModal !== 'function') {
    return Promise.resolve(window.confirm(`${titulo}\n\n${texto}`));
  }

  tituloEl.textContent = titulo;
  textoEl.textContent = texto;
  btnAceptar.textContent = textoAceptar;

  return new Promise((resolve) => {
    const limpiar = (resultado) => {
      btnCancelar.removeEventListener('click', onCancel);
      btnAceptar.removeEventListener('click', onOk);
      modal.removeEventListener('cancel', onCancel);
      try { modal.close(); } catch (_) {}
      resolve(resultado);
    };
    const onCancel = (e) => { e.preventDefault?.(); limpiar(false); };
    const onOk = () => limpiar(true);

    btnCancelar.addEventListener('click', onCancel);
    btnAceptar.addEventListener('click', onOk);
    modal.addEventListener('cancel', onCancel);
    modal.showModal();
  });
}

async function cargarPanel() {
  const { data, error } = await supabaseClient
    .from('invitados')
    .select('*')
    .order('creado_en', { ascending: false });

  if (error) {
    cuerpoTabla.innerHTML = `<tr><td colspan="6">Error al cargar: ${escapeHtml(error.message)}</td></tr>`;
    return;
  }

  registros = data || [];
  actualizarMetricas();
  renderTabla();
}

function actualizarMetricas() {
  const confirmados = registros.filter(r => (r.estado || 'confirmado') !== 'declinado');
  const declinados = registros.filter(r => r.estado === 'declinado');
  const totalFamilias = confirmados.length;
  const totalPersonas = confirmados.reduce((acc, r) => acc + (r.pases_asignados || 0), 0);
  const ingresados = confirmados.filter(r => r.usado).reduce((acc, r) => acc + (r.pases_asignados || 0), 0);

  document.getElementById('mFamilias').textContent = totalFamilias;
  document.getElementById('mPersonas').textContent = totalPersonas;
  document.getElementById('mIngresados').textContent = ingresados;
  document.getElementById('mPendientes').textContent = Math.max(0, totalPersonas - ingresados);

  const cupoEl = document.getElementById('mCupo');
  if (cupoEl) cupoEl.textContent = `${totalFamilias}/${LIMITE}`;
  const cupoNota = document.getElementById('mCupoNota');
  if (cupoNota) {
    const disponibles = Math.max(0, LIMITE - totalFamilias);
    cupoNota.textContent = disponibles > 0
      ? `Disponibles: ${disponibles} de ${LIMITE}`
      : `Cupo completo (${LIMITE})`;
  }

  // Mostrar declinados como nota en el título de familias si existe
  const cardFamilias = document.getElementById('mFamilias').closest('.metrica');
  if (cardFamilias) {
    let nota = cardFamilias.querySelector('.nota-metrica');
    if (!nota) {
      nota = document.createElement('small');
      nota.className = 'nota-metrica';
      nota.style.display = 'block';
      nota.style.marginTop = '4px';
      nota.style.fontSize = '0.72rem';
      nota.style.color = '#8a6a62';
      cardFamilias.appendChild(nota);
    }
    nota.textContent = declinados.length > 0 ? `${declinados.length} declinaron` : '';
  }
}

function renderTabla() {
  const q = filtroTabla.value.trim().toLowerCase();
  const lista = registros.filter(r =>
    `${r.apellido_familia || ''} ${r.nombre_contacto || ''}`.toLowerCase().includes(q)
  );

  if (!lista.length) {
    cuerpoTabla.innerHTML = '<tr><td colspan="6">Sin registros.</td></tr>';
    return;
  }

  cuerpoTabla.innerHTML = lista.map(r => {
    const esDeclinado = r.estado === 'declinado';
    const estadoTexto = esDeclinado ? 'Declinó' : (r.usado ? 'Ingresó' : 'Pendiente');
    const estadoClase = esDeclinado ? 'estado-no' : (r.usado ? 'estado-ok' : 'estado-pend');
    const qrBtn = esDeclinado
      ? '<span style="color:#999;font-size:0.78rem;">—</span>'
      : `<button class="btn btn-secundario" style="width:auto;padding:5px 10px;margin:0;font-size:0.78rem;" data-accion="verqr" data-familia="${escapeHtml(r.apellido_familia || '')}" data-token="${escapeHtml(r.token_qr || '')}">Ver QR</button>`;

    return `
    <tr>
      <td><strong>Familia ${escapeHtml(r.apellido_familia || '—')}</strong></td>
      <td>${escapeHtml(r.nombre_contacto || '—')}</td>
      <td>${escapeHtml(r.pases_asignados ?? 0)}</td>
      <td class="${estadoClase}">${estadoTexto}</td>
      <td>${qrBtn}</td>
      <td>
        <button class="btn" style="width:auto;padding:5px 10px;margin:0;font-size:0.74rem;background:linear-gradient(135deg,#b85c5c,#8b3a3a);box-shadow:none;" data-accion="eliminar" data-id="${escapeHtml(r.id)}" data-familia="${escapeHtml(r.apellido_familia || '')}">Eliminar</button>
      </td>
    </tr>
  `;
  }).join('');
}

async function eliminarRegistro(id, familia) {
  const ok = await pedirConfirmacion({
    titulo: 'Eliminar registro',
    texto: `¿Seguro que deseas eliminar a la Familia ${familia}? Esta acción no se puede deshacer.`,
    textoAceptar: 'Sí, eliminar'
  });
  if (!ok) return;

  const { error } = await supabaseClient
    .from('invitados')
    .delete()
    .eq('id', id);

  if (error) {
    console.error(error);
    mostrarToast('No se pudo eliminar el registro. Revisa permisos/RLS en Supabase.', 'error');
    return;
  }

  mostrarToast('Registro eliminado correctamente.', 'ok');
  await cargarPanel();
}

async function eliminarTodos() {
  if (!registros.length) {
    mostrarToast('No hay registros para eliminar.', 'info');
    return;
  }

  const ok = await pedirConfirmacion({
    titulo: 'Eliminar todos los registros',
    texto: `Vas a eliminar ${registros.length} registro(s) de la base de datos. Esta acción no se puede deshacer.`,
    textoAceptar: 'Eliminar todo'
  });
  if (!ok) return;

  // Borrado por IDs cargados para evitar borrar por filtro amplio accidental
  const ids = registros.map(r => r.id).filter(Boolean);
  const { error } = await supabaseClient
    .from('invitados')
    .delete()
    .in('id', ids);

  if (error) {
    console.error(error);
    mostrarToast('No se pudieron eliminar todos los registros. Revisa permisos/RLS.', 'error');
    return;
  }

  mostrarToast('Todos los registros fueron eliminados.', 'ok');
  await cargarPanel();
}

window.verQr = (familia, token) => {
  document.getElementById('modalTitulo').textContent = `Familia ${familia}`;
  document.getElementById('modalToken').textContent = token;
  QRCode.toCanvas(document.getElementById('modalCanvas'), token, { width: 200, margin: 2 });
  document.getElementById('modalQr').showModal();
};

cuerpoTabla.addEventListener('click', (e) => {
  const btnQr = e.target.closest('[data-accion="verqr"]');
  if (btnQr) {
    window.verQr(btnQr.getAttribute('data-familia') || '', btnQr.getAttribute('data-token') || '');
    return;
  }
  const btnEliminar = e.target.closest('[data-accion="eliminar"]');
  if (btnEliminar) {
    eliminarRegistro(btnEliminar.getAttribute('data-id'), btnEliminar.getAttribute('data-familia') || '');
  }
});

document.getElementById('btnCsv').addEventListener('click', () => {
  const encabezados = ['Familia', 'Contacto', 'Pases', 'Estado', 'Usado', 'Fecha_Uso', 'Nota', 'Token_QR'];
  const filas = registros.map(r => [
    r.apellido_familia,
    r.nombre_contacto || '',
    r.pases_asignados,
    r.estado || (r.usado ? 'confirmado' : 'confirmado'),
    r.usado ? 'SI' : 'NO',
    r.fecha_uso || '',
    (r.nota_excepcion || '').replace(/,/g, ' '),
    r.token_qr
  ]);
  const csv = [encabezados, ...filas].map(f => f.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'invitados_xv.csv';
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('btnEliminarTodos').addEventListener('click', eliminarTodos);
filtroTabla.addEventListener('input', renderTabla);
document.getElementById('btnRefrescar').addEventListener('click', cargarPanel);
cargarPanel();
