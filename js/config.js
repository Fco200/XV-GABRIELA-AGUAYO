const SUPABASE_URL = 'https://obyrfspstgmgtuwhwwaf.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_-g8AETpjqXUwjiR6W23w7Q_hNEIWL67';

// ---------------------------------------------------------------------------
// Rutas / URL base del proyecto (GitHub Pages)
// Puedes renombrar estos archivos HTML para usar rutas menos obvias y evitar
// que alguien adivine el panel o el escáner. Si los renombras, actualiza aquí.
// ---------------------------------------------------------------------------
const BASE_URL = 'https://fco200.github.io/XV-GABRIELA-AGUAYO';
const BOLETO_PATH = 'boleto.html';   // Página pública del invitado (única que debe compartirse)
const ADMIN_PATH = 'admin.html';     // Panel privado de administración
const SCANNER_PATH = 'escaner.html'; // Escáner privado de puerta

// ---------------------------------------------------------------------------
// Datos del evento (edita aquí)
// ---------------------------------------------------------------------------
const EVENTO_NOMBRE = 'Gabriela Aguayo';
const EVENTO_TITULO = 'Mis XV Años';
const EVENTO_FECHA_TEXTO = '16 de enero del 2027';
const EVENTO_FECHA_ISO = '2027-01-16T21:00:00-07:00'; // 16 enero 2027, 9:00 PM (Hermosillo, UTC-7)
const EVENTO_HORA = '9:00 PM';
const EVENTO_LUGAR = 'Salón Eventos Mayer';
const EVENTO_DIRECCION = 'Ave. Campeche casi esquina con Guadalupe Victoria #166, Col. San Benito, Hermosillo, Sonora';
// SIN código de vestimenta (intencionalmente omitido)

// ---------------------------------------------------------------------------
// Cliente Supabase (cargado desde CDN en los HTML)
// ---------------------------------------------------------------------------
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Registro de Service Worker (PWA) - seguro en GitHub Pages
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('SW no registrado:', err);
    });
  });
}
