// App del taller — pantallas. Para agregar una pantalla nueva: agrégala en PESTANAS y en PANTALLAS.
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normal = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  const OFICINA = ['asesor', 'coordinador', 'jefe de taller', 'gerente de servicio'];
  const JEFES = ['jefe de taller', 'gerente de servicio'];   // quién asigna mecánicos (el jefe de taller; el gerente de respaldo)
  const PESTANAS = [
    { id: 'trabajos', ico: '🔧', texto: 'Mis trabajos', roles: 'todos' },
    { id: 'ordenes', ico: '📋', texto: 'Órdenes', roles: OFICINA },
    { id: 'asignar', ico: '👷', texto: 'Asignar', roles: JEFES },
    { id: 'almacen', ico: '📦', texto: 'Almacén', roles: OFICINA },
    { id: 'tablero', ico: '📺', texto: 'Tablero', roles: OFICINA }
  ];

  let actual = null;          // pestaña abierta
  let relojes = null;         // intervalo del reloj
  let refresco = null;        // intervalo de recarga

  // ---------------------------------------------------------------- utilidades de interfaz
  function aviso(texto) {
    const a = $('aviso'); a.textContent = texto; a.hidden = false;
    clearTimeout(aviso.t); aviso.t = setTimeout(() => { a.hidden = true; }, 3000);
  }
  function abrirHoja(titulo, html) { $('veloTitulo').textContent = titulo; $('veloCuerpo').innerHTML = html; $('velo').hidden = false; }
  function cerrarHoja() { $('velo').hidden = true; $('veloCuerpo').innerHTML = ''; }
  $('velo').addEventListener('click', (e) => { if (e.target.id === 'velo') cerrarHoja(); });
  function limpiarIntervalos() { clearInterval(relojes); clearInterval(refresco); relojes = refresco = null; }
  function hhmmss(ms) {
    ms = Math.max(0, ms); const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
  }
  function puede(p, rol) { return p.roles === 'todos' || p.roles.indexOf(normal(rol)) >= 0; }

  // ---------------------------------------------------------------- entrar
  async function pantallaEntrar() {
    limpiarIntervalos();
    $('btnSalir').hidden = true; $('pestanas').hidden = true;
    $('subtitulo').textContent = 'Entrar';
    $('vista').innerHTML = '<div class="cargando">Cargando…</div>';
    let usuarios = [];
    try { usuarios = (await Api.llamar('usuarios')).usuarios; } catch (e) {
      $('vista').innerHTML = '<div class="tarjeta"><p class="error">' + esc(e.message) + '</p><button class="boton claro" id="reintentar">Reintentar</button></div>';
      $('reintentar').onclick = pantallaEntrar; return;
    }
    const ultimo = localStorage.getItem('taller_ultimo_id') || '';
    $('vista').innerHTML =
      '<form class="tarjeta" id="formEntrar" autocomplete="off">' +
      '<h2>Bienvenido</h2>' +
      '<label class="campo"><span>¿Quién eres?</span><select id="selUsuario" required>' +
      '<option value="">Elige tu nombre</option>' +
      usuarios.map((u) => '<option value="' + esc(u.id) + '"' + (u.id === ultimo ? ' selected' : '') + '>' + esc(u.nombre) + ' · ' + esc(u.rol) + '</option>').join('') +
      '</select></label>' +
      '<label class="campo"><span>PIN (6 dígitos)</span><input id="inPin" class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" required></label>' +
      '<button class="boton primario" id="btnEntrar" type="submit">Entrar</button>' +
      '<p class="error" id="errEntrar" hidden></p>' +
      '<p class="nota">¿No tienes PIN? Escribe <b>/pin</b> al bot de Telegram del taller.</p>' +
      '</form>';
    $('inPin').addEventListener('input', () => { $('inPin').value = $('inPin').value.replace(/\D/g, ''); $('errEntrar').hidden = true; });
    $('selUsuario').addEventListener('change', () => { $('errEntrar').hidden = true; });
    $('formEntrar').onsubmit = async (ev) => {
      ev.preventDefault();
      const id = $('selUsuario').value, pin = $('inPin').value;
      const err = $('errEntrar');
      if (!id) { err.textContent = 'Elige tu nombre.'; err.hidden = false; return; }
      if (pin.length !== 6) { err.textContent = 'El PIN debe tener 6 dígitos.'; err.hidden = false; return; }
      $('btnEntrar').disabled = true; $('btnEntrar').textContent = 'Entrando…';
      try {
        const r = await Api.llamar('entrar', { id: id, pin: pin });
        Api.guardarSesion({ token: r.token, usuario: r.usuario });
        localStorage.setItem('taller_ultimo_id', id);
        iniciar();
      } catch (e) {
        err.textContent = e.message; err.hidden = false;
        $('btnEntrar').disabled = false; $('btnEntrar').textContent = 'Entrar';
      }
    };
  }

  // ---------------------------------------------------------------- navegación
  function iniciar() {
    const s = Api.sesion();
    if (!s) return pantallaEntrar();
    $('btnSalir').hidden = false;
    $('subtitulo').textContent = s.usuario.nombre + ' · ' + s.usuario.rol;
    const mias = PESTANAS.filter((p) => puede(p, s.usuario.rol));
    const nav = $('pestanas');
    nav.innerHTML = mias.map((p) => '<button data-id="' + p.id + '"><span class="ico" aria-hidden="true">' + p.ico + '</span>' + esc(p.texto) + '</button>').join('');
    nav.hidden = mias.length < 2;
    nav.querySelectorAll('button').forEach((b) => { b.onclick = () => abrir(b.dataset.id); });
    abrir(mias[0].id);
    // Personal de oficina: se cargan los catálogos en segundo plano para que "Nueva orden" abra rápido
    if (OFICINA.indexOf(normal(s.usuario.rol)) >= 0) setTimeout(() => { datosBase().catch(() => {}); }, 1500);
  }

  function abrir(id) {
    limpiarIntervalos(); cerrarHoja();
    if (id !== 'tablero') { document.body.classList.remove('ancho'); if (document.body.classList.contains('modo-tv')) salirModoTV(); }
    actual = id;
    $('pestanas').querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', b.dataset.id === id ? 'page' : 'false'));
    (PANTALLAS[id] || pantallaProximamente)(id);
  }

  function pantallaProximamente(id) {
    const p = PESTANAS.find((x) => x.id === id);
    const parte = { ordenes: '9b', asignar: '9c', tablero: '9d' }[id] || '';
    $('vista').innerHTML = '<div class="vacio"><div class="icono">' + (p ? p.ico : '🛠') + '</div><h2>' + esc(p ? p.texto : '') + '</h2>' +
      '<p>Esta pantalla llega en la parte ' + parte + '. Mientras tanto se usa la hoja Taller_Base.</p></div>';
  }

  // ---------------------------------------------------------------- mis trabajos (mecánico)
  async function pantallaTrabajos() {
    const v = $('vista');
    if (!v.querySelector('.trabajo')) v.innerHTML = '<div class="cargando">Cargando tus trabajos…</div>';
    let r;
    try { r = await Api.llamar('misTrabajos'); } catch (e) {
      if (actual !== 'trabajos') return;
      v.innerHTML = '<div class="tarjeta"><p class="error">' + esc(e.message) + '</p><button class="boton claro" id="reintentar">Reintentar</button></div>';
      $('reintentar').onclick = pantallaTrabajos; return;
    }
    if (actual !== 'trabajos') return;
    const desfase = r.ahora - Date.now();   // diferencia entre el reloj del teléfono y el del sistema
    const motivos = r.motivos || [];
    if (!r.trabajos.length) {
      v.innerHTML = '<div class="vacio"><div class="icono">👍</div><h2>Sin trabajos pendientes</h2><p>Cuando te asignen una operación aparecerá aquí y te llegará un aviso en Telegram.</p></div>' + botonActualizar();
    } else {
      v.innerHTML = r.trabajos.map((t, k) => tarjetaTrabajo(t, k)).join('') + botonActualizar();
      r.trabajos.forEach((t, k) => conectarBotones(t, k, motivos));
      v.querySelectorAll('[data-rescate]').forEach((b) => { b.onclick = () => pantallaRescate(b.dataset.rescate, pantallaTrabajos); });
    }
    $('btnActualizar').onclick = () => { $('btnActualizar').textContent = 'Actualizando…'; pantallaTrabajos(); };
    const tic = () => r.trabajos.forEach((t, k) => {
      const el = $('reloj' + k); if (!el) return;
      const ahora = Date.now() + desfase;
      const ms = t.trabajadoMs + (t.corriendoDesde ? ahora - t.corriendoDesde : 0);
      el.textContent = hhmmss(ms);
      const est = t.horas * 3600000;
      const barra = $('barra' + k);
      if (barra && est) {
        barra.firstChild.style.width = Math.min(100, ms / est * 100) + '%';
        barra.classList.toggle('pasado', ms > est);
      }
      const pz = $('pausa' + k);
      if (pz && t.pausaDesde) pz.textContent = 'En pausa ' + hhmmss(ahora - t.pausaDesde) + ' · ' + t.motivoPausa;
    });
    tic();
    clearInterval(relojes); relojes = setInterval(tic, 1000);
    clearInterval(refresco); refresco = setInterval(() => { if (actual === 'trabajos' && $('velo').hidden) pantallaTrabajos(); }, 30000);
  }

  function botonActualizar() {
    return '<button class="boton claro" id="btnActualizar" style="margin-top:8px">↻ Actualizar</button>';
  }

  function tarjetaTrabajo(t, k) {
    const e = normal(t.estatus);
    const chip = e === 'en proceso' ? '<span class="chip proceso">▶ En proceso</span>'
      : e === 'pausada' ? '<span class="chip pausa">⏸ En pausa</span>' : '<span class="chip pendiente">Pendiente</span>';
    let botones;
    if (e === 'en proceso') botones = '<div class="fila-botones"><button class="boton ambar" data-ev="Pausar">⏸ Pausar</button><button class="boton verde" data-ev="Terminar">✅ Terminar</button></div>';
    else if (e === 'pausada') botones = '<div class="fila-botones"><button class="boton primario" data-ev="Reanudar">▶ Reanudar</button><button class="boton verde" data-ev="Terminar">✅ Terminar</button></div>';
    else botones = '<button class="boton primario" style="margin-top:14px" data-ev="Iniciar">▶ Iniciar</button>';
    return '<article class="tarjeta trabajo" id="trab' + k + '">' +
      '<div class="cabeza"><span class="orden">' + esc(t.orden) + '</span>' + chip + '</div>' +
      '<div class="op">' + esc(t.operacion) + '</div>' + verDetalle(t.detalle) +
      '<div class="reloj"><span class="grande" id="reloj' + k + '">0:00</span>' +
      '<span class="meta">de ' + (t.horas || '—') + ' h estándar</span></div>' +
      (t.horas ? '<div class="barra-avance" id="barra' + k + '"><i></i></div>' : '') +
      (e === 'pausada' ? '<p class="nota" id="pausa' + k + '"></p>' : '') +
      botones + (t.rescate ? '<button class="boton claro" style="margin-top:10px" data-rescate="' + esc(t.orden) + '">🚑 Datos del rescate (km y gastos)</button>' : '') + '</article>';
  }

  function conectarBotones(t, k, motivos) {
    $('trab' + k).querySelectorAll('button[data-ev]').forEach((b) => {
      b.onclick = () => {
        const ev = b.dataset.ev;
        if (ev === 'Pausar') {
          abrirHoja('¿Por qué pausas?', motivos.map((m, i) => '<button class="boton claro" data-m="' + i + '">' + esc(m) + '</button>').join('') +
            '<button class="boton" style="background:transparent" id="cancelar">Cancelar</button>');
          $('veloCuerpo').querySelectorAll('button[data-m]').forEach((x) => { x.onclick = () => { cerrarHoja(); enviar(t, 'Pausar', motivos[+x.dataset.m], b); }; });
          $('cancelar').onclick = cerrarHoja;
        } else if (ev === 'Terminar') {
          abrirHoja('¿Terminaste ' + t.operacion + '?', '<button class="boton verde" id="si">Sí, terminar</button><button class="boton" style="background:transparent" id="no">Todavía no</button>');
          $('si').onclick = () => { cerrarHoja(); enviar(t, 'Terminar', '', b); };
          $('no').onclick = cerrarHoja;
        } else {
          enviar(t, ev, '', b);
        }
      };
    });
  }

  async function enviar(t, evento, motivo, boton) {
    const tarjeta = boton.closest('.trabajo');
    tarjeta.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    boton.textContent = 'Enviando…';
    try {
      const r = await Api.llamar('tiempo', { orden: t.orden, renglon: t.renglon, evento: evento, motivo: motivo });
      aviso(evento === 'Terminar' ? '✅ Terminado · ' + r.horasReales + ' h reales' + (r.eficiencia !== '' ? ' · ' + r.eficiencia + ' %' : '')
        : evento === 'Pausar' ? '⏸ En pausa: ' + motivo : evento === 'Reanudar' ? '▶ Reanudado' : '▶ Iniciado');
    } catch (e) {
      aviso(e.message);
    }
    pantallaTrabajos();
  }

  // ---------------------------------------------------------------- 9b: órdenes (asesor)
  const cacheDatos = {};
  async function datosBase() {
    if (!cacheDatos.listas) { const rl = await Api.llamar('listas'); cacheDatos.listas = rl.listas; cacheDatos.sinUrea = rl.sinUrea; cacheDatos.tarifaMO = rl.tarifaMO; }
    if (!cacheDatos.modelos) cacheDatos.modelos = (await Api.llamar('modelos')).modelos;
    if (!cacheDatos.vins && !cacheDatos.cargandoVins) {
      cacheDatos.cargandoVins = true;
      Api.llamar('indiceVin').then((r) => {
        cacheDatos.vins = r.vins;
        const inp = $('inVin');   // si ya estaban escribiendo, se muestran las sugerencias al llegar la lista
        if (inp) inp.dispatchEvent(new Event('input'));
      }).catch(() => {}).finally(() => { cacheDatos.cargandoVins = false; });
    }
    return cacheDatos;
  }

  /** Busca VIN que coincidan: primero los que terminan con el texto, luego los que empiezan y luego los que lo contienen. */
  function sugerirVins(texto) {
    const q = texto.toUpperCase().replace(/\s/g, '');
    if (q.length < 3 || !cacheDatos.vins) return [];
    const fin = [], ini = [], med = [];
    for (const par of cacheDatos.vins) {
      const v = par[0];
      if (v === q) continue;
      if (v.endsWith(q)) fin.push(par); else if (v.startsWith(q)) ini.push(par); else if (v.indexOf(q) >= 0) med.push(par);
      if (fin.length >= 8) break;
    }
    return fin.concat(ini, med).slice(0, 8);
  }
  function resaltar(vin, q) {
    const i = vin.indexOf(q.toUpperCase());
    return i < 0 ? esc(vin) : esc(vin.slice(0, i)) + '<mark>' + esc(vin.slice(i, i + q.length)) + '</mark>' + esc(vin.slice(i + q.length));
  }
  const valores = (lista) => ((cacheDatos.listas || {})[lista] || []).map((x) => x.valor);
  // Modelos sin urea (gas o gasolina): lista editable en Config → modelos_sin_urea
  const SIN_UREA_DEFECTO = 'T80, X30, T30, T32, T50, 480G, 430G, 580G';
  function sinUrea(modelo) {
    const m = ' ' + String(modelo || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ';
    return String(cacheDatos.sinUrea || SIN_UREA_DEFECTO).split(',').map((x) => x.trim().toUpperCase()).filter(Boolean)
      .some((x) => m.indexOf(' ' + x + ' ') >= 0);
  }
  // Barra deslizable de 0 a 100 % de 1 en 1 (combustible y urea)
  function barraNivel(k, etiqueta, valor) {
    const n = /^\d+$/.test(String(valor || '')) ? Number(valor) : null;
    return '<div class="campo nivel"><span>' + etiqueta + '</span>' +
      '<div class="nivel-num" id="num_' + k + '">' + (n === null ? 'Mueve la barra' : n + ' %') + '</div>' +
      '<input type="range" min="0" max="100" step="1" data-nivel="' + k + '" value="' + (n === null ? 50 : n) + '"' + (n === null ? ' class="sin-mover"' : '') + ' aria-label="' + esc(etiqueta) + '">' +
      '<div class="nivel-marcas"><i>0</i><i>¼</i><i>½</i><i>¾</i><i>100 %</i></div></div>';
  }
  function prepararBarras(raiz, d, guardar) {
    raiz.querySelectorAll('[data-nivel]').forEach((r) => {
      const k = r.dataset.nivel;
      const pintar = () => { r.style.setProperty('--p', r.value + '%'); };
      pintar();
      r.addEventListener('input', () => {
        r.classList.remove('sin-mover'); pintar();
        d[k] = r.value; $('num_' + k).textContent = r.value + ' %'; guardar();
      });
    });
  }
  const conPct = (x) => /^\d+$/.test(String(x || '')) ? x + ' %' : (x || '');
  let filtroOrdenes = 'abiertas';

  async function pantallaOrdenes() {
    const v = $('vista');
    const s = Api.sesion();
    const puedeCrear = OFICINA.indexOf(normal(s.usuario.rol)) >= 0;   // asesor, coordinador, jefe de taller y gerente
    v.innerHTML = (puedeCrear ? '<button class="boton primario" id="btnNueva">+ Nueva orden</button>' : '') +
      '<div class="filtro"><button data-f="abiertas">Abiertas</button><button data-f="todas">Todas</button></div>' +
      '<div id="listaOrdenes"><div class="cargando">Cargando órdenes…</div></div>';
    if (puedeCrear) $('btnNueva').onclick = () => nuevaOrden(1);
    v.querySelectorAll('.filtro button').forEach((b) => {
      b.setAttribute('aria-pressed', b.dataset.f === filtroOrdenes);
      b.onclick = () => { filtroOrdenes = b.dataset.f; pantallaOrdenes(); };
    });
    let r;
    try { r = await Api.llamar('ordenes', { estado: filtroOrdenes }); } catch (e) {
      if (actual === 'ordenes') $('listaOrdenes').innerHTML = '<p class="error">' + esc(e.message) + '</p>';
      return;
    }
    if (actual !== 'ordenes') return;
    $('listaOrdenes').innerHTML = r.ordenes.length ? r.ordenes.map((o) => {
      const e = normal(o.estatus);
      const chip = o.vencida ? '<span class="chip vencida">⚠️ Vencida</span>'
        : e === 'terminada' || e === 'entregada' ? '<span class="chip terminada">' + esc(o.estatus) + '</span>'
        : '<span class="chip pendiente">' + esc(o.estatus || 'Recibida') + '</span>';
      return '<button class="tarjeta orden-tarjeta" data-o="' + esc(o.orden) + '">' +
        '<div class="cabeza" style="display:flex;justify-content:space-between;gap:8px"><b>' + esc(o.orden) + ' · ' + esc(o.modelo) + '</b>' + chip + '</div>' +
        '<div class="linea2">' + esc(o.tipo) + (o.promesa ? ' · promesa ' + esc(o.promesa) : '') + (o.asesor ? ' · ' + esc(o.asesor) : '') + '</div>' +
        '<div class="barra-avance"><i style="width:' + (o.avance || 0) + '%"></i></div>' +
        (o.portal ? '<div class="linea2" style="color:var(--verde)">✔ Capturada en el portal ELAM</div>' : '') + '</button>';
    }).join('') : '<div class="vacio"><div class="icono">📋</div><p>No hay órdenes ' + (filtroOrdenes === 'abiertas' ? 'abiertas' : '') + '.</p></div>';
    $('listaOrdenes').querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => pantallaDetalle(b.dataset.o); });
  }

  // Nueva orden en 4 pasos (como el formato de recepción ELAM). El borrador se guarda por si se cierra la app.
  const INV_CLAVE = 'taller_borrador_orden';
  function borrador() { try { return JSON.parse(sessionStorage.getItem(INV_CLAVE)) || null; } catch (e) { return null; } }
  function guardarBorrador(b) { sessionStorage.setItem(INV_CLAVE, JSON.stringify(b)); }
  const vinValido = (v) => /^[A-HJ-NPR-Z0-9]{8}[0-9X][A-HJ-NPR-Z0-9]{8}$/.test(v);
  /** Año modelo: 10.º carácter del VIN (ISO 3779), ciclo de 30 años, sin pasar del año siguiente. */
  function anioDeVin(vin) {
    const c = String(vin || '').toUpperCase().charAt(9);
    const letras = 'ABCDEFGHJKLMNPRSTVWXY';
    let a = letras.indexOf(c) >= 0 ? 2010 + letras.indexOf(c) : /[1-9]/.test(c) ? 2030 + Number(c) : 0;
    if (!a) return '';
    while (a > new Date().getFullYear() + 1) a -= 30;
    return String(a);
  }

  async function nuevaOrden(paso) {
    const v = $('vista');
    v.innerHTML = '<div class="cargando">Preparando…</div>';
    try { await datosBase(); } catch (e) { v.innerHTML = '<p class="error">' + esc(e.message) + '</p>'; return; }
    if (actual !== 'ordenes') return;
    const b = borrador() || { datos: {}, tipos: [], grupos: [], inventario: {}, unidad: null };
    const d = b.datos;
    const titulos = ['🚛 Vehículo', '👤 Cliente', '🔧 Servicio', '📋 Inventario', '✍️ Firma del cliente'];
    const TOTAL = titulos.length;
    const cab = '<div class="pasos">' + titulos.map((x, n) => '<i class="' + (n + 1 <= paso ? 'hecho' : '') + '"></i>').join('') + '</div>' +
      '<div class="paso-titulo">Nueva orden · paso ' + paso + ' de ' + TOTAL + '</div><h2>' + titulos[paso - 1] + '</h2>';
    const campo = (k, etiqueta, extra) => '<label class="campo"><span>' + etiqueta + '</span><input data-k="' + k + '" value="' + esc(d[k] || '') + '" ' + (extra || '') + '></label>';
    const opciones = (lista, elegidos, attr) => '<div class="opciones">' + valores(lista).map((x) =>
      '<button type="button" class="opcion" ' + attr + '="' + esc(x) + '" aria-pressed="' + (elegidos.indexOf(x) >= 0) + '">' + esc(x) + '</button>').join('') + '</div>';
    let cuerpo = '';
    if (paso === 1) {
      cuerpo = '<label class="campo" style="margin-bottom:0"><span>VIN · escribe los últimos dígitos o el VIN completo</span><input id="inVin" data-k="VIN" maxlength="17" autocapitalize="characters" autocomplete="off" spellcheck="false" value="' + esc(d.VIN || '') + '"></label>' +
        '<div class="sugerencias" id="vinSug" hidden></div>' +
        '<div id="vinEstado"></div>' +
        '<label class="campo" style="margin-top:12px"><span>Modelo</span><select data-k="Modelo"><option value="">Elige el modelo</option>' +
        cacheDatos.modelos.map((m) => '<option' + (m.modelo === d.Modelo ? ' selected' : '') + '>' + esc(m.modelo) + '</option>').join('') + '</select></label>' +
        '<div class="dos">' + campo('Kilometraje', 'Kilometraje', 'inputmode="numeric"') + campo('Placas', 'Placas') + '</div>' +
        '<div class="dos">' + campo('Color', 'Color') + campo('Anio_modelo', 'Año modelo', 'inputmode="numeric" maxlength="4"') + '</div>' +
        '<label class="campo"><span>Tipo de carrocería</span>' + opciones('TipoCarroceria', [d.Tipo_carroceria || ''], 'data-carroceria') + '</label>' +
        barraNivel('Nivel_combustible', '⛽ Nivel de combustible', d.Nivel_combustible) +
        '<div id="cajaUrea"' + (sinUrea(d.Modelo) ? ' hidden' : '') + '>' + barraNivel('Nivel_urea_pct', '💧 Nivel de urea', d.Nivel_urea_pct) + '</div>' +
        '<p class="nota" id="notaUrea"' + (sinUrea(d.Modelo) ? '' : ' hidden') + '>💧 Urea: no aplica para este modelo (gas o gasolina).</p>';
    } else if (paso === 2) {
      cuerpo = '<input type="file" id="archivoCSF" accept="application/pdf,.pdf" hidden>' +
        '<button type="button" class="boton claro" id="btnCSF">📄 Cargar constancia de situación fiscal (PDF)</button>' +
        '<div id="csfEstado" style="margin:8px 0 14px">' + (b.desdeCSF ? '<div class="unidad">✔ Datos tomados de la constancia fiscal. Revisa y completa teléfono y correo.</div>' : '<p class="nota">La constancia se lee aquí en el teléfono; el PDF no se sube ni se guarda.</p>') + '</div>' +
        campo('Razon_social', 'Razón social (como en la constancia fiscal)') + campo('RFC', 'R.F.C.', 'autocapitalize="characters" maxlength="13"') +
        campo('Regimen_fiscal', 'Régimen fiscal') +
        '<div class="dos">' + campo('CP_fiscal', 'C.P. fiscal', 'inputmode="numeric" maxlength="5"') + '<span></span></div>' +
        '<label class="campo"><span>Domicilio fiscal</span><textarea data-k="Domicilio_fiscal" style="min-height:64px">' + esc(d.Domicilio_fiscal || '') + '</textarea></label>' +
        campo('Telefono', 'Teléfono / celular', 'inputmode="tel"') + campo('Correo', 'Correo', 'inputmode="email"') +
        campo('Nombre_quien_deja', 'Nombre de quien deja la unidad');
    } else if (paso === 3) {
      cuerpo = '<label class="campo"><span>Tipo de servicio (puedes elegir varios)</span>' + opciones('TipoServicio', b.tipos, 'data-tipo') + '</label>' +
        '<div id="cajaRescate" class="apoyo"' + (esRescateB(b) ? '' : ' hidden') + '><div class="paso-titulo">🚑 Rescate: ¿cómo se paga?</div><div class="opciones" style="margin-top:6px">' +
          ['Garantía', 'Cliente'].map((x) => '<button type="button" class="opcion" data-rcobro="' + x + '" aria-pressed="' + (d.Rescate_cobro === x) + '">' + (x === 'Garantía' ? '🛡 Garantía' : '💵 Cobro al cliente') + '</button>').join('') + '</div></div>' +
        '<div id="secServicio"></div>' +
        '<label class="campo"><span>Falla reportada / solicitud del cliente</span><textarea data-k="Falla_reportada">' + esc(d.Falla_reportada || '') + '</textarea></label>' +
        '<label class="campo"><span>Grupo / sistema</span>' + opciones('GrupoSistema', b.grupos, 'data-grupo') + '</label>' +
        '<div class="dos">' + campo('Promesa_fecha', 'Promesa (fecha)', 'type="date"') + campo('Promesa_hora', 'Promesa (hora)', 'type="time"') + '</div>';
    } else if (paso === 5) {
      const E = window.TALLER_CONFIG.EMPRESA || {};
      cuerpo = '<div class="unidad" style="background:var(--azul-claro);color:var(--azul)"><b>' + esc(d.Modelo || '') + '</b>' + (d.VIN ? ' · ' + esc(d.VIN) : '') +
        '<br>' + esc(d.Razon_social || '') + '<br>' + esc(b.tipos.join(', ')) + (d.Kilometraje ? ' · ' + esc(Number(d.Kilometraje).toLocaleString('es-MX')) + ' km' : '') +
        (esPreventivo(b) && b.servicio ? '<br>Servicio ' + esc(textoServicio(b.servicio)) + ' · ' + (b.opsServicio || []).filter((x) => x.sel !== false).length + ' operaciones' : '') + '</div>' +
        '<p class="nota" style="margin-top:12px">' + esc(E.LEYENDA || '') + '</p>' +
        '<p class="nota"><b>' + esc(E.AUTORIZACION || '') + '</b></p>' +
        '<div class="firma-caja"><canvas id="lienzo" width="600" height="220"></canvas><span class="firma-guia" id="guia">Firme aquí con el dedo</span></div>' +
        '<div class="fila-botones" style="margin-top:8px"><button type="button" class="boton claro" id="borrarFirma">Borrar firma</button>' +
        '<button type="button" class="boton claro" id="sinFirma">Sin firma</button></div>';
    } else {
      const puntos = valores('Inventario');
      cuerpo = '<p class="nota">Todo inicia en ✓. Toca lo que falte o esté dañado para marcarlo ✗.</p>' +
        '<div class="inventario">' + puntos.map((x) => {
          const ok = b.inventario[x] !== false;
          return '<button type="button" class="inv" data-inv="' + esc(x) + '" aria-pressed="' + ok + '"><b>' + (ok ? '✓' : '✗') + '</b>' + esc(x) + '</button>';
        }).join('') + '</div>' +
        '<label class="campo" style="margin-top:14px"><span>Detalles / daños de la unidad (golpes, rayones, faltantes)</span><textarea data-k="Detalles_danios">' + esc(d.Detalles_danios || '') + '</textarea></label>';
    }
    v.innerHTML = '<form class="tarjeta" id="formOrden" novalidate>' + cab + cuerpo +
      '<p class="error" id="errOrden" hidden></p>' +
      '<div class="fila-botones">' + (paso > 1 ? '<button type="button" class="boton claro" id="atras">← Atrás</button>' : '<button type="button" class="boton claro" id="cancelarOrden">Cancelar</button>') +
      '<button type="submit" class="boton primario" id="siguiente">' + (paso < TOTAL ? 'Siguiente →' : 'Crear orden') + '</button></div></form>';

    const leer = () => {
      v.querySelectorAll('[data-k]').forEach((el) => { d[el.dataset.k] = el.value.trim(); });
      if (d.VIN) d.VIN = d.VIN.toUpperCase().replace(/\s/g, '');
      guardarBorrador(b);
    };
    const error = (t) => { $('errOrden').textContent = t; $('errOrden').hidden = !t; };
    const unaOpcion = (attr, k) => v.querySelectorAll('[' + attr + ']').forEach((x) => {
      x.onclick = () => { d[k] = x.getAttribute(attr) === d[k] ? '' : x.getAttribute(attr);
        v.querySelectorAll('[' + attr + ']').forEach((y) => y.setAttribute('aria-pressed', y.getAttribute(attr) === d[k])); guardarBorrador(b); };
    });
    const variasOpciones = (attr, arr) => v.querySelectorAll('[' + attr + ']').forEach((x) => {
      x.onclick = () => { const val = x.getAttribute(attr); const i = arr.indexOf(val);
        if (i >= 0) arr.splice(i, 1); else arr.push(val);
        x.setAttribute('aria-pressed', arr.indexOf(val) >= 0); guardarBorrador(b); error(''); };
    });

    if (paso === 1) {
      unaOpcion('data-carroceria', 'Tipo_carroceria');
      prepararBarras(v, d, () => guardarBorrador(b));
      v.querySelector('[data-k="Modelo"]').addEventListener('change', (e) => {
        const no = sinUrea(e.target.value);
        $('cajaUrea').hidden = no; $('notaUrea').hidden = !no;
      });
      const pintarVin = () => {
        const vin = $('inVin').value.toUpperCase().replace(/\s/g, '');
        const est = $('vinEstado');
        if (!vin) { est.innerHTML = '<p class="nota">Si no hay VIN, elige el modelo.</p>'; return; }
        if (vin.length < 17) {
          est.innerHTML = '<p class="nota">' + vin.length + ' de 17 caracteres' +
            (vin.length >= 3 && !cacheDatos.vins ? ' · cargando lista de VIN…' : vin.length >= 3 && !sugerirVins(vin).length ? ' · sin coincidencias en el registro de ventas' : '') + '</p>';
          return;
        }
        if (!vinValido(vin)) { est.innerHTML = '<p class="vin-mal">VIN inválido: sin I, O ni Q, y el 9.º debe ser número o X.</p>'; return; }
        // Año modelo desde el 10.º carácter del VIN
        const anio = anioDeVin(vin);
        const inAnio = v.querySelector('[data-k="Anio_modelo"]');
        if (anio && inAnio && !inAnio.value) { inAnio.value = anio; d.Anio_modelo = anio; guardarBorrador(b); }
        est.innerHTML = '<p class="vin-ok">✓ VIN válido' + (anio ? ' · año ' + anio : '') + ' · buscando la unidad…</p>';
        Api.llamar('buscarVin', { vin: vin }).then((r) => {
          if ($('inVin') === null || $('inVin').value.toUpperCase().replace(/\s/g, '') !== vin) return;
          if (r.unidad) {
            b.unidad = r.unidad;
            ['Modelo', 'No_motor', 'Razon_social', 'Fecha_venta'].forEach((k) => { if (r.unidad[k] && !d[k]) d[k] = r.unidad[k]; });
            const sel = v.querySelector('select[data-k="Modelo"]');
            if (sel && r.unidad.Modelo) { if (![...sel.options].some((o) => o.value === r.unidad.Modelo)) sel.add(new Option(r.unidad.Modelo)); sel.value = r.unidad.Modelo; }
            est.innerHTML = '<div class="unidad">✔ ' + esc(r.unidad.Modelo) + ' · motor ' + esc(r.unidad.No_motor) + '<br>' + esc(r.unidad.Razon_social) +
              (r.unidad.Fecha_venta ? ' · vendida ' + esc(r.unidad.Fecha_venta) : '') + '</div>';
            guardarBorrador(b);
          } else {
            est.innerHTML = '<p class="vin-ok">✓ VIN válido · no está en el registro de ventas: elige el modelo.</p>';
          }
        }).catch((e) => { est.innerHTML = '<p class="vin-mal">' + esc(e.message) + '</p>'; });
      };
      const pintarSugerencias = () => {
        const q = $('inVin').value.toUpperCase().replace(/\s/g, '');
        const lista = vinValido(q) ? [] : sugerirVins(q);
        const caja = $('vinSug');
        if (!lista.length) { caja.hidden = true; caja.innerHTML = ''; return; }
        caja.innerHTML = lista.map((p) => '<button type="button" data-vin="' + esc(p[0]) + '"><span>' + resaltar(p[0], q) + '</span><span class="mod">' + esc(p[1]) + '</span></button>').join('');
        caja.hidden = false;
        caja.querySelectorAll('[data-vin]').forEach((x) => {
          x.onclick = () => { $('inVin').value = x.dataset.vin; caja.hidden = true; d.VIN = x.dataset.vin; guardarBorrador(b); pintarVin(); };
        });
      };
      $('inVin').addEventListener('input', () => { $('inVin').value = $('inVin').value.toUpperCase(); pintarVin(); pintarSugerencias(); error(''); });
      pintarVin();
    }
    if (paso === 2) {
      $('btnCSF').onclick = () => $('archivoCSF').click();
      $('archivoCSF').onchange = async () => {
        const archivo = $('archivoCSF').files[0];
        const est = $('csfEstado');
        if (!archivo) return;
        est.innerHTML = '<p class="nota">Leyendo la constancia…</p>';
        try {
          const r = await window.LectorCSF.leerArchivo(archivo);
          if (!r.ok) {
            est.innerHTML = '<p class="vin-mal">' + (r.esConstancia ? 'No pude leer el RFC o la razón social de esta constancia.' : 'Este PDF no parece una constancia de situación fiscal.') + ' Captura los datos a mano.</p>';
            return;
          }
          leer();
          ['RFC', 'Razon_social', 'Regimen_fiscal', 'CP_fiscal', 'Domicilio_fiscal'].forEach((k) => {
            if (r.datos[k]) {
              d[k] = r.datos[k];
              const el = v.querySelector('[data-k="' + k + '"]');
              if (el) el.value = r.datos[k];
            }
          });
          b.desdeCSF = true; guardarBorrador(b); error('');
          est.innerHTML = '<div class="unidad">✔ ' + esc(r.datos.tipo) + ' · RFC ' + esc(r.datos.RFC) + '<br>' + esc(r.datos.Razon_social) +
            (r.faltan.length ? '<br>⚠️ Revisa a mano: ' + esc(r.faltan.join(', ').replace(/_/g, ' ')) : '') +
            '<br>Completa teléfono y correo.</div>';
          const tel = v.querySelector('[data-k="Telefono"]'); if (tel && !tel.value) tel.focus();
        } catch (e) {
          est.innerHTML = '<p class="vin-mal">' + esc(e.message) + '</p>';
        } finally {
          $('archivoCSF').value = '';
        }
      };
    }
    if (paso === 3) {
      variasOpciones('data-tipo', b.tipos); variasOpciones('data-grupo', b.grupos);
      v.querySelectorAll('[data-tipo]').forEach((x) => { const antes = x.onclick; x.onclick = () => { antes(); pintarServicio(b, d); $('cajaRescate').hidden = !esRescateB(b); }; });
      v.querySelectorAll('[data-rcobro]').forEach((x) => { x.onclick = () => {
        d.Rescate_cobro = x.dataset.rcobro; guardarBorrador(b); error('');
        v.querySelectorAll('[data-rcobro]').forEach((y) => y.setAttribute('aria-pressed', y === x));
      }; });
      pintarServicio(b, d);
    }
    if (paso === 4) v.querySelectorAll('[data-inv]').forEach((x) => {
      x.onclick = () => { const k = x.dataset.inv; b.inventario[k] = b.inventario[k] === false;
        const ok = b.inventario[k] !== false; x.setAttribute('aria-pressed', ok); x.querySelector('b').textContent = ok ? '✓' : '✗'; guardarBorrador(b); };
    });
    if (paso === 5) prepararFirma(b, error);

    if ($('atras')) $('atras').onclick = () => { leer(); nuevaOrden(paso - 1); };
    if ($('cancelarOrden')) $('cancelarOrden').onclick = () => {
      abrirHoja('¿Descartar esta orden?', '<button class="boton claro" style="color:var(--rojo)" id="siDescartar">Sí, descartar</button><button class="boton" style="background:transparent" id="noDescartar">Seguir capturando</button>');
      $('siDescartar').onclick = () => { sessionStorage.removeItem(INV_CLAVE); cerrarHoja(); pantallaOrdenes(); };
      $('noDescartar').onclick = cerrarHoja;
    };
    $('formOrden').onsubmit = async (ev) => {
      ev.preventDefault(); leer(); error('');
      if (paso === 1) {
        if (d.VIN && !vinValido(d.VIN)) return error('Revisa el VIN: 17 caracteres, sin I, O ni Q, y el 9.º número o X.');
        if (!d.VIN && !d.Modelo) return error('Escribe el VIN o elige el modelo.');
        if (!d.Modelo) return error('Elige el modelo.');
        if (!/^\d+$/.test(String(d.Kilometraje || '').replace(/,/g, ''))) return error('Escribe el kilometraje (solo números).');
        d.Kilometraje = String(d.Kilometraje).replace(/,/g, '');
        if (!/^\d+$/.test(String(d.Nivel_combustible || ''))) return error('Mueve la barra del nivel de combustible.');
        if (sinUrea(d.Modelo)) d.Nivel_urea_pct = 'No aplica';
        else if (!/^\d+$/.test(String(d.Nivel_urea_pct || ''))) return error('Mueve la barra del nivel de urea.');
        guardarBorrador(b);
      }
      if (paso === 2) {
        if (!d.Razon_social) return error('Escribe la razón social del cliente o carga su constancia fiscal.');
        d.RFC = String(d.RFC || '').toUpperCase().replace(/\s/g, '');
        if (d.RFC && !/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(d.RFC)) return error('Revisa el RFC: 12 caracteres (empresa) o 13 (persona física).');
        if (d.CP_fiscal && !/^\d{5}$/.test(d.CP_fiscal)) return error('El código postal fiscal debe tener 5 números.');
        if (d.Correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.Correo)) return error('Revisa el correo.');
        guardarBorrador(b);
      }
      if (paso === 3) {
        if (!b.tipos.length) return error('Elige al menos un tipo de servicio.');
        if (esRescateB(b) && !d.Rescate_cobro) return error('Rescate: elige si es por garantía o con cobro al cliente.');
        if (!esRescateB(b)) delete d.Rescate_cobro;
        if (esPreventivo(b) && b.servTabla && !b.servicio) return error('Elige qué servicio de mantenimiento es (por kilometraje o por tiempo).');
        if (!d.Falla_reportada) d.Falla_reportada = esPreventivo(b) && b.servicio ? 'Servicio de mantenimiento preventivo ' + textoServicio(b.servicio) : '';
        if (!d.Falla_reportada) return error('Escribe la falla reportada o lo que pide el cliente.');
        guardarBorrador(b);
      }
      if (paso === 5 && !b.firma && !b.sinFirma) return error('Pide al cliente que firme, o toca "Sin firma".');
      if (paso < TOTAL) return nuevaOrden(paso + 1);

      // Crear
      const btn = $('siguiente'); btn.disabled = true; btn.textContent = 'Creando…';
      const datos = Object.assign({}, d, { Grupo_sistema: b.grupos.join(', '), Kilometraje: String(d.Kilometraje || '').replace(/\D/g, '') });
      if (datos.Promesa_fecha) { const p = datos.Promesa_fecha.split('-'); datos.Promesa_fecha = p[2] + '/' + p[1] + '/' + p[0]; }
      if (b.firma) datos.Firma_cliente = b.firma;
      const inventario = valores('Inventario').map((x) => ({ punto: x, estado: b.inventario[x] !== false }));
      // Operaciones del servicio de mantenimiento (solo si es preventivo)
      const opsServ = esPreventivo(b) && b.servicio ? (b.opsServicio || []).filter((x) => x.sel !== false).map((x) => ({
        operacion: x.operacion, accion: x.accion, accionTexto: x.accionTexto, noParte: x.noParte, cantidad: x.cantidad, horas: x.horas })) : [];
      if (opsServ.length) datos.Servicio_mantenimiento = textoServicio(b.servicio);
      try {
        const r = await Api.llamar('crearOrden', { datos: datos, tipos: b.tipos, inventario: inventario, operaciones: opsServ,
          agrupar: true, servicioTexto: opsServ.length ? textoServicio(b.servicio) : '', intervalo: b.servicio ? b.servicio.intervalo : '' });
        sessionStorage.removeItem(INV_CLAVE);
        // Datos para el PDF (los mismos que se guardaron)
        const ahora = new Date();
        const paraPDF = Object.assign({}, datos, {
          No_orden_app: r.orden, Tipo_servicio: r.tipoPortal, Tipos_servicio_app: b.tipos.join(', '),
          Asesor: datos.Asesor || Api.sesion().usuario.nombre, Anio_modelo: datos.Anio_modelo || anioDeVin(datos.VIN),
          Ingreso_fecha: ahora.toLocaleDateString('es-MX'), Ingreso_hora: ahora.toTimeString().slice(0, 5),
          Fecha_venta: b.unidad && b.unidad.Fecha_venta ? b.unidad.Fecha_venta : datos.Fecha_venta || '',
          No_motor: datos.No_motor || (b.unidad ? b.unidad.No_motor : '')
        });
        const invPDF = inventario.map((x) => ({ punto: x.punto, estado: x.estado ? '✓' : '✗' }));
        const puedeAsignar = JEFES.indexOf(normal(Api.sesion().usuario.rol)) >= 0;
        v.innerHTML = '<div class="tarjeta exito"><div style="font-size:40px">✅</div><div>Orden creada</div><div class="num">' + esc(r.orden) + '</div>' +
          '<p class="nota">Tipo para el portal: <b>' + esc(r.tipoPortal) + '</b>. El aviso 🆕 ya va en camino al grupo.</p>' +
          '<button class="boton verde" id="pdfOrden">📄 PDF para el cliente</button>' +
          (puedeAsignar ? '<button class="boton primario" style="margin-top:10px" id="asignarYa">👷 Asignar mecánico</button>' : '') +
          '<button class="boton claro" style="margin-top:10px" id="otraOrden">+ Otra orden</button>' +
          '<button class="boton claro" style="margin-top:10px" id="verOrdenes">Ver órdenes</button></div>';
        const opsPDF = opsServ.length ? agruparLocal(opsServ, textoServicio(b.servicio)) : [];
        $('pdfOrden').onclick = () => generarPDF({ orden: paraPDF, inventario: invPDF, operaciones: opsPDF }, $('pdfOrden'));
        if (puedeAsignar) $('asignarYa').onclick = () => { abrir('asignar'); pantallaAsignarOrden(r.orden); };
        $('otraOrden').onclick = () => nuevaOrden(1);
        $('verOrdenes').onclick = pantallaOrdenes;
      } catch (e) {
        error(e.message); btn.disabled = false; btn.textContent = 'Crear orden';
      }
    };
    window.scrollTo(0, 0);
  }

  // ---------------------------------------------------------------- servicio de mantenimiento (paso 3)
  const esPreventivo = (b) => b.tipos.some((t) => /preventivo/.test(normal(t)));
  const fmtNum = (n) => Number(n).toLocaleString('es-MX');
  /** Igual que agruparServicio_ de la puerta: grupo con tiempo (prioridad) y grupo sin tiempo, con su detalle. */
  function agruparLocal(ops, texto) {
    const linea = (x) => '• ' + x.operacion + (x.accionTexto ? ' (' + x.accionTexto + ')' : '') + (x.noParte ? ' · ' + x.noParte + (x.cantidad ? ' × ' + x.cantidad : '') : '') + (Number(x.horas) ? ' · ' + x.horas + ' h' : '');
    const con = ops.filter((x) => Number(x.horas) > 0), sin = ops.filter((x) => !(Number(x.horas) > 0));
    const g = [];
    if (con.length) g.push({ operacion: 'Servicio ' + texto + ' · operaciones con tiempo (' + con.length + ')', horas: Math.round(con.reduce((s, x) => s + Number(x.horas), 0) * 100) / 100, detalle: con.map(linea).join('\n') });
    if (sin.length) g.push({ operacion: 'Servicio ' + texto + ' · inspecciones y revisiones sin tiempo (' + sin.length + ')', horas: 0, detalle: sin.map(linea).join('\n') });
    return g;
  }
  /** Lista desplegable con el detalle de un grupo de servicio. */
  const verDetalle = (det) => det ? '<details style="margin-top:4px"><summary class="nota" style="cursor:pointer">Ver lo que incluye (' + det.split('\n').length + ')</summary>' +
    '<div class="nota" style="white-space:pre-line;margin-top:4px">' + esc(det) + '</div></details>' : '';

  function textoServicio(s) {
    return fmtNum(s.intervalo) + (s.unidad === 'horas' ? ' h motor' : ' km') + (s.meses ? ' / ' + s.meses + ' meses' : '');
  }

  async function pintarServicio(b, d) {
    const caja = $('secServicio');
    if (!caja) return;
    if (!esPreventivo(b)) { caja.innerHTML = ''; return; }
    if (!d.Modelo) { caja.innerHTML = '<p class="nota">Elige el modelo en el paso 1 para ver sus servicios.</p>'; return; }
    // Lista de servicios del modelo (una sola vez por modelo)
    if (!b.servLista || b.servModelo !== d.Modelo) {
      caja.innerHTML = '<p class="nota">Cargando servicios del ' + esc(d.Modelo) + '…</p>';
      try {
        const r = await Api.llamar('serviciosModelo', { modelo: d.Modelo });
        b.servLista = r.servicios || []; b.servModelo = d.Modelo; b.servTabla = b.servLista.length > 0;
        if (!b.servTabla) { b.servicio = null; b.opsServicio = []; }
        guardarBorrador(b);
      } catch (e) { caja.innerHTML = '<p class="error">' + esc(e.message) + '</p>'; return; }
    }
    if (!$('secServicio')) return;
    if (!b.servTabla) { caja.innerHTML = '<div class="tarjeta"><p class="nota">El ' + esc(d.Modelo) + ' no tiene tabla de mantenimiento cargada: describe el servicio en la falla reportada.</p></div>'; return; }
    const por = b.servPor || 'km';
    const km = Number(d.Kilometraje) || 0;
    const sugerido = (b.servLista.find((s) => s.intervalo >= km) || b.servLista[b.servLista.length - 1]).intervalo;
    let chips;
    if (por === 'km') {
      chips = b.servLista.map((s) => '<button type="button" class="opcion" data-serv="' + s.intervalo + '" aria-pressed="' + (!!b.servicio && b.servicio.intervalo === s.intervalo) + '">' +
        (s.intervalo === sugerido && km ? '⭐ ' : '') + fmtNum(s.intervalo) + (s.unidad === 'horas' ? ' h' : ' km') + '</button>').join('');
    } else {
      const vistos = {};
      chips = b.servLista.filter((s) => s.meses && !vistos[s.meses] && (vistos[s.meses] = true)).map((s) =>
        '<button type="button" class="opcion" data-serv="' + s.intervalo + '" aria-pressed="' + (!!b.servicio && b.servicio.intervalo === s.intervalo) + '">' + s.meses + ' meses</button>').join('');
      if (!chips) chips = '<p class="nota">Esta tabla no trae servicios por tiempo.</p>';
    }
    const ops = b.opsServicio || [];
    const sel = ops.filter((x) => x.sel !== false);
    const horas = Math.round(sel.reduce((s2, x) => s2 + (Number(x.horas) || 0), 0) * 100) / 100;
    // Se muestran en 2 grupos: primero las que tienen tiempo (prioridad), luego las de 0 h
    const fila = (x, i) => '<label style="display:flex;gap:10px;padding:7px 0;border-bottom:1px solid var(--borde)"><input type="checkbox" data-opserv="' + i + '"' + (x.sel !== false ? ' checked' : '') + ' style="width:20px;height:20px">' +
      '<span>' + esc(x.operacion) + ' <span class="nota">· ' + esc(x.accionTexto) + '</span><br><span class="nota">' + (x.noParte ? esc(x.noParte) + ' × ' + esc(x.cantidad) + ' · ' : '') + x.horas + ' h</span></span></label>';
    const conT = ops.map((x, i) => [x, i]).filter((p) => Number(p[0].horas) > 0);
    const sinT = ops.map((x, i) => [x, i]).filter((p) => !(Number(p[0].horas) > 0));
    const nSel = (arr) => arr.filter((p) => p[0].sel !== false).length;
    caja.innerHTML = '<div class="tarjeta" style="background:var(--azul-claro)"><h2 style="margin-bottom:8px">🛠 ¿Qué servicio es?</h2>' +
      '<div class="filtro" style="margin-top:0"><button type="button" data-por="km" aria-pressed="' + (por === 'km') + '">Por kilometraje</button>' +
      '<button type="button" data-por="tiempo" aria-pressed="' + (por === 'tiempo') + '">Por tiempo</button></div>' +
      (por === 'km' && km ? '<p class="nota">⭐ sugerido por los ' + fmtNum(km) + ' km de la unidad</p>' : '') +
      '<div class="opciones">' + chips + '</div>' +
      (b.servicio ? '<p style="margin:12px 0 6px"><b>Servicio ' + esc(textoServicio(b.servicio)) + '</b> · ' + sel.length + ' de ' + ops.length + ' operaciones · ' + horas + ' h estándar</p>' +
        '<p class="nota" style="margin:0 0 6px">Se asigna completo a un solo mecánico, en 2 grupos.</p>' +
        '<div style="max-height:340px;overflow:auto;background:#fff;border-radius:10px;padding:4px 10px">' +
        (conT.length ? '<div class="paso-titulo" style="margin-top:8px">🔧 1. Con tiempo · prioridad · ' + nSel(conT) + ' de ' + conT.length + ' · ' + horas + ' h</div>' + conT.map((p) => fila(p[0], p[1])).join('') : '') +
        (sinT.length ? '<div class="paso-titulo" style="margin-top:12px">🔍 2. Sin tiempo (inspecciones y revisiones) · ' + nSel(sinT) + ' de ' + sinT.length + '</div>' + sinT.map((p) => fila(p[0], p[1])).join('') : '') +
        '</div>' : '') +
      '</div>';
    caja.querySelectorAll('[data-por]').forEach((x) => { x.onclick = () => { b.servPor = x.dataset.por; guardarBorrador(b); pintarServicio(b, d); }; });
    caja.querySelectorAll('[data-serv]').forEach((x) => {
      x.onclick = async () => {
        const k = Number(x.dataset.serv);
        x.textContent = 'Cargando…';
        try {
          const r = await Api.llamar('serviciosModelo', { modelo: d.Modelo, km: k });
          b.servicio = { intervalo: r.intervalo, unidad: r.unidad, meses: r.meses, por: b.servPor || 'km' };
          b.opsServicio = r.operaciones.map((o) => Object.assign({ sel: true }, o));
          guardarBorrador(b);
        } catch (e) { aviso(e.message); }
        pintarServicio(b, d);
      };
    });
    caja.querySelectorAll('[data-opserv]').forEach((c) => { c.onchange = () => { b.opsServicio[+c.dataset.opserv].sel = c.checked; guardarBorrador(b); pintarServicio(b, d); }; });
  }

  // ---------------------------------------------------------------- firma del cliente
  function prepararFirma(b, error, guardar) {
    const guardarB = guardar || guardarBorrador;   // la firma de entrega no toca el borrador de la orden nueva
    const c = $('lienzo'), ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0B1F44';
    if (b.firma) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, c.width, c.height); img.src = b.firma; $('guia').hidden = true; }
    if (b.sinFirma) $('guia').textContent = 'Sin firma (el cliente firmará después)';
    let dibujando = false, trazos = 0;
    const punto = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
    c.addEventListener('pointerdown', (e) => { dibujando = true; c.setPointerCapture(e.pointerId); const p = punto(e); ctx.beginPath(); ctx.moveTo(p[0], p[1]); $('guia').hidden = true; error(''); });
    c.addEventListener('pointermove', (e) => { if (!dibujando) return; const p = punto(e); ctx.lineTo(p[0], p[1]); ctx.stroke(); trazos++; });
    const fin = () => {
      if (!dibujando) return; dibujando = false;
      if (trazos < 3) return;
      // Se guarda reducida para que quepa en una celda de la hoja
      const ch = document.createElement('canvas'); ch.width = 450; ch.height = 165;
      const x = ch.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, ch.width, ch.height); x.drawImage(c, 0, 0, ch.width, ch.height);
      let url = ch.toDataURL('image/png');
      if (url.length > 40000) url = ch.toDataURL('image/jpeg', 0.7);
      b.firma = url; b.sinFirma = false; guardarB(b);
    };
    c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin); c.addEventListener('pointerleave', fin);
    $('borrarFirma').onclick = () => {
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); trazos = 0;
      b.firma = null; guardarB(b); $('guia').hidden = false; $('guia').textContent = 'Firme aquí con el dedo';
    };
    if ($('sinFirma')) $('sinFirma').onclick = () => {
      abrirHoja('¿Crear la orden sin firma?', '<p class="nota">El PDF dirá "Sin firma del cliente".</p>' +
        '<button class="boton claro" id="siSinFirma">Sí, sin firma</button><button class="boton" style="background:transparent" id="noSinFirma">Que firme</button>');
      $('siSinFirma').onclick = () => { b.sinFirma = true; b.firma = null; guardarB(b); cerrarHoja(); $('borrarFirma').click(); $('guia').textContent = 'Sin firma (el cliente firmará después)'; error(''); };
      $('noSinFirma').onclick = cerrarHoja;
    };
  }

  // ---------------------------------------------------------------- PDF
  async function generarPDF(datos, boton) {
    const antes = boton.textContent;
    boton.disabled = true; boton.textContent = 'Generando PDF…';
    try {
      const blob = await window.PDFOrden.crear(datos);
      window.PDFOrden.opciones(blob, 'Orden_' + (datos.orden.No_orden_app || 'servicio') + '.pdf', abrirHoja, cerrarHoja, aviso);
    } catch (e) { aviso(e.message); }
    boton.disabled = false; boton.textContent = antes;
  }

  // ---------------------------------------------------------------- detalle de una orden
  let turno = 0;   // evita que una pantalla vieja (que aún cargaba) tape a la nueva
  async function pantallaDetalle(numero) {
    const mi = ++turno, v = $('vista');
    v.innerHTML = '<div class="cargando">Cargando ' + esc(numero) + '…</div>';
    let r;
    try { r = await Api.llamar('orden', { orden: numero }); } catch (e) { if (mi === turno) v.innerHTML = '<p class="error">' + esc(e.message) + '</p>'; return; }
    if (mi !== turno) return;
    const o = r.orden;
    const puedeAsignar = JEFES.indexOf(normal(Api.sesion().usuario.rol)) >= 0;
    const rolYo = normal(Api.sesion().usuario.rol);
    const soyGerente = rolYo === 'gerente de servicio';
    const puedeBorrar = OFICINA.indexOf(rolYo) >= 0;   // el gerente borra directo; los demás piden autorización
    const entregadaYa = normal(o.Estatus_app) === 'entregada';
    const puedeEditar = OFICINA.indexOf(rolYo) >= 0 && (!entregadaYa || soyGerente);
    v.innerHTML = '<button class="boton claro" id="volver" style="margin-bottom:12px">← Órdenes</button>' +
      '<div class="tarjeta"><div style="display:flex;justify-content:space-between;gap:8px"><h2 style="margin:0">' + esc(o.No_orden_app) + ' · ' + esc(o.Modelo) + '</h2>' +
      '<span class="chip pendiente">' + esc(o.Estatus_app || 'Recibida') + '</span></div>' +
      '<p class="nota">' + esc(o.Razon_social || '') + (o.VIN ? '<br>VIN ' + esc(o.VIN) : '') + (o.Anio_modelo ? ' · ' + esc(o.Anio_modelo) : '') +
      (o.Kilometraje ? ' · ' + esc(Number(o.Kilometraje).toLocaleString('es-MX')) + ' km' : '') + '<br>' + esc(o.Tipo_servicio || '') +
      (o.Promesa_hora ? ' · promesa ' + esc((o.Promesa_fecha || '') + ' ' + o.Promesa_hora) : '') + '</p>' +
      '<div class="barra-avance"><i style="width:' + (r.avance.avance || 0) + '%"></i></div>' +
      '<p class="nota">Avance ' + (r.avance.avance || 0) + ' %' + (r.avance.faltante !== undefined ? ' · faltan ' + r.avance.faltante + ' h' : '') + '</p></div>' +
      '<div class="tarjeta"><h2>Operaciones</h2>' + (r.operaciones.length ? r.operaciones.map((op) =>
        '<div style="display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid var(--borde)"><span>' + esc(op.operacion) +
        '<br><span class="nota">' + esc(op.mecanico || 'Sin mecánico') + ' · ' + op.horas + ' h</span>' + verDetalle(op.detalle) + '</span><span class="chip ' +
        ({ 'en proceso': 'proceso', pausada: 'pausa', terminada: 'terminada' }[normal(op.estatus)] || 'pendiente') + '">' + esc(op.estatus) + '</span></div>').join('')
        : '<p class="nota">Todavía no tiene operaciones asignadas.</p>') + '</div>' +
      (puedeEditar ? '<button class="boton claro" style="margin-bottom:12px" id="editarOrden">✏️ Modificar datos de la orden</button>' : '') +
      '<div id="secciones"></div>' +
      '<button class="boton verde" id="pdfDetalle">📄 PDF para el cliente</button>' +
      (puedeAsignar ? '<button class="boton primario" style="margin-top:10px" id="asignarDetalle">👷 Asignar mecánico</button>' : '') +
      (puedeBorrar ? '<button class="boton claro" style="margin-top:24px;color:var(--rojo);border-color:#F1B8B4" id="borrarOrden">🗑 Borrar orden (capturada con error)</button>' : '');
    $('volver').onclick = pantallaOrdenes;
    if (puedeBorrar) $('borrarOrden').onclick = () => {
      const empezada = r.operaciones.some((op) => normal(op.estatus) !== 'pendiente');
      if (empezada) return aviso('No se puede borrar: ya hay trabajo registrado en ' + numero + '.');
      const textoBoton = soyGerente ? 'Sí, borrar ' + numero : '📨 Pedir autorización para borrar';
      abrirHoja('🗑 ¿Borrar ' + numero + '?',
        '<p class="nota">Se borran la orden, sus operaciones e inventario. No se puede deshacer y el folio ' + esc(numero) + ' no se vuelve a usar.</p>' +
        (soyGerente ? '' : '<p class="nota"><b>Necesita autorización del gerente:</b> le llega tu solicitud por Telegram y la orden se borra solo cuando él la autorice. Te llega la respuesta.</p>') +
        '<label class="campo"><span>Motivo (obligatorio)</span><input id="motivoBorrar" placeholder="Ej. VIN equivocado, orden duplicada"></label>' +
        '<p class="error" id="errBorrar" hidden></p>' +
        '<button class="boton" style="background:var(--rojo);color:#fff" id="siBorrar">' + esc(textoBoton) + '</button>' +
        '<button class="boton" style="background:transparent" id="noBorrar">Cancelar</button>');
      $('noBorrar').onclick = cerrarHoja;
      $('siBorrar').onclick = async () => {
        const motivo = $('motivoBorrar').value.trim();
        if (!motivo) { $('errBorrar').textContent = 'Escribe el motivo.'; $('errBorrar').hidden = false; return; }
        $('siBorrar').disabled = true; $('siBorrar').textContent = soyGerente ? 'Borrando…' : 'Enviando…';
        try {
          const res = await Api.llamar('borrarOrden', { orden: numero, motivo: motivo });
          cerrarHoja();
          if (res.solicitud) aviso(res.yaEnviada ? '📨 Ya habías pedido borrar ' + numero + '; falta que el gerente responda.' : '📨 Solicitud enviada al gerente. ' + numero + ' se borra cuando la autorice.');
          else { aviso('🗑 ' + numero + ' borrada'); pantallaOrdenes(); }
        } catch (e) {
          $('errBorrar').textContent = e.message; $('errBorrar').hidden = false;
          $('siBorrar').disabled = false; $('siBorrar').textContent = textoBoton;
        }
      };
    };
    $('pdfDetalle').onclick = () => generarPDF({ orden: o, inventario: r.inventario, operaciones: r.operaciones, garantias: r.garantias, refacciones: r.refacciones }, $('pdfDetalle'));
    pintarSecciones(numero, r, OFICINA.indexOf(normal(Api.sesion().usuario.rol)) >= 0);
    if (puedeEditar) $('editarOrden').onclick = () => pantallaEditarOrden(numero, r);
    if (puedeAsignar) $('asignarDetalle').onclick = () => { abrir('asignar'); pantallaAsignarOrden(numero); };
  }

  // ---------------------------------------------------------------- Rescate (garantía o cobro al cliente)
  const esRescateB = (b) => (b.tipos || []).some((x) => /rescate/.test(normal(x)));
  async function pantallaRescate(numero, volver) {
    const mi = ++turno, v = $('vista');
    v.innerHTML = '<div class="cargando">Cargando rescate de ' + esc(numero) + '…</div>';
    let r, gente;
    try { [r, gente] = await Promise.all([Api.llamar('rescate', { orden: numero }), tecnicos()]); }
    catch (e) {
      if (mi !== turno) return;
      v.innerHTML = '<p class="error">' + esc(e.message) + '</p><button class="boton claro" id="volverR">← Regresar</button>';
      $('volverR').onclick = volver; return;
    }
    if (mi !== turno) return;
    const x = r.rescate, ofi = r.oficina;
    const soyGerente = normal(Api.sesion().usuario.rol) === 'gerente de servicio';
    const bloqueado = x.cerrado && !soyGerente;
    const personas = (x.personas || []).slice();
    if (!personas.length && !ofi) personas.push(Api.sesion().usuario.nombre);
    let cobro = x.cobro || '', moneda = x.pagoMoneda || 'MXN';
    const val = (n) => (n === '' || n == null ? '' : String(n));
    const num = (id) => { const t = String($(id) ? $(id).value : '').replace(/[$,\s]/g, ''); return t === '' ? '' : Number(t); };
    const g = x.gastos || {};
    const campoN = (id, et, valor) => '<label class="campo"><span>' + et + '</span><input id="' + id + '" inputmode="decimal" value="' + esc(val(valor)) + '"' + (bloqueado ? ' disabled' : '') + '></label>';
    const pesos2 = (n) => '$' + (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    v.innerHTML = '<button class="boton claro" id="volverR" style="margin-bottom:12px">← Regresar</button>' +
      '<form class="tarjeta" id="formRescate" novalidate><h2 style="margin-top:0">🚑 Rescate · ' + esc(numero) + (r.modelo ? ' · ' + esc(r.modelo) : '') + '</h2>' +
      (x.cerrado ? '<div class="unidad" style="margin-bottom:10px">✔ Rescate cerrado' + (soyGerente ? ' (como gerente puedes corregirlo)' : '') + '.</div>' : '') +
      (ofi ? '<div class="paso-titulo">¿Cómo se paga?</div><div class="opciones" style="margin:6px 0 12px">' + ['Garantía', 'Cliente'].map((c) =>
        '<button type="button" class="opcion" data-cob="' + c + '" aria-pressed="' + (cobro === c) + '"' + (bloqueado ? ' disabled' : '') + '>' + (c === 'Garantía' ? '🛡 Garantía' : '💵 Cobro al cliente') + '</button>').join('') + '</div>'
        : (cobro ? '<p class="nota">Pago: ' + (cobro === 'Cliente' ? 'cobro al cliente' : 'garantía') + '</p>' : '')) +
      '<div class="paso-titulo">🛣 Kilómetros</div>' +
      '<div class="dos">' + campoN('rKmIda', 'Km de ida', x.kmIda) + campoN('rKmReg', 'Km de regreso', x.kmRegreso) + '</div>' +
      '<p class="nota" id="rKmTot" style="margin-top:-6px"></p>' +
      '<div class="paso-titulo" style="margin-top:10px">👷 Personas que fueron</div><div class="opciones" style="margin:6px 0 12px">' + gente.map((u) =>
        '<button type="button" class="opcion" data-per="' + esc(u.nombre) + '" aria-pressed="' + personas.some((p) => normal(p) === normal(u.nombre)) + '"' + (bloqueado ? ' disabled' : '') + '>' + esc(u.nombre) + '</button>').join('') + '</div>' +
      campoN('rDias', 'Días (ej. 1; medio día = 0.5)', x.dias) +
      '<div class="paso-titulo" style="margin-top:10px">🧾 Gastos (MXN)</div>' +
      '<div class="dos">' + campoN('gComb', '⛽ Combustible', g.combustible) + campoN('gCas', '🛣 Casetas', g.casetas) + '</div>' +
      '<div class="dos">' + campoN('gCom', '🍽 Comida / viáticos', g.comida) + campoN('gHosp', '🏨 Hospedaje', g.hospedaje) + '</div>' +
      campoN('gOtros', 'Otros', g.otros) +
      '<label class="campo"><span>Nota (qué pasó, qué se hizo)</span><textarea id="rNota" rows="2"' + (bloqueado ? ' disabled' : '') + '>' + esc(x.nota || '') + '</textarea></label>' +
      '<p class="nota" id="rGastosTot"></p>' +
      (ofi ? '<div id="cajaPago"></div>' : '') +
      (r.veAnalisis ? '<div id="cajaAnalisis"></div>' : '') +
      '<p class="error" id="errR" hidden></p>' +
      (bloqueado ? '' : '<button type="submit" class="boton primario" id="guardarR">Guardar</button>' +
        (ofi && !x.cerrado ? '<button type="button" class="boton claro" style="margin-top:10px" id="cerrarR">✔ Cerrar rescate</button>' : '')) +
      '</form>';

    const err = (t) => { $('errR').textContent = t || ''; $('errR').hidden = !t; if (t) $('errR').scrollIntoView({ block: 'center' }); };
    $('volverR').onclick = volver;
    const totales = () => {
      $('rKmTot').textContent = 'Km totales: ' + ((Number(num('rKmIda')) || 0) + (Number(num('rKmReg')) || 0)).toLocaleString('es-MX');
      const gt = ['gComb', 'gCas', 'gCom', 'gHosp', 'gOtros'].reduce((s, id) => s + (Number(num(id)) || 0), 0);
      $('rGastosTot').innerHTML = '<b>Gastos: ' + pesos2(gt) + '</b>';
      if ($('pMxn')) { const m = Number(num('pMonto')) || 0; $('pMxn').textContent = moneda === 'USD' ? '= ' + pesos2(m * (Number(num('pTc')) || 0)) + ' MXN' : ''; }
    };
    const pintarPago = () => {
      if (!$('cajaPago')) return;
      $('cajaPago').innerHTML = cobro === 'Garantía'
        ? '<div class="paso-titulo" style="margin-top:10px">🇨🇳 Pago de China (si la garantía se autoriza)</div>' +
          '<div class="opciones" style="margin:6px 0 8px">' + ['MXN', 'USD'].map((m) => '<button type="button" class="opcion" data-mon="' + m + '" aria-pressed="' + (moneda === m) + '"' + (bloqueado ? ' disabled' : '') + '>' + m + '</button>').join('') + '</div>' +
          '<div class="dos">' + campoN('pMonto', 'Monto autorizado', x.pagoMonto) + (moneda === 'USD' ? campoN('pTc', 'Tipo de cambio', x.tipoCambio) : '<span></span>') + '</div><p class="nota" id="pMxn"></p>'
        : cobro === 'Cliente' ? '<div class="paso-titulo" style="margin-top:10px">💵 Cobro al cliente</div>' + campoN('pCliente', 'Monto que se cobra (MXN, sin IVA)', x.cobroCliente)
        : '<p class="nota">Elige arriba si es garantía o cobro al cliente para capturar el pago.</p>';
      $('cajaPago').querySelectorAll('[data-mon]').forEach((b) => { b.onclick = () => { x.pagoMonto = num('pMonto'); if ($('pTc')) x.tipoCambio = num('pTc'); moneda = b.dataset.mon; pintarPago(); }; });
      $('cajaPago').querySelectorAll('input').forEach((i) => i.addEventListener('input', totales));
      totales();
    };
    const pintarAnalisis = (an) => {
      if (!$('cajaAnalisis')) return;
      if (!an) { $('cajaAnalisis').innerHTML = '<div class="analisis"><div class="paso-titulo">📊 Análisis</div><p class="nota">Guarda los datos para ver si el pago cubre los gastos.</p></div>'; return; }
      $('cajaAnalisis').innerHTML = '<div class="analisis ' + (an.cubre === true ? 'ok' : an.cubre === false ? 'mal' : '') + '">' +
        '<div class="paso-titulo">📊 Análisis (solo gerente y coordinador)</div>' +
        '<p>Gastos ' + pesos2(an.gastos) + ' + salarios ' + pesos2(an.salarios) + ' + km ' + pesos2(an.costoKm) + ' = <b>costo ' + pesos2(an.costo) + '</b></p>' +
        (an.hayIngreso ? '<p>Pago ' + pesos2(an.ingreso) + ' → <b>' + (an.cubre ? '✅ Cubre · sobran ' + pesos2(an.resultado) : '❌ No cubre · faltan ' + pesos2(-an.resultado)) + '</b></p>'
          : '<p class="nota">Falta capturar el pago para saber si cubre.</p>') +
        (an.faltanSalario.length ? '<p class="nota">⚠ Falta el salario diario en Config de: ' + esc(an.faltanSalario.join(', ')) + ' (filas salario_diario_…).</p>' : '') +
        (an.faltaCostoKm ? '<p class="nota">⚠ Falta el costo por km en Config (rescate_costo_km).</p>' : '') + '</div>';
    };
    v.querySelectorAll('[data-cob]').forEach((b) => { b.onclick = () => { cobro = b.dataset.cob; v.querySelectorAll('[data-cob]').forEach((y) => y.setAttribute('aria-pressed', y === b)); pintarPago(); }; });
    v.querySelectorAll('[data-per]').forEach((b) => { b.onclick = () => {
      const n = b.dataset.per, i = personas.findIndex((p) => normal(p) === normal(n));
      if (i >= 0) personas.splice(i, 1); else personas.push(n);
      b.setAttribute('aria-pressed', i < 0);
    }; });
    v.querySelectorAll('#formRescate input').forEach((i) => i.addEventListener('input', totales));
    pintarPago(); pintarAnalisis(r.analisis); totales();

    const guardar = async (cerrar) => {
      err('');
      const nums = { rKmIda: 'los km de ida', rKmReg: 'los km de regreso', rDias: 'los días', gComb: 'combustible', gCas: 'casetas', gCom: 'comida', gHosp: 'hospedaje', gOtros: 'otros', pMonto: 'el pago', pTc: 'el tipo de cambio', pCliente: 'el cobro' };
      for (const id of Object.keys(nums)) { const n = num(id); if (n !== '' && !(n >= 0)) return err('Revisa ' + nums[id] + ': solo números.'); }
      if (!personas.length) return err('Marca quién fue al rescate.');
      const datos = { kmIda: num('rKmIda'), kmRegreso: num('rKmReg'), personas: personas, dias: num('rDias'), nota: $('rNota').value.trim(),
        gastos: { combustible: num('gComb'), casetas: num('gCas'), comida: num('gCom'), hospedaje: num('gHosp'), otros: num('gOtros') } };
      if (ofi) {
        datos.cobro = cobro;
        if (cobro === 'Garantía') {
          datos.pagoMonto = num('pMonto'); datos.pagoMoneda = moneda;
          if ($('pTc')) datos.tipoCambio = num('pTc');
          if (moneda === 'USD' && datos.pagoMonto !== '' && !datos.tipoCambio) return err('Si el pago es en dólares, escribe el tipo de cambio.');
        }
        if (cobro === 'Cliente') datos.cobroCliente = num('pCliente');
      }
      if (cerrar) {
        if (!cobro) return err('Antes de cerrar, elige si es garantía o cobro al cliente.');
        datos.cerrar = true;
      }
      const b = $(cerrar ? 'cerrarR' : 'guardarR'); const t0 = b.textContent; b.disabled = true; b.textContent = 'Guardando…';
      try {
        const res = await Api.llamar('guardarRescate', { orden: numero, datos: datos });
        aviso(cerrar ? '✔ Rescate cerrado' + (res.analisis && res.analisis.cubre === false ? ' · no cubre los gastos (se avisó al gerente)' : '') : '🚑 Rescate guardado');
        if (cerrar) return volver();
        pintarAnalisis(res.analisis);
        b.disabled = false; b.textContent = t0;
      } catch (e) { err(e.message); b.disabled = false; b.textContent = t0; }
    };
    $('formRescate').onsubmit = (ev) => { ev.preventDefault(); if (!bloqueado) guardar(false); };
    if ($('cerrarR')) $('cerrarR').onclick = () => {
      abrirHoja('¿Cerrar el rescate?', '<p class="nota">Ya no se podrá cambiar (solo el gerente). Si el pago no cubre los gastos, se le avisa al gerente.</p>' +
        '<button class="boton primario" id="siCerrarR">Sí, cerrar</button><button class="boton" style="background:transparent" id="noCerrarR">Cancelar</button>');
      $('noCerrarR').onclick = cerrarHoja;
      $('siCerrarR').onclick = () => { cerrarHoja(); guardar(true); };
    };
    window.scrollTo(0, 0);
  }

  // ---------------------------------------------------------------- D: refacciones de la orden (cotización y pedidos)
  let abrirSeccion = null;   // sección del detalle que se abre al volver a pintar (ej. después de guardar)
  const ESTATUS_REF = ['Por pedir', 'Pedida', 'Recibida', 'Instalada', 'Cancelada'];
  const pesos = (n) => '$' + (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const claseRef = (e) => ({ 'por pedir': 'pendiente', pedida: 'pausa', recibida: 'proceso', instalada: 'terminada', cancelada: 'vencida' }[normal(e)] || 'pendiente');

  function seccionRefacciones(r, editar) {
    const o = r.orden, lista = r.refacciones || [];
    const refa = lista.filter((x) => x.tipo !== 'Mano de obra'), mo = lista.filter((x) => x.tipo === 'Mano de obra');
    const totRef = refa.filter((x) => normal(x.estatus) !== 'cancelada').reduce((s, x) => s + x.total, 0);
    const tarifa = Number(cacheDatos.tarifaMO) || 0;
    const porPedir = refa.filter((x) => normal(x.estatus) === 'por pedir').length;
    const cuenta = {};
    refa.forEach((x) => { cuenta[x.estatus] = (cuenta[x.estatus] || 0) + 1; });
    const titulo = '📦 Refacciones' + (refa.length ? ' · ' + refa.length + (porPedir ? ' · ' + porPedir + ' por pedir' : '') : '');
    let h = '';
    // Cada cotización cargada (agrupada por su carga), con botón para borrarla si se cargó por error
    const cargas = {};
    lista.filter((x) => normal(x.origen) === 'cotizacion' && x.carga).forEach((x) => {
      const c = cargas[x.carga] = cargas[x.carga] || { carga: x.carga, folio: x.folio, fecha: x.fechaCot, n: 0, total: 0, pedidas: 0, instaladas: 0 };
      c.n++; c.total += x.total;
      if (normal(x.estatus) === 'pedida') c.pedidas++;
      if (normal(x.estatus) === 'instalada') c.instaladas++;
    });
    const listaCargas = Object.values(cargas);
    if (listaCargas.length) {
      h += listaCargas.map((c) => '<div class="unidad" style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px"><span>📎 Cotización' +
        (c.fecha ? ' ' + esc(c.fecha) : '') + (c.folio ? ' · folio ' + esc(c.folio) : '') + ' · ' + c.n + ' renglones · ' + pesos(c.total) + '</span>' +
        (editar ? '<button type="button" class="boton-texto" style="color:var(--rojo);flex:none" data-borrarcot="' + esc(c.carga) + '" data-n="' + c.n + '" data-pedidas="' + c.pedidas + '" data-instaladas="' + c.instaladas + '">🗑 Borrar</button>' : '') + '</div>').join('');
    } else if (o.Cotizacion_info || o.Cotizacion_total) {
      h += '<div class="unidad" style="margin-bottom:10px">📎 Cotización ' + esc(o.Cotizacion_info || '') + (o.Cotizacion_total ? ' · total ' + pesos(o.Cotizacion_total) : '') + '</div>';
    }
    if (refa.length) {
      h += '<p class="nota" style="margin:0 0 6px">' + Object.keys(cuenta).map((k) => esc(k) + ': ' + cuenta[k]).join(' · ') + ' · refacciones ' + pesos(totRef) + ' sin IVA</p>';
      h += refa.map((x) => '<div class="ref-fila"><div><b>' + esc(x.noParte || '—') + '</b> · ' + esc(x.descripcion) +
        '<br><span class="nota">' + x.cantidad + ' ' + esc(x.unidad) + ' × ' + pesos(x.precio) + ' = ' + pesos(x.total) + (x.noPedido ? ' · pedido ' + esc(x.noPedido) : '') + '</span></div>' +
        (editar ? '<div class="ref-acciones"><select data-refest="' + esc(x.id) + '">' + ESTATUS_REF.map((e) => '<option' + (normal(e) === normal(x.estatus) ? ' selected' : '') + '>' + e + '</option>').join('') + '</select>' +
          (normal(x.estatus) !== 'instalada' ? '<button type="button" class="boton-texto" data-refquitar="' + esc(x.id) + '" aria-label="Quitar">✕</button>' : '') + '</div>'
          : '<span class="chip ' + claseRef(x.estatus) + '">' + esc(x.estatus) + '</span>') + '</div>').join('');
    } else h += '<p class="nota">Todavía no hay refacciones cargadas.</p>';
    if (mo.length) {
      h += '<div class="paso-titulo" style="margin-top:12px">Mano de obra cotizada</div>' + mo.map((x) => '<p style="margin:4px 0">' + x.cantidad + ' h × ' + pesos(x.precio) + ' = <b>' + pesos(x.total) + '</b>' +
        (tarifa && Math.abs(x.precio - tarifa) > 0.01 ? ' <span class="chip pausa">⚠ tarifa en Config ' + pesos(tarifa) + '</span>' : '') +
        (editar ? ' <button type="button" class="boton-texto" data-refquitar="' + esc(x.id) + '">✕</button>' : '') + '</p>').join('');
    }
    if (editar) {
      if (porPedir) h += '<div class="apoyo" style="margin-top:12px"><div class="paso-titulo">Pedido</div><p class="nota" style="margin-top:2px">Marca las ' + porPedir + ' refacciones "Por pedir" como Pedidas con su número de pedido.</p>' +
        '<div style="display:flex;gap:8px"><input id="refPedido" placeholder="No. de pedido ELAM"><button type="button" class="boton primario" style="width:auto;padding:8px 14px" id="refPedir">Marcar</button></div></div>';
      h += '<input type="file" id="archivoCot" accept=".xlsx,.xlsm,.xls,application/vnd.ms-excel.sheet.macroEnabled.12,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>' +
        '<p class="error" id="refErr" hidden></p>' +
        '<div class="fila-botones"><button type="button" class="boton claro" id="btnCot">📎 Cargar cotización</button><button type="button" class="boton claro" id="btnRefMano">＋ A mano</button></div>' +
        '<p class="nota">La cotización (Excel de ELAM) se lee aquí en el teléfono; el archivo no se sube.</p>';
    }
    return '<details class="tarjeta seccion" id="secRef"><summary><h2 style="display:inline">' + titulo + '</h2></summary>' + h + '</details>';
  }

  function conectarRefacciones(numero, r, editar) {
    if (!editar || !$('secRef')) return;
    const o = r.orden;
    const err = (t) => { const e = $('refErr'); if (e) { e.textContent = t || ''; e.hidden = !t; } };
    const recargar = (msg) => { if (msg) aviso(msg); abrirSeccion = 'secRef'; pantallaDetalle(numero); };
    const cambiar = async (datos, msg) => {
      try { await Api.llamar('actualizarRefaccion', Object.assign({ orden: numero }, datos)); recargar(msg); } catch (e) { err(e.message); }
    };
    document.querySelectorAll('[data-refest]').forEach((s) => { s.onchange = () => cambiar({ id: s.dataset.refest, estatus: s.value }, '📦 ' + s.value); });
    document.querySelectorAll('[data-refquitar]').forEach((b) => { b.onclick = () => {
      abrirHoja('¿Quitar este renglón?', '<p class="nota">Se quita de la orden (no afecta la cotización original).</p>' +
        '<button class="boton" style="background:var(--rojo);color:#fff" id="siQuitar">Sí, quitar</button><button class="boton" style="background:transparent" id="noQuitar">Cancelar</button>');
      $('noQuitar').onclick = cerrarHoja;
      $('siQuitar').onclick = () => { cerrarHoja(); cambiar({ id: b.dataset.refquitar, quitar: true }, 'Renglón quitado'); };
    }; });
    // Borrar una cotización completa (cargada por error)
    document.querySelectorAll('[data-borrarcot]').forEach((b) => { b.onclick = () => {
      const n = b.dataset.n, ped = Number(b.dataset.pedidas), inst = Number(b.dataset.instaladas);
      if (inst) return err('No se puede borrar: ' + inst + ' refacción(es) de esta cotización ya están Instaladas (salieron del almacén). Cámbialas a otro estatus primero.');
      abrirHoja('🗑 ¿Borrar esta cotización?',
        '<p class="nota">Se quitan sus ' + n + ' renglones (refacciones y mano de obra). Las refacciones capturadas a mano no se tocan. Después puedes cargar la cotización correcta.</p>' +
        (ped ? '<p class="vin-mal">⚠️ ' + ped + ' refacción(es) de esta cotización ya están Pedidas. Avisa al almacén o proveedor si el pedido también estaba mal.</p>' : '') +
        '<label class="campo"><span>Motivo (opcional)</span><input id="motivoCot" placeholder="Ej. era de otro camión, precios equivocados"></label>' +
        '<p class="error" id="errCot" hidden></p>' +
        '<button class="boton" style="background:var(--rojo);color:#fff" id="siBorrarCot">Sí, borrar la cotización</button>' +
        '<button class="boton" style="background:transparent" id="noBorrarCot">Cancelar</button>');
      $('noBorrarCot').onclick = cerrarHoja;
      $('siBorrarCot').onclick = async () => {
        $('siBorrarCot').disabled = true; $('siBorrarCot').textContent = 'Borrando…';
        try {
          const res = await Api.llamar('borrarCotizacion', { orden: numero, carga: b.dataset.borrarcot, motivo: $('motivoCot').value.trim() });
          cerrarHoja(); recargar('🗑 Cotización borrada (' + res.borrados + ' renglones)');
        } catch (x) { $('errCot').textContent = x.message; $('errCot').hidden = false; $('siBorrarCot').disabled = false; $('siBorrarCot').textContent = 'Sí, borrar la cotización'; }
      };
    }; });
    if ($('refPedir')) $('refPedir').onclick = () => {
      const n = $('refPedido').value.trim();
      if (!n) return err('Escribe el número de pedido.');
      const ids = (r.refacciones || []).filter((x) => x.tipo !== 'Mano de obra' && normal(x.estatus) === 'por pedir').map((x) => x.id);
      $('refPedir').disabled = true;
      cambiar({ ids: ids, estatus: 'Pedida', noPedido: n }, '📦 ' + ids.length + ' refacciones pedidas · pedido ' + n);
    };

    // Agregar a mano
    $('btnRefMano').onclick = () => {
      abrirHoja('＋ Refacción a mano',
        '<label class="campo"><span>No. de parte</span><input id="rmParte" autocapitalize="characters"></label>' +
        '<label class="campo"><span>Descripción</span><input id="rmDesc"></label>' +
        '<div class="dos"><label class="campo"><span>Cantidad</span><input id="rmCant" inputmode="decimal" value="1"></label><label class="campo"><span>Unidad</span><input id="rmUd" placeholder="Pz, L, kg"></label></div>' +
        '<label class="campo"><span>Precio unitario sin IVA (opcional)</span><input id="rmPrecio" inputmode="decimal"></label>' +
        '<p class="error" id="rmErr" hidden></p><button class="boton primario" id="rmGuardar">Agregar</button><button class="boton" style="background:transparent" id="rmCancelar">Cancelar</button>');
      $('rmCancelar').onclick = cerrarHoja;
      $('rmGuardar').onclick = async () => {
        const e = (t) => { $('rmErr').textContent = t; $('rmErr').hidden = !t; };
        const parte = $('rmParte').value.trim(), desc = $('rmDesc').value.trim();
        const cant = Number($('rmCant').value.replace(',', '.')), precio = Number(($('rmPrecio').value || '0').replace(/[$,\s]/g, ''));
        if (!parte && !desc) return e('Escribe el número de parte o la descripción.');
        if (!(cant > 0)) return e('La cantidad debe ser mayor que 0.');
        if (!(precio >= 0)) return e('Revisa el precio.');
        $('rmGuardar').disabled = true; $('rmGuardar').textContent = 'Guardando…';
        try {
          await Api.llamar('guardarRefacciones', { orden: numero, renglones: [{ tipo: 'Refacción', noParte: parte, descripcion: desc, cantidad: cant, unidad: $('rmUd').value.trim(), precio: precio, origen: 'Manual' }] });
          cerrarHoja(); recargar('📦 Refacción agregada');
        } catch (x) { e(x.message); $('rmGuardar').disabled = false; $('rmGuardar').textContent = 'Agregar'; }
      };
    };

    // Cargar cotización (Excel de ELAM)
    $('btnCot').onclick = () => $('archivoCot').click();
    $('archivoCot').onchange = async () => {
      const f = $('archivoCot').files[0];
      $('archivoCot').value = '';
      if (!f) return;
      err(''); $('btnCot').disabled = true; $('btnCot').textContent = 'Leyendo…';
      let c;
      try { c = await window.Cotizacion.leer(f); } catch (e) { err(e.message); $('btnCot').disabled = false; $('btnCot').textContent = '📎 Cargar cotización'; return; }
      $('btnCot').disabled = false; $('btnCot').textContent = '📎 Cargar cotización';
      revisarCotizacion(numero, o, c, recargar);
    };
  }

  /** Muestra lo que se leyó de la cotización para revisarlo antes de guardarlo. */
  function revisarCotizacion(numero, o, c, recargar) {
    const tarifa = Number(cacheDatos.tarifaMO) || 0;
    const vinOk = !c.vin || !o.VIN || c.vin === String(o.VIN).toUpperCase();
    const cuadra = c.subtotal == null || Math.abs(c.subtotal - c.sumaRenglones) < 1;
    const filasH = c.renglones.map((x, i) => '<div class="ref-fila" style="align-items:flex-start"><label style="display:flex;gap:8px;align-items:flex-start;flex:1">' +
      '<input type="checkbox" data-cotsel="' + i + '" checked style="width:22px;height:22px;margin-top:2px"><span>' + (x.tipo === 'Mano de obra' ? '🛠 ' : '') + '<b>' + esc(x.noParte) + '</b> · ' + esc(x.descripcion) +
      '<br><span class="nota">' + pesos(x.precio) + ' c/u · total ' + pesos(x.total) + (x.tipo === 'Mano de obra' && tarifa && Math.abs(x.precio - tarifa) > 0.01 ? ' · ⚠ tarifa Config ' + pesos(tarifa) : '') + '</span></span></label>' +
      '<div class="dos" style="width:130px;gap:4px"><input data-cotcant="' + i + '" value="' + esc(x.cantidad) + '" inputmode="decimal" style="padding:6px;font-size:15px" aria-label="Cantidad">' +
      '<input data-cotud="' + i + '" value="' + esc(x.unidad) + '" style="padding:6px;font-size:15px" aria-label="Unidad"></div></div>').join('');
    abrirHoja('📎 Revisa la cotización',
      '<div class="unidad" style="margin-bottom:8px">' + (c.fecha ? 'Fecha ' + esc(c.fecha) + ' · ' : '') + (c.folio ? 'Folio ' + esc(c.folio) + ' · ' : '') + esc(c.tipo || '') +
        (c.nota ? '<br>' + esc(c.nota) : '') + '</div>' +
      (vinOk ? (c.vin ? '<p class="vin-ok">✔ El VIN de la cotización coincide con la orden</p>' : '')
        : '<p class="vin-mal">⚠️ El VIN de la cotización (' + esc(c.vin) + ') NO es el de la orden (' + esc(o.VIN) + '). Revisa que sea la cotización correcta.</p>') +
      '<p class="nota">Corrige la cantidad o la unidad si viene mal (ej. el aceite en litros). Desmarca lo que no quieras cargar.</p>' +
      '<div style="max-height:46vh;overflow:auto">' + filasH + '</div>' +
      '<p class="nota" style="margin-top:8px">Suma ' + pesos(c.sumaRenglones) + (c.subtotal != null ? ' · subtotal de la cotización ' + pesos(c.subtotal) + (cuadra ? ' ✔ cuadra' : ' ⚠ NO cuadra') : '') +
        (c.total != null ? ' · total con IVA ' + pesos(c.total) : '') + '</p>' +
      '<p class="error" id="cotErr" hidden></p>' +
      '<button class="boton primario" id="cotGuardar">Guardar en ' + esc(numero) + '</button><button class="boton" style="background:transparent" id="cotCancelar">Cancelar</button>');
    $('cotCancelar').onclick = cerrarHoja;
    $('cotGuardar').onclick = async () => {
      const e = (t) => { $('cotErr').textContent = t; $('cotErr').hidden = !t; };
      const renglones = [];
      for (let i = 0; i < c.renglones.length; i++) {
        if (!document.querySelector('[data-cotsel="' + i + '"]').checked) continue;
        const cant = Number(String(document.querySelector('[data-cotcant="' + i + '"]').value).replace(',', '.'));
        if (!(cant > 0)) return e('Revisa la cantidad del renglón ' + (i + 1) + '.');
        const x = c.renglones[i];
        renglones.push(Object.assign({}, x, { cantidad: cant, unidad: document.querySelector('[data-cotud="' + i + '"]').value.trim(),
          total: cant === x.cantidad ? x.total : Math.round(cant * x.precio * 100) / 100 }));
      }
      if (!renglones.length) return e('Marca al menos un renglón.');
      $('cotGuardar').disabled = true; $('cotGuardar').textContent = 'Guardando…';
      try {
        await Api.llamar('guardarRefacciones', { orden: numero, renglones: renglones,
          cotizacion: { folio: c.folio, fecha: c.fecha, tipo: c.tipo, nota: c.nota, vin: c.vin, subtotal: c.subtotal, iva: c.iva, total: c.total } });
        cerrarHoja(); recargar('📦 ' + renglones.length + ' renglones cargados de la cotización');
      } catch (x) { e(x.message); $('cotGuardar').disabled = false; $('cotGuardar').textContent = 'Guardar en ' + numero; }
    };
  }

  // ---------------------------------------------------------------- E: modificar cualquier dato de la orden (se avisa al gerente)
  async function pantallaEditarOrden(numero, r) {
    const mi = ++turno, v = $('vista');
    v.innerHTML = '<div class="cargando">Preparando…</div>';
    try { await datosBase(); } catch (e) { v.innerHTML = '<p class="error">' + esc(e.message) + '</p>'; return; }
    if (mi !== turno) return;
    const o = r.orden;
    const d = {};   // valores que se están editando
    const soyGerente = normal(Api.sesion().usuario.rol) === 'gerente de servicio';
    const aISO = (f) => { const m = String(f || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : (/^\d{4}-\d{2}-\d{2}$/.test(f) ? f : ''); };
    const deISO = (f) => { const m = String(f || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
    const tipos0 = String(o.Tipos_servicio_app || o.Tipo_servicio || '').split(',').map((x) => x.trim()).filter(Boolean);
    const grupos0 = String(o.Grupo_sistema || '').split(',').map((x) => x.trim()).filter(Boolean);
    const tipos = tipos0.slice(), grupos = grupos0.slice();
    const inv0 = {};
    (r.inventario || []).forEach((x) => { inv0[x.punto] = x.estado !== '✗'; });
    const inv = Object.assign({}, inv0);
    const puntos = valores('Inventario').length ? valores('Inventario') : Object.keys(inv0);
    const campo = (k, et, extra) => '<label class="campo"><span>' + et + '</span><input data-e="' + k + '" value="' + esc(o[k] == null ? '' : o[k]) + '" ' + (extra || '') + '></label>';
    const area = (k, et) => '<label class="campo"><span>' + et + '</span><textarea data-e="' + k + '" rows="3">' + esc(o[k] || '') + '</textarea></label>';
    const chips = (lista, elegidos, attr) => '<div class="opciones">' + valores(lista).map((x) =>
      '<button type="button" class="opcion" ' + attr + '="' + esc(x) + '" aria-pressed="' + (elegidos.some((y) => normal(y) === normal(x))) + '">' + esc(x) + '</button>').join('') + '</div>';
    const nivelActual = (x) => (/^\d+$/.test(String(x || '')) ? String(x) : '');
    const sinU = () => sinUrea($('eModelo') ? $('eModelo').value : o.Modelo);

    v.innerHTML = '<button class="boton claro" id="volverE" style="margin-bottom:12px">← ' + esc(numero) + '</button>' +
      '<form class="tarjeta" id="formEditar" novalidate><h2 style="margin-top:0">✏️ Modificar ' + esc(numero) + '</h2>' +
      (soyGerente ? '' : '<div class="unidad" style="margin-bottom:12px">Lo que cambies se guarda al momento y al gerente le llega por Telegram qué cambió (antes → después).</div>') +
      '<div class="paso-titulo">👤 Cliente</div>' +
      campo('Razon_social', 'Razón social') + '<div class="dos">' + campo('RFC', 'R.F.C.', 'autocapitalize="characters" maxlength="13"') + campo('CP_fiscal', 'C.P. fiscal', 'inputmode="numeric" maxlength="5"') + '</div>' +
      campo('Regimen_fiscal', 'Régimen fiscal') + campo('Domicilio_fiscal', 'Domicilio fiscal') +
      '<div class="dos">' + campo('Telefono', 'Teléfono', 'inputmode="tel"') + campo('Correo', 'Correo', 'inputmode="email"') + '</div>' +
      campo('Nombre_quien_deja', 'Nombre de quien deja la unidad') +
      '<div class="paso-titulo" style="margin-top:14px">🚛 Vehículo</div>' +
      campo('VIN', 'VIN', 'maxlength="17" autocapitalize="characters" spellcheck="false"') +
      '<label class="campo"><span>Modelo</span><select data-e="Modelo" id="eModelo"><option value="">—</option>' +
        cacheDatos.modelos.map((m) => '<option' + (m.modelo === o.Modelo ? ' selected' : '') + '>' + esc(m.modelo) + '</option>').join('') +
        (o.Modelo && !cacheDatos.modelos.some((m) => m.modelo === o.Modelo) ? '<option selected>' + esc(o.Modelo) + '</option>' : '') + '</select></label>' +
      '<div class="dos">' + campo('Kilometraje', 'Kilometraje', 'inputmode="numeric"') + campo('Placas', 'Placas') + '</div>' +
      '<div class="dos">' + campo('Color', 'Color') + campo('Anio_modelo', 'Año modelo', 'inputmode="numeric" maxlength="4"') + '</div>' +
      campo('No_motor', 'No. de motor') +
      '<label class="campo"><span>Tipo de carrocería</span>' + chips('TipoCarroceria', [o.Tipo_carroceria || ''], 'data-ecarro') + '</label>' +
      barraNivel('Nivel_combustible', '⛽ Nivel de combustible', nivelActual(o.Nivel_combustible)) +
      '<div id="cajaUrea"' + (sinU() ? ' hidden' : '') + '>' + barraNivel('Nivel_urea_pct', '💧 Nivel de urea', nivelActual(o.Nivel_urea_pct)) + '</div>' +
      '<p class="nota" id="notaUrea"' + (sinU() ? '' : ' hidden') + '>💧 Urea: no aplica para este modelo (gas o gasolina).</p>' +
      '<div class="paso-titulo" style="margin-top:14px">🔧 Servicio</div>' +
      '<label class="campo"><span>Tipo de servicio (puedes marcar varios)</span>' + chips('TipoServicio', tipos, 'data-etipo') + '</label>' +
      area('Falla_reportada', 'Falla reportada / solicitud del cliente') +
      '<label class="campo"><span>Grupo / sistema</span>' + chips('GrupoSistema', grupos, 'data-egrupo') + '</label>' +
      '<div class="dos"><label class="campo"><span>Promesa (fecha)</span><input type="date" id="ePromF" value="' + esc(aISO(o.Promesa_fecha)) + '"></label>' +
        campo('Promesa_hora', 'Promesa (hora)', 'type="time"') + '</div>' +
      '<div class="paso-titulo" style="margin-top:14px">📋 Inventario · toca para cambiar ✓ / ✗</div>' +
      '<div class="opciones">' + puntos.map((x) => '<button type="button" class="opcion" data-einv="' + esc(x) + '" aria-pressed="' + (inv[x] !== false) + '">' + (inv[x] !== false ? '✓ ' : '✗ ') + esc(x) + '</button>').join('') + '</div>' +
      area('Detalles_danios', 'Detalles / daños de la unidad') +
      '<p class="error" id="errE" hidden></p>' +
      '<div class="fila-botones"><button type="button" class="boton claro" id="cancelarE">Cancelar</button><button type="submit" class="boton primario" id="guardarE">Guardar cambios</button></div></form>';

    const err = (t) => { $('errE').textContent = t; $('errE').hidden = !t; if (t) $('errE').scrollIntoView({ block: 'center' }); };
    $('volverE').onclick = $('cancelarE').onclick = () => pantallaDetalle(numero);
    prepararBarras(v, d, () => {});
    $('eModelo').addEventListener('change', () => { const no = sinU(); $('cajaUrea').hidden = no; $('notaUrea').hidden = !no; });
    const marcarUno = (attr, k) => v.querySelectorAll('[' + attr + ']').forEach((x) => { x.onclick = () => {
      d[k] = x.getAttribute('aria-pressed') === 'true' ? '' : x.getAttribute(attr);
      v.querySelectorAll('[' + attr + ']').forEach((y) => y.setAttribute('aria-pressed', y.getAttribute(attr) === d[k]));
    }; });
    const marcarVarios = (attr, arr) => v.querySelectorAll('[' + attr + ']').forEach((x) => { x.onclick = () => {
      const val = x.getAttribute(attr); const i = arr.findIndex((y) => normal(y) === normal(val));
      if (i >= 0) arr.splice(i, 1); else arr.push(val);
      x.setAttribute('aria-pressed', i < 0);
    }; });
    marcarUno('data-ecarro', 'Tipo_carroceria');
    marcarVarios('data-etipo', tipos); marcarVarios('data-egrupo', grupos);
    v.querySelectorAll('[data-einv]').forEach((x) => { x.onclick = () => {
      const p = x.dataset.einv; inv[p] = inv[p] === false;
      x.setAttribute('aria-pressed', inv[p] !== false); x.textContent = (inv[p] !== false ? '✓ ' : '✗ ') + p;
    }; });

    $('formEditar').onsubmit = async (ev) => {
      ev.preventDefault(); err('');
      v.querySelectorAll('[data-e]').forEach((el) => { d[el.dataset.e] = el.value.trim(); });
      d.VIN = String(d.VIN || '').toUpperCase().replace(/\s/g, '');
      d.RFC = String(d.RFC || '').toUpperCase().replace(/\s/g, '');
      d.Kilometraje = String(d.Kilometraje || '').replace(/[,\s]/g, '');
      d.Promesa_fecha = deISO($('ePromF').value);
      if (d.VIN && !vinValido(d.VIN)) return err('Revisa el VIN: 17 caracteres, sin I, O ni Q, y el 9.º número o X.');
      if (d.Kilometraje && !/^\d+$/.test(d.Kilometraje)) return err('El kilometraje debe llevar solo números.');
      if (d.CP_fiscal && !/^\d{5}$/.test(d.CP_fiscal)) return err('El código postal fiscal debe tener 5 números.');
      if (d.Correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.Correo)) return err('Revisa el correo.');
      if (!tipos.length) return err('Deja al menos un tipo de servicio.');
      if (sinU()) d.Nivel_urea_pct = 'No aplica';
      d.Grupo_sistema = grupos.join(', ');
      // Solo se mandan los datos que cambiaron
      const datos = {};
      Object.keys(d).forEach((k) => { if (String(d[k] == null ? '' : d[k]) !== String(o[k] == null ? '' : o[k])) datos[k] = d[k]; });
      if (datos.Promesa_fecha !== undefined && aISO(o.Promesa_fecha) === $('ePromF').value) delete datos.Promesa_fecha;
      const cambiaTipos = tipos.map(normal).sort().join('|') !== tipos0.map(normal).sort().join('|');
      const cambiaInv = puntos.some((x) => (inv[x] !== false) !== (inv0[x] !== false));
      if (!Object.keys(datos).length && !cambiaTipos && !cambiaInv) return err('No cambiaste nada.');
      const b = $('guardarE'); b.disabled = true; b.textContent = 'Guardando…';
      try {
        const res = await Api.llamar('actualizarOrden', { orden: numero, datos: datos, tipos: cambiaTipos ? tipos : undefined,
          inventario: cambiaInv ? puntos.map((x) => ({ punto: x, estado: inv[x] !== false })) : undefined });
        aviso('✏️ ' + (res.cambios || 0) + ' cambio(s) guardado(s)' + (soyGerente ? '' : ' · se avisó al gerente'));
        pantallaDetalle(numero);
      } catch (e) { err(e.message); b.disabled = false; b.textContent = 'Guardar cambios'; }
    };
    window.scrollTo(0, 0);
  }

  // ---------------------------------------------------------------- 9b-2: seguimiento, garantía, factura, entrega y portal
  const FORMAS_PAGO = ['01 Efectivo', '02 Cheque nominativo', '03 Transferencia electrónica', '04 Tarjeta de crédito', '28 Tarjeta de débito', '99 Por definir'];
  const USOS_CFDI = ['G01 Adquisición de mercancías', 'G03 Gastos en general', 'S01 Sin efectos fiscales'];
  // Campos del portal ELAM en el mismo orden del formato de recepción
  const CAMPOS_PORTAL = [
    ['1. Cliente', [['Razón social', 'Razon_social'], ['RFC', 'RFC'], ['Teléfono / celular', 'Telefono'], ['Correo', 'Correo'], ['Nombre de quien deja la unidad', 'Nombre_quien_deja']]],
    ['2. Vehículo', [['VIN', 'VIN'], ['Modelo', 'Modelo'], ['Año modelo', 'Anio_modelo'], ['No. de motor', 'No_motor'], ['Placas', 'Placas'], ['Kilometraje', 'Kilometraje'],
      ['Color', 'Color'], ['Tipo de carrocería', 'Tipo_carroceria'], ['Fecha de venta', 'Fecha_venta'], ['Nivel de combustible', 'Nivel_combustible'], ['Nivel de urea %', 'Nivel_urea_pct']]],
    ['3. Servicio', [['Tipo de servicio', 'Tipo_servicio'], ['Falla reportada', 'Falla_reportada'], ['Reparación a realizar', 'Reparacion_a_realizar'],
      ['Grupo mecánico / sistema', 'Grupo_sistema'], ['Mecánicos asignados', 'Mecanicos_asignados'], ['Asesor', 'Asesor']]],
    ['4. Fechas y estatus', [['Fecha de ingreso', 'Ingreso_fecha'], ['Hora de ingreso', 'Ingreso_hora'], ['Fecha promesa', 'Promesa_fecha'], ['Hora promesa', 'Promesa_hora'],
      ['Fecha de salida', 'Salida_fecha'], ['Hora de salida', 'Salida_hora'], ['Pendiente por', 'Pendiente_por']]],
    ['5. Inventario', [['Detalles / daños', 'Detalles_danios']]],
    ['7. Datos para factura', [['Método de pago', 'Metodo_pago'], ['Forma de pago', 'Forma_pago'], ['Uso de CFDI', 'Uso_CFDI']]],
    ['8. Entrega', [['Recibe', 'Recibe_nombre'], ['Fecha de entrega', 'Entrega_fecha'], ['Hora de entrega', 'Entrega_hora']]]
  ];

  async function copiar(texto, boton) {
    try { await navigator.clipboard.writeText(texto); } catch (e) {
      const t = document.createElement('textarea'); t.value = texto; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    if (boton) { const a = boton.textContent; boton.textContent = '✔ Copiado'; setTimeout(() => { boton.textContent = a; }, 1200); }
  }
  const opcionesSelect = (lista, actual, vacio) => (vacio !== undefined ? '<option value="">' + esc(vacio) + '</option>' : '') +
    lista.map((x) => '<option' + (normal(x) === normal(actual) ? ' selected' : '') + '>' + esc(x) + '</option>').join('');
  const caja = (id, titulo, abierta, cuerpo) => '<details class="tarjeta seccion" id="' + id + '"' + (abierta ? ' open' : '') + '><summary><h2 style="display:inline">' + titulo + '</h2></summary>' + cuerpo + '</details>';
  const campoLectura = (et, val) => '<p style="margin:6px 0"><span class="nota">' + esc(et) + ':</span> ' + (val ? esc(val) : '—') + '</p>';

  async function pintarSecciones(numero, r, editar) {
    const o = r.orden, cont = $('secciones');
    try { await datosBase(); } catch (e) { /* sin listas: se usan las de respaldo */ }
    if (!cont || !document.body.contains(cont)) return;   // ya cambiaron de pantalla
    const entregada = normal(o.Estatus_app) === 'entregada';
    const gars = r.garantias || [];
    const ultG = gars[gars.length - 1] || {};
    const esGarantia = /garant/.test(normal((o.Tipos_servicio_app || '') + ' ' + (o.Tipo_servicio || '') + ' ' + (o.Estatus_app || ''))) || gars.length > 0;
    const mapa = {};
    ((cacheDatos.listas || {}).EstatusOrden || []).forEach((x) => { mapa[normal(x.valor)] = x.portal; });
    const pendienteDe = (est) => { const p = mapa[normal(est)] || ''; return /^abierto/i.test(p) ? '' : p; };
    const estatusL = (valores('EstatusOrden').length ? valores('EstatusOrden') : ['Recibida', 'En diagnóstico', 'Esperando refacción', 'En reparación', 'En proceso de garantía', 'Terminada'])
      .filter((x) => normal(x) !== 'entregada');
    const pendL = valores('PendientePor').length ? valores('PendientePor') : ['Diagnóstico', 'Refacciones', 'Reporte de garantía', 'Autorización de garantía', 'Finalizado'];
    const garL = valores('EstatusGarantia').length ? valores('EstatusGarantia') : ['En proceso', 'Asignación de folio', 'Enviada', 'Aceptada', 'Rechazada', 'En espera de refacción', 'Refacción de otro camión'];
    const usoOtro = o.Uso_CFDI && !USOS_CFDI.some((u) => normal(u) === normal(o.Uso_CFDI));
    let html = '';

    // 📌 1. Seguimiento
    html += caja('secSeg', '📌 Seguimiento', !entregada, editar && !entregada ?
      '<label class="campo"><span>Estatus de la orden</span><select id="sgEst">' + opcionesSelect(estatusL, o.Estatus_app || 'Recibida') + '</select></label>' +
      '<label class="campo"><span>Pendiente por (portal) · se llena solo con el estatus</span><select id="sgPend">' + opcionesSelect(pendL, o.Pendiente_por, '—') + '</select></label>' +
      '<label class="campo"><span>Reparación a realizar (diagnóstico)</span><textarea id="sgRep" rows="3">' + esc(o.Reparacion_a_realizar || '') + '</textarea></label>' +
      '<label class="campo"><span>Nota de avance</span><textarea id="sgNota" rows="2" placeholder="Ej. Se pidió la refacción, llega el jueves">' + esc(o.Nota_avance || '') + '</textarea></label>' +
      '<p class="error" id="sgErr" hidden></p><button class="boton primario" id="sgGuardar">Guardar seguimiento</button>'
      : campoLectura('Estatus', o.Estatus_app || 'Recibida') + campoLectura('Pendiente por', o.Pendiente_por) +
        campoLectura('Reparación a realizar', o.Reparacion_a_realizar) + campoLectura('Nota de avance', o.Nota_avance));

    // 🛡 2. Garantía
    const historial = gars.length ? '<div class="paso-titulo" style="margin-top:10px">Historial</div>' + gars.slice().reverse().map((g) =>
      '<p style="margin:4px 0;font-size:14px"><b>' + esc(g.estatus) + '</b> · ' + esc(g.fecha) + (g.folio ? ' · folio ' + esc(g.folio) : '') + (g.pedido ? ' · pedido ' + esc(g.pedido) : '') +
      (g.vinOtro ? '<br><span class="nota">Otro camión: VIN ' + esc(g.vinOtro) + ' · motor ' + esc(g.motorOtro) + '</span>' : '') +
      (g.notas ? '<br><span class="nota">' + esc(g.notas) + '</span>' : '') + '</p>').join('') : '';
    if (esGarantia || editar) {
      html += caja('secGar', '🛡 Garantía' + (ultG.estatus ? ' · ' + esc(ultG.estatus) : ''), esGarantia && !entregada, (editar && !entregada ?
        (esGarantia ? '' : '<p class="nota">Esta orden no está marcada como garantía. Llénalo solo si lleva garantía.</p>') +
        '<label class="campo"><span>Folio de garantía</span><input id="gaFolio" value="' + esc(ultG.folio || '') + '" placeholder="Si aún no hay folio, déjalo vacío"></label>' +
        '<label class="campo"><span>Estatus de la garantía</span><select id="gaEst">' + opcionesSelect(garL, '', 'Elige…') + '</select></label>' +
        '<label class="campo"><span>No. de pedido de la refacción (opcional)</span><input id="gaPedido" value="' + esc(ultG.pedido || '') + '" placeholder="Pedido de la refacción de garantía"></label>' +
        '<div id="gaOtro" hidden><p class="nota">Datos del camión del que se tomó la refacción (aquí el No. de pedido es obligatorio):</p>' +
        '<label class="campo"><span>VIN del otro camión</span><input id="gaVin" maxlength="17" style="text-transform:uppercase"></label>' +
        '<label class="campo"><span>No. de motor</span><input id="gaMotor"></label></div>' +
        '<label class="campo"><span>Notas</span><input id="gaNotas"></label>' +
        '<p class="error" id="gaErr" hidden></p><button class="boton primario" id="gaGuardar">Guardar estatus de garantía</button>' : '') +
        (historial || (editar ? '' : '<p class="nota">Sin movimientos de garantía.</p>')));
    }

    // 🚑 Rescate
    if (/rescate/.test(normal((o.Tipos_servicio_app || '') + ' ' + (o.Tipo_servicio || '')))) {
      const veAn = ['gerente de servicio', 'coordinador'].indexOf(normal(Api.sesion().usuario.rol)) >= 0;
      html += '<div class="tarjeta"><h2 style="margin-top:0">🚑 Rescate' + (o.Rescate_cobro ? ' · ' + (o.Rescate_cobro === 'Cliente' ? 'cobro al cliente' : 'garantía') : '') + '</h2>' +
        '<p class="nota">Km, personas, días, gastos y pago' + (veAn ? ', y el análisis (¿el pago cubre los gastos?)' : '') + '.</p>' +
        '<button class="boton primario" id="abrirRescate">Abrir hoja de rescate</button></div>';
    }

    // 📦 Refacciones de la orden (cotización y pedidos)
    html += seccionRefacciones(r, editar && (!entregada || normal(Api.sesion().usuario.rol) === 'gerente de servicio'));

    // 💳 3. Datos para factura
    html += caja('secFac', '💳 Datos para factura', false, campoLectura('Razón social', o.Razon_social) + campoLectura('RFC', o.RFC) +
      campoLectura('Régimen fiscal', o.Regimen_fiscal) + campoLectura('C.P. fiscal', o.CP_fiscal) +
      (editar ?
        '<label class="campo"><span>Método de pago</span><select id="faMet">' + opcionesSelect(['PUE Pago en una sola exhibición', 'PPD Pago en parcialidades o diferido'], o.Metodo_pago, 'Elige…') + '</select></label>' +
        '<label class="campo" id="faFormaCaja"><span>Forma de pago</span><select id="faForma">' + opcionesSelect(FORMAS_PAGO, o.Forma_pago, 'Elige…') + '</select></label>' +
        '<label class="campo"><span>Uso de CFDI</span><select id="faUso">' + opcionesSelect(USOS_CFDI.concat(['Otro']), usoOtro ? 'Otro' : o.Uso_CFDI, 'Elige…') + '</select></label>' +
        '<label class="campo" id="faUsoOtroCaja"' + (usoOtro ? '' : ' hidden') + '><span>Otro uso de CFDI (clave y nombre)</span><input id="faUsoOtro" value="' + esc(usoOtro ? o.Uso_CFDI : '') + '"></label>' +
        '<p class="error" id="faErr" hidden></p><button class="boton primario" id="faGuardar">Guardar datos para factura</button>'
        : campoLectura('Método de pago', o.Metodo_pago) + campoLectura('Forma de pago', o.Forma_pago) + campoLectura('Uso de CFDI', o.Uso_CFDI)));

    // 🚚 4. Entrega
    html += caja('secEnt', '🚚 Entrega' + (entregada ? ' · ✔ entregada' : ''), entregada || normal(o.Estatus_app) === 'terminada', entregada ?
      campoLectura('Recibió', o.Recibe_nombre) + campoLectura('Fecha y hora', (o.Entrega_fecha || '') + ' ' + (o.Entrega_hora || '')) +
        (String(o.Firma_entrega || '').indexOf('data:image/') === 0 ? '<img alt="Firma de entrega" src="' + esc(o.Firma_entrega) + '" style="max-width:100%;border:1px solid var(--borde);border-radius:10px;background:#fff">' : '<p class="nota">Sin firma de entrega.</p>')
      : editar ?
        '<label class="campo"><span>Nombre de quien recibe la unidad</span><input id="enRecibe" value="' + esc(o.Nombre_quien_deja || '') + '"></label>' +
        '<p class="nota">La fecha y hora se ponen solas al entregar. Firma de conformidad:</p>' +
        '<div class="firma-caja"><canvas id="lienzo" width="600" height="220"></canvas><span class="firma-guia" id="guia">Firme aquí con el dedo</span></div>' +
        '<div class="fila-botones" style="margin-top:8px"><button type="button" class="boton claro" id="borrarFirma">Borrar firma</button></div>' +
        '<p class="error" id="enErr" hidden></p><button class="boton verde" style="margin-top:10px" id="enEntregar">🚚 Entregar unidad</button>'
        : '<p class="nota">Todavía no se entrega.</p>');

    // 📄 5. Vista para el portal ELAM
    if (editar) {
      const mecs = [...new Set(r.operaciones.map((op) => op.mecanico).filter(Boolean))].join(', ');
      const valor = (k) => {
        if (k === 'Mecanicos_asignados') return o[k] || mecs;
        if (k === 'Kilometraje' && o[k]) return String(Number(o[k]) || o[k]);
        if (k === 'Nivel_combustible' || k === 'Nivel_urea_pct') return conPct(o[k]);
        return o[k] === undefined || o[k] === null ? '' : String(o[k]);
      };
      const todo = [];
      let lista = '';
      CAMPOS_PORTAL.forEach((sec) => {
        lista += '<div class="paso-titulo" style="margin-top:12px">' + esc(sec[0]) + '</div>';
        todo.push('— ' + sec[0] + ' —');
        sec[1].forEach((c) => {
          const val = valor(c[1]);
          todo.push(c[0] + ': ' + val);
          lista += '<div class="portal-fila"><span><span class="nota">' + esc(c[0]) + '</span><br>' + (val ? esc(val) : '<span class="nota">—</span>') + '</span>' +
            (val ? '<button class="boton claro mini" data-copiar="' + esc(val) + '">Copiar</button>' : '') + '</div>';
        });
      });
      if (r.operaciones.length) {
        lista += '<div class="paso-titulo" style="margin-top:12px">6. Operaciones</div>';
        todo.push('— 6. Operaciones —');
        r.operaciones.forEach((op, i) => {
          const t = (i + 1) + '. ' + op.operacion + (op.noParte ? ' · ' + op.noParte : '') + (op.cantidad ? ' · cant. ' + op.cantidad : '') + ' · ' + (op.horas || 0) + ' h';
          todo.push(t);
          lista += '<div class="portal-fila"><span>' + esc(t) + '</span><button class="boton claro mini" data-copiar="' + esc(op.operacion) + '">Copiar</button></div>';
        });
      }
      html += caja('secPortal', '📄 Para el portal ELAM' + (o.No_orden_portal ? ' · ✔ ' + esc(o.No_orden_portal) : ''), false,
        '<p class="nota">Copia cada dato y pégalo en el portal, en el mismo orden.</p>' +
        '<button class="boton primario" id="poTodo" data-todo="' + esc(todo.join('\n')) + '">📋 Copiar todo</button>' + lista +
        '<div class="paso-titulo" style="margin-top:16px">Ya la capturé en el portal</div>' +
        '<label class="campo"><span>No. de orden en el portal ELAM</span><input id="poNum" inputmode="numeric" value="' + esc(o.No_orden_portal || '') + '"></label>' +
        '<p class="error" id="poErr" hidden></p><button class="boton verde" id="poGuardar">✔ Marcar como capturada en el portal</button>');
    }
    cont.innerHTML = html;
    conectarSecciones(numero, r, editar, pendienteDe);
    conectarRefacciones(numero, r, editar && (!entregada || normal(Api.sesion().usuario.rol) === 'gerente de servicio'));
    if ($('abrirRescate')) $('abrirRescate').onclick = () => pantallaRescate(numero, () => pantallaDetalle(numero));
    if (abrirSeccion && $(abrirSeccion)) { $(abrirSeccion).open = true; $(abrirSeccion).scrollIntoView({ block: 'start' }); }
    abrirSeccion = null;
  }

  function conectarSecciones(numero, r, editar, pendienteDe) {
    const o = r.orden;
    const err = (id, t) => { const e = $(id); if (e) { e.textContent = t || ''; e.hidden = !t; } };
    const enviar = async (boton, idErr, fn) => {
      const antes = boton.textContent; boton.disabled = true; boton.textContent = 'Guardando…'; err(idErr, '');
      try { await fn(); } catch (e) { err(idErr, e.message); boton.disabled = false; boton.textContent = antes; }
    };
    const recargar = (msg) => { aviso(msg); pantallaDetalle(numero); };
    document.querySelectorAll('[data-copiar]').forEach((b) => { b.onclick = () => copiar(b.dataset.copiar, b); });
    if ($('poTodo')) $('poTodo').onclick = () => copiar($('poTodo').dataset.todo, $('poTodo'));
    if (!editar) return;

    if ($('sgEst')) {
      $('sgEst').onchange = () => { const p = pendienteDe($('sgEst').value); if (p) $('sgPend').value = p; };
      $('sgGuardar').onclick = () => enviar($('sgGuardar'), 'sgErr', async () => {
        const datos = { Estatus_app: $('sgEst').value, Reparacion_a_realizar: $('sgRep').value.trim(), Nota_avance: $('sgNota').value.trim() };
        if ($('sgPend').value) datos.Pendiente_por = $('sgPend').value;
        await Api.llamar('actualizarOrden', { orden: numero, datos: datos });
        recargar('📌 Seguimiento guardado');
      });
    }

    if ($('gaEst')) {
      $('gaEst').onchange = () => { $('gaOtro').hidden = !/otro camion/.test(normal($('gaEst').value)); };
      $('gaGuardar').onclick = () => enviar($('gaGuardar'), 'gaErr', async () => {
        if (!$('gaEst').value) throw new Error('Elige el estatus de la garantía.');
        const otro = !$('gaOtro').hidden;
        const vin = $('gaVin').value.toUpperCase().replace(/\s/g, '');
        if (otro && (!vin || !$('gaMotor').value.trim() || !$('gaPedido').value.trim())) throw new Error('Captura VIN, número de motor y número de pedido del otro camión.');
        if (otro && !vinValido(vin)) throw new Error('El VIN del otro camión no es válido (17 caracteres, sin I, O ni Q).');
        await Api.llamar('guardarGarantia', { orden: numero, folio: $('gaFolio').value.trim(), estatus: $('gaEst').value,
          vinOtro: otro ? vin : '', motorOtro: otro ? $('gaMotor').value.trim() : '', pedido: $('gaPedido').value.trim(), notas: $('gaNotas').value.trim() });
        recargar('🛡 Garantía guardada');
      });
    }

    if ($('faMet')) {
      const formaSegunMetodo = () => {
        const ppd = /^ppd/i.test($('faMet').value);
        if (ppd) $('faForma').value = '99 Por definir';
        $('faForma').disabled = ppd;
      };
      $('faMet').onchange = formaSegunMetodo; formaSegunMetodo();
      $('faUso').onchange = () => { $('faUsoOtroCaja').hidden = $('faUso').value !== 'Otro'; };
      $('faGuardar').onclick = () => enviar($('faGuardar'), 'faErr', async () => {
        const uso = $('faUso').value === 'Otro' ? $('faUsoOtro').value.trim() : $('faUso').value;
        if (!$('faMet').value || !$('faForma').value || !uso) throw new Error('Completa método, forma de pago y uso de CFDI.');
        await Api.llamar('actualizarOrden', { orden: numero, datos: { Metodo_pago: $('faMet').value, Forma_pago: $('faForma').value, Uso_CFDI: uso } });
        recargar('💳 Datos para factura guardados');
      });
    }

    if ($('enEntregar')) {
      const firma = { firma: null };
      prepararFirma(firma, (t) => err('enErr', t), () => {});
      const entregar = async (forzar) => {
        const recibe = $('enRecibe').value.trim();
        if (!recibe) throw new Error('Escribe el nombre de quien recibe la unidad.');
        if (!firma.firma) throw new Error('Falta la firma de conformidad de quien recibe.');
        const res = await Api.llamar('entregarOrden', { orden: numero, recibe: recibe, firma: firma.firma, forzar: !!forzar });
        if (res.confirmar) {
          $('enEntregar').disabled = false; $('enEntregar').textContent = '🚚 Entregar unidad';
          abrirHoja('⚠️ Hay operaciones sin terminar',
            '<p class="nota">' + res.pendientes.map(esc).join('<br>') + '</p><p class="nota">¿Entregar la unidad de todos modos? Se avisará que salió con trabajo pendiente.</p>' +
            '<button class="boton" style="background:var(--ambar);color:#fff" id="enForzar">Sí, entregar así</button>' +
            '<button class="boton" style="background:transparent" id="enCancelar">Cancelar</button>');
          $('enCancelar').onclick = cerrarHoja;
          $('enForzar').onclick = () => { cerrarHoja(); enviar($('enEntregar'), 'enErr', () => entregar(true)); };
          return;
        }
        recargar('🚚 ' + numero + ' entregada');
      };
      $('enEntregar').onclick = () => enviar($('enEntregar'), 'enErr', () => entregar(false));
    }

    if ($('poGuardar')) {
      $('poGuardar').onclick = () => enviar($('poGuardar'), 'poErr', async () => {
        const n = $('poNum').value.trim();
        if (!n) throw new Error('Escribe el número de orden que te dio el portal.');
        await Api.llamar('actualizarOrden', { orden: numero, datos: { No_orden_portal: n, Capturado_en_portal: 'ahora' } });
        recargar('✔ Marcada como capturada en el portal');
      });
    }
  }

  // ---------------------------------------------------------------- 9c: asignar (jefe de taller)
  async function pantallaAsignar() {
    const mi = ++turno, v = $('vista');
    v.innerHTML = '<h2>👷 Asignar mecánico</h2><p class="nota">Elige la orden.</p><div id="listaAsignar"><div class="cargando">Cargando órdenes…</div></div>';
    let r;
    try { r = await Api.llamar('ordenes', { estado: 'abiertas' }); } catch (e) { if (mi === turno) $('listaAsignar').innerHTML = '<p class="error">' + esc(e.message) + '</p>'; return; }
    if (mi !== turno) return;
    $('listaAsignar').innerHTML = r.ordenes.length ? r.ordenes.map((o) =>
      '<button class="tarjeta orden-tarjeta" data-o="' + esc(o.orden) + '"><b>' + esc(o.orden) + ' · ' + esc(o.modelo) + '</b>' +
      (o.vencida ? ' <span class="chip vencida">⚠️ Vencida</span>' : '') + '<div class="linea2">' + esc(o.tipo) + (o.promesa ? ' · promesa ' + esc(o.promesa) : '') +
      ' · avance ' + (o.avance || 0) + ' %</div></button>').join('') : '<div class="vacio"><p>No hay órdenes abiertas.</p></div>';
    $('listaAsignar').querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => pantallaAsignarOrden(b.dataset.o); });
  }

  let cacheUsuarios = null;
  /** Personas que pueden trabajar una operación: primero mecánicos/electromecánico, luego el resto del taller. */
  async function tecnicos() {
    if (!cacheUsuarios) cacheUsuarios = (await Api.llamar('usuarios')).usuarios;
    const mec = cacheUsuarios.filter((u) => /mecanico/.test(normal(u.rol)));
    return mec.concat(cacheUsuarios.filter((u) => !/mecanico/.test(normal(u.rol))));
  }

  async function pantallaAsignarOrden(numero, intervalo) {
    const mi = ++turno, v = $('vista');
    v.innerHTML = '<div class="cargando">Cargando ' + esc(numero) + '…</div>';
    let r, tecs, serv;
    try {
      [r, tecs] = await Promise.all([Api.llamar('orden', { orden: numero }), tecnicos()]);
      serv = await Api.llamar('serviciosModelo', { modelo: r.orden.Modelo, km: intervalo !== undefined ? intervalo : (r.orden.Kilometraje || '') });
      // Orden sin kilometraje: se muestra el primer intervalo y se pide elegir el correcto
      if (!serv.intervalo && serv.intervalos.length) {
        serv = await Api.llamar('serviciosModelo', { modelo: r.orden.Modelo, km: serv.intervalos[0] });
        serv.sinKm = true;
      }
    } catch (e) { if (mi === turno) v.innerHTML = '<p class="error">' + esc(e.message) + '</p>'; return; }
    if (mi !== turno) return;
    const o = r.orden;
    const sinPersona = r.operaciones.filter((op) => !op.mecanico && normal(op.estatus) !== 'terminada');
    const yaTraeServicio = r.operaciones.some((op) => /^mantenimiento/.test(normal(op.origen)));
    const opcionesTec = (sel, vacio) => '<option value="">' + (vacio || 'Elige quién la hace') + '</option>' + tecs.map((t) => '<option value="' + esc(t.nombre) + '"' + (normal(t.nombre) === normal(sel) ? ' selected' : '') + '>' + esc(t.nombre) + ' · ' + esc(t.rol) + '</option>').join('');
    const selPorOp = (attr, i, sel) => '<select ' + attr + '="' + i + '" style="margin-top:6px;font-size:15px;padding:8px">' + opcionesTec(sel || '', '— la misma persona del servicio —') + '</select>';
    const carrito = [];
    // Persona que ya tiene el servicio (para que los extras vayan por omisión con la misma persona)
    const mecServicio = (r.operaciones.find((op) => /^mantenimiento/.test(normal(op.origen)) && op.mecanico) || {}).mecanico || '';
    const servTexto = serv.intervalo ? fmtNum(serv.intervalo) + (serv.unidad === 'horas' ? ' h motor' : ' km') + (serv.meses ? ' / ' + serv.meses + ' meses' : '') : '';

    v.innerHTML = '<button class="boton claro" id="volverAsig" style="margin-bottom:12px">← Órdenes</button>' +
      '<div class="tarjeta"><h2 style="margin:0">' + esc(o.No_orden_app) + ' · ' + esc(o.Modelo) + '</h2><p class="nota">' +
      (o.Kilometraje ? esc(Number(o.Kilometraje).toLocaleString('es-MX')) + ' km · ' : '') + esc(o.Tipo_servicio || '') + '<br>' + esc(o.Falla_reportada || '') + '</p></div>' +
      (r.operaciones.length ? '<div class="tarjeta"><h2>Operaciones de la orden</h2>' +
        (sinPersona.length ? '<div class="unidad" style="background:var(--ambar-claro);color:var(--ambar);margin-bottom:10px">' + sinPersona.length + ' sin persona asignada · ' +
          Math.round(sinPersona.reduce((s, x) => s + (x.horas || 0), 0) * 100) / 100 + ' h<div style="display:flex;gap:8px;margin-top:8px"><select id="selPendientes" style="font-size:15px;padding:8px">' +
          opcionesTec('', 'Todas las pendientes a…') + '</select><button type="button" class="boton primario" style="width:auto;padding:8px 14px" id="btnPendientes">Asignar</button></div></div>' : '') +
        r.operaciones.map((op) =>
        '<div style="padding:8px 0;border-bottom:1px solid var(--borde)"><div>' + esc(op.operacion) + ' <span class="nota">· ' + op.horas + ' h · ' + esc(op.estatus) + '</span></div>' +
        verDetalle(op.detalle) +
        (normal(op.estatus) === 'terminada' ? '<div class="nota">' + esc(op.mecanico) + '</div>' :
          '<select data-reasignar="' + esc(op.renglon) + '" style="margin-top:6px;font-size:16px;padding:8px' + (op.mecanico ? '' : ';border-color:var(--ambar)') + '">' + opcionesTec(op.mecanico, 'Sin asignar · elige quién la hace') + '</select>') + '</div>').join('') + '</div>' : '') +
      (yaTraeServicio ? '<p class="nota" style="margin:0 4px 12px">El servicio de mantenimiento ya viene en la orden. Abajo puedes agregar trabajos extra.</p>' : '') +
      '<div class="tarjeta"' + (yaTraeServicio ? ' hidden' : '') + '><h2>Del mantenimiento</h2>' +
      (serv.sinKm ? '<p class="vin-mal">La orden no tiene kilometraje: elige el intervalo del servicio.</p>' : '') +
      (serv.intervalos.length ? '<div class="opciones" style="margin-bottom:10px">' + serv.intervalos.map((k) =>
        '<button type="button" class="opcion" data-int="' + k + '" aria-pressed="' + (k === serv.intervalo) + '">' + Number(k).toLocaleString('es-MX') + ' ' + esc(serv.unidad === 'horas' ? 'h' : 'km') + '</button>').join('') + '</div>' +
        '<p class="nota">El servicio se asigna completo al mecánico del servicio, en 2 grupos: primero las de tiempo (prioridad) y luego las de 0 h.</p>' +
        '<div id="opsMant">' + [true, false].map((conTiempo) => {
          const lista = serv.operaciones.map((op, i) => [op, i]).filter((p) => (Number(p[0].horas) > 0) === conTiempo);
          if (!lista.length) return '';
          return '<div class="paso-titulo" style="margin-top:10px">' + (conTiempo ? '🔧 1. Con tiempo · prioridad' : '🔍 2. Sin tiempo') + ' (' + lista.length + ')</div>' +
            lista.map((p) => '<label style="display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-bottom:1px solid var(--borde)"><input type="checkbox" data-m="' + p[1] + '" style="width:22px;height:22px;margin-top:2px"' + (!yaTraeServicio ? ' checked' : '') + '>' +
              '<span>' + esc(p[0].operacion) + ' <b class="nota">· ' + esc(p[0].accionTexto) + '</b><br><span class="nota">' + (p[0].noParte ? esc(p[0].noParte) + ' × ' + esc(p[0].cantidad) + ' · ' : '') + p[0].horas + ' h</span></span></label>').join('');
        }).join('') + '</div>'
        : '<p class="nota">' + esc(serv.aviso || 'Sin tabla de mantenimiento para este modelo.') + '</p>') + '</div>' +
      '<div class="tarjeta"><h2>Del labor time (FAW)</h2><div style="display:flex;gap:8px"><input id="buscaLT" placeholder="Ej. embrague, frenos, turbo"><button type="button" class="boton claro" style="width:auto" id="btnLT">Buscar</button></div><div id="resLT"></div></div>' +
      '<div class="tarjeta"><h2>Otra operación</h2><input id="opManual" placeholder="Descripción"><div class="dos" style="margin-top:8px"><input id="hManual" inputmode="decimal" placeholder="Horas"><button type="button" class="boton claro" id="btnManual">+ Agregar</button></div><div id="listaManual"></div></div>' +
      '<div class="tarjeta"><label class="campo"><span>Mecánico del servicio (y de los extras que no tengan otra persona)</span><select id="selTec">' + opcionesTec(mecServicio) + '</select></label>' +
      '<div class="apoyo"><div class="paso-titulo">🤝 Apoyo al mismo tiempo (opcional)</div>' +
        '<p class="nota" style="margin-top:2px">Otra persona trabaja a la vez con su propia tarea y su propio reloj (ej. el coordinador escanea el motor).</p>' +
        '<select id="apPersona" style="font-size:16px;padding:10px">' + opcionesTec('', 'Elige quién apoya') + '</select>' +
        '<div class="opciones" style="margin:8px 0">' + ['Escaneo de motor', 'Diagnóstico eléctrico', 'Prueba de camino', 'Lavado de unidad'].map((x) =>
          '<button type="button" class="opcion" data-aptarea="' + esc(x) + '">' + esc(x) + '</button>').join('') + '</div>' +
        '<div class="dos"><input id="apTarea" placeholder="Tarea"><input id="apHoras" inputmode="decimal" placeholder="Horas (opcional)"></div>' +
        '<button type="button" class="boton claro" style="margin-top:8px" id="btnApoyo">＋ Agregar apoyo</button></div>' +
      '<div id="resumenAsig" class="nota" style="margin-bottom:10px"></div>' +
      '<p class="error" id="errAsig" hidden></p><button class="boton primario" id="btnAsignar">Asignar</button>' +
      '<p class="nota">A cada persona le llega por Telegram solo lo suyo, con la lista de lo que incluye y el botón ▶ Iniciar.</p></div>';

    const err = (t) => { $('errAsig').textContent = t; $('errAsig').hidden = !t; };
    $('volverAsig').onclick = pantallaAsignar;
    v.querySelectorAll('[data-int]').forEach((x) => { x.onclick = () => pantallaAsignarOrden(numero, Number(x.dataset.int)); });
    if ($('btnPendientes')) $('btnPendientes').onclick = async () => {
      const quien = $('selPendientes').value;
      if (!quien) return aviso('Elige a quién asignar las pendientes.');
      $('btnPendientes').disabled = true; $('btnPendientes').textContent = 'Asignando…';
      let n = 0;
      for (const op of sinPersona) {
        try { await Api.llamar('reasignar', { orden: numero, renglon: op.renglon, mecanico: quien }); n++; } catch (e) { aviso(e.message); }
      }
      aviso('✅ ' + n + ' operaciones para ' + quien + ' · aviso por Telegram');
      pantallaAsignarOrden(numero);
    };
    v.querySelectorAll('[data-reasignar]').forEach((s) => {
      s.onchange = async () => {
        if (!s.value) return;
        s.disabled = true;
        try { await Api.llamar('reasignar', { orden: numero, renglon: s.dataset.reasignar, mecanico: s.value }); aviso('✅ Reasignada a ' + s.value + ' · aviso por Telegram'); }
        catch (e) { aviso(e.message); }
        s.disabled = false;
      };
    });
    const pintarExtra = () => {
      $('listaManual').innerHTML = carrito.map((c, i) => '<div style="padding:8px 0;border-bottom:1px solid var(--borde)"><div style="display:flex;justify-content:space-between;gap:8px"><span>' + esc(c.operacion) + ' · ' + c.horas + ' h</span>' +
        '<button type="button" class="boton-texto" style="color:var(--rojo);border-color:var(--borde)" data-quitar="' + i + '">Quitar</button></div>' + selPorOp('data-ct', i, c.mecanico) + '</div>').join('');
      $('listaManual').querySelectorAll('[data-quitar]').forEach((q) => { q.onclick = () => { carrito.splice(+q.dataset.quitar, 1); pintarExtra(); actualizarBoton(); }; });
      $('listaManual').querySelectorAll('[data-ct]').forEach((s) => { s.onchange = () => { carrito[+s.dataset.ct].mecanico = s.value; actualizarBoton(); }; });
    };
    // El servicio va completo al mecánico del servicio; cada extra va a su persona o a la misma del servicio
    const elegidas = () => {
      const general = $('selTec').value;
      const servicio = [...v.querySelectorAll('[data-m]')].filter((c) => c.checked).map((c) => {
        const op = serv.operaciones[+c.dataset.m];
        return { operacion: op.operacion, accion: op.accion, accionTexto: op.accionTexto, noParte: op.noParte, cantidad: op.cantidad, horas: op.horas };
      });
      const extras = carrito.map((c) => Object.assign({}, c, { mecanico: c.mecanico || general }));
      return { servicio: servicio, extras: extras, general: general };
    };
    const actualizarBoton = () => {
      const e = elegidas();
      const hServ = Math.round(e.servicio.reduce((s, x) => s + (Number(x.horas) || 0), 0) * 100) / 100;
      const partes = [];
      if (e.servicio.length) partes.push('servicio (' + e.servicio.length + ' op. · ' + hServ + ' h)');
      if (e.extras.length) partes.push(e.extras.length + ' extra' + (e.extras.length > 1 ? 's' : ''));
      $('btnAsignar').textContent = partes.length ? 'Asignar ' + partes.join(' + ') : 'Asignar';
      // Resumen por persona
      const porPersona = {};
      if (e.servicio.length) porPersona[e.general || '⚠️ sin mecánico'] = ['servicio'];
      e.extras.forEach((x) => { const k = x.mecanico || '⚠️ sin persona'; (porPersona[k] = porPersona[k] || []).push(x.operacion); });
      $('resumenAsig').innerHTML = Object.keys(porPersona).map((k) => '<b>' + esc(k) + '</b>: ' + esc(porPersona[k].join(', '))).join('<br>');
    };
    v.querySelectorAll('[data-m]').forEach((c) => { c.onchange = () => { actualizarBoton(); err(''); }; });
    $('selTec').onchange = () => { actualizarBoton(); err(''); };
    $('btnManual').onclick = () => {
      const t = $('opManual').value.trim(), h = Number(String($('hManual').value).replace(',', '.'));
      if (!t) return err('Escribe la descripción de la operación.');
      if (!(h > 0)) return err('Escribe las horas estándar (ej. 1.5).');
      carrito.push({ operacion: t, horas: h, origen: 'Manual' }); $('opManual').value = ''; $('hManual').value = ''; err(''); pintarExtra(); actualizarBoton();
    };
    const buscarLT = async () => {
      const q = $('buscaLT').value.trim(); if (q.length < 3) return err('Escribe al menos 3 letras para buscar.');
      $('resLT').innerHTML = '<p class="nota">Buscando…</p>';
      try {
        const res = (await Api.llamar('buscarLaborTime', { texto: q })).resultados;
        $('resLT').innerHTML = res.length ? res.map((x, i) => '<div style="display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid var(--borde)"><span>' + esc(x.descripcion) +
          '<br><span class="nota">' + esc(x.familia) + ' · ' + esc(x.codigo) + ' · ' + x.horas + ' h</span></span><button type="button" class="boton claro" style="width:auto;padding:8px 12px" data-lt="' + i + '">+</button></div>').join('')
          : '<p class="nota">Sin resultados.</p>';
        $('resLT').querySelectorAll('[data-lt]').forEach((bt) => {
          bt.onclick = () => { const x = res[+bt.dataset.lt]; carrito.push({ operacion: x.descripcion, horas: x.horas, codigo: x.codigo, origen: 'LaborTime ' + x.familia }); pintarExtra(); actualizarBoton(); aviso('Agregada: ' + x.descripcion); };
        });
      } catch (e) { $('resLT').innerHTML = '<p class="error">' + esc(e.message) + '</p>'; }
    };
    // Apoyo: una tarea propia para otra persona, al mismo tiempo que el servicio
    v.querySelectorAll('[data-aptarea]').forEach((x) => { x.onclick = () => {
      $('apTarea').value = x.dataset.aptarea;
      v.querySelectorAll('[data-aptarea]').forEach((y) => y.setAttribute('aria-pressed', y === x));
    }; });
    $('btnApoyo').onclick = () => {
      const quien = $('apPersona').value, tarea = $('apTarea').value.trim();
      const h = Number(String($('apHoras').value || '0').replace(',', '.'));
      const principal = $('selTec').value || mecServicio;
      if (!quien) return err('Elige quién apoya.');
      if (!tarea) return err('Escribe o elige la tarea del apoyo.');
      if (!(h >= 0)) return err('Las horas deben ser un número (ej. 0.5) o déjalas vacías.');
      if (principal && normal(quien) === normal(principal)) return err(quien + ' ya es el mecánico del servicio: elige a otra persona para el apoyo.');
      carrito.push({ operacion: '🤝 Apoyo: ' + tarea, horas: h, mecanico: quien, origen: 'Apoyo',
        detalle: 'Apoyo al mismo tiempo que ' + (principal || 'el mecánico del servicio') + '. Usa tus propios botones Iniciar / Pausar / Terminar.' });
      $('apTarea').value = ''; $('apHoras').value = ''; $('apPersona').value = '';
      v.querySelectorAll('[data-aptarea]').forEach((y) => y.setAttribute('aria-pressed', false));
      err(''); pintarExtra(); actualizarBoton(); aviso('🤝 Apoyo agregado: ' + quien + ' · ' + tarea);
    };
    $('btnLT').onclick = buscarLT;
    $('buscaLT').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); buscarLT(); } });
    actualizarBoton();
    $('btnAsignar').onclick = async () => {
      const e = elegidas();
      if (!e.servicio.length && !e.extras.length) return err('Marca el servicio o agrega al menos una operación.');
      if (e.servicio.length && !e.general) return err('Elige el mecánico del servicio.');
      const sinPersona = e.extras.filter((x) => !x.mecanico);
      if (sinPersona.length) return err(sinPersona.length + ' extra(s) sin persona: elige el mecánico del servicio o una persona en cada extra.');
      $('btnAsignar').disabled = true; $('btnAsignar').textContent = 'Asignando…';
      try {
        const res = await Api.llamar('asignar', {
          orden: numero, operaciones: e.extras,
          servicio: e.servicio.length ? { operaciones: e.servicio, texto: servTexto, intervalo: serv.intervalo, mecanico: e.general } : undefined
        });
        const personas = Array.from(new Set((e.servicio.length ? [e.general] : []).concat(e.extras.map((x) => x.mecanico))));
        aviso('✅ ' + res.agregadas + ' operaciones para ' + personas.join(', ') + ' · aviso por Telegram');
        pantallaAsignarOrden(numero);
      } catch (e) { err(e.message); $('btnAsignar').disabled = false; actualizarBoton(); }
    };
    window.scrollTo(0, 0);
  }

  // ---------------------------------------------------------------- F: almacén (refacciones, insumos y compras nacionales)
  let filtroAlm = { tipo: 'Todos', texto: '' };
  const PUNTO = { rojo: '🔴', amarillo: '🟡', verde: '🟢' };
  async function pantallaAlmacen() {
    const mi = ++turno, v = $('vista');
    v.innerHTML = '<div class="cargando">Cargando almacén…</div>';
    let r;
    try { r = await Api.llamar('almacen'); } catch (e) { if (mi === turno) v.innerHTML = '<p class="error">' + esc(e.message) + '</p>'; return; }
    if (mi !== turno || actual !== 'almacen') return;
    const tipos = ['Todos'].concat(r.tipos || []);
    v.innerHTML = '<div class="tarjeta"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h2 style="margin:0">📦 Almacén</h2>' +
      '<span class="nota">🔴 ' + r.resumen.rojo + ' · 🟡 ' + r.resumen.amarillo + ' · ' + r.resumen.total + ' artículos</span></div>' +
      '<p class="nota" style="margin:6px 0 0">🔴 comprar ya · 🟡 comprar en 7 días o menos · 🟢 alcanza. La fecha de compra ya resta los días del proveedor y ' + (r.margen || 0) + ' días de margen.</p></div>' +
      '<div class="fila-botones" style="margin-top:0;margin-bottom:12px"><button class="boton primario" id="almNuevo">＋ Artículo</button><button class="boton claro" id="almExcel">📥 Cargar Excel</button></div>' +
      '<input type="file" id="almArchivo" accept=".xlsx,.xlsm,.xls" hidden>' +
      '<input id="almBuscar" placeholder="Buscar por clave o descripción" value="' + esc(filtroAlm.texto) + '" style="margin-bottom:8px">' +
      '<div class="filtro" style="margin-bottom:10px">' + tipos.map((t) => '<button data-almt="' + esc(t) + '" aria-pressed="' + (filtroAlm.tipo === t) + '">' + esc(t) + '</button>').join('') + '</div>' +
      '<div id="almLista"></div>';
    const pintar = () => {
      const q = normal(filtroAlm.texto);
      const lista = r.articulos.filter((a) => (filtroAlm.tipo === 'Todos' || normal(a.tipo) === normal(filtroAlm.tipo)) &&
        (!q || normal(a.clave + ' ' + a.descripcion).indexOf(q) >= 0));
      $('almLista').innerHTML = lista.length ? lista.map((a) => '<button class="tarjeta orden-tarjeta alm-' + a.semaforo + '" data-alm="' + esc(a.clave) + '">' +
        '<div style="display:flex;justify-content:space-between;gap:8px"><b>' + PUNTO[a.semaforo] + ' ' + esc(a.descripcion) + '</b><span class="alm-exist">' + fmtCant(a.existencia) + ' ' + esc(a.unidad) + '</span></div>' +
        '<div class="linea2">' + esc(a.clave) + ' · ' + esc(a.tipo) + (a.minimo ? ' · mínimo ' + fmtCant(a.minimo) : '') + (a.diasProveedor ? ' · proveedor ' + a.diasProveedor + ' días' : '') + '</div>' +
        '<div class="linea2">' + (a.consumoDia ? 'Gasta ~' + fmtCant(a.consumoDia) + ' ' + esc(a.unidad) + '/día · alcanza ~' + a.alcanzaDias + ' días · <b>comprar antes del ' + esc(a.fechaCompra) + '</b>'
          : (a.bajoMinimo ? '<b>Bajo el mínimo: comprar</b>' : 'Sin consumo todavía')) + '</div></button>').join('')
        : '<div class="vacio"><div class="icono">📦</div><p>' + (r.articulos.length ? 'Nada con ese filtro.' : 'Todavía no hay artículos. Da de alta uno o carga un Excel.') + '</p></div>';
      $('almLista').querySelectorAll('[data-alm]').forEach((b) => { b.onclick = () => accionesArticulo(r.articulos.find((x) => x.clave === b.dataset.alm), r); });
    };
    $('almBuscar').addEventListener('input', () => { filtroAlm.texto = $('almBuscar').value; pintar(); });
    v.querySelectorAll('[data-almt]').forEach((b) => { b.onclick = () => { filtroAlm.tipo = b.dataset.almt; v.querySelectorAll('[data-almt]').forEach((y) => y.setAttribute('aria-pressed', y === b)); pintar(); }; });
    $('almNuevo').onclick = () => formArticulo(null, r);
    $('almExcel').onclick = () => $('almArchivo').click();
    $('almArchivo').onchange = () => { const f = $('almArchivo').files[0]; $('almArchivo').value = ''; if (f) importarAlmacen(f); };
    pintar();
  }
  const fmtCant = (n) => (Number(n) || 0).toLocaleString('es-MX', { maximumFractionDigits: 2 });

  function accionesArticulo(a, r) {
    abrirHoja(PUNTO[a.semaforo] + ' ' + a.descripcion,
      '<p class="nota">' + esc(a.clave) + ' · ' + esc(a.tipo) + ' · hay <b>' + fmtCant(a.existencia) + ' ' + esc(a.unidad) + '</b>' + (a.proveedor ? ' · ' + esc(a.proveedor) : '') + '</p>' +
      '<div class="fila-botones" style="margin-top:6px"><button class="boton verde" data-mov="Entrada">➕ Entrada</button><button class="boton ambar" data-mov="Salida">➖ Salida</button></div>' +
      '<div class="fila-botones"><button class="boton claro" data-mov="Ajuste">🔢 Conteo físico</button><button class="boton claro" id="almEditar">✏️ Editar</button></div>' +
      '<button class="boton claro" style="margin-top:10px" id="almHist">🕑 Historial</button>' +
      '<button class="boton" style="background:transparent" id="almCerrar">Cerrar</button>');
    $('almCerrar').onclick = cerrarHoja;
    $('almEditar').onclick = () => formArticulo(a, r);
    $('almHist').onclick = async () => {
      $('almHist').textContent = 'Cargando…';
      try {
        const h = await Api.llamar('almacenHistorial', { clave: a.clave });
        abrirHoja('🕑 ' + a.descripcion, (h.movimientos.length ? h.movimientos.map((m) => '<p style="margin:6px 0;font-size:14px"><b>' + esc(m.movimiento) + ' ' + (m.cantidad > 0 && m.movimiento !== 'Salida' ? '+' : '') + fmtCant(m.movimiento === 'Salida' ? -m.cantidad : m.cantidad) + '</b> → ' + fmtCant(m.existencia) + ' ' + esc(a.unidad) +
          '<br><span class="nota">' + esc(m.fecha) + ' · ' + esc(m.quien) + ' · ' + esc(m.origen) + (m.orden ? ' · ' + esc(m.orden) : '') + (m.nota ? ' · ' + esc(m.nota) : '') + '</span></p>').join('') : '<p class="nota">Sin movimientos.</p>') +
          '<button class="boton" style="background:transparent" id="histCerrar">Cerrar</button>');
        $('histCerrar').onclick = cerrarHoja;
      } catch (e) { aviso(e.message); cerrarHoja(); }
    };
    $('veloCuerpo').querySelectorAll('[data-mov]').forEach((b) => { b.onclick = () => movimientoArticulo(a, b.dataset.mov); });
  }

  function movimientoArticulo(a, mov) {
    const titulo = { Entrada: '➕ Entrada de ', Salida: '➖ Salida de ', Ajuste: '🔢 Conteo físico de ' }[mov] + a.descripcion;
    abrirHoja(titulo,
      '<p class="nota">Hay ' + fmtCant(a.existencia) + ' ' + esc(a.unidad) + '.' + (mov === 'Ajuste' ? ' Escribe cuánto contaste: la existencia queda igual a ese número.' : '') + '</p>' +
      '<label class="campo"><span>' + (mov === 'Ajuste' ? 'Cantidad contada' : 'Cantidad') + ' (' + esc(a.unidad || 'unidades') + ')</span><input id="movCant" inputmode="decimal"></label>' +
      (mov === 'Salida' ? '<label class="campo"><span>Orden (opcional)</span><input id="movOrden" placeholder="Ej. OS-1090" autocapitalize="characters"></label>' : '') +
      '<label class="campo"><span>Nota (opcional)</span><input id="movNota" placeholder="' + (mov === 'Entrada' ? 'Ej. factura o pedido' : 'Ej. motivo') + '"></label>' +
      '<p class="error" id="movErr" hidden></p><button class="boton primario" id="movGuardar">Guardar</button><button class="boton" style="background:transparent" id="movCancelar">Cancelar</button>');
    $('movCancelar').onclick = cerrarHoja;
    $('movGuardar').onclick = async () => {
      const e = (t) => { $('movErr').textContent = t; $('movErr').hidden = !t; };
      const c = Number(String($('movCant').value).replace(/[,\s]/g, ''));
      if ($('movCant').value.trim() === '' || !isFinite(c) || c < 0 || (mov !== 'Ajuste' && c === 0)) return e('Escribe una cantidad válida.');
      $('movGuardar').disabled = true; $('movGuardar').textContent = 'Guardando…';
      try {
        await Api.llamar('almacenMovimiento', { clave: a.clave, movimiento: mov, cantidad: c, nota: $('movNota').value.trim(), orden: $('movOrden') ? $('movOrden').value.trim().toUpperCase() : '' });
        cerrarHoja(); aviso('📦 ' + mov + ' guardada'); pantallaAlmacen();
      } catch (x) { e(x.message); $('movGuardar').disabled = false; $('movGuardar').textContent = 'Guardar'; }
    };
  }

  function formArticulo(a, r) {
    const nuevo = !a; a = a || { tipo: 'Insumo' };
    const campo = (id, et, val, extra) => '<label class="campo"><span>' + et + '</span><input id="' + id + '" value="' + esc(val == null ? '' : val) + '" ' + (extra || '') + '></label>';
    abrirHoja(nuevo ? '＋ Artículo nuevo' : '✏️ ' + a.descripcion,
      campo('faClave', 'Clave o número de parte', a.clave, 'autocapitalize="characters"') + campo('faDesc', 'Descripción', a.descripcion) +
      '<label class="campo"><span>Tipo</span><select id="faTipo">' + (r.tipos || []).map((t) => '<option' + (t === a.tipo ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></label>' +
      '<div class="dos">' + campo('faUd', 'Unidad', a.unidad, 'placeholder="L, Pz, kg"') + (nuevo ? campo('faExist', 'Existencia actual', '', 'inputmode="decimal"') : '<span></span>') + '</div>' +
      '<div class="dos">' + campo('faMin', 'Mínimo', a.minimo || '', 'inputmode="decimal"') + campo('faDias', 'Días que tarda el proveedor', a.diasProveedor || '', 'inputmode="numeric"') + '</div>' +
      campo('faProv', 'Proveedor (opcional)', a.proveedor) + campo('faNotas', 'Notas (opcional)', a.notas) +
      (nuevo ? '' : '<p class="nota">La existencia se cambia con Entrada, Salida o Conteo físico.</p>') +
      '<p class="error" id="faErr" hidden></p><button class="boton primario" id="faGuardar">Guardar</button><button class="boton" style="background:transparent" id="faCancelar">Cancelar</button>');
    $('faCancelar').onclick = cerrarHoja;
    $('faGuardar').onclick = async () => {
      const e = (t) => { $('faErr').textContent = t; $('faErr').hidden = !t; };
      const art = { clave: $('faClave').value.trim(), descripcion: $('faDesc').value.trim(), tipo: $('faTipo').value, unidad: $('faUd').value.trim(),
        minimo: $('faMin').value.trim(), diasProveedor: $('faDias').value.trim(), proveedor: $('faProv').value.trim(), notas: $('faNotas').value.trim() };
      if (nuevo) art.existencia = $('faExist').value.trim();
      if (!art.clave || !art.descripcion) return e('Escribe la clave y la descripción.');
      for (const [k, n] of [['minimo', 'el mínimo'], ['diasProveedor', 'los días del proveedor'], ['existencia', 'la existencia']]) {
        if (art[k] !== undefined && art[k] !== '' && !(Number(String(art[k]).replace(',', '.')) >= 0)) return e('Revisa ' + n + '.');
      }
      $('faGuardar').disabled = true; $('faGuardar').textContent = 'Guardando…';
      try {
        await Api.llamar('almacenGuardar', { articulo: art, nuevo: nuevo, claveAnterior: nuevo ? undefined : a.clave });
        cerrarHoja(); aviso('📦 ' + (nuevo ? 'Artículo dado de alta' : 'Artículo actualizado')); pantallaAlmacen();
      } catch (x) { e(x.message); $('faGuardar').disabled = false; $('faGuardar').textContent = 'Guardar'; }
    };
  }

  /** Lee un Excel con columnas: Clave, Descripción, Tipo, Unidad, Existencia, Mínimo, Días proveedor, Proveedor. */
  async function importarAlmacen(file) {
    try {
      if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar el lector de Excel.')); document.head.appendChild(s); });
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array', bookVBA: false });
      const filas = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
      const rEnc = filas.findIndex((f) => f.some((c) => /^(clave|no\.? ?de parte|numero de parte)$/.test(normal(c))));
      if (rEnc < 0) throw new Error('El Excel debe tener una columna "Clave" (o "No. de parte") y "Descripción".');
      const enc = filas[rEnc].map(normal);
      const col = (re) => enc.findIndex((x) => re.test(x));
      const C = { clave: col(/^(clave|no\.? ?de parte|numero de parte)$/), desc: col(/^descripcion/), tipo: col(/^tipo/), ud: col(/^(unidad|ud\.?)$/),
        exist: col(/^(existencia|cantidad|stock)/), min: col(/^minimo/), dias: col(/dias/), prov: col(/^proveedor/) };
      const val = (f, i) => (i >= 0 ? String(f[i] == null ? '' : f[i]).trim() : '');
      const articulos = filas.slice(rEnc + 1).map((f) => ({ clave: val(f, C.clave), descripcion: val(f, C.desc), tipo: val(f, C.tipo) || 'Insumo', unidad: val(f, C.ud),
        existencia: val(f, C.exist), minimo: val(f, C.min), diasProveedor: val(f, C.dias), proveedor: val(f, C.prov) })).filter((a) => a.clave && a.descripcion);
      if (!articulos.length) throw new Error('No encontré artículos (cada renglón necesita clave y descripción).');
      abrirHoja('📥 Cargar ' + articulos.length + ' artículos',
        '<p class="nota">Los que ya existen se actualizan y su existencia queda igual a la del archivo (como conteo físico). Los nuevos se dan de alta.</p>' +
        '<div style="max-height:40vh;overflow:auto">' + articulos.slice(0, 60).map((a) => '<p style="margin:4px 0;font-size:14px"><b>' + esc(a.clave) + '</b> · ' + esc(a.descripcion) + ' · ' + esc(a.existencia || '0') + ' ' + esc(a.unidad) + '</p>').join('') +
        (articulos.length > 60 ? '<p class="nota">… y ' + (articulos.length - 60) + ' más</p>' : '') + '</div>' +
        '<p class="error" id="impErr" hidden></p><button class="boton primario" id="impSi">Cargar</button><button class="boton" style="background:transparent" id="impNo">Cancelar</button>');
      $('impNo').onclick = cerrarHoja;
      $('impSi').onclick = async () => {
        $('impSi').disabled = true; $('impSi').textContent = 'Cargando…';
        try { const res = await Api.llamar('almacenImportar', { articulos: articulos }); cerrarHoja(); aviso('📥 ' + res.nuevos + ' nuevos · ' + res.actualizados + ' actualizados'); pantallaAlmacen(); }
        catch (x) { $('impErr').textContent = x.message; $('impErr').hidden = false; $('impSi').disabled = false; $('impSi').textContent = 'Cargar'; }
      };
    } catch (e) { aviso(e.message); }
  }

  // ---------------------------------------------------------------- 9d: tablero del taller (teléfono y TV)
  let candado = null;   // mantiene la pantalla encendida en modo TV
  async function mantenerEncendida(si) {
    try {
      if (si && 'wakeLock' in navigator && !candado) { candado = await navigator.wakeLock.request('screen'); candado.addEventListener('release', () => { candado = null; }); }
      if (!si && candado) { await candado.release(); candado = null; }
    } catch (e) { /* el navegador no lo permite: no pasa nada */ }
  }
  function salirModoTV() {
    document.body.classList.remove('modo-tv');
    mantenerEncendida(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.classList.contains('modo-tv')) mantenerEncendida(true); });

  /** ⏳ Pedidos pendientes (refacciones "Pedida" que no han llegado): del de más tiempo al de menos. */
  function seccionPedidos(pedidos) {
    pedidos = pedidos || [];
    const fila = (p) => {
      const clase = p.dias >= 7 ? 'vencida' : p.dias >= 3 ? 'pausa' : 'pendiente';
      return '<div class="tb-fila" style="align-items:flex-start"><div><b>' + esc(p.orden) + ' · ' + esc(p.modelo || '—') + '</b>' +
        '<br><span class="nota">Pedido ' + esc(p.pedido) + (p.vin ? ' · serie ' + esc(p.vin) : '') + '</span>' +
        '<br><span class="nota">' + p.piezas.length + (p.piezas.length === 1 ? ' pieza: ' : ' piezas: ') + esc(p.piezas.slice(0, 3).join(', ')) + (p.piezas.length > 3 ? '…' : '') + '</span></div>' +
        '<span class="chip ' + clase + '" style="text-align:center">' + (p.dias ? p.dias + (p.dias === 1 ? ' día' : ' días') : p.horas + ' h') + '<br><small>desde ' + esc(p.fecha) + '</small></span></div>';
    };
    let cuerpo;
    if (!pedidos.length) cuerpo = '<p class="nota">No hay pedidos pendientes. 🟢</p>';
    else cuerpo = '<div class="paso-titulo">Del de más tiempo al de menos</div>' + pedidos.map(fila).join('');
    return '<section class="tarjeta"><h2>⏳ Pedidos pendientes' + (pedidos.length ? ' · ' + pedidos.length : '') + '</h2>' + cuerpo + '</section>';
  }

  /** 💰 Ingresos por mecánico (mes en curso): insumos, refacciones y mano de obra, cuadrando con la cotización. */
  function seccionRanking(rk) {
    if (!rk || !(rk.mes || []).length) return '';
    const hoy = {};
    (rk.hoy || []).forEach((x) => { hoy[normal(x.mecanico)] = x; });
    const medalla = ['🥇', '🥈', '🥉'];
    const dinero = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-MX');
    const tabla = (x, extra) => '<table class="tb-ingresos"><tbody>' +
      '<tr><td>🧴 Insumos</td><td>' + dinero(x.insumos) + '</td></tr>' +
      '<tr><td>🔩 Refacciones</td><td>' + dinero(x.refacciones) + '</td></tr>' +
      '<tr><td>🛠 Mano de obra</td><td>' + dinero(x.manoObra) + '</td></tr>' +
      '<tr class="total"><td>Total' + (extra || '') + '</td><td>' + dinero(x.generado) + '</td></tr></tbody></table>';
    const t = rk.totalMes || {};
    return '<section class="tarjeta"><h2>💰 Ingresos</h2>' +
      '<p class="nota" style="margin-top:-6px">Mes ' + esc(rk.nombreMes || '') + ' · según la cotización de cada orden, repartida por las horas que trabajó cada mecánico (sin IVA)</p>' +
      rk.mes.map((x, i) => {
        const h = hoy[normal(x.mecanico)] || {};
        return '<div class="tb-rank"><div class="tb-fila" style="border:0;padding:0"><b>' + (x.generado > 0 ? (medalla[i] || (i + 1) + '.') : '·') + ' ' + esc(x.mecanico) + '</b>' +
          '<b class="tb-dinero">' + dinero(x.generado) + '</b></div>' +
          tabla(x) +
          '<div class="nota">' + x.horasStd + ' h estándar · ' + x.operaciones + ' operaciones · ' + x.ordenes + (x.ordenes === 1 ? ' orden' : ' órdenes') +
          (x.eficiencia != null ? ' · eficiencia ' + x.eficiencia + ' %' : '') + ' · hoy ' + dinero(h.generado) + '</div></div>';
      }).join('') +
      '<div class="tb-rank"><b>Total del taller</b>' + tabla(t) + '</div>' +
      (!rk.tarifa ? '<p class="nota">⚠ Falta la tarifa en Config (tarifa_mo_hora) para la mano de obra de las órdenes sin cotización.</p>' : '') + '</section>';
  }

  async function pantallaTablero(soloRefrescar) {
    const v = $('vista');
    document.body.classList.add('ancho');
    if (!soloRefrescar) {
      v.innerHTML = '<div class="cargando">Cargando tablero…</div>';
      clearInterval(refresco);
      refresco = setInterval(() => { if (actual === 'tablero') pantallaTablero(true); }, 60000);   // se actualiza solo cada minuto
    }
    let r, tecs = [];
    try { [r, tecs] = await Promise.all([Api.llamar('tablero'), tecnicos().catch(() => [])]); }
    catch (e) { if (actual === 'tablero' && !soloRefrescar) v.innerHTML = '<p class="error">' + esc(e.message) + '</p>'; return; }
    if (actual !== 'tablero') return;
    const ordenes = (r.ordenes || []).slice().sort((a, b) => (b.vencida - a.vencida) || String(a.promesa || '9').localeCompare(String(b.promesa || '9')));
    const trabajando = r.trabajando || [], comprar = r.comprar || [];
    const ocupados = trabajando.map((t) => normal(t.mecanico));
    const libres = tecs.filter((u) => /mecanico/.test(normal(u.rol)) && ocupados.indexOf(normal(u.nombre)) < 0);
    const vencidas = ordenes.filter((o) => o.vencida).length;
    const enTV = document.body.classList.contains('modo-tv');
    const cifra = (n, t, clase) => '<div class="tb-cifra ' + (clase || '') + '"><b>' + n + '</b><span>' + t + '</span></div>';
    const posiciones = [...document.querySelectorAll('.tb-desliza')].map((e) => e.scrollTop);
    v.innerHTML = '<div class="tb-cabeza"><div><h2 style="margin:0">📺 Tablero del taller</h2><span class="nota">Actualizado ' + esc(r.hora || '') + ' · se actualiza solo cada minuto</span></div>' +
        '<div class="tb-reloj" id="tbReloj"></div></div>' +
      '<div class="tb-cifras">' + cifra(ordenes.length, 'órdenes abiertas') + cifra(trabajando.length, 'trabajando ahora', 'verde') +
        cifra(vencidas, 'promesas vencidas', vencidas ? 'rojo' : '') + cifra(comprar.filter((c) => c.semaforo === 'rojo').length, 'por comprar ya', comprar.some((c) => c.semaforo === 'rojo') ? 'rojo' : '') + '</div>' +
      '<div class="tb-columnas">' +
        '<div class="tb-pila"><section class="tarjeta"><h2>👷 Trabajando ahora</h2>' + (trabajando.length ? trabajando.map((t) =>
          '<div class="tb-fila"><div><b>' + esc(t.mecanico) + '</b><br><span class="nota">' + esc(t.orden) + ' · ' + esc(t.operacion) + '</span></div>' +
          '<span class="chip ' + (normal(t.estatus) === 'pausada' ? 'pausa">⏸ Pausa' : 'proceso">▶ Trabajando') + '</span></div>').join('') : '<p class="nota">Nadie tiene una operación iniciada.</p>') +
          (libres.length ? '<div class="paso-titulo" style="margin-top:12px">Sin operación iniciada</div><p style="margin:4px 0">' + libres.map((u) => esc(u.nombre)).join(' · ') + '</p>' : '') + '</section>' +
        seccionRanking(r.ranking) + '</div>' +
        '<section class="tarjeta"><h2>📋 Órdenes abiertas</h2>' + (ordenes.length ? ordenes.map((o) =>
          '<div class="tb-orden' + (o.vencida ? ' vencida' : '') + '"><div class="tb-fila" style="border:0;padding:0"><b>' + esc(o.orden) + ' · ' + esc(o.modelo || '') + '</b>' +
            (o.vencida ? '<span class="chip vencida">⚠️ Vencida</span>' : '<span class="chip pendiente">' + esc(o.estatus || 'Recibida') + '</span>') + '</div>' +
          '<div class="nota">' + esc(o.tipo || '') + (o.pendientePor ? ' · pendiente por ' + esc(o.pendientePor) : '') + (o.promesa ? ' · promesa ' + esc(o.promesa) : '') + '</div>' +
          '<div class="barra-avance"><i style="width:' + (o.avance || 0) + '%"></i></div><div class="nota">Avance ' + (o.avance || 0) + ' %' +
            ((o.operaciones || []).length ? ' · ' + o.operaciones.filter((x) => normal(x.estatus) === 'terminada').length + ' de ' + o.operaciones.length + ' operaciones' : ' · sin operaciones') + '</div></div>').join('')
          : '<p class="nota">No hay órdenes abiertas.</p>') + '</section>' +
        '<div class="tb-pila">' + seccionPedidos(r.pedidos) +
        '<section class="tarjeta"><h2>🛒 Comprar pronto</h2>' + (comprar.length ? comprar.map((c) =>
          '<div class="tb-fila"><div><b>' + PUNTO[c.semaforo] + ' ' + esc(c.descripcion) + '</b><br><span class="nota">' + esc(c.clave) + ' · quedan ' + fmtCant(c.existencia) + ' ' + esc(c.unidad || '') +
          (c.alcanzaDias != null ? ' · alcanza ~' + c.alcanzaDias + ' días' : '') + (c.bajoMinimo ? ' · bajo el mínimo' : '') + '</span></div>' +
          (c.fechaCompra ? '<span class="nota" style="white-space:nowrap">antes del<br><b>' + esc(c.fechaCompra) + '</b></span>' : '') + '</div>').join('')
          : '<p class="nota">Todo el almacén alcanza. 🟢</p>') + '</section></div>' +
      '</div>' +
      (enTV ? '<button class="boton claro tb-salir" id="tbSalir">Salir de pantalla completa</button>'
        : '<button class="boton primario" style="margin-top:12px" id="tbTV">📺 Pantalla completa para la TV</button>' +
          '<p class="nota">En la TV o tablet: abre la app, entra con un usuario de oficina, ve a Tablero y toca este botón. La pantalla se queda encendida y se actualiza sola.</p>');
    const reloj = () => { const e = $('tbReloj'); if (e) e.textContent = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }); };
    reloj(); clearInterval(relojes); relojes = setInterval(reloj, 15000);
    if ($('tbTV')) $('tbTV').onclick = () => {
      document.body.classList.add('modo-tv');
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      mantenerEncendida(true);
      pantallaTablero(true);
    };
    if ($('tbSalir')) $('tbSalir').onclick = () => { salirModoTV(); pantallaTablero(true); };
    // Cada tarjeta: el título queda fijo y su lista va en una caja que se desplaza sola en la TV
    v.querySelectorAll('.tb-columnas section.tarjeta').forEach((sec) => {
      const caja = document.createElement('div'); caja.className = 'tb-desliza';
      [...sec.children].filter((c) => c.tagName !== 'H2').forEach((c) => caja.appendChild(c));
      sec.appendChild(caja);
    });
    deslizarListas(posiciones);
  }

  // ---------------------------------------------------------------- 9d: listas que se mueven solas en la TV
  let animTablero = null;
  function deslizarListas(posiciones) {
    if (animTablero) cancelAnimationFrame(animTablero);
    animTablero = null;
    const col = document.querySelector('.tb-columnas');
    if (!col) return;
    const tv = document.body.classList.contains('modo-tv') && window.innerWidth >= 900;
    col.style.height = tv ? Math.max(320, window.innerHeight - col.getBoundingClientRect().top - 16) + 'px' : '';
    if (!tv) return;
    const VEL = 26, PAUSA = 4000;   // píxeles por segundo y pausa arriba/abajo
    const ahora0 = performance.now();
    const listas = [...document.querySelectorAll('.tb-desliza')].map((el, i) => {
      const pos = (posiciones || [])[i] || 0;
      el.scrollTop = pos;
      return { el: el, pos: pos, espera: pos ? 0 : ahora0 + PAUSA, alFinal: false };
    });
    let antes = ahora0;
    const paso = (t) => {
      if (!document.body.classList.contains('modo-tv') || actual !== 'tablero') { animTablero = null; return; }
      const dt = Math.min(0.2, (t - antes) / 1000); antes = t;
      listas.forEach((x) => {
        const max = x.el.scrollHeight - x.el.clientHeight;
        if (max <= 2) { x.el.scrollTop = 0; x.pos = 0; x.el.classList.remove('se-mueve'); return; }
        x.el.classList.add('se-mueve');
        if (t < x.espera) return;
        if (x.alFinal) {   // regresa al principio con un desvanecido
          x.pos = 0; x.el.scrollTop = 0; x.alFinal = false; x.espera = t + PAUSA;
          x.el.classList.remove('tb-reinicio'); void x.el.offsetWidth; x.el.classList.add('tb-reinicio');
          return;
        }
        x.pos = Math.min(max, x.pos + VEL * dt); x.el.scrollTop = x.pos;
        if (x.pos >= max) { x.alFinal = true; x.espera = t + PAUSA; }
      });
      animTablero = requestAnimationFrame(paso);
    };
    animTablero = requestAnimationFrame(paso);
  }
  window.addEventListener('resize', () => {
    if (actual === 'tablero') deslizarListas([...document.querySelectorAll('.tb-desliza')].map((e) => e.scrollTop));
  });

  const PANTALLAS = { trabajos: pantallaTrabajos, ordenes: pantallaOrdenes, asignar: pantallaAsignar, almacen: pantallaAlmacen, tablero: () => pantallaTablero(false) };

  // ---------------------------------------------------------------- arranque
  $('btnSalir').onclick = async () => {
    try { await Api.llamar('salir'); } catch (e) { /* aunque falle, se cierra aquí */ }
    Api.borrarSesion(); pantallaEntrar();
  };
  window.addEventListener('sesion-vencida', () => { aviso('Tu sesión venció. Vuelve a entrar.'); pantallaEntrar(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && actual === 'trabajos' && Api.sesion()) pantallaTrabajos(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  iniciar();
})();
