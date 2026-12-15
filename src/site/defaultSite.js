// Contenido inicial del editor: los mismos valores que hoy tiene forwinnersec.com
// (public/js/main.js, cronogramas.js e index.html). Si no se cambia nada, la web se ve igual.

export const PAGES = [
  ['index.html', 'Portada'],
  ['servicios.html', 'Servicios'],
  ['preuniversitario.html', 'Preuniversitario'],
  ['simuladores.html', 'Simuladores'],
  ['practica.html', 'Práctica'],
  ['diagnostico.html', 'Diagnóstico'],
  ['ingles.html', 'Inglés'],
  ['nivelacion.html', 'Nivelación'],
  ['asesoria.html', 'Asesoría'],
  ['computacion.html', 'Computación e IA'],
  ['test-vocacional.html', 'Test vocacional'],
  ['guias.html', 'Guías'],
  ['contacto.html', 'Contacto'],
];

export const SECTION_TYPES = {
  hero: { label: 'Título grande con botones', icon: '🏁' },
  features: { label: 'Tarjetas (servicios, beneficios)', icon: '🧩' },
  courses: { label: 'Cursos y precios (automático)', icon: '🎓' },
  schedule: { label: 'Horario de clases (automático)', icon: '🗓️' },
  text: { label: 'Texto con imagen', icon: '📝' },
  cta: { label: 'Llamado a la acción', icon: '📣' },
  faq: { label: 'Preguntas frecuentes', icon: '❓' },
  html: { label: 'HTML personalizado (código, videos, mapas, formularios)', icon: '</>' },
};

export const BUTTON_STYLES = {
  primary: 'Principal (relleno)',
  outline: 'Secundario (solo borde)',
  whatsapp: 'Abre WhatsApp',
};

/** Plantillas para la sección de HTML personalizado. Usan las clases de la web para verse igual. */
export const HTML_TEMPLATES = [
  { id: 'cards', label: 'Tarjetas (3 columnas)', html: `<div class="g g3">
  <div class="card">
    <h3>Título 1</h3>
    <p>Texto de la primera tarjeta.</p>
  </div>
  <div class="card">
    <h3>Título 2</h3>
    <p>Texto de la segunda tarjeta.</p>
  </div>
  <div class="card">
    <h3>Título 3</h3>
    <p>Texto de la tercera tarjeta.</p>
  </div>
</div>` },
  { id: 'youtube', label: 'Video de YouTube', html: `<h2 class="c">Mira nuestro video</h2>
<iframe src="https://www.youtube-nocookie.com/embed/ID_DEL_VIDEO" style="width:100%;aspect-ratio:16/9;border:0;border-radius:var(--r-card);margin-top:24px" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>` },
  { id: 'map', label: 'Mapa de Google', html: `<h2 class="c">Dónde estamos</h2>
<iframe src="https://www.google.com/maps?q=Quito%2C%20Ecuador&output=embed" style="width:100%;height:380px;border:0;border-radius:var(--r-card);margin-top:24px"></iframe>` },
  { id: 'form', label: 'Formulario de Google', html: `<h2 class="c">Inscríbete</h2>
<iframe src="https://docs.google.com/forms/d/e/ID_DEL_FORMULARIO/viewform?embedded=true" style="width:100%;height:720px;border:0;margin-top:24px"></iframe>` },
  { id: 'table', label: 'Tabla de precios', html: `<h2 class="c">Precios</h2>
<table style="width:100%;border-collapse:collapse;margin-top:24px">
  <thead><tr><th style="text-align:left;padding:10px;border-bottom:2px solid var(--brand)">Curso</th><th style="text-align:left;padding:10px;border-bottom:2px solid var(--brand)">Duración</th><th style="text-align:right;padding:10px;border-bottom:2px solid var(--brand)">Precio</th></tr></thead>
  <tbody>
    <tr><td style="padding:10px;border-bottom:1px solid #e5e7eb">Curso 1</td><td style="padding:10px;border-bottom:1px solid #e5e7eb">8 semanas</td><td style="padding:10px;text-align:right;border-bottom:1px solid #e5e7eb"><b>$100</b></td></tr>
    <tr><td style="padding:10px;border-bottom:1px solid #e5e7eb">Curso 2</td><td style="padding:10px;border-bottom:1px solid #e5e7eb">12 semanas</td><td style="padding:10px;text-align:right;border-bottom:1px solid #e5e7eb"><b>$150</b></td></tr>
  </tbody>
</table>` },
  { id: 'imgtext', label: 'Imagen con texto', html: `<div class="g g2" style="align-items:center">
  <img src="/img/logo.png" alt="Descripción de la imagen" style="max-width:100%;border-radius:var(--r-card)">
  <div>
    <h2>Un título</h2>
    <p>Escribe aquí el texto que acompaña a la imagen.</p>
    <p><a class="btn" href="contacto.html">Más información</a></p>
  </div>
</div>` },
  { id: 'quote', label: 'Testimonio', html: `<blockquote class="card" style="max-width:720px;margin:0 auto;text-align:center">
  <p style="font-size:1.2em">“Gracias a For Winners ingresé a la universidad que quería.”</p>
  <p><b>Nombre del estudiante</b> · <small>Carrera</small></p>
</blockquote>` },
  { id: 'banner', label: 'Aviso destacado', html: `<div class="card" style="text-align:center;border:2px solid var(--gold, #C9A13B)">
  <h3>📢 ¡Inscripciones abiertas!</h3>
  <p>Cupos limitados para el próximo ciclo.</p>
</div>` },
  { id: 'blank', label: 'En blanco', html: '' },
];

export function newSection(type, id, page = 'index.html') {
  const base = { id, type, page, position: 'bottom', visible: true, bg: 'none', title: '', subtitle: '', buttons: [], items: [] };
  switch (type) {
    case 'hero':
      return { ...base, bg: 'dark', title: 'Nuevo título', subtitle: 'Subtítulo', buttons: [{ label: 'Escríbenos', url: '', style: 'whatsapp' }] };
    case 'features':
      return { ...base, bg: 'alt', title: 'Título', items: [{ icon: '⭐', title: 'Tarjeta', text: 'Descripción breve' }] };
    case 'courses':
      return { ...base, bg: 'alt', title: 'Cursos y precios', showPrices: true, courseIds: [] };
    case 'schedule':
      return { ...base, title: 'Horarios', categoryIds: [] };
    case 'faq':
      return { ...base, title: 'Preguntas frecuentes', items: [{ title: '¿Pregunta?', text: 'Respuesta' }] };
    case 'cta':
      return { ...base, bg: 'dark', title: '¿Listo para empezar?', buttons: [{ label: 'Escríbenos por WhatsApp', url: '', style: 'whatsapp' }] };
    case 'html':
      return { ...base, title: '', html: HTML_TEMPLATES[0].html };
    default:
      return { ...base, title: 'Título', body: 'Escribe aquí el texto.', image: '', imageSide: 'right' };
  }
}

export const SERVICE_KEYS = [
  ['pre', 'Preuniversitario'], ['sim', 'Simuladores de admisión'], ['voc', 'Test vocacional'], ['diag', 'Diagnóstico gratis'],
  ['eng', 'Inglés'], ['niv', 'Nivelación y tareas dirigidas'], ['ase', 'Asesoría académica'], ['comp', 'Computación e IA'],
];
/** Servicios que aparecen en el menú de la portada (los demás solo salen en la portada grande). */
export const MENU_KEYS = ['pre', 'niv', 'eng', 'ase', 'comp'];

export const defaultSite = {
  config: {
    whatsapp: '593999769785',
    waMsg: 'Hola For Winners, quiero información.',
    canalWa: '',
  },
  aviso: {
    enabled: true,
    texto: 'Preuniversitario 2027: inscripciones abiertas. Exámenes de admisión de enero a marzo.',
    link: 'preuniversitario.html#fechas',
    linkLabel: 'Ver fechas y cursos',
    hasta: '2027-03-07',
    id: 'pre-2027',
  },
  nivelacion: [
    { n: 'Primaria', p: 6, li: [] },
    { n: 'Bachillerato', p: 7, li: [] },
    { n: 'Universidad', p: 8, li: [] },
  ],
  unis: {
    UTN: { t: 'Universidad Técnica del Norte', d: ['Un curso por facultad: FICA-FICAYA (Ingenierías), FECYT-FACAE y Ciencias de la Salud.', 'Modalidad intensiva o regular, según el tiempo que tengas.', 'Temario y simulacros según tu carrera.'] },
    Central: { t: 'Universidad Central del Ecuador', d: ['Curso conjunto con UPEC y Yachay: comparten razonamiento verbal, lógico, numérico y abstracto.', 'Clases en bloques de fin de semana, mañana o tarde.', 'Simulacros cronometrados del formato UCE.'] },
    UPEC: { t: 'Universidad Politécnica Estatal del Carchi', d: ['Curso conjunto con Central y Yachay.', 'Práctica de razonamiento con el formato de tu prueba.', 'Grupos reducidos y seguimiento semanal.'] },
    Yachay: { t: 'Universidad Yachay Tech', d: ['Curso conjunto con Central y UPEC.', 'Enfoque en razonamiento lógico y numérico.', 'Simulacros y revisión personalizada de errores.'] },
  },
  cursos: {
    presencial: { lugar: 'Ibarra', precio: '', inicio: '', horario: '' },
    virtual: { precio: '', inicio: '', horario: '', porModulo: '' },
  },
  faq: [
    { q: '¿Cuándo empiezan los cursos?', a: 'Abrimos grupos nuevos según la demanda. Escríbenos por WhatsApp y te confirmamos la próxima fecha.' },
    { q: '¿Cuántos estudiantes hay por grupo?', a: 'Trabajamos con grupos pequeños para que el profesor pueda resolver las dudas de cada uno.' },
    { q: '¿Puedo probar antes de inscribirme?', a: 'Sí. Haz un simulador gratis de tu universidad o el test vocacional, y escríbenos para una primera orientación.' },
    { q: '¿Cómo pago?', a: 'Te enviamos los datos por WhatsApp. Pregunta por las opciones de pago disponibles.' },
  ],
  testimonios: [],
  // Temática de temporada (la web la calcula por fecha; ver src/site/seasonCalendar.js).
  temporada: { modo: 'auto', intensidad: 'baja', saludo: true, temas: {} },
  portada: { media: {}, services: {}, order: [], hidden: [], heroHidden: [] },
  theme: {},
  overrides: {},
  sections: [],
  seo: {},
};
