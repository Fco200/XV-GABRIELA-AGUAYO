/* ==========================================================================
   Utilidades compartidas (creador, boleto y panel de administración)
   - Sin almacenamiento local, sin filtros de respuesta, sin alert() nativo.
   ========================================================================== */

/** Escapa texto antes de inyectarlo en HTML. */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Formatea fecha/hora legible en español (México). */
function formatearFechaHora(valor) {
  if (!valor) return '—';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);
  return fecha.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
}

/** Nombre legible del tipo de invitado. */
function etiquetaTipo(tipo) {
  return tipo === 'amigo' ? 'Amigo' : 'Familia';
}

/** Etiqueta del pase según el tipo. */
function etiquetaPase(tipo) {
  return tipo === 'amigo' ? 'Pase de amigo' : 'Pase familiar';
}

/** Texto "Válido para N personas". */
function textoPases(pases) {
  const n = Number(pases) || 0;
  return n === 1 ? 'Válido para 1 persona' : `Válido para ${n} personas`;
}

/** Construye la URL pública del boleto a partir del token QR. */
function construirEnlaceBoleto(token) {
  if (!token) return '';
  const base = (typeof BASE_URL !== 'undefined' && BASE_URL)
    ? String(BASE_URL).replace(/\/+$/, '')
    : `${window.location.origin}${window.location.pathname.replace(/\/[^/]*$/, '')}`;
  const archivo = (typeof BOLETO_PATH !== 'undefined' && BOLETO_PATH) ? BOLETO_PATH : 'boleto.html';
  return `${base}/${archivo}?token=${encodeURIComponent(token)}`;
}

/** Mensaje elegante prearmado para WhatsApp. */
function mensajeWhatsApp({ nombre, tipo, pases, enlace }) {
  const saludo = etiquetaTipo(tipo);
  const lineas = [
    `¡Hola, ${nombre}! 💙✨`,
    '',
    `Con mucha alegría te compartimos el pase digital para celebrar los XV Años de ${typeof EVENTO_NOMBRE !== 'undefined' ? EVENTO_NOMBRE : 'Gabriela Aguayo'}.`,
    '',
    `🎟️ ${saludo}: ${nombre}`,
    `👥 ${textoPases(pases)}`,
    `📅 ${typeof EVENTO_FECHA_TEXTO !== 'undefined' ? EVENTO_FECHA_TEXTO : '16 de enero del 2027'} · ${typeof EVENTO_HORA !== 'undefined' ? EVENTO_HORA : '9:00 PM'}`,
    `📍 ${typeof EVENTO_LUGAR !== 'undefined' ? EVENTO_LUGAR : 'Salón Eventos Mayer'}`,
    '',
    `Tu boleto con código QR: ${enlace}`,
    '',
    '⚠️ Este código QR es de un solo uso y es tu único pase de acceso. No lo compartas con nadie y preséntalo en recepción junto con tu número de pases.',
    '',
    '¡Te esperamos para hacer de este día algo inolvidable! 🤍'
  ];
  return lineas.join('\n');
}

/**
 * Abre WhatsApp con el mensaje prearmado. Si no hay teléfono, abre el
 * selector de contacto de wa.me (https://wa.me/?text=...).
 */
function abrirWhatsApp({ telefono, nombre, tipo, pases, enlace }) {
  const limpio = String(telefono || '').replace(/\D/g, '');
  const numero = limpio ? (limpio.startsWith('52') && limpio.length === 12 ? limpio : `52${limpio}`) : '';
  const texto = mensajeWhatsApp({ nombre, tipo, pases, enlace });
  const url = `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** Toast visual (reemplaza cualquier alert()). */
function mostrarToast(mensaje, tipo = 'info') {
  const contenedor = document.getElementById('toastContainer');
  if (!contenedor) return;
  const toast = document.createElement('div');
  toast.className = `toast toast--${tipo}`;
  const icono = tipo === 'ok' ? '✓' : tipo === 'error' ? '!' : 'i';
  toast.innerHTML = `
    <span class="toast-icono">${icono}</span>
    <span class="toast-texto">${escapeHtml(mensaje)}</span>
  `;
  contenedor.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('toast--visible'));
  setTimeout(() => {
    toast.classList.remove('toast--visible');
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

/** Copia texto al portapapeles con fallback para contextos no seguros. */
async function copiarAlPortapapeles(texto) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(texto);
    return true;
  }
  const temporal = document.createElement('textarea');
  temporal.value = texto;
  temporal.style.position = 'fixed';
  temporal.style.opacity = '0';
  document.body.appendChild(temporal);
  temporal.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
  temporal.remove();
  return ok;
}

/** Espera a que una imagen esté completamente cargada/decodificada. */
function esperarImagen(img, timeout = 3000) {
  return new Promise((resolve) => {
    if (!img) { resolve(false); return; }
    if (img.complete && img.naturalWidth > 0) { resolve(true); return; }
    let terms = false;
    const fin = (ok) => {
      if (terms) return;
      terms = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };
    const timer = setTimeout(() => fin(img.complete && img.naturalWidth > 0), timeout);
    img.onload = () => fin(true);
    img.onerror = () => fin(false);
  });
}

/**
 * Renderiza el QR en `contenedor` usando qrcodejs y lo convierte en una
 * única imagen dataURL (estable para html2canvas en iOS/Safari).
 * Devuelve Promise<HTMLImageElement|null> una vez terminado el render.
 */
async function renderizarQR(contenedor, token, tam = 150) {
  if (!contenedor || !token) return null;
  contenedor.innerHTML = '';

  if (typeof QRCode !== 'function') {
    contenedor.innerHTML = '<p class="error-msg">No se pudo cargar el generador de QR.</p>';
    return null;
  }

  new QRCode(contenedor, {
    text: token,
    width: tam,
    height: tam,
    colorDark: '#2c3e50',
    colorLight: '#ffffff',
    correctLevel: QRCode.CorrectLevel.H
  });

  // Esperar a que qrcodejs pinte el canvas (o img en algunos navegadores)
  const inicio = Date.now();
  let dataUrl = '';
  while (Date.now() - inicio < 3000) {
    const canvas = contenedor.querySelector('canvas');
    const img = contenedor.querySelector('img');
    if (canvas && canvas.width > 0) {
      try { dataUrl = canvas.toDataURL('image/png'); } catch (_) {}
    }
    if (!dataUrl && img && img.src && img.src.startsWith('data:image')) {
      dataUrl = img.src;
    }
    if (dataUrl) break;
    await new Promise((r) => setTimeout(r, 50));
  }

  if (!dataUrl) return null;

  // Una sola imagen: evita canvas + img duplicados al capturar
  contenedor.innerHTML = '';
  const img = document.createElement('img');
  img.alt = 'Código QR del pase';
  img.src = dataUrl;
  img.width = tam;
  img.height = tam;
  img.setAttribute('draggable', 'false');
  contenedor.appendChild(img);

  await esperarImagen(img, 3000);
  if (img.decode) {
    try { await img.decode(); } catch (_) {}
  }
  return img;
}

/**
 * Descarga la tarjeta del boleto como PNG usando html2canvas.
 * Espera a que el QR termine de renderizarse antes de capturar.
 */
async function descargarBoletoPNG({ tarjeta, contenedorQR, token, nombreArchivo, btn }) {
  if (typeof html2canvas !== 'function') {
    mostrarToast('No se pudo cargar el módulo de descarga. Recarga la página.', 'error');
    return;
  }
  if (!tarjeta || !contenedorQR || !token) {
    mostrarToast('El boleto todavía no está listo para descargar.', 'error');
    return;
  }

  const textoOriginal = btn ? btn.textContent : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Preparando descarga...';
  }

  try {
    // Asegura QR renderizado como imagen única antes de capturar
    await renderizarQR(contenedorQR, token, 150);
    await new Promise((r) => setTimeout(r, 150));

    const captura = await html2canvas(tarjeta, {
      scale: 3,
      backgroundColor: '#fcfaf7',
      useCORS: true,
      allowTaint: true,
      logging: false,
      onclone: (docClonado) => {
        const cont = docClonado.getElementById(contenedorQR.id);
        if (!cont) return;
        cont.querySelectorAll('canvas').forEach((c) => c.remove());
        const imgs = cont.querySelectorAll('img');
        imgs.forEach((im, idx) => {
          if (idx !== 0) im.remove();
        });
      }
    });

    const enlace = document.createElement('a');
    enlace.download = nombreArchivo || 'Boleto_XV_Gabriela_Aguayo.png';
    enlace.href = captura.toDataURL('image/png');
    enlace.click();
    mostrarToast('Boleto descargado correctamente.', 'ok');
  } catch (err) {
    console.error('Error al descargar boleto:', err);
    mostrarToast('No se pudo descargar el boleto. Intenta tomando captura de pantalla.', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = textoOriginal;
    }
  }
}
