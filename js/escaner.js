/* ==========================================================================
   ESCÁNER DE ACCESO DE UN SOLO USO (escaner.html)
   Acepta el token_qr directo o una URL con ?token=...
   Toda validación se delega a la RPC atómica: registrar_entrada_qr(p_token).
   ========================================================================== */

const btnIniciar = document.getElementById('btnIniciarCamara');
const btnDetener = document.getElementById('btnDetenerCamara');
const estadoCamara = document.getElementById('estadoCamara');
const btnInstalarApp = document.getElementById('btnInstalarApp');

const scanModalOverlay = document.getElementById('scanModalOverlay');
const scanModal = document.getElementById('scanModal');
const scanModalIcono = document.getElementById('scanModalIcono');
const scanModalEstado = document.getElementById('scanModalEstado');
const scanModalTitulo = document.getElementById('scanModalTitulo');
const scanModalCuerpo = document.getElementById('scanModalCuerpo');
const scanModalMensaje = document.getElementById('scanModalMensaje');
const scanModalBtn = document.getElementById('scanModalBtn');

let html5QrCode = null;
let camaraActiva = false;
let pausado = false;
let procesandoEscaneo = false;

function setEstadoCamara(texto) {
  if (estadoCamara) estadoCamara.textContent = texto;
}

/** Extrae el token_qr de un QR que contenga el UUID o la URL completa del boleto. */
function extraerTokenQR(valor) {
  const texto = String(valor || '').trim();
  if (!texto) return '';

  // Si es una URL completa, extraer ?token=...
  try {
    if (/^https?:\/\//i.test(texto)) {
      const tokenDesdeUrl = new URL(texto).searchParams.get('token');
      return (tokenDesdeUrl || '').trim();
    }
  } catch (_) {
    // Si la URL viene malformada, intentamos extraer token manualmente abajo.
  }

  // Si viene como texto con query param (sin esquema completo)
  const coincide = texto.match(/[?&]token=([^&#\s]+)/i);
  if (coincide) {
    try { return decodeURIComponent(coincide[1]).trim(); } catch (_) { return String(coincide[1] || '').trim(); }
  }

  // Token directo (UUID)
  return texto.trim();
}

/** Iconos SVG del modal según resultado. */
function iconoPorTipo(tipo) {
  if (tipo === 'ok') {
    return '<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg>';
  }
  if (tipo === 'error') {
    return '<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></svg>';
  }
  return '<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 16H3l9-16z"/><path d="M12 9v4"/><circle cx="12" cy="16.5" r="0.8" fill="currentColor"/></svg>';
}

/** Muestra el modal grande con el resultado del escaneo. */
function mostrarModalScan({ tipo, estado, titulo, datos = [], mensaje = '', boton = 'Listo / Escanear siguiente' }) {
  scanModal.className = `scan-modal scan-modal--${tipo}`;
  scanModalIcono.innerHTML = iconoPorTipo(tipo);
  scanModalEstado.textContent = estado;
  scanModalTitulo.textContent = titulo;
  scanModalBtn.textContent = boton;

  if (datos.length) {
    scanModalCuerpo.innerHTML = datos.map((d) => `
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

async function pausarEscaneo() {
  try {
    if (html5QrCode && camaraActiva && !pausado && typeof html5QrCode.pause === 'function') {
      await html5QrCode.pause(true);
      pausado = true;
    }
  } catch (err) {
    console.warn('No se pudo pausar el escáner:', err);
  }
}

async function reanudarEscaneo() {
  try {
    if (html5QrCode && camaraActiva && pausado && typeof html5QrCode.resume === 'function') {
      await html5QrCode.resume();
      pausado = false;
      setEstadoCamara('Cámara activa. Apunta al siguiente código QR.');
    }
  } catch (err) {
    console.warn('No se pudo reanudar el escáner:', err);
  }
}

function cerrarModalScan() {
  scanModalOverlay.classList.remove('visible');
  scanModalOverlay.setAttribute('aria-hidden', 'true');
  // Reactiva el escáner para el siguiente invitado solo al cerrar el modal
  procesandoEscaneo = false;
  reanudarEscaneo();
}

scanModalBtn.addEventListener('click', cerrarModalScan);
scanModalOverlay.addEventListener('click', (e) => {
  if (e.target === scanModalOverlay) cerrarModalScan();
});

/* -------------------- Validación atómica vía RPC -------------------- */
async function procesarEscaneo(valorEscaneado) {
  const token = extraerTokenQR(valorEscaneado);

  if (!token) {
    mostrarModalScan({
      tipo: 'warn',
      estado: 'INVALIDO',
      titulo: 'Código QR no válido',
      mensaje: 'El código escaneado no contiene un pase válido o fue revocado.',
      boton: 'Escanear siguiente'
    });
    return;
  }

  // Asegurar que el cliente Supabase esté inicializado antes de escanear
  if (typeof supabaseClient === 'undefined' || !supabaseClient || typeof supabaseClient.rpc !== 'function') {
    console.error('Cliente Supabase no inicializado. Revisa js/config.js y la carga del CDN de Supabase.');
    mostrarModalScan({
      tipo: 'error',
      estado: 'ERROR DE CONFIGURACIÓN',
      titulo: 'Supabase no está listo',
      mensaje: 'El cliente de Supabase no se inicializó. Recarga la página y verifica la configuración.',
      boton: 'Reintentar'
    });
    return;
  }

  try {
    // ÚNICA consulta: función RPC atómica de un solo uso
    const { data, error } = await supabaseClient.rpc('registrar_entrada_qr', { p_token: token });

    // Fallo real de red / RPC / permisos / función inexistente
    if (error) {
      console.error('Error RPC registrar_entrada_qr:', {
        message: error.message,
        details: error.details,
        code: error.code,
        hint: error.hint
      });

      // Conflicto de sobrecarga en Supabase: existen 2 funciones con mismo nombre/param
      if (error.code === 'PGRST203') {
        mostrarModalScan({
          tipo: 'error',
          estado: 'ERROR DE CONFIGURACIÓN RPC',
          titulo: 'Conflicto en la función RPC',
          mensaje: 'Hay dos funciones registrar_entrada_qr (text y uuid). En Supabase SQL Editor elimina la duplicada (deja solo p_token TEXT): DROP FUNCTION IF EXISTS public.registrar_entrada_qr(p_token uuid);',
          boton: 'Entendido'
        });
        return;
      }

      mostrarModalScan({
        tipo: 'error',
        estado: 'ERROR DE RED / RPC',
        titulo: 'No se pudo validar el QR',
        mensaje: `Fallo real al consultar la base de datos (RPC/red). ${error.message ? 'Detalle: ' + error.message : 'Verifica la conexión e inténtalo de nuevo.'}`,
        boton: 'Reintentar'
      });
      return;
    }

    // Respuesta normal de la RPC (RETURNS TABLE => puede venir como arreglo)
    const row = Array.isArray(data) ? data[0] : data;
    console.log('Respuesta RPC registrar_entrada_qr:', data, 'Fila normalizada:', row);

    const motivo = row?.motivo || (row?.ok ? 'OK' : 'INVALIDO');
    const nombre = row?.apellido_familia || '—';
    const tipo = row?.tipo === 'amigo' ? 'Amigo' : 'Familia';
    const pases = row?.pases_asignados ?? '—';
    const textoPases = `${pases} ${Number(pases) === 1 ? 'persona' : 'personas'}`;

    if (row?.ok === true || motivo === 'OK') {
      mostrarModalScan({
        tipo: 'ok',
        estado: 'ACCESO PERMITIDO',
        titulo: 'Bienvenidos',
        datos: [
          { label: 'Nombre', value: nombre },
          { label: 'Tipo', value: tipo },
          { label: 'Pases asignados', value: textoPases },
          { label: 'Registrado a las', value: formatearFechaHora(row?.fecha_uso || new Date().toISOString()) }
        ],
        mensaje: 'Pase registrado correctamente. Pueden pasar.',
        boton: 'Listo / Escanear siguiente'
      });
      return;
    }

    if (motivo === 'YA_USADO') {
      mostrarModalScan({
        tipo: 'error',
        estado: 'ACCESO DENEGADO · YA USADO',
        titulo: 'Pase ya utilizado',
        datos: [
          { label: 'Nombre', value: nombre },
          { label: 'Tipo', value: tipo },
          { label: 'Pases asignados', value: textoPases },
          { label: 'Fecha de uso original', value: formatearFechaHora(row?.fecha_uso) }
        ],
        mensaje: 'Este código QR ya fue utilizado y no puede volver a ingresar.',
        boton: 'Entendido / Siguiente'
      });
      return;
    }

    // INVALIDO (respuesta de la RPC, no un fallo de red)
    mostrarModalScan({
      tipo: 'warn',
      estado: 'ACCESO DENEGADO · INVALIDO',
      titulo: 'Código QR no válido',
      datos: [],
      mensaje: 'El código QR no corresponde a un pase activo o fue revocado.',
      boton: 'Entendido / Siguiente'
    });
  } catch (err) {
    // Excepción inesperada de JS/red (no una respuesta INVALIDO/YA_USADO de la RPC)
    console.error('Error inesperado al validar QR:', {
      message: err?.message,
      details: err?.details,
      code: err?.code,
      error: err
    });
    mostrarModalScan({
      tipo: 'error',
      estado: 'ERROR DE RED / RPC',
      titulo: 'No se pudo validar',
      mensaje: `Ocurrió un fallo real de conexión o ejecución. ${err?.message ? 'Detalle: ' + err.message : 'Intenta de nuevo.'}`,
      boton: 'Reintentar'
    });
  }
}

/* -------------------- Cámara / html5-qrcode -------------------- */
async function iniciarCamara() {
  if (typeof supabaseClient === 'undefined' || !supabaseClient) {
    mostrarModalScan({
      tipo: 'error',
      estado: 'ERROR DE CONFIGURACIÓN',
      titulo: 'Supabase no está listo',
      mensaje: 'El cliente de Supabase no se inicializó. Recarga la página y verifica la configuración.',
      boton: 'Entendido'
    });
    return;
  }
  if (!window.isSecureContext && location.hostname !== 'localhost') {
    mostrarModalScan({
      tipo: 'warn',
      estado: 'SE REQUIERE HTTPS',
      titulo: 'Conexión no segura',
      mensaje: 'Abre esta página en HTTPS para poder usar la cámara.',
      boton: 'Entendido'
    });
    return;
  }
  if (typeof Html5Qrcode !== 'function') {
    mostrarModalScan({
      tipo: 'error',
      estado: 'ERROR',
      titulo: 'Escáner no disponible',
      mensaje: 'No se pudo cargar la librería de escaneo. Recarga la página.',
      boton: 'Entendido'
    });
    return;
  }
  if (camaraActiva) {
    setEstadoCamara('La cámara ya está activa.');
    return;
  }

  if (!html5QrCode) html5QrCode = new Html5Qrcode('lector');

  try {
    setEstadoCamara('Iniciando cámara...');
    await html5QrCode.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1.0 },
      async (decodedText) => {
        if (procesandoEscaneo) return;
        procesandoEscaneo = true;
        // Pausar el escáner ANTES de llamar a Supabase para evitar doble lectura
        try {
          if (html5QrCode && camaraActiva && !pausado && typeof html5QrCode.pause === 'function') {
            html5QrCode.pause(true);
            pausado = true;
          }
        } catch (errPausa) {
          console.warn('No se pudo pausar el escáner antes de validar:', errPausa);
        }
        await procesarEscaneo(decodedText);
      },
      () => {}
    );
    camaraActiva = true;
    pausado = false;
    procesandoEscaneo = false;
    setEstadoCamara('Cámara activa. Apunta al código QR.');
  } catch (err) {
    console.error('Error al iniciar cámara:', err);
    camaraActiva = false;
    setEstadoCamara('No se pudo iniciar la cámara.');
    mostrarModalScan({
      tipo: 'error',
      estado: 'CÁMARA NO DISPONIBLE',
      titulo: 'No se pudo abrir la cámara',
      mensaje: 'Revisa los permisos del navegador y vuelve a intentarlo.',
      boton: 'Entendido'
    });
  }
}

async function detenerCamara() {
  try {
    if (html5QrCode && html5QrCode.isScanning) await html5QrCode.stop();
  } catch (err) {
    console.warn('Error al detener cámara:', err);
  }
  camaraActiva = false;
  pausado = false;
  procesandoEscaneo = false;
  setEstadoCamara('Cámara detenida.');
}

btnIniciar.addEventListener('click', iniciarCamara);
btnDetener.addEventListener('click', detenerCamara);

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

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('SW no registrado:', err);
    });
  });
}
