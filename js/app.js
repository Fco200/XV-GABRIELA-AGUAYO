/* ==========================================================================
   CREADOR DE PASES (index.html)
   Inserta un invitado nuevo en public.invitados con token_qr único y muestra
   el enlace público del boleto + acciones de copia / WhatsApp / descarga PNG.
   ========================================================================== */

const formPase = document.getElementById('formPase');
const btnGenerar = document.getElementById('btnGenerar');
const btnCopiar = document.getElementById('btnCopiar');
const btnWhatsApp = document.getElementById('btnWhatsApp');
const btnDescargar = document.getElementById('btnDescargar');
const btnNuevo = document.getElementById('btnNuevo');
const mensajeError = document.getElementById('mensajeError');
const vistaFormulario = document.getElementById('vistaFormulario');
const vistaResultado = document.getElementById('vistaResultado');
const enlaceGeneradoInput = document.getElementById('enlaceGenerado');

/** Último registro generado en esta sesión (solo en memoria). */
let paseActual = null;

function mostrarError(msg) {
  mensajeError.textContent = msg;
  mensajeError.classList.remove('oculto');
}

function limpiarError() {
  mensajeError.textContent = '';
  mensajeError.classList.add('oculto');
}

function setCargando(cargando) {
  btnGenerar.disabled = cargando;
  btnGenerar.textContent = cargando ? 'Generando pase...' : 'Generar pase y enlace';
}

/** Aplica los datos del evento (config.js) al preview del boleto. */
function aplicarDatosEvento() {
  const asignar = (id, valor) => {
    const el = document.getElementById(id);
    if (el && typeof valor !== 'undefined') el.textContent = valor;
  };
  asignar('prevSubtitulo', typeof EVENTO_TITULO !== 'undefined' ? EVENTO_TITULO : 'Mis XV Años');
  const nombreEvento = (typeof EVENTO_NOMBRE !== 'undefined' ? EVENTO_NOMBRE : 'Gabriela Aguayo').trim();
  const partesNombre = nombreEvento.split(/\s+/);
  const nombreHtml = partesNombre.length > 1
    ? `${escapeHtml(partesNombre[0])}<br><span>${escapeHtml(partesNombre.slice(1).join(' '))}</span>`
    : escapeHtml(nombreEvento);
  const elNombreEvento = document.getElementById('prevNombreEvento');
  if (elNombreEvento) elNombreEvento.innerHTML = nombreHtml;
  asignar('prevFecha', typeof EVENTO_FECHA_TEXTO !== 'undefined' ? EVENTO_FECHA_TEXTO : '16 de enero del 2027');
  asignar('prevHora', typeof EVENTO_HORA !== 'undefined' ? EVENTO_HORA : '9:00 PM');
  asignar('prevLugar', typeof EVENTO_LUGAR !== 'undefined' ? EVENTO_LUGAR : 'Salón Eventos Mayer');
  asignar('prevDireccion', typeof EVENTO_DIRECCION !== 'undefined' ? EVENTO_DIRECCION : '');
}

function leerFormulario() {
  const tipo = formPase.querySelector('input[name="tipoInvitado"]:checked')?.value || 'familia';
  const apellido_familia = document.getElementById('apellidoFamilia').value.trim();
  const pases_asignados = parseInt(document.getElementById('pases').value, 10);
  const telefono = document.getElementById('telefono').value.replace(/\D/g, '').trim();

  if (tipo !== 'familia' && tipo !== 'amigo') {
    mostrarError('Selecciona un tipo de invitado válido.');
    return null;
  }
  if (!apellido_familia || apellido_familia.length < 2) {
    mostrarError('Escribe el nombre o apellido del invitado.');
    return null;
  }
  if (!Number.isFinite(pases_asignados) || pases_asignados < 1 || pases_asignados > 20) {
    mostrarError('El número de pases debe ser al menos 1 (máximo 20).');
    return null;
  }
  if (telefono && telefono.length !== 10) {
    mostrarError('El teléfono WhatsApp debe tener 10 dígitos o dejarse vacío.');
    return null;
  }

  return {
    tipo,
    apellido_familia,
    pases_asignados,
    telefono: telefono || null
  };
}

/** Muestra la vista previa con el QR y los datos del pase generado. */
async function mostrarResultado(registro, enlace) {
  document.getElementById('prevTipoLabel').textContent = etiquetaTipo(registro.tipo);
  document.getElementById('prevNombre').textContent = registro.apellido_familia;
  document.getElementById('prevPases').textContent = textoPases(registro.pases_asignados);
  enlaceGeneradoInput.value = enlace;

  vistaFormulario.classList.add('oculto');
  vistaResultado.classList.remove('oculto');

  // Renderizar QR y esperar a que termine antes de habilitar la descarga
  await renderizarQR(document.getElementById('qrCanvas'), registro.token_qr, 150);
}

async function generarPase(e) {
  e.preventDefault();
  limpiarError();
  const datos = leerFormulario();
  if (!datos) return;

  setCargando(true);
  try {
    const token_qr = crypto.randomUUID(); // Token único intransferible

    const { data, error } = await supabaseClient
      .from('invitados')
      .insert([{
        tipo: datos.tipo,
        apellido_familia: datos.apellido_familia,
        pases_asignados: datos.pases_asignados,
        telefono: datos.telefono,
        token_qr,
        estado: 'confirmado',
        usado: false
      }])
      .select()
      .single();

    // Error de Supabase (RLS, esquema, conexión con la BD, etc.)
    if (error) {
      console.error('Error de Supabase al generar pase:', error);
      const detalle = error.message ? ` Detalle: ${error.message}` : '';
      mostrarError(`No se pudo guardar el pase en la base de datos.${detalle}`);
      mostrarToast('Error de Supabase al guardar el pase.', 'error');
      return;
    }

    const enlace = construirEnlaceBoleto(data.token_qr);
    paseActual = { ...data, enlace };

    await mostrarResultado(paseActual, enlace);
    mostrarToast('Pase generado correctamente.', 'ok');
  } catch (err) {
    // Error de JavaScript / ejecución (función no definida, DOM, etc.)
    console.error('Error de JS al generar pase:', err);
    const detalle = err?.message ? ` Detalle: ${err.message}` : '';
    mostrarError(`Ocurrió un error al generar el pase.${detalle}`);
    mostrarToast('Error interno al generar el pase.', 'error');
  } finally {
    setCargando(false);
  }
}

btnCopiar.addEventListener('click', async () => {
  if (!paseActual?.enlace) return;
  try {
    const ok = await copiarAlPortapapeles(paseActual.enlace);
    if (ok) {
      const txt = btnCopiar.querySelector('.btn-copiar-txt');
      txt.textContent = '¡Copiado!';
      btnCopiar.classList.add('btn-copiar--ok');
      setTimeout(() => {
        txt.textContent = 'Copiar enlace';
        btnCopiar.classList.remove('btn-copiar--ok');
      }, 2000);
      mostrarToast('Enlace copiado al portapapeles.', 'ok');
    } else {
      enlaceGeneradoInput.select();
      mostrarToast('Selecciona el enlace y cópialo manualmente.', 'info');
    }
  } catch (err) {
    console.error(err);
    mostrarToast('No se pudo copiar el enlace.', 'error');
  }
});

btnWhatsApp.addEventListener('click', () => {
  if (!paseActual) return;
  abrirWhatsApp({
    telefono: paseActual.telefono,
    nombre: paseActual.apellido_familia,
    tipo: paseActual.tipo,
    pases: paseActual.pases_asignados,
    enlace: paseActual.enlace
  });
});

btnDescargar.addEventListener('click', () => {
  if (!paseActual) return;
  const nombreArchivo = `Boleto_XV_${String(paseActual.apellido_familia).trim().replace(/\s+/g, '_')}.png`;
  descargarBoletoPNG({
    tarjeta: document.getElementById('tarjetaDescargable'),
    contenedorQR: document.getElementById('qrCanvas'),
    token: paseActual.token_qr,
    nombreArchivo,
    btn: btnDescargar
  });
});

btnNuevo.addEventListener('click', () => {
  paseActual = null;
  formPase.reset();
  limpiarError();
  vistaResultado.classList.add('oculto');
  vistaFormulario.classList.remove('oculto');
  document.getElementById('apellidoFamilia').focus();
});

formPase.addEventListener('submit', generarPase);
aplicarDatosEvento();
