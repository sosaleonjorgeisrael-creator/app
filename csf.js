// Lector de la Constancia de Situación Fiscal (SAT) en PDF.
// Todo se hace dentro del teléfono: el PDF NO se sube a ningún lado; solo se usan los datos que se leen.
// Sirve en el navegador (window.LectorCSF) y en Node para las pruebas (module.exports).
(function (raiz) {
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';

  // Etiquetas que aparecen en la constancia (el valor es lo que sigue hasta la siguiente etiqueta)
  const ETIQUETAS = [
    'RFC', 'CURP', 'Nombre (s)', 'Primer Apellido', 'Segundo Apellido',
    'Denominación/Razón Social', 'Denominación / Razón Social', 'Régimen Capital', 'Nombre Comercial',
    'Fecha inicio de operaciones', 'Estatus en el padrón', 'Fecha de último cambio de estado',
    'Código Postal', 'Tipo de Vialidad', 'Nombre de Vialidad', 'Número Exterior', 'Número Interior',
    'Nombre de la Colonia', 'Nombre de la Localidad', 'Nombre del Municipio o Demarcación Territorial',
    'Nombre de la Entidad Federativa', 'Entre Calle', 'Y Calle', 'Correo Electrónico', 'Tel. Fijo Lada',
    'Número', 'Estado de la vialidad', 'idCIF'
  ];

  // Régimen fiscal (nombre como aparece en la constancia) → clave del catálogo del SAT para CFDI 4.0
  // [texto a buscar, clave, nombre oficial]
  const REGIMENES = [
    ['general de ley personas morales', '601', 'General de Ley Personas Morales'],
    ['personas morales con fines no lucrativos', '603', 'Personas Morales con Fines no Lucrativos'],
    ['sueldos y salarios', '605', 'Sueldos y Salarios e Ingresos Asimilados a Salarios'],
    ['arrendamiento', '606', 'Arrendamiento'],
    ['enajenacion o adquisicion de bienes', '607', 'Régimen de Enajenación o Adquisición de Bienes'],
    ['demas ingresos', '608', 'Demás ingresos'],
    ['residentes en el extranjero', '610', 'Residentes en el Extranjero sin Establecimiento Permanente en México'],
    ['dividendos', '611', 'Ingresos por Dividendos (socios y accionistas)'],
    ['actividades empresariales y profesionales', '612', 'Personas Físicas con Actividades Empresariales y Profesionales'],
    ['ingresos por intereses', '614', 'Ingresos por intereses'],
    ['obtencion de premios', '615', 'Régimen de los ingresos por obtención de premios'],
    ['sin obligaciones fiscales', '616', 'Sin obligaciones fiscales'],
    ['sociedades cooperativas de produccion', '620', 'Sociedades Cooperativas de Producción que optan por diferir sus ingresos'],
    ['incorporacion fiscal', '621', 'Incorporación Fiscal'],
    ['agricolas, ganaderas, silvicolas y pesqueras', '622', 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras'],
    ['opcional para grupos de sociedades', '623', 'Opcional para Grupos de Sociedades'],
    ['coordinados', '624', 'Coordinados'],
    ['plataformas tecnologicas', '625', 'Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas'],
    ['simplificado de confianza', '626', 'Régimen Simplificado de Confianza']
  ];

  const sinAcentos = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const limpio = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  /** Saca los datos del texto de la constancia. Devuelve {ok, datos, faltan[]} */
  function analizar(texto) {
    const plano = limpio(texto);
    const base = sinAcentos(plano).toLowerCase();
    // Ubicar cada etiqueta "Etiqueta:" en el texto
    const marcas = [];
    ETIQUETAS.forEach((et) => {
      const buscar = sinAcentos(et).toLowerCase() + ':';
      let i = base.indexOf(buscar);
      while (i >= 0) {
        marcas.push({ et: et, ini: i, fin: i + buscar.length });
        i = base.indexOf(buscar, i + buscar.length);
      }
    });
    marcas.sort((a, b) => a.ini - b.ini);
    // Quitar etiquetas que están dentro de otra más larga (ej. "Número" dentro de "Número Exterior")
    const buenas = marcas.filter((m) => !marcas.some((o) => o !== m && o.ini <= m.ini && o.fin >= m.fin && (o.fin - o.ini) > (m.fin - m.ini)));
    const valor = (et) => {
      const m = buenas.find((x) => x.et === et);
      if (!m) return '';
      const sig = buenas.find((x) => x.ini >= m.fin);
      return limpio(plano.slice(m.fin, sig ? sig.ini : Math.min(plano.length, m.fin + 160)));
    };

    let rfc = valor('RFC').split(' ')[0].toUpperCase();
    if (!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc)) {
      const m = plano.toUpperCase().match(/\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/);
      rfc = m ? m[0] : '';
    }
    const moral = rfc.length === 12;
    let nombre = valor('Denominación/Razón Social') || valor('Denominación / Razón Social');
    if (!nombre) nombre = [valor('Nombre (s)'), valor('Primer Apellido'), valor('Segundo Apellido')].filter(Boolean).join(' ');

    const cp = (valor('Código Postal').match(/\d{5}/) || [''])[0];
    const partes = [
      [valor('Tipo de Vialidad'), valor('Nombre de Vialidad')].filter(Boolean).join(' '),
      valor('Número Exterior') ? 'NO. ' + valor('Número Exterior') : '',
      valor('Número Interior') ? 'INT. ' + valor('Número Interior') : '',
      valor('Nombre de la Colonia') ? 'COL. ' + valor('Nombre de la Colonia') : '',
      valor('Nombre del Municipio o Demarcación Territorial') || valor('Nombre de la Localidad'),
      valor('Nombre de la Entidad Federativa'),
      cp ? 'C.P. ' + cp : ''
    ].filter(Boolean);

    // Régimen: el primero de la tabla "Regímenes" (el que está vigente, sin fecha de fin)
    // Se elige el régimen que aparece primero en la tabla "Regímenes"
    let regimen = '';
    const iReg = base.indexOf('regimenes:');
    const zona = iReg >= 0 ? base.slice(iReg) : base;
    let mejor = -1;
    REGIMENES.forEach((r) => {
      const j = zona.indexOf(r[0]);
      if (j >= 0 && (mejor < 0 || j < mejor)) { mejor = j; regimen = r[1] + ' - ' + r[2]; }
    });

    const datos = {
      RFC: rfc,
      Razon_social: nombre.toUpperCase(),
      Regimen_fiscal: regimen,
      CP_fiscal: cp,
      Domicilio_fiscal: partes.join(', ').toUpperCase(),
      tipo: rfc ? (moral ? 'Persona moral' : 'Persona física') : ''
    };
    const faltan = ['RFC', 'Razon_social', 'CP_fiscal', 'Regimen_fiscal'].filter((k) => !datos[k]);
    const esConstancia = /constancia de situacion fiscal|cedula de identificacion fiscal|registro federal de contribuyentes/.test(base);
    return { ok: !!(datos.RFC && datos.Razon_social), esConstancia: esConstancia, datos: datos, faltan: faltan };
  }

  // ------------------------------------------------------------------ PDF → texto (solo navegador)
  function cargarScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar el lector de PDF. Revisa tu internet.'));
      document.head.appendChild(s);
    });
  }

  async function textoDePDF(arrayBuffer) {
    if (!raiz.pdfjsLib) await cargarScript(PDFJS + 'pdf.min.js');
    raiz.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
    const pdf = await raiz.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let texto = '';
    for (let p = 1; p <= Math.min(pdf.numPages, 3); p++) {
      const pag = await pdf.getPage(p);
      const c = await pag.getTextContent();
      // Agrupar por renglón (misma altura) y ordenar de izquierda a derecha
      const renglones = {};
      c.items.forEach((it) => {
        const y = Math.round(it.transform[5] / 3) * 3;
        (renglones[y] = renglones[y] || []).push({ x: it.transform[4], s: it.str });
      });
      Object.keys(renglones).map(Number).sort((a, b) => b - a).forEach((y) => {
        texto += renglones[y].sort((a, b) => a.x - b.x).map((i) => i.s).join(' ') + '\n';
      });
    }
    return texto;
  }

  async function leerArchivo(archivo) {
    if (!archivo) throw new Error('No se eligió ningún archivo.');
    if (!/pdf$/i.test(archivo.type) && !/\.pdf$/i.test(archivo.name)) throw new Error('Elige el PDF de la constancia (no foto).');
    if (archivo.size > 5 * 1024 * 1024) throw new Error('El PDF es muy grande (más de 5 MB).');
    const texto = await textoDePDF(await archivo.arrayBuffer());
    if (!limpio(texto)) throw new Error('El PDF no tiene texto (parece escaneado o foto). Descarga la constancia original del SAT o captura los datos a mano.');
    return analizar(texto);
  }

  const api = { analizar: analizar, leerArchivo: leerArchivo, textoDePDF: textoDePDF };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.LectorCSF = api;
})(typeof window !== 'undefined' ? window : globalThis);
