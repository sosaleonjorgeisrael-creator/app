// PDF de la orden de recepción (como el formato ELAM). Se arma dentro del teléfono con jsPDF.
// Uso: const blob = await PDFOrden.crear(datos)   datos = { orden:{Encabezado: valor}, inventario:[{punto, estado}], operaciones:[...] }
window.PDFOrden = (function () {
  const JSPDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
  const AZUL = [31, 56, 100];

  function cargar() {
    if (window.jspdf) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = JSPDF; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar el generador de PDF. Revisa tu internet.'));
      document.head.appendChild(s);
    });
  }

  async function crear(datos) {
    await cargar();
    const o = datos.orden || {};
    const v = (k) => (o[k] === undefined || o[k] === null ? '' : String(o[k]));
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'letter' });
    const E = (window.TALLER_CONFIG && window.TALLER_CONFIG.EMPRESA) || {};
    const M = 12, ANCHO = 215.9 - 2 * M;
    let y = 14;

    const nuevaPagina = (alto) => { if (y + alto > 268) { doc.addPage(); y = 14; } };
    const titulo = (t) => {
      nuevaPagina(10);
      doc.setFillColor(...AZUL); doc.rect(M, y, ANCHO, 6, 'F');
      doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
      doc.text(t, M + 2, y + 4.2); doc.setTextColor(0); y += 8;
    };
    // Celdas en columnas: [[etiqueta, valor, anchoRelativo], ...]
    const fila = (celdas) => {
      const total = celdas.reduce((s, c) => s + (c[2] || 1), 0);
      const altos = celdas.map((c) => {
        const w = ANCHO * (c[2] || 1) / total - 3;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
        return doc.splitTextToSize(c[1] || '—', w).length;
      });
      const alto = 5 + Math.max(...altos) * 4;
      nuevaPagina(alto);
      let x = M;
      celdas.forEach((c, i) => {
        const w = ANCHO * (c[2] || 1) / total;
        doc.setDrawColor(200); doc.rect(x, y, w, alto);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(90);
        doc.text(c[0], x + 1.5, y + 3.2);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(0);
        doc.text(doc.splitTextToSize(c[1] || '—', w - 3), x + 1.5, y + 7.2);
        x += w;
      });
      y += alto;
    };

    // Encabezado
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
    doc.text(E.RAZON_SOCIAL || '', M, y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
    doc.text(doc.splitTextToSize(E.DATOS || '', 125), M, y + 4.5);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...AZUL);
    doc.text('ORDEN DE RECEPCIÓN DE UNIDAD – SERVICIO', M, y + 14);
    doc.setTextColor(0);
    doc.setDrawColor(...AZUL); doc.rect(150, y - 4, 54, 20);
    doc.setFontSize(7); doc.text('No. de orden', 152, y);
    doc.setFontSize(14); doc.text(v('No_orden_app'), 152, y + 7);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
    doc.text('Ingreso: ' + v('Ingreso_fecha') + ' ' + v('Ingreso_hora'), 152, y + 12);
    if (v('No_orden_portal')) doc.text('Portal: ' + v('No_orden_portal'), 152, y + 15);
    y += 20;

    titulo('1. DATOS DEL CLIENTE');
    fila([['Razón social', v('Razon_social'), 3], ['R.F.C.', v('RFC'), 1.2]]);
    fila([['Régimen fiscal', v('Regimen_fiscal'), 3], ['C.P. fiscal', v('CP_fiscal'), 1.2]]);
    if (v('Domicilio_fiscal')) fila([['Domicilio fiscal', v('Domicilio_fiscal')]]);
    fila([['Teléfono / celular', v('Telefono'), 1.3], ['Correo', v('Correo'), 1.7], ['Nombre de quien deja la unidad', v('Nombre_quien_deja'), 1.6]]);

    titulo('2. DATOS DEL VEHÍCULO');
    fila([['Número VIN', v('VIN'), 2], ['Modelo', v('Modelo'), 1], ['Año modelo', v('Anio_modelo'), 0.8], ['No. de motor', v('No_motor'), 1.3]]);
    fila([['Placas', v('Placas'), 1], ['Kilometraje', v('Kilometraje') ? Number(v('Kilometraje')).toLocaleString('es-MX') : '', 1], ['Color', v('Color'), 1],
      ['Tipo de carrocería', v('Tipo_carroceria'), 1], ['Fecha de venta', v('Fecha_venta'), 1]]);
    const pct = (x) => /^\d+$/.test(x) ? x + ' %' : x;
    fila([['Nivel de combustible', pct(v('Nivel_combustible'))], ['Nivel de urea', pct(v('Nivel_urea_pct'))]]);

    titulo('3. SERVICIO SOLICITADO');
    fila([['Tipo de servicio (portal)', v('Tipo_servicio'), 1], ['Detalle', v('Tipos_servicio_app'), 2]]);
    fila([['Falla reportada / solicitud del cliente', v('Falla_reportada')]]);
    if (v('Reparacion_a_realizar')) fila([['Reparación a realizar', v('Reparacion_a_realizar')]]);
    fila([['Grupo mecánico / sistema', v('Grupo_sistema'), 2], ['Asesor', v('Asesor'), 1]]);

    titulo('4. FECHAS');
    fila([['Ingreso', (v('Ingreso_fecha') + ' ' + v('Ingreso_hora')).trim()], ['Promesa de entrega', (v('Promesa_fecha') + ' ' + v('Promesa_hora')).trim()],
      ['Pendiente por', v('Pendiente_por')]]);

    // Operaciones (si ya hay)
    const ops = datos.operaciones || [];
    if (ops.length) {
      titulo('5. OPERACIONES');
      ops.forEach((op, i) => {
        fila([['#', String(i + 1), 0.3], ['Operación', op.operacion, 3], ['No. de parte', op.noParte || '', 1.4],
          ['Cant.', op.cantidad === undefined || op.cantidad === null ? '' : String(op.cantidad), 0.6], ['M.O. hrs', String(op.horas || ''), 0.7], ['Mecánico', op.mecanico || '', 1.4]]);
        // Servicios agrupados: se imprime la lista de lo que incluye
        if (op.detalle) fila([['Incluye', String(op.detalle).replace(/• /g, '- ')]]);
      });
    }

    // Refacciones de la orden (sin precios; los precios están en la cotización)
    const refs = (datos.refacciones || []).filter((x) => x.tipo !== 'Mano de obra' && !/cancelada/i.test(x.estatus || ''));
    if (refs.length) {
      titulo('REFACCIONES');
      refs.forEach((x) => fila([['No. de parte', x.noParte || '', 1.3], ['Descripción', x.descripcion || '', 3], ['Cant.', String(x.cantidad) + ' ' + (x.unidad || ''), 0.8], ['Pedido', x.noPedido || '', 1]]));
    }

    // Inventario en 3 columnas
    const inv = datos.inventario || [];
    if (inv.length) {
      titulo((ops.length ? '6' : '5') + '. INVENTARIO DE LA UNIDAD (Sí = presente · Falta = falta o dañado)');
      for (let i = 0; i < inv.length; i += 3) {
        fila(inv.slice(i, i + 3).map((x) => [x.punto, x.estado === '✗' || x.estado === false ? 'FALTA / DAÑADO' : 'Sí']));
      }
      if (v('Detalles_danios')) fila([['Detalles / daños de la unidad', v('Detalles_danios')]]);
    }

    // Garantía (último estatus)
    const gar = datos.garantias || [];
    if (gar.length) {
      const g = gar[gar.length - 1];
      titulo('GARANTÍA');
      fila([['Folio', g.folio, 1], ['Estatus de la garantía', g.estatus, 1.6], ['No. de pedido', g.pedido, 1], ['Fecha', g.fecha, 1]]);
      if (g.vinOtro) fila([['Refacción de otro camión · VIN', g.vinOtro, 2], ['No. de motor', g.motorOtro, 1.2]]);
    }

    // 7. Datos para factura
    if (v('Metodo_pago') || v('Forma_pago') || v('Uso_CFDI')) {
      titulo('7. DATOS PARA FACTURA');
      fila([['Método de pago', v('Metodo_pago'), 1], ['Forma de pago', v('Forma_pago'), 1.5], ['Uso de CFDI', v('Uso_CFDI'), 1.5]]);
    }

    // Leyenda y firmas
    nuevaPagina(62);
    y += 2;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
    const ley = doc.splitTextToSize(E.LEYENDA || '', ANCHO);
    doc.text(ley, M, y + 3); y += ley.length * 3.3 + 4;
    const firma = v('Firma_cliente');
    doc.setDrawColor(150);
    if (firma.indexOf('data:image/') === 0) {
      try { doc.addImage(firma, firma.indexOf('jpeg') > 0 ? 'JPEG' : 'PNG', M + 5, y, 80, 26); } catch (e) { /* firma ilegible */ }
    }
    doc.line(M, y + 28, M + 100, y + 28);
    doc.line(M + 120, y + 28, M + ANCHO, y + 28);
    doc.setFontSize(8); doc.setFont('helvetica', 'bold');
    doc.text('Firma de quien deja la unidad (cliente)', M, y + 32);
    doc.text('Recepción (asesor): ' + v('Asesor'), M + 120, y + 32);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
    doc.text(E.AUTORIZACION || '', M, y + 36);
    if (!firma) { doc.setTextColor(180, 0, 0); doc.text('Sin firma del cliente', M + 5, y + 20); doc.setTextColor(0); }
    y += 40;

    // 8. Entrega de la unidad (con firma de conformidad)
    if (v('Recibe_nombre')) {
      nuevaPagina(60);
      titulo('8. ENTREGA DE LA UNIDAD');
      fila([['Recibe la unidad', v('Recibe_nombre'), 2], ['Fecha de entrega', v('Entrega_fecha'), 1], ['Hora', v('Entrega_hora'), 0.7]]);
      nuevaPagina(40);
      const fe = v('Firma_entrega');
      if (fe.indexOf('data:image/') === 0) {
        try { doc.addImage(fe, fe.indexOf('jpeg') > 0 ? 'JPEG' : 'PNG', M + 5, y + 1, 80, 26); } catch (e) { /* firma ilegible */ }
      } else { doc.setFontSize(8); doc.setTextColor(180, 0, 0); doc.text('Sin firma de entrega', M + 5, y + 20); doc.setTextColor(0); }
      doc.setDrawColor(150); doc.line(M, y + 29, M + 100, y + 29);
      doc.setFontSize(8); doc.setFont('helvetica', 'bold');
      doc.text('Firma de conformidad: recibí la unidad', M, y + 33);
      doc.text('Entrega (asesor): ' + v('Asesor'), M + 120, y + 33);
      doc.setDrawColor(150); doc.line(M + 120, y + 29, M + ANCHO, y + 29);
      y += 38;
    }


    // Pie de página
    const n = doc.getNumberOfPages();
    for (let p = 1; p <= n; p++) {
      doc.setPage(p); doc.setFontSize(7); doc.setTextColor(120);
      doc.text(v('No_orden_app') + ' · Hoja ' + p + ' de ' + n, M, 274);
      doc.text('Generado por la app del taller · ' + new Date().toLocaleString('es-MX'), 215.9 - M, 274, { align: 'right' });
    }
    return doc.output('blob');
  }

  /** Muestra las opciones para el PDF: ver, descargar y enviar (WhatsApp, correo…). */
  function opciones(blob, nombre, abrirHoja, cerrarHoja, aviso) {
    const url = URL.createObjectURL(blob);
    const archivo = new File([blob], nombre, { type: 'application/pdf' });
    const puedeCompartir = !!(navigator.canShare && navigator.canShare({ files: [archivo] }));
    abrirHoja('📄 ' + nombre,
      '<button class="boton primario" id="pdfVer">👁 Ver PDF</button>' +
      '<button class="boton claro" id="pdfBajar">⬇ Descargar</button>' +
      (puedeCompartir ? '<button class="boton verde" id="pdfEnviar">📤 Enviar al cliente</button>' :
        '<p class="nota">Para enviarlo, descárgalo y adjúntalo en WhatsApp o correo. (En el teléfono aparece el botón Enviar).</p>') +
      '<button class="boton" style="background:transparent" id="pdfCerrar">Cerrar</button>');
    document.getElementById('pdfVer').onclick = () => window.open(url, '_blank');
    document.getElementById('pdfBajar').onclick = () => {
      const a = document.createElement('a'); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    };
    if (puedeCompartir) document.getElementById('pdfEnviar').onclick = async () => {
      try { await navigator.share({ files: [archivo], title: nombre, text: 'Orden de recepción ' + nombre.replace('.pdf', '') }); }
      catch (e) { if (e.name !== 'AbortError') aviso('No se pudo compartir: ' + e.message); }
    };
    document.getElementById('pdfCerrar').onclick = () => { cerrarHoja(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
  }

  return { crear: crear, opciones: opciones };
})();
