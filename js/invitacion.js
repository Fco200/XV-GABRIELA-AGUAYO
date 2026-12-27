const STORAGE_KEY = 'xv_gabriela_respuesta';

const vistaFormulario = document.getElementById('vistaFormulario');
const vistaInvitacion = document.getElementById('vistaInvitacion');
const vistaDeclinado = document.getElementById('vistaDeclinado');
const form = document.getElementById('formConfirmacion');
const mensajeError = document.getElementById('mensajeError');
const btnConfirmar = document.getElementById('btnConfirmar');
const btnDeclinar = document.getElementById('btnDeclinar');
const btnDescargar = document.getElementById('btnDescargar');

/* -------------------- Utilidades -------------------- */
function normalizarFamilia(str) {
  return (str || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function mostrarError(msg) {
  mensajeError.textContent = msg;
  mensajeError.classList.remove('oculto');
}

function limpiarError() {
  mensajeError.textContent = '';
  mensajeError.classList.add('oculto');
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
    setTimeout(() => toast.remove(), 300);
  }, 4200);
}

function mostrarModalAviso({ titulo, mensaje, tipo = 'warn', boton = 'Entendido' }) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card modal-card--${tipo}" role="dialog" aria-modal="true" aria-label="${escapeHtml(titulo)}">
      <div class="modal-icono modal-icono--${tipo}">
        ${iconoModal(tipo)}
      </div>
      <h3 class="modal-titulo">${escapeHtml(titulo)}</h3>
      <p class="modal-mensaje">${escapeHtml(mensaje)}</p>
      <button type="button" class="btn modal-btn" id="modalBtnCerrar">${escapeHtml(boton)}</button>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--visible'));

  const cerrar = () => {
    overlay.classList.remove('modal-overlay--visible');
    setTimeout(() => overlay.remove(), 250);
  };
  overlay.querySelector('#modalBtnCerrar').addEventListener('click', cerrar);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) cerrar(); });
}

function iconoModal(tipo) {
  const color = tipo === 'ok' ? '#1f7a4a' : tipo === 'error' ? '#8b2e2e' : '#a07a2a';
  if (tipo === 'ok') {
    return `<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg>`;
  }
  if (tipo === 'error') {
    return `<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></svg>`;
  }
  return `<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/><circle cx="12" cy="16.5" r="0.7" fill="${color}"/></svg>`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function setBotonesCargando(cargando, textoConfirmar) {
  btnConfirmar.disabled = cargando;
  btnDeclinar.disabled = cargando;
  btnConfirmar.textContent = cargando ? (textoConfirmar || 'Guardando...') : 'Confirmar asistencia';
  btnDeclinar.textContent = cargando ? 'Espera...' : 'No podré asistir';
}

function guardarRespuestaLocal(payload) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function leerRespuestaLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function obtenerDatosFormulario() {
  const apellido_familia = document.getElementById('apellidoFamilia').value.trim();
  const pases_asignados = parseInt(document.getElementById('pases').value, 10);
  return { apellido_familia, pases_asignados };
}

function validarFormularioBase({ requierePases }) {
  const { apellido_familia, pases_asignados } = obtenerDatosFormulario();

  if (!apellido_familia) {
    mostrarError('Escribe los apellidos de la familia.');
    return null;
  }
  if (apellido_familia.length < 2) {
    mostrarError('El apellido de la familia es muy corto.');
    return null;
  }
  if (requierePases && (!Number.isFinite(pases_asignados) || pases_asignados < 1 || pases_asignados > 6)) {
    mostrarError('Selecciona un número de personas válido (1 a 6).');
    return null;
  }
  return { apellido_familia, pases_asignados };
}

async function verificarDuplicado(apellidoFamilia) {
  const apellidoNormalizado = normalizarFamilia(apellidoFamilia);
  const { data, error } = await supabaseClient
    .from('invitados')
    .select('id, apellido_familia, estado');

  if (error) throw error;

  const existente = (data || []).find(r => normalizarFamilia(r.apellido_familia) === apellidoNormalizado);
  return existente || null;
}

/* -------------------- QR & Render -------------------- */
function esperarImagen(img, timeout = 2500) {
  return new Promise((resolve) => {
    if (!img) { resolve(false); return; }
    if (img.complete && img.naturalWidth > 0) { resolve(true); return; }

    let listo = false;
    const terminar = (ok) => {
      if (listo) return;
      listo = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };
    const timer = setTimeout(() => terminar(img.complete && img.naturalWidth > 0), timeout);
    img.onload = () => terminar(true);
    img.onerror = () => terminar(false);

    // Si ya tiene src pero el navegador no disparó evento
    if (img.src && img.complete) terminar(img.naturalWidth > 0);
  });
}

async function asegurarQRComoImagen(contenedor, tam = 150) {
  const canvas = contenedor.querySelector('canvas');
  let img = contenedor.querySelector('img');

  // Si no hay canvas ni img, no hay nada que hacer
  if (!canvas && !img) return null;

  // Obtener dataURL confiable
  let dataUrl = '';
  if (canvas) {
    try { dataUrl = canvas.toDataURL('image/png'); } catch (_) {}
  }
  if (!dataUrl && img && img.src && img.src.startsWith('data:image')) {
    dataUrl = img.src;
  }

  // Si aún no hay dataURL, esperar un poco por qrcodejs
  if (!dataUrl && canvas) {
    await new Promise(r => setTimeout(r, 150));
    try { dataUrl = canvas.toDataURL('image/png'); } catch (_) {}
  }

  if (!dataUrl) return img || null;

  // Reemplazar contenido por UNA sola imagen (evita canvas+img duplicados)
  contenedor.innerHTML = '';
  img = document.createElement('img');
  img.alt = 'Código QR de invitación';
  img.src = dataUrl;
  img.width = tam;
  img.height = tam;
  img.style.display = 'block';
  img.style.width = tam + 'px';
  img.style.height = tam + 'px';
  img.setAttribute('draggable', 'false');
  contenedor.appendChild(img);

  await esperarImagen(img, 3000);

  // decode() ayuda en móviles (iPhone/Safari)
  if (img.decode) {
    try { await img.decode(); } catch (_) {}
  }

  return img;
}

function esperarQR(contenedor, timeout = 2500) {
  return new Promise((resolve) => {
    const inicio = Date.now();
    const revisar = () => {
      const canvas = contenedor.querySelector('canvas');
      const img = contenedor.querySelector('img');
      const listoCanvas = !!(canvas && canvas.width > 0);
      const listoImg = !!(img && img.src && img.src.startsWith('data:image') && img.complete && img.naturalWidth > 0);
      if (listoCanvas || listoImg) { resolve(true); return; }
      if (Date.now() - inicio >= timeout) { resolve(false); return; }
      setTimeout(revisar, 60);
    };
    revisar();
  });
}

async function mostrarInvitacionConQR(registro) {
  document.getElementById('invFamilia').textContent = `Familia ${registro.apellido_familia}`;
  const pases = Number(registro.pases_asignados) || 0;
  document.getElementById('invPases').textContent =
    pases === 1 ? 'Válido para 1 persona' : `Válido para ${pases} personas`;

  const qrContenedor = document.getElementById('qrCanvas');
  qrContenedor.innerHTML = '';

  if (typeof QRCode === 'function') {
    new QRCode(qrContenedor, {
      text: registro.token_qr,
      width: 150,
      height: 150,
      colorDark: '#2c2320',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.H
    });
  } else {
    qrContenedor.innerHTML = `<p class="error-msg">No se pudo cargar el generador de QR.</p>`;
  }

  // Esperar render y convertir a una sola imagen estable (mejor para descarga en iPhone)
  await esperarQR(qrContenedor, 2500);
  await asegurarQRComoImagen(qrContenedor, 150);

  vistaFormulario.classList.add('oculto');
  vistaDeclinado.classList.add('oculto');
  vistaInvitacion.classList.remove('oculto');
  iniciarContador();
}

function mostrarDeclinado(apellido) {
  const texto = document.getElementById('textoDeclinado');
  if (apellido) {
    texto.textContent = `Lamentamos que no puedas acompañarnos, Familia ${apellido}. Gracias por avisarnos; tu cariño siempre estará presente en este día tan especial.`;
  }
  vistaFormulario.classList.add('oculto');
  vistaInvitacion.classList.add('oculto');
  vistaDeclinado.classList.remove('oculto');
}

/* -------------------- Flujos -------------------- */
async function obtenerTotalConfirmados() {
  const { data, error } = await supabaseClient
    .from('invitados')
    .select('id, estado');
  if (error) throw error;
  return (data || []).filter(r => (r.estado || 'confirmado') !== 'declinado').length;
}

async function confirmarAsistencia() {
  limpiarError();
  const datos = validarFormularioBase({ requierePases: true });
  if (!datos) return;

  setBotonesCargando(true, 'Confirmando...');
  try {
    const limite = typeof LIMITE_INVITACIONES !== 'undefined' ? LIMITE_INVITACIONES : 100;
    const totalConfirmados = await obtenerTotalConfirmados();
    if (totalConfirmados >= limite) {
      mostrarModalAviso({
        titulo: 'Cupo completo',
        mensaje: `Ya se alcanzó el límite de ${limite} invitaciones confirmadas. Por favor contacta a los organizadores.`,
        tipo: 'warn',
        boton: 'Entendido'
      });
      return;
    }

    const existente = await verificarDuplicado(datos.apellido_familia);
    if (existente) {
      mostrarModalAviso({
        titulo: 'Esta familia ya respondió',
        mensaje: `La familia "${existente.apellido_familia}" ya tiene una respuesta registrada. Si necesitas ayuda, contacta a los organizadores.`,
        tipo: 'warn',
        boton: 'Entendido'
      });
      return;
    }

    const { data, error } = await supabaseClient
      .from('invitados')
      .insert([{
        nombre_contacto: datos.apellido_familia,
        apellido_familia: datos.apellido_familia,
        pases_asignados: datos.pases_asignados,
        estado: 'confirmado'
      }])
      .select()
      .single();

    if (error) throw error;

    const payload = {
      estado: 'confirmado',
      apellido_familia: data.apellido_familia,
      pases_asignados: data.pases_asignados,
      token_qr: data.token_qr,
      respondido: true
    };
    guardarRespuestaLocal(payload);
    await mostrarInvitacionConQR(data);
    mostrarToast('¡Asistencia confirmada! Tu invitación está lista.', 'ok');
  } catch (err) {
    console.error(err);
    mostrarError('No se pudo guardar tu confirmación. Revisa tu conexión e intenta de nuevo.');
    mostrarToast('Ocurrió un error al guardar. Intenta de nuevo.', 'error');
  } finally {
    setBotonesCargando(false);
  }
}

async function declinarAsistencia() {
  limpiarError();
  const datos = validarFormularioBase({ requierePases: false });
  if (!datos) return;

  setBotonesCargando(true, 'Guardando respuesta...');
  try {
    const existente = await verificarDuplicado(datos.apellido_familia);
    if (existente) {
      mostrarModalAviso({
        titulo: 'Esta familia ya respondió',
        mensaje: `La familia "${existente.apellido_familia}" ya tiene una respuesta registrada. Si necesitas ayuda, contacta a los organizadores.`,
        tipo: 'warn',
        boton: 'Entendido'
      });
      return;
    }

    const { data, error } = await supabaseClient
      .from('invitados')
      .insert([{
        nombre_contacto: datos.apellido_familia,
        apellido_familia: datos.apellido_familia,
        pases_asignados: 0,
        estado: 'declinado'
      }])
      .select()
      .single();

    if (error) throw error;

    guardarRespuestaLocal({
      estado: 'declinado',
      apellido_familia: data.apellido_familia,
      pases_asignados: 0,
      respondido: true
    });
    mostrarDeclinado(data.apellido_familia);
  } catch (err) {
    console.error(err);
    mostrarError('No se pudo guardar tu respuesta. Revisa tu conexión e intenta de nuevo.');
    mostrarToast('Ocurrió un error al guardar. Intenta de nuevo.', 'error');
  } finally {
    setBotonesCargando(false);
  }
}

/* -------------------- Descarga -------------------- */
async function descargarInvitacion() {
  if (typeof html2canvas !== 'function') {
    mostrarToast('No se pudo cargar el módulo de descarga. Recarga la página.', 'error');
    return;
  }

  const tarjeta = document.getElementById('tarjetaDescargable');
  const qrContenedor = document.getElementById('qrCanvas');
  const btn = btnDescargar;
  const textoOriginal = btn.textContent;

  btn.disabled = true;
  btn.textContent = 'Preparando descarga...';

  try {
    // Asegurar que el QR exista y sea una sola imagen dataURL (clave para iPhone)
    await esperarQR(qrContenedor, 3000);
    await asegurarQRComoImagen(qrContenedor, 150);

    // Esperar a que la imagen final esté decodificada
    const imgQR = qrContenedor.querySelector('img');
    if (imgQR) {
      await esperarImagen(imgQR, 3000);
      if (imgQR.decode) {
        try { await imgQR.decode(); } catch (_) {}
      }
    }

    // Pequeña pausa para que el navegador asiente el layout
    await new Promise(r => setTimeout(r, 200));

    const captura = await html2canvas(tarjeta, {
      scale: 3,
      backgroundColor: '#fcfaf7',
      useCORS: true,
      allowTaint: true,
      logging: false,
      onclone: (docClonado) => {
        const cont = docClonado.getElementById('qrCanvas');
        if (cont) {
          // Dejar solo una imagen QR visible en el clon
          const imgs = cont.querySelectorAll('img');
          const canvases = cont.querySelectorAll('canvas');
          canvases.forEach(c => c.remove());
          imgs.forEach((img, idx) => {
            if (idx === 0) {
              img.style.display = 'block';
              img.style.width = '150px';
              img.style.height = '150px';
            } else {
              img.remove();
            }
          });
        }
      }
    });

    const link = document.createElement('a');
    const familia = (document.getElementById('invFamilia').textContent || 'Familia').trim().replace(/\s+/g, '_');
    link.download = `Invitacion_XV_${familia}.png`;
    link.href = captura.toDataURL('image/png');
    link.click();
    mostrarToast('Invitación descargada correctamente.', 'ok');
  } catch (err) {
    console.error(err);
    mostrarToast('No se pudo descargar la invitación. Intenta hacer captura de pantalla.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = textoOriginal;
  }
}

/* -------------------- Cuenta regresiva -------------------- */
let contadorInterval = null;

function obtenerFechaEvento() {
  if (typeof EVENTO_FECHA_ISO !== 'undefined' && EVENTO_FECHA_ISO) {
    const d = new Date(EVENTO_FECHA_ISO);
    if (!Number.isNaN(d.getTime())) return d;
  }
  // Fallback: 16 enero 2027 21:00:00 hora local
  return new Date(2027, 0, 16, 21, 0, 0);
}

function actualizarContador() {
  const fechaEvento = obtenerFechaEvento();
  const ahora = new Date();
  let diff = fechaEvento - ahora;

  const diasEl = document.getElementById('countDias');
  const horasEl = document.getElementById('countHoras');
  const minEl = document.getElementById('countMinutos');
  const segEl = document.getElementById('countSegundos');
  const msgEl = document.getElementById('contadorMensaje');
  if (!diasEl || !horasEl || !minEl || !segEl) return;

  if (diff <= 0) {
    diasEl.textContent = '0';
    horasEl.textContent = '00';
    minEl.textContent = '00';
    segEl.textContent = '00';
    if (msgEl) msgEl.classList.remove('oculto');
    if (contadorInterval) { clearInterval(contadorInterval); contadorInterval = null; }
    return;
  }

  const totalSeg = Math.floor(diff / 1000);
  const dias = Math.floor(totalSeg / 86400);
  const horas = Math.floor((totalSeg % 86400) / 3600);
  const minutos = Math.floor((totalSeg % 3600) / 60);
  const segundos = totalSeg % 60;

  diasEl.textContent = String(dias);
  horasEl.textContent = String(horas).padStart(2, '0');
  minEl.textContent = String(minutos).padStart(2, '0');
  segEl.textContent = String(segundos).padStart(2, '0');
  if (msgEl) msgEl.classList.add('oculto');
}

function iniciarContador() {
  actualizarContador();
  if (contadorInterval) clearInterval(contadorInterval);
  contadorInterval = setInterval(actualizarContador, 1000);
}

/* -------------------- Inicialización -------------------- */
function aplicarDatosEvento() {
  const horaEl = document.getElementById('invHora');
  const lugarEl = document.getElementById('invLugar');
  const dirEl = document.getElementById('invDireccion');
  if (horaEl && typeof EVENTO_HORA !== 'undefined') horaEl.textContent = EVENTO_HORA;
  if (lugarEl && typeof EVENTO_LUGAR !== 'undefined') lugarEl.textContent = EVENTO_LUGAR;
  if (dirEl && typeof EVENTO_DIRECCION !== 'undefined') dirEl.textContent = EVENTO_DIRECCION;
}

async function restaurarEstado() {
  const guardado = leerRespuestaLocal();
  if (!guardado || !guardado.respondido) return;

  if (guardado.estado === 'declinado') {
    mostrarDeclinado(guardado.apellido_familia);
    return;
  }

  if (guardado.estado === 'confirmado' && guardado.token_qr) {
    await mostrarInvitacionConQR({
      apellido_familia: guardado.apellido_familia,
      pases_asignados: guardado.pases_asignados,
      token_qr: guardado.token_qr
    });
  }
}

btnConfirmar.addEventListener('click', confirmarAsistencia);
btnDeclinar.addEventListener('click', declinarAsistencia);
btnDescargar.addEventListener('click', descargarInvitacion);

// Evitar submit por Enter (usamos botones explícitos)
form.addEventListener('submit', (e) => e.preventDefault());

aplicarDatosEvento();
restaurarEstado();
