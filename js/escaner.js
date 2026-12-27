const resultadoScan = document.getElementById('resultadoScan');
const btnIniciar = document.getElementById('btnIniciarCamara');
const btnDetener = document.getElementById('btnDetenerCamara');
const buscarManual = document.getElementById('buscarFamiliaManual');
const listaManual = document.getElementById('listaManual');

let html5QrCode = null;
let bloqueado = false;
let invitadosCache = [];

function pintarResultado(tipo, titulo, detalle) {
  resultadoScan.className = `resultado-box ${tipo}`;
  resultadoScan.innerHTML = `<strong>${titulo}</strong><div style="margin-top:6px;font-size:0.9rem;">${detalle}</div>`;
  resultadoScan.classList.remove('oculto');
}

async function validarTokenQR(tokenTexto) {
  if (bloqueado) return;
  bloqueado = true;

  pintarResultado('warn-scan', 'Validando...', 'Consultando base de datos...');

  try {
    const { data, error } = await supabaseClient.rpc('registrar_entrada_qr', {
      p_token: tokenTexto.trim()
    });

    if (error) throw error;

    if (data.ok) {
      pintarResultado(
        'ok',
        `ACCESO PERMITIDO — Familia ${data.familia}`,
        `Contacto: ${data.contacto} · <strong>${data.pases} pases</strong> validados de un solo uso.`
      );
      await cargarListaManual();
    } else {
      const tipo = data.fecha_uso ? 'error-scan' : 'warn-scan';
      const hora = data.fecha_uso ? ` · Usado: ${new Date(data.fecha_uso).toLocaleTimeString()}` : '';
      pintarResultado('error-scan' === tipo ? 'error-scan' : 'warn-scan', data.mensaje, `${data.familia || ''}${hora}`);
    }
  } catch (err) {
    console.error(err);
    pintarResultado('warn-scan', 'Error de lectura', 'Verifica que el QR sea un UUID válido o revisa la conexión.');
  } finally {
    setTimeout(() => { bloqueado = false; }, 1800);
  }
}

btnIniciar.addEventListener('click', async () => {
  if (!window.isSecureContext && location.hostname !== 'localhost') {
    pintarResultado('warn-scan', 'HTTPS requerido', 'Abre el sitio en HTTPS para usar la cámara del teléfono.');
    return;
  }

  if (!html5QrCode) {
    html5QrCode = new Html5Qrcode('lector');
  }

  try {
    await html5QrCode.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 230, height: 230 } },
      (decodedText) => validarTokenQR(decodedText),
      () => {}
    );
  } catch (err) {
    console.error(err);
    pintarResultado('error-scan', 'No se pudo abrir la cámara', 'Revisa los permisos del navegador.');
  }
});

btnDetener.addEventListener('click', async () => {
  if (html5QrCode && html5QrCode.isScanning) {
    await html5QrCode.stop();
  }
});

async function cargarListaManual() {
  const { data, error } = await supabaseClient
    .from('invitados')
    .select('id, nombre_contacto, apellido_familia, pases_asignados, usado, fecha_uso')
    .order('apellido_familia', { ascending: true });

  if (error) {
    listaManual.innerHTML = '<p class="error-msg">No se pudo cargar la lista.</p>';
    return;
  }
  invitadosCache = data || [];
  renderListaManual();
}

function renderListaManual() {
  const q = buscarManual.value.trim().toLowerCase();
  const filtrados = invitadosCache.filter(item =>
    `${item.apellido_familia} ${item.nombre_contacto}`.toLowerCase().includes(q)
  );

  if (!filtrados.length) {
    listaManual.innerHTML = '<p style="font-size:0.85rem;color:#777;">Sin coincidencias.</p>';
    return;
  }

  listaManual.innerHTML = filtrados.map(item => `
    <div class="fila-manual">
      <div>
        <strong>Familia ${item.apellido_familia}</strong> (${item.nombre_contacto})<br>
        <span>${item.pases_asignados} pases</span>
      </div>
      ${item.usado
        ? `<span class="badge badge-ok">Ingresó</span>`
        : `<button class="btn" style="width:auto;padding:7px 12px;margin:0;font-size:0.8rem;" onclick="autorizarManual('${item.id}')">Ingresar</button>`
      }
    </div>
  `).join('');
}

window.autorizarManual = async (id) => {
  const pin = document.getElementById('pinPuerta').value.trim();
  if (!pin) {
    pintarResultado('warn-scan', 'Falta el PIN', 'Ingresa el PIN de staff antes de autorizar.');
    return;
  }

  const nota = prompt('Motivo de excepción manual (opcional):', 'Ingreso manual en puerta') || 'Ingreso manual en puerta';

  const { data, error } = await supabaseClient.rpc('acceso_manual_pin', {
    p_id: id,
    p_pin: pin,
    p_nota: nota
  });

  if (error) {
    pintarResultado('error-scan', 'Error RPC', error.message);
    return;
  }

  if (data.ok) {
    pintarResultado('ok', data.mensaje, `Familia ${data.familia} · ${data.pases} pases.`);
    await cargarListaManual();
  } else {
    pintarResultado('error-scan', 'No autorizado', data.mensaje);
  }
};

buscarManual.addEventListener('input', renderListaManual);
cargarListaManual();