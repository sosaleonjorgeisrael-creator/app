// Lector de la cotización de refacciones ELAM (Excel .xlsx / .xlsm, formato PV-RE-V01-02).
// Se lee dentro del teléfono con SheetJS: el archivo NO se sube y sus macros NO se ejecutan.
// Uso: const c = await Cotizacion.leer(file)
//   → { vin, motor, fecha, folio, tipo, nota, renglones:[{tipo, noParte, descripcion, codigoSat, cantidad, unidad, precio, total}], subtotal, iva, total, sumaRenglones }
window.Cotizacion = (function () {
  const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';

  function cargar() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = XLSX_URL; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar el lector de Excel. Revisa tu internet.'));
      document.head.appendChild(s);
    });
  }

  const norm = (x) => String(x == null ? '' : x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const numero = (x) => {
    if (typeof x === 'number') return x;
    const n = Number(String(x == null ? '' : x).replace(/[$,\s]/g, ''));
    return isFinite(n) && String(x).trim() !== '' ? n : null;
  };
  const dosDig = (n) => String(n).padStart(2, '0');
  function fecha(x) {
    if (x instanceof Date && !isNaN(x)) return dosDig(x.getDate()) + '/' + dosDig(x.getMonth() + 1) + '/' + x.getFullYear();
    if (typeof x === 'number' && x > 20000 && x < 80000) {   // número de serie de Excel
      const d = new Date(Math.round((x - 25569) * 86400000));
      return dosDig(d.getUTCDate()) + '/' + dosDig(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
    }
    return String(x == null ? '' : x).trim();
  }

  async function leer(file) {
    if (!/\.(xlsx|xlsm|xls)$/i.test(file.name)) throw new Error('La cotización debe ser un archivo de Excel (.xlsx o .xlsm).');
    if (file.size > 8 * 1024 * 1024) throw new Error('El archivo es muy grande (máximo 8 MB).');
    await cargar();
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true, bookVBA: false });
    // La hoja que tenga el encabezado "No. de parte"
    let filas = null, rEnc = -1;
    for (const nombre of wb.SheetNames) {
      const f = window.XLSX.utils.sheet_to_json(wb.Sheets[nombre], { header: 1, raw: true, defval: '', blankrows: true });
      const r = f.findIndex((fila) => fila.some((c) => /^no\.? ?de parte$|^numero de parte$|^no\.? parte$/.test(norm(c))));
      if (r >= 0) { filas = f; rEnc = r; break; }
    }
    if (!filas) throw new Error('No encontré la tabla de refacciones (columna "No. de parte"). ¿Es la cotización de ELAM?');

    // Datos de arriba: el valor está debajo de su etiqueta
    const debajo = (re) => {
      for (let r = 0; r < rEnc; r++) {
        const c = filas[r].findIndex((x) => re.test(norm(x)));
        if (c >= 0) {
          for (let k = 1; k <= 2; k++) { const v = (filas[r + k] || [])[c]; if (v !== '' && v != null) return v; }
          return '';
        }
      }
      return '';
    };
    const info = { vin: String(debajo(/^vin$/)).toUpperCase().replace(/\s/g, ''), motor: String(debajo(/^numero de motor$|^no\.? de motor$/)),
      fecha: fecha(debajo(/^fecha$/)), folio: String(debajo(/^folio$/)), tipo: String(debajo(/^tipo de solicitud$/)), nota: String(debajo(/^informacion extra$/)) };
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(info.vin)) {   // respaldo: cualquier celda con forma de VIN
      info.vin = '';
      for (let r = 0; r < rEnc && !info.vin; r++) for (const x of filas[r]) { const v = String(x).toUpperCase().trim(); if (/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) { info.vin = v; break; } }
    }

    // Columnas de la tabla por su encabezado
    const enc = filas[rEnc].map(norm);
    const col = (re) => enc.findIndex((x) => re.test(x));
    const C = { parte: col(/de parte|^no\.? parte/), desc: col(/^descripcion/), sat: col(/codigo sat/), cant: col(/^cant/), ud: col(/^ud\.?$|^unidad/),
      unit: col(/precio unitario/), total: col(/^total/) };
    if (C.unit < 0) C.unit = col(/precio/);
    const renglones = [];
    let vacias = 0, rFin = filas.length;
    for (let r = rEnc + 1; r < filas.length; r++) {
      const f = filas[r];
      if (f.some((x) => /^sub ?total$/.test(norm(x)))) { rFin = r; break; }
      const parte = String(f[C.parte] == null ? '' : f[C.parte]).trim(), desc = String(C.desc >= 0 ? f[C.desc] : '').trim();
      if (!parte && !desc) { if (++vacias > 25) break; continue; }
      vacias = 0;
      const cant = numero(f[C.cant]), precio = numero(f[C.unit]), total = C.total >= 0 ? numero(f[C.total]) : null;
      const esMO = /^m\.?o\.?$/.test(norm(parte)) || /mano de obra/.test(norm(desc));
      renglones.push({ tipo: esMO ? 'Mano de obra' : 'Refacción', noParte: parte, descripcion: desc,
        codigoSat: C.sat >= 0 ? String(f[C.sat]).trim() : '', cantidad: cant == null ? 1 : cant, unidad: C.ud >= 0 ? String(f[C.ud]).trim() : '',
        precio: precio == null ? 0 : precio, total: total == null ? Math.round((cant || 0) * (precio || 0) * 100) / 100 : total });
    }
    if (!renglones.length) throw new Error('La cotización no trae refacciones.');
    // Totales (la cifra a la derecha de su etiqueta)
    const aLaDerecha = (re) => {
      for (let r = rFin; r < filas.length; r++) {
        const c = filas[r].findIndex((x) => re.test(norm(x)));
        if (c >= 0) for (let k = c + 1; k < filas[r].length; k++) { const n = numero(filas[r][k]); if (n != null) return n; }
      }
      return null;
    };
    const suma = Math.round(renglones.reduce((s, x) => s + (Number(x.total) || 0), 0) * 100) / 100;
    return Object.assign(info, { renglones: renglones, sumaRenglones: suma,
      subtotal: aLaDerecha(/^sub ?total$/), iva: aLaDerecha(/^iva$/), total: aLaDerecha(/^total$/) });
  }

  return { leer: leer };
})();
