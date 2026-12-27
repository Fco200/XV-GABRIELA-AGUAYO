const SUPABASE_URL = 'https://obyrfspstgmgtuwhwwaf.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_-g8AETpjqXUwjiR6W23w7Q_hNEIWL67';

// Palabra o respuesta filtro (puedes cambiarla)
const PREGUNTA_FILTRO = '¿Cuál es el nombre de la festejada?';
const RESPUESTA_FILTRO = 'gabriela';

// Datos del evento (edita aquí)
const EVENTO_HORA = 'Por confirmar';
const EVENTO_LUGAR = 'Por confirmar';

// Cliente Supabase (cargado desde CDN en los HTML)
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Registro de Service Worker (PWA)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('SW no registrado:', err);
    });
  });
}