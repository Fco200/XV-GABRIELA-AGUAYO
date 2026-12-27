const btnIniciar = document.getElementById('btnIniciarCamara');
const btnDetener = document.getElementById('btnDetenerCamara');
const buscarManual = document.getElementById('buscarFamiliaManual');
const listaManual = document.getElementById('listaManual');
const estadoCamara = document.getElementById('estadoCamara');

const scanModalOverlay = document.getElementById('scanModalOverlay');
const scanModal = document.getElementById('scanModal');
const scanModalIcono = document.getElementById('scanModalIcono');
const scanModalEstado = document.getElementById('scanModalEstado');
const scanModalTitulo = document.getElementById('scanModalTitulo');
const scanModalCuerpo = document.getElementById('scanModalCuerpo');
const scanModalMensaje = document.getElementById('scanModalMensaje');
const scanModalBtn = document.getElementById('scanModalBtn');

const manualModalOverlay = document.getElementById('manualModalOverlay');
const manualModalTexto = document.getElementById('manualModalTexto');
const manualNota = document.getElementById('manualNota');
const manualModalCancelar = document.getElementById('manualModalCancelar');
const manualModalConfirmar = document.getElementById('manualModalConfirmar');

const btnInstalarApp = document.getElementById('btnInstalarApp');
const qrModalOverlay = document.getElementById('qrModalOverlay');
const qrModalTitulo = document.getElementById('qrModalTitulo');
const qrModalSub = document.getElementById('qrModalSub');
const qrModalCanvas = document.getElementById('qrModalCanvas');
const qrModalToken = document.getElementById('qrModalToken');
const qrModalCerrar = document.getElementById('qrModalCerrar');

let html5QrCode = null;
let bloqueado = false;
let invitadosCache = [];
let camaraActiva = false;
let accionManualPendiente = null;

/* -------------------- Utilidades -------------------- */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatearFechaHora(valor) {
  if (!valor) return '—';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);
  return fecha.toLocaleString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
}

function normalizarTexto(str) {
  return (str || '')
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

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
    setTimeout(() => toast.remove(), 3800);
  }, 3800);
}

function setEstadoCamara(texto) {
  estadoCamara.textContent = texto;
}

/* -------------------- Modal de escaneo -------------------- */
function iconoPorTipo(tipo) {
  if (tipo === 'ok') {
    return '<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#1f7a4a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg>';
  }
  if (tipo === 'error') {
    return '<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#8b2e2e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></svg>';
  }
  return '<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#a07a2a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 16H3l9-16z"/><path d="M12 9v4"/><circle cx="12" cy="16" r="0.8" fill="#a07a2a"/></svg>';
}

function mostrarModalScan({ tipo, estado, titulo, datos = [], mensaje = '', boton = 'Listo / Escanear siguiente' }) {
  scanModal.className = `scan-modal scan-modal--${tipo}`;
  scanModalIcono.innerHTML = iconoPorTipo(tipo);
  scanModalEstado.textContent = estado;
  scanModalTitulo.textContent = titulo;
  scanModalBtn.textContent = boton;

  if (datos.length > 0) {
    scanModalCuerpo.innerHTML = datos.map(d => `
      <div class="scan-dato">
        <span class="scan-dato-label">${escapeHtml(d.label)}</span>
        <span class="scan-dato-valor">${escapeHtml(d.value)}</span>
      </div>
    `).join('');
    scanModalCuerpo.classList.remove('oculto');
  } else {
    scanModalCuerpo.innerHTML = '';
    scanModalCuerpo.classList.add('oculto');
  }

  if (mensaje) {
    scanModalMensaje.textContent = mensaje;
    scanModalMensaje.classList.remove('oculto');
  } else {
    scanModalMensaje.textContent = '';
    scanModalMensaje.classList.add('oculto');
  }

  scanModalOverlay.classList.add('visible');
  scanModalOverlay.setAttribute('aria-hidden', 'false');
}

function cerrarModalScan() {
  scanModalOverlay.classList.remove('visible');
  scanModalOverlay.setAttribute('aria-hidden', 'true');
  // Liberar bloqueo para permitir siguiente escaneo
  setTimeout(() => { bloqueado = false; }, 250);
}

scanModalBtn.addEventListener('click', cerrarModalScan);
scanModalOverlay.addEventListener('click', (e) => {
  if (e.target === scanModalOverlay) cerrarModalScan();
});

/* -------------------- Escaneo QR -------------------- */
function esUuid(valor) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test((valor || '').trim());
}

async function validarTokenQR(tokenTexto) {
  if (bloqueado) return;
  bloqueado = true;

  const token = (tokenTexto || '').trim();

  if (!esUuid(token)) {
    mostrarModalScan({
      tipo: 'warn',
      estado: 'Código no reconocido',
      titulo: 'QR no válido',
      datos: [],
      mensaje: 'El código escaneado no corresponde a una invitación válida.',
      boton: 'Intentar de nuevo'
    });
    return;
  }

  try {
    const { data, error } = await supabaseClient.rpc('registrar_entrada_qr', {
      p_token: token
    });

    if (error) throw error;

    // Caso: acceso permitido
    if (data.ok) {
      const fechaEscaneo = data.fecha_uso || new Date().toISOString();
      mostrarModalScan({
        tipo: 'ok',
        estado: 'Acceso permitido',
        titulo: 'Bienvenidos',
        datos: [
          { label: 'Familia', value: `Familia ${data.familia || '—'}` },
          { label: 'Personas', value: `${data.pases ?? '—'} ${Number(data.pases) === 1 ? 'persona' : 'personas'}` },
          { label: 'Hora de escaneo', value: formatearFechaHora(fechaEscaneo) }
        ],
        mensaje: '',
        boton: 'Listo / Escanear siguiente'
      });
      await cargarListaManual();
      return;
    }

    // Caso: QR ya usado
    if (data.fecha_uso) {
      mostrarModalScan({
        tipo: 'error',
        estado: 'QR ya utilizado',
        titulo: 'Acceso denegado',
        datos: [
          { label: 'Familia', value: data.familia ? `Familia ${data.familia}` : '—' },
          { label: 'Usado por primera vez', value: formatearFechaHora(data.fecha_uso) }
        ],
        mensaje: 'Este código ya fue registrado anteriormente y no puede volver a usarse.',
        boton: 'Entendido'
      });
      return;
    }

    // Caso: declinado / no válido / no encontrado
    const esDeclinado = (data.mensaje || '').toLowerCase().includes('declin');
    mostrarModalScan({
      tipo: 'warn',
      estado: esDeclinado ? 'Invitación declinada' : 'Código no válido',
      titulo: esDeclinado ? 'Sin acceso' : 'QR no válido',
      datos: data.familia ? [{ label: 'Familia', value: `Familia ${data.familia}` }] : [],
      mensaje: data.mensaje || 'El código escaneado no corresponde a una invitación válida.',
      boton: 'Entendido'
    });

  } catch (err) {
    console.error(err);
    mostrarModalScan({
      tipo: 'warn',
      estado: 'Error de conexión',
      titulo: 'No se pudo validar',
      datos: [],
      mensaje: 'No se pudo consultar la base de datos. Verifica la conexión e intenta de nuevo.',
      boton: 'Reintentar'
    });
  }
}

/* -------------------- PWA (instalación) -------------------- */
let deferredInstallPrompt = null;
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

async function instalarApp() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    try { await deferredInstallPrompt.userChoice; } catch (_) {}
    deferredInstallPrompt = null;
    if (btnInstalarApp) btnInstalarApp.classList.add('oculto');
    return;
  }

  if (esIOS) {
    mostrarModalScan({
      tipo: 'warn',
      estado: 'Instalar en iPhone',
      titulo: 'Agregar a pantalla de inicio',
      datos: [],
      mensaje: 'En iPhone: abre esta página en Safari, toca el botón Compartir (cuadro con flecha hacia arriba) y luego selecciona "Agregar a pantalla de inicio".',
      boton: 'Entendido'
    });
    return;
  }

  mostrarToast('Usa el menú de tu navegador y selecciona "Instalar app" o "Agregar a pantalla de inicio".', 'info');
}

if (btnInstalarApp) {
  btnInstalarApp.addEventListener('click', instalarApp);
}

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  if (btnInstalarApp) btnInstalarApp.classList.add('oculto');
  mostrarToast('Aplicación instalada correctamente.', 'ok');
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('SW no registrado:', err);
    });
  });
}

/* -------------------- Modal QR invitado -------------------- */
function abrirModalQR({ familia, pases, token }) {
  if (!qrModalOverlay) return;
  qrModalTitulo.textContent = `Familia ${familia || '—'}`;
  qrModalSub.textContent = `${pases ?? 0} ${Number(pases) === 1 ? 'persona' : 'personas'} · Pase de acceso`;
  qrModalToken.textContent = token || '';
  qrModalCanvas.innerHTML = '';

  if (!token) {
    qrModalCanvas.innerHTML = '<p class="error-msg">Sin token QR.</p>';
  } else if (typeof QRCode === 'function') {
    new QRCode(qrModalCanvas, {
      text: token,
      width: 190,
      height: 190,
      colorDark: '#2c2320',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.H
    });
  } else {
    qrModalCanvas.innerHTML = '<p class="error-msg">No se pudo cargar el QR.</p>';
  }

  qrModalOverlay.classList.add('visible');
  qrModalOverlay.setAttribute('aria-hidden', 'false');
}

function cerrarModalQR() {
  if (!qrModalOverlay) return;
  qrModalOverlay.classList.remove('visible');
  qrModalOverlay.setAttribute('aria-hidden', 'true');
}

if (qrModalCerrar) qrModalCerrar.addEventListener('click', cerrarModalQR);
if (qrModalOverlay) {
  qrModalOverlay.addEventListener('click', (e) => {
    if (e.target === qrModalOverlay) cerrarModalQR();
  });
}

/* -------------------- Cámara -------------------- */
async function iniciarCamara() {
  if (!window.isSecureContext && location.hostname !== 'localhost') {
    mostrarModalScan({
      tipo: 'warn',
      estado: 'Conexión no segura',
      titulo: 'Se requiere HTTPS',
      datos: [],
      mensaje: 'Abre esta página en HTTPS para poder usar la cámara del teléfono.',
      boton: 'Entendido'
    });
    return;
  }

  if (!html5QrCode) {
    html5QrCode = new Html5Qrcode('lector');
  }

  if (camaraActiva) {
    setEstadoCamara('La cámara ya está activa.');
    return;
  }

  try {
    setEstadoCamara('Iniciando cámara...');
    await html5QrCode.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 230, height: 230 }, aspectRatio: 1.0 },
      (decodedText) => validarTokenQR(decodedText),
      () => {}
    );
    camaraActiva = true;
    setEstadoCamara('Cámara activa. Apunta al código QR.');
  } catch (err) {
    console.error(err);
    camaraActiva = false;
    setEstadoCamara('No se pudo iniciar la cámara.');
    mostrarModalScan({
      tipo: 'error',
      estado: 'Cámara no disponible',
      titulo: 'No se pudo abrir la cámara',
      datos: [],
      mensaje: 'Revisa los permisos del navegador y vuelve a intentarlo.',
      boton: 'Entendido'
    });
  }
}

async function detenerCamara() {
  try {
    if (html5QrCode && html5QrCode.isScanning) {
      await html5QrCode.stop();
    }
    camaraActiva = false;
    setEstadoCamara('Cámara detenida.');
  } catch (err) {
    console.error(err);
    camaraActiva = false;
    setEstadoCamara('Cámara detenida.');
  }
}

btnIniciar.addEventListener('click', iniciarCamara);
btnDetener.addEventListener('click', detenerCamara);

/* -------------------- Lista manual / PIN -------------------- */
async function cargarListaManual() {
  const { data, error } = await supabaseClient
    .from('invitados')
    .select('id, nombre_contacto, apellido_familia, pases_asignados, usado, fecha_uso, estado, token_qr')
    .order('apellido_familia', { ascending: true });

  if (error) {
    console.error(error);
    listaManual.innerHTML = '<p class="error-msg">No se pudo cargar la lista. Revisa la conexión.</p>';
    return;
  }
  invitadosCache = data || [];
  renderListaManual();
}

function renderListaManual() {
  const q = normalizarTexto(buscarManual.value);
  const filtrados = invitadosCache.filter(item => {
    const nombre = `${item.apellido_familia || ''} ${item.nombre_contacto || ''}`;
    return normalizarTexto(nombre).includes(q);
  });

  if (!filtrados.length) {
    listaManual.innerHTML = '<p style="font-size:0.84rem;color:#777;padding:10px 0;">Sin coincidencias.</p>';
    return;
  }

  listaManual.innerHTML = filtrados.map(item => {
    const estado = (item.estado || (item.usado ? 'confirmado' : 'confirmado')).toLowerCase();
    const esDeclinado = estado === 'declinado';
    const yaIngreso = !!item.usado;
    const token = item.token_qr || '';

    let estadoHtml = '';
    if (esDeclinado) {
      estadoHtml = '<span class="badge badge-no">No asistirá</span>';
    } else if (yaIngreso) {
      estadoHtml = '<span class="badge badge-ok">Ingresó</span>';
    } else {
      estadoHtml = '<span class="badge badge-pend">Pendiente</span>';
    }

    const btnQR = (!esDeclinado && token)
      ? `<button class="btn btn-secundario" style="width:auto;padding:6px 10px;margin:0;font-size:0.74rem;" data-accion="verqr" data-token="${escapeHtml(token)}" data-familia="${escapeHtml(item.apellido_familia || '')}" data-pases="${escapeHtml(item.pases_asignados ?? '')}">Ver QR</button>`
      : '';

    const btnIngreso = (!esDeclinado && !yaIngreso)
      ? `<button class="btn" style="width:auto;padding:6px 10px;margin:0;font-size:0.74rem;" data-accion="autorizar" data-id="${escapeHtml(item.id)}" data-familia="${escapeHtml(item.apellido_familia || '')}" data-pases="${escapeHtml(item.pases_asignados ?? '')}">Ingresar</button>`
      : '';

    return `
      <div class="fila-manual">
        <div class="fila-info">
          <span class="fila-nombre"><strong>Familia ${escapeHtml(item.apellido_familia || '—')}</strong></span>
          <span class="fila-detalle">${escapeHtml(String(item.pases_asignados ?? 0))} ${Number(item.pases_asignados) === 1 ? 'persona' : 'personas'}</span>
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; justify-content:flex-end;">
          ${estadoHtml}
          ${btnQR}
          ${btnIngreso}
        </div>
      </div>
    `;
  }).join('');
}

function abrirModalManual({ id, familia, pases }) {
  const pin = document.getElementById('pinPuerta').value.trim();
  if (!pin) {
    mostrarModalScan({
      tipo: 'warn',
      estado: 'PIN requerido',
      titulo: 'Falta el PIN',
      datos: [],
      mensaje: 'Ingresa el PIN de staff antes de autorizar un acceso manual.',
      boton: 'Entendido'
    });
    return;
  }

  accionManualPendiente = { id, familia, pases, pin };
  manualModalTexto.textContent = `Vas a autorizar el ingreso manual de la Familia ${familia} (${pases} ${Number(pases) === 1 ? 'persona' : 'personas'}).`;
  manualNota.value = '';
  manualModalOverlay.classList.add('visible');
  manualModalOverlay.setAttribute('aria-hidden', 'false');
  setTimeout(() => manualNota.focus(), 100);
}

function cerrarModalManual() {
  manualModalOverlay.classList.remove('visible');
  manualModalOverlay.setAttribute('aria-hidden', 'true');
  accionManualPendiente = null;
}

async function confirmarAccesoManual() {
  if (!accionManualPendiente) return;
  const { id, pin } = accionManualPendiente;
  const nota = manualNota.value.trim() || 'Ingreso manual en puerta';

  manualModalConfirmar.disabled = true;
  manualModalConfirmar.textContent = 'Autorizando...';

  try {
    const { data, error } = await supabaseClient.rpc('acceso_manual_pin', {
      p_id: id,
      p_pin: pin,
      p_nota: nota
    });

    if (error) throw error;

    cerrarModalManual();

    if (data.ok) {
      mostrarModalScan({
        tipo: 'ok',
        estado: 'Acceso manual autorizado',
        titulo: 'Ingreso registrado',
        datos: [
          { label: 'Familia', value: `Familia ${data.familia || '—'}` },
          { label: 'Personas', value: `${data.pases ?? '—'} ${Number(data.pases) === 1 ? 'persona' : 'personas'}` },
          { label: 'Hora de registro', value: formatearFechaHora(new Date().toISOString()) }
        ],
        mensaje: 'El acceso manual se registró correctamente.',
        boton: 'Listo'
      });
      await cargarListaManual();
    } else {
      mostrarModalScan({
        tipo: 'error',
        estado: 'No autorizado',
        titulo: 'No se pudo autorizar',
        datos: [],
        mensaje: data.mensaje || 'No fue posible autorizar el acceso.',
        boton: 'Entendido'
      });
    }
  } catch (err) {
    console.error(err);
    cerrarModalManual();
    mostrarModalScan({
      tipo: 'error',
      estado: 'Error',
      titulo: 'Error al autorizar',
      datos: [],
      mensaje: 'Ocurrió un error al registrar el acceso manual. Verifica la conexión o el PIN.',
      boton: 'Entendido'
    });
  } finally {
    manualModalConfirmar.disabled = false;
    manualModalConfirmar.textContent = 'Autorizar ingreso';
  }
}

manualModalCancelar.addEventListener('click', cerrarModalManual);
manualModalConfirmar.addEventListener('click', confirmarAccesoManual);
manualModalOverlay.addEventListener('click', (e) => {
  if (e.target === manualModalOverlay) cerrarModalManual();
});

listaManual.addEventListener('click', (e) => {
  const btnQR = e.target.closest('[data-accion="verqr"]');
  if (btnQR) {
    abrirModalQR({
      token: btnQR.getAttribute('data-token'),
      familia: btnQR.getAttribute('data-familia'),
      pases: btnQR.getAttribute('data-pases')
    });
    return;
  }

  const btn = e.target.closest('[data-accion="autorizar"]');
  if (!btn) return;
  abrirModalManual({
    id: btn.getAttribute('data-id'),
    familia: btn.getAttribute('data-familia'),
    pases: btn.getAttribute('data-pases')
  });
});

buscarManual.addEventListener('input', renderListaManual);
cargarListaManual();
