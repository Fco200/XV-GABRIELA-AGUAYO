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
  const totalFamilias = registros.length;
  const totalPersonas = registros.reduce((acc, r) => acc + (r.pases_asignados || 0), 0);
  const ingresados = registros.filter(r => r.usado).reduce((acc, r) => acc + (r.pases_asignados || 0), 0);

  document.getElementById('mFamilias').textContent = totalFamilias;
  document.getElementById('mPersonas').textContent = totalPersonas;
  document.getElementById('mIngresados').textContent = ingresados;
  document.getElementById('mPendientes').textContent = Math.max(0, totalPersonas - ingresados);
}

function renderTabla() {
  const q = filtroTabla.value.trim().toLowerCase();
  const lista = registros.filter(r =>
    `${r.apellido_familia} ${r.nombre_contacto}`.toLowerCase().includes(q)
  );

  if (!lista.length) {
    cuerpoTabla.innerHTML = '<tr><td colspan="6">Sin registros.</td></tr>';
    return;
  }

  cuerpoTabla.innerHTML = lista.map(r => `
    <tr>
      <td><strong>Familia ${r.apellido_familia}</strong></td>
      <td>${r.nombre_contacto}</td>
      <td>${r.pases_asignados}</td>
      <td class="${r.usado ? 'estado-ok' : 'estado-pend'}">${r.usado ? 'Ingresó' : 'Pendiente'}</td>
      <td>${r.nota_excepcion || '-'}</td>
      <td><button class="btn btn-secundario" style="width:auto;padding:5px 10px;margin:0;font-size:0.78rem;" onclick="verQr('${r.apellido_familia.replace(/'/g, '')}', '${r.token_qr}')">Ver QR</button></td>
    </tr>
  `).join('');
}

window.verQr = (familia, token) => {
  document.getElementById('modalTitulo').textContent = `Familia ${familia}`;
  document.getElementById('modalToken').textContent = token;
  QRCode.toCanvas(document.getElementById('modalCanvas'), token, { width: 200, margin: 2 });
  document.getElementById('modalQr').showModal();
};

document.getElementById('btnCsv').addEventListener('click', () => {
  const encabezados = ['Familia', 'Contacto', 'Pases', 'Usado', 'Fecha_Uso', 'Nota', 'Token_QR'];
  const filas = registros.map(r => [
    r.apellido_familia,
    r.nombre_contacto,
    r.pases_asignados,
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