/* ==========================================================================
   BOLETO AISLADO DEL INVITADO (boleto.html)
   ÚNICA página que abrirán los invitados. Sin enlaces a otras secciones.
   Consulta public.invitados por token_qr (?token=...) y renderiza el pase.
   ========================================================================== */

const vistaCargando = document.getElementById('vistaCargando');
const vistaNoDisponible = document.getElementById('vistaNoDisponible');
const vistaBoleto = document.getElementById('vistaBoleto');
const btnDescargar = document.getElementById('btnDescargar');
const insigniaUsado = document.getElementById('insigniaUsado');
const insigniaUsadoFecha = document.getElementById('insigniaUsadoFecha');

let paseActual = null;

function mostrarVista(vista) {
  [vistaCargando, vistaNoDisponible, vistaBoleto].forEach((el) => el.classList.add('oculto'));
  vista.classList.remove('oculto');
}

/** Aplica los datos del evento desde config.js (sin código de vestimenta). */
function aplicarDatosEvento() {
  const asignar = (id, valor) => {
    const el = document.getElementById(id);
    if (el && typeof valor !== 'undefined') el.textContent = valor;
  };
  asignar('boletoSubtitulo', typeof EVENTO_TITULO !== 'undefined' ? EVENTO_TITULO : 'Mis XV Años');
  asignar('boletoFecha', typeof EVENTO_FECHA_TEXTO !== 'undefined' ? EVENTO_FECHA_TEXTO : '16 de enero del 2027');
  asignar('boletoHora', typeof EVENTO_HORA !== 'undefined' ? EVENTO_HORA : '9:00 PM');
  asignar('boletoLugar', typeof EVENTO_LUGAR !== 'undefined' ? EVENTO_LUGAR : 'Salón Eventos Mayer');
  asignar('boletoDireccion', typeof EVENTO_DIRECCION !== 'undefined' ? EVENTO_DIRECCION : '');

  const nombreEvento = (typeof EVENTO_NOMBRE !== 'undefined' ? EVENTO_NOMBRE : 'Gabriela Aguayo').trim();
  const partesNombre = nombreEvento.split(/\s+/);
  const elNombre = document.getElementById('boletoNombreEvento');
  if (elNombre) {
    elNombre.innerHTML = partesNombre.length > 1
      ? `${escapeHtml(partesNombre[0])}<br><span>${escapeHtml(partesNombre.slice(1).join(' '))}</span>`
      : escapeHtml(nombreEvento);
  }
}

/** Obtiene el token desde ?token=... */
function obtenerTokenDeURL() {
  const params = new URLSearchParams(window.location.search);
  return (params.get('token') || '').trim();
}

async function cargarBoleto() {
  const token = obtenerTokenDeURL();
  if (!token) {
    console.warn('Boleto sin token en la URL.');
    mostrarVista(vistaNoDisponible);
    return;
  }

  try {
    const { data, error } = await supabaseClient
      .from('invitados')
      .select('id, tipo, apellido_familia, pases_asignados, token_qr, estado, usado, fecha_uso')
      .eq('token_qr', token)
      .maybeSingle();

    if (error) throw error;

    // Sin registro o con token_qr nulo => pase no disponible / revocado
    if (!data || !data.token_qr) {
      mostrarVista(vistaNoDisponible);
      return;
    }

    paseActual = data;
    document.getElementById('boletoTipoLabel').textContent = etiquetaTipo(data.tipo);
    document.getElementById('boletoNombre').textContent = data.apellido_familia || 'Invitado';
    document.getElementById('boletoPases').textContent = textoPases(data.pases_asignados);

    if (data.usado === true) {
      insigniaUsado.classList.remove('oculto');
      insigniaUsadoFecha.textContent = data.fecha_uso
        ? `Registrado el ${formatearFechaHora(data.fecha_uso)}`
        : '';
    } else {
      insigniaUsado.classList.add('oculto');
      insigniaUsadoFecha.textContent = '';
    }

    mostrarVista(vistaBoleto);

    // El QR codifica directamente el token_qr; se espera a que termine antes de descargar
    await renderizarQR(document.getElementById('qrCanvas'), data.token_qr, 150);
  } catch (err) {
    console.error('Error al cargar el boleto:', err);
    mostrarVista(vistaNoDisponible);
  }
}

btnDescargar.addEventListener('click', () => {
  if (!paseActual?.token_qr) return;
  const nombreArchivo = `Boleto_XV_${String(paseActual.apellido_familia || 'Invitado').trim().replace(/\s+/g, '_')}.png`;
  descargarBoletoPNG({
    tarjeta: document.getElementById('tarjetaDescargable'),
    contenedorQR: document.getElementById('qrCanvas'),
    token: paseActual.token_qr,
    nombreArchivo,
    btn: btnDescargar
  });
});

aplicarDatosEvento();
cargarBoleto();
