const SUPABASE_URL = 'https://obyrfspstgmgtuwhwwaf.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_-g8AETpjqXUwjiR6W23w7Q_hNEIWL67';

// Palabra o respuesta filtro (puedes cambiarla)
const PREGUNTA_FILTRO = '¿Cuál es la palabra clave de la invitación?';
const RESPUESTA_FILTRO = 'gabriela';

// Datos del evento (edita aquí)
const EVENTO_HORA = '9:00 PM';
const EVENTO_LUGAR = 'Salón Eventos Mayer';
const EVENTO_DIRECCION = 'Ave. Campeche casi esquina con Guadalupe Victoria #166, Col. San Benito, Hermosillo, Sonora';
const EVENTO_FECHA_ISO = '2027-01-16T21:00:00-07:00'; // 16 enero 2027, 9:00 PM (Hermosillo, UTC-7)

// Cupo máximo de familias confirmadas
const LIMITE_INVITACIONES = 100;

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