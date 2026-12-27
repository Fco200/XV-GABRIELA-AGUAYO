const cuerpoTabla = document.getElementById('cuerpoTabla');
const filtroTabla = document.getElementById('filtroTabla');
let registros = [];

async function cargarPanel() {
  const { data, error } = await supabaseClient
    .from('invitados')
    .select('*')
    .order('creado_en', { ascending: false });

  if (error) {
    cuerpoTabla.innerHTML = `<tr><td colspan="6">Error al cargar: ${error.message}</td></tr>`;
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
      : `<button class="btn btn-secundario" style="width:auto;padding:5px 10px;margin:0;font-size:0.78rem;" onclick="verQr('${(r.apellido_familia || '').replace(/'/g, '')}', '${r.token_qr}')">Ver QR</button>`;

    return `
    <tr>
      <td><strong>Familia ${r.apellido_familia || '—'}</strong></td>
      <td>${r.nombre_contacto || '—'}</td>
      <td>${r.pases_asignados ?? 0}</td>
      <td class="${estadoClase}">${estadoTexto}</td>
      <td>${r.nota_excepcion || '-'}</td>
      <td>${qrBtn}</td>
    </tr>
  `;
  }).join('');
}

window.verQr = (familia, token) => {
  document.getElementById('modalTitulo').textContent = `Familia ${familia}`;
  document.getElementById('modalToken').textContent = token;
  QRCode.toCanvas(document.getElementById('modalCanvas'), token, { width: 200, margin: 2 });
  document.getElementById('modalQr').showModal();
};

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
  a.download = 'invitados_xv_gabriela.csv';
  a.click();
  URL.revokeObjectURL(url);
});

filtroTabla.addEventListener('input', renderTabla);
document.getElementById('btnRefrescar').addEventListener('click', cargarPanel);
cargarPanel();