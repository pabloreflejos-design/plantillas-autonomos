/* Panel del trimestre: interfaz. Todo en el navegador; datos en localStorage. */
(function () {
  'use strict';
  var C = window.Calc;
  var CLAVE = 'panelTrimestre.v1';
  var $ = function (id) { return document.getElementById(id); };
  var eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
  var eur0 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  var pct = function (n) { return (Math.round(n * 10) / 10).toLocaleString('es-ES') + ' %'; };
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  var CFG_DEF = { territorio: null, regimenIgic: 'general', escala: 'general', cuotaAutonomo: 294, pctDificil: 5,
    directaNormal: false, minimoPersonal: 5550, otrosRendimientos: 0, reduccion130: 0 };
  var st = cargar();
  var hoy = new Date();
  var ui = { anio: hoy.getFullYear(), q: Math.ceil((hoy.getMonth() + 1) / 3), vista: 'resumen', pendientes: [] };

  function cargar() {
    try { var d = JSON.parse(localStorage.getItem(CLAVE)); if (d && d.facturas) { d.cfg = Object.assign({}, CFG_DEF, d.cfg); return d; } } catch (e) {}
    return { cfg: Object.assign({}, CFG_DEF), facturas: [] };
  }
  function guardar() {
    try { localStorage.setItem(CLAVE, JSON.stringify(st)); }
    catch (e) { alert('No se han podido guardar los datos en este navegador: ' + e.message); }
  }
  function impNombre() { return st.cfg.territorio === 'canarias' ? 'IGIC' : 'IVA'; }
  function tiposImp() { return C.TIPOS[st.cfg.territorio === 'canarias' ? 'igic' : 'iva']; }
  function tipoGeneral() { return st.cfg.territorio === 'canarias' ? 7 : 21; }
  // Versión web = demostración limitada. La versión descargable (librerías incrustadas) no tiene límite.
  var DEMO = !document.getElementById('lib-tess') && /^https?:$/.test(location.protocol);
  var LIMITE_DEMO = 12, URL_COMPRA = 'https://pabloreflex.gumroad.com/l/gnrlbk';
  function propias() { return st.facturas.filter(function (f) { return !f.ejemplo && !f.prevista; }).length; }
  function avisoLimite() {
    alert('La versión web de prueba admite ' + LIMITE_DEMO + ' facturas. Para llevar el año entero, descargue el Panel completo (pago único, sin suscripción). Sus datos de prueba se pueden pasar con «Descargar copia de seguridad».');
    location.href = URL_COMPRA;
  }
  function reales() { return st.facturas.filter(function (f) { return !f.prevista; }); }

  // ---------------- Navegación ----------------
  function montarSelectores() {
    var anios = {}; anios[hoy.getFullYear()] = 1; anios[hoy.getFullYear() - 1] = 1;
    st.facturas.forEach(function (f) { if (f.fecha) anios[C.anioDe(f.fecha)] = 1; });
    var lista = Object.keys(anios).map(Number).sort(function (a, b) { return b - a; });
    $('selAnio').innerHTML = lista.map(function (a) { return '<option' + (a === ui.anio ? ' selected' : '') + '>' + a + '</option>'; }).join('');
    $('selQ').innerHTML = [1, 2, 3, 4].map(function (q) { return '<button data-q="' + q + '" class="' + (q === ui.q ? 'on' : '') + '">' + q + 'T</button>'; }).join('');
  }
  $('selAnio').onchange = function () { ui.anio = +this.value; pintar(); };
  $('selQ').onclick = function (e) { var q = e.target.getAttribute('data-q'); if (q) { ui.q = +q; montarSelectores(); pintar(); } };
  $('tabs').onclick = function (e) { var v = e.target.getAttribute('data-v'); if (v) ir(v); };
  document.addEventListener('click', function (e) { var v = e.target.getAttribute && e.target.getAttribute('data-ir'); if (v) { e.preventDefault(); ir(v); } });
  function ir(v) {
    ui.vista = v;
    [].forEach.call(document.querySelectorAll('#tabs button'), function (b) { b.classList.toggle('on', b.getAttribute('data-v') === v); });
    pintar(); window.scrollTo(0, 0);
  }

  // ---------------- Pintado ----------------
  if (DEMO) {
    var b = document.createElement('div'); b.className = 'demo';
    b.innerHTML = '<div class="w">Versión de prueba: hasta ' + LIMITE_DEMO + ' facturas. <a href="' + URL_COMPRA + '">Panel completo, pago único 17 € →</a></div>';
    document.body.insertBefore(b, document.body.firstChild);
  }
  function pintar() {
    var primera = !st.cfg.territorio;
    $('bienvenida').classList.toggle('oculto', !primera);
    $('tabs').classList.toggle('oculto', primera);
    ['resumen', 'facturas', 'prevision', 'ajustes'].forEach(function (v) { $('v-' + v).classList.toggle('oculto', primera || ui.vista !== v); });
    if (primera) return;
    $('subtitulo').textContent = st.cfg.territorio === 'canarias' ? 'Canarias · IGIC · IRPF' : 'Península y Baleares · IVA · IRPF';
    if (ui.vista === 'resumen') pintaResumen();
    if (ui.vista === 'facturas') pintaFacturas();
    if (ui.vista === 'prevision') pintaPrevision();
    if (ui.vista === 'ajustes') pintaAjustes();
  }

  function kpi(et, v, d, clase) {
    return '<div class="card kpi"><div class="et">' + et + '</div><div class="v ' + (clase || '') + '">' + v + '</div><div class="d">' + (d || '') + '</div></div>';
  }

  function pintaResumen() {
    var cfg = st.cfg, a = ui.anio, q = ui.q, imp = impNombre();
    $('vacio').classList.toggle('oculto', reales().length > 0);
    var r = C.resumenTrimestre(st.facturas, a, q, cfg);
    var s = r.sumas, m = r.m130, pl = C.plazo(q, a, cfg.territorio);
    $('tituloQ').textContent = q + 'º trimestre de ' + a;
    var modelo = cfg.territorio === 'canarias' ? '420' : '303';
    var html = '';
    if (r.indirecto === null) {
      html += kpi(imp + ' del trimestre', 'Exento', 'Régimen de pequeño empresario: sin modelo 420 trimestral. Recuerde el 425 anual en enero.');
    } else {
      html += kpi(imp + ' a ingresar (modelo ' + modelo + ')', r.indirecto >= 0 ? eur.format(r.indirecto) : eur.format(-r.indirecto),
        (r.indirecto >= 0 ? '' : '<b>A compensar o devolver.</b> ') + 'Repercutido ' + eur.format(s.repercutido) + ' − soportado ' + eur.format(s.soportado), r.indirecto > 0 ? 'pos' : 'neg');
    }
    var aviso130 = m.pctConRetencion >= 0.7 ? '<br><span class="alerta">Más del 70 % de sus ingresos llevan retención: puede no estar obligado a presentar el 130 (se mira el año anterior).</span>' : '';
    html += kpi('Pago fraccionado IRPF (modelo 130)', eur.format(m.pagar),
      (m.resultado < 0 ? 'Resultado negativo: no paga este trimestre. ' : '20 % del beneficio acumulado menos lo ya pagado y retenido.') + aviso130, m.pagar > 0 ? 'pos' : 'neg');
    html += kpi('Beneficio del trimestre', eur.format(r.beneficio), 'Ingresos ' + eur.format(s.ingresos) + ' − gastos ' + eur.format(s.gastos) + ' − cuota autónomos');
    var dias = Math.ceil((pl.fecha - hoy) / 864e5);
    var fin = new Date(a, q * 3, 1);
    html += kpi('Plazo para presentar', pl.texto.charAt(0).toUpperCase() + pl.texto.slice(1), hoy < fin ? 'El trimestre aún no ha terminado: las cifras pueden cambiar.' : (dias >= 0 ? 'Quedan ' + dias + ' días.' : 'Plazo ya pasado.') + ' Fechas orientativas: si el último día es festivo o fin de semana, se traslada.', 'txt');
    $('cardsQ').innerHTML = html;

    $('detalle130').innerHTML = '<table>' + [
      ['Ingresos acumulados del año', m.ingresos], ['− Gastos deducibles acumulados', m.gastos], ['− Cuota de autónomos acumulada', m.ss],
      ['− Gastos de difícil justificación', m.dificil], ['= Rendimiento neto acumulado', m.rendimiento], ['20 % del rendimiento', m.bruto],
      ['− Reducción por rendimientos bajos', m.reduccion], ['− Retenciones que le han practicado', m.retenciones], ['− Pagos de trimestres anteriores', m.pagosPrevios],
      ['= Resultado', m.resultado]].map(function (x) { return '<tr><td>' + x[0] + '</td><td class="n">' + eur.format(x[1]) + '</td></tr>'; }).join('') + '</table>';

    // Año
    var esActual = a === hoy.getFullYear();
    var an = C.anual(st.facturas, a, cfg, hoy, 'ritmo');
    $('tituloAnio').textContent = esActual ? 'Su año ' + a + ' si sigue a este ritmo' : 'Su año ' + a;
    var adelantado = C.modelo130(st.facturas, a, esActual ? q : 4, cfg);
    var pagados130 = adelantado.pagosPrevios + adelantado.pagar;
    var h2 = '';
    h2 += kpi(esActual ? 'Beneficio estimado del año' : 'Beneficio del año', eur0.format(an.rendimiento),
      esActual ? 'Lo que lleva (' + eur0.format(an.real.ingresos - an.real.gastos) + ' antes de cuota) llevado a 12 meses.' : '');
    h2 += kpi('IRPF estimado del año', eur0.format(an.cuotaIrpf), 'Tipo medio ' + pct(an.tipoMedio * 100) + ' · escala ' + an.escala.nombre);
    h2 += kpi('Su tramo marginal', pct(an.tramo.tipo), an.tramo.siguienteTipo ? 'Le faltan ' + eur0.format(an.tramo.falta) + ' de base para el tramo del ' + pct(an.tramo.siguienteTipo) : 'Último tramo');
    h2 += kpi('Ya adelantado a Hacienda', eur0.format(pagados130 + an.real.retenciones), 'Pagos del 130 (' + eur0.format(pagados130) + ') + retenciones (' + eur0.format(an.real.retenciones) + '). Se descuenta en la renta.');
    $('cardsAnio').innerHTML = h2;
    pintaTramos(an);
    var t = an.tramoSS;
    $('textoSS').innerHTML = t ? 'Rendimiento estimado para la Seguridad Social: <b>' + eur0.format(an.rendSSMensual) + ' al mes</b>. Le correspondería una cuota de unos <b>' + eur0.format(t.cuota) + '/mes</b>' +
      (t.siguienteCuota ? ' (tramo hasta ' + eur0.format(t.hasta) + '/mes; si supera esa cifra, unos ' + eur0.format(t.siguienteCuota) + '/mes).' : '.') +
      (Math.abs(t.cuota - (+cfg.cuotaAutonomo || 0)) >= 15 ? ' <span class="alerta">Ahora paga ' + eur0.format(+cfg.cuotaAutonomo || 0) + '/mes: compruebe con su asesor si le conviene cambiar la base de cotización.</span>' : '') : '';
    pintaGrafico(a);
  }

  function pintaTramos(an) {
    var tr = an.escala.tramos, max = Math.max(70000, an.base * 1.15);
    var vis = []; var desde = 0;
    for (var i = 0; i < tr.length && desde < max; i++) { vis.push({ desde: desde, hasta: Math.min(tr[i][0], max), tipo: tr[i][1], fin: tr[i][0] }); desde = tr[i][0]; }
    var colores = ['#9cc3e4', '#6fa7d6', '#4a8cc4', '#2f73ad', '#1F4E79', '#163a5b', '#0f2a43', '#0a1f33', '#08182a', '#061322', '#040e1a', '#020912'];
    var total = vis[vis.length - 1].hasta;
    var html = vis.map(function (v, i) {
      var w = (v.hasta - v.desde) / total * 100;
      return '<div class="t" style="flex:0 0 ' + w + '%;background:' + colores[i] + '">' + (w > 5 ? pct(v.tipo) : '') + (v.fin < max ? '<span class="lim">' + Math.round(v.fin / 1000) + 'k</span>' : '') + '</div>';
    }).join('');
    var pos = Math.min(an.base / total * 100, 99);
    html += '<div class="marca" style="left:' + pos + '%">Usted: ' + eur0.format(an.base) + '</div>';
    $('barraTramos').innerHTML = html;
    var t = an.tramo;
    $('textoTramo').innerHTML = 'Base estimada: <b>' + eur0.format(an.base) + '</b>. Sus euros de beneficio entre ' + eur0.format(t.desde) + ' y ' + (t.hasta === Infinity ? 'en adelante' : eur0.format(t.hasta)) + ' tributan al <b>' + pct(t.tipo) + '</b>.' +
      (t.siguienteTipo ? ' Si su base supera ' + eur0.format(t.hasta) + ' (le faltan ' + eur0.format(t.falta) + '), solo lo que pase de esa cifra tributará al ' + pct(t.siguienteTipo) + ': unos ' + (t.siguienteTipo - t.tipo).toLocaleString('es-ES') + ' € más por cada 100 € que pasen del límite.' : '');
  }

  function pintaGrafico(a) {
    var ing = new Array(12).fill(0), gas = new Array(12).fill(0);
    reales().forEach(function (f) {
      if (!f.fecha || C.anioDe(f.fecha) !== a) return;
      var im = C.importes(f, st.cfg), m = +f.fecha.slice(5, 7) - 1;
      if (f.tipo === 'ingreso') ing[m] += im.irpf; else gas[m] += im.irpf;
    });
    var max = Math.max.apply(null, ing.concat(gas).concat([1]));
    $('grafico').innerHTML = MESES.map(function (n, i) {
      var fuera = Math.ceil((i + 1) / 3) !== ui.q;
      return '<div class="m' + (fuera ? ' fuera' : '') + '" title="' + n + ': ingresos ' + eur0.format(ing[i]) + ', gastos ' + eur0.format(gas[i]) + '"><div class="par"><div class="b i" style="height:' + (ing[i] / max * 100) + '%"></div><div class="b g" style="height:' + (gas[i] / max * 100) + '%"></div></div><div class="mes">' + n + '</div></div>';
    }).join('');
  }

  // ---------------- Facturas ----------------
  function filaFactura(f, conAcciones) {
    var im = C.importes(f, st.cfg);
    var total = (+f.base || 0) + (+f.cuota || 0) - im.ret;
    return '<tr class="' + (f.prevista ? 'prev' : '') + '"><td>' + esc(f.fecha.split('-').reverse().join('/')) + '</td><td><span class="etq ' + f.tipo + '">' + (f.tipo === 'ingreso' ? 'Ingreso' : 'Gasto') + '</span></td><td>' + esc(f.concepto) + '</td><td>' + esc(f.nif) +
      '</td><td class="n">' + eur.format(+f.base || 0) + '</td><td class="n">' + pct(+f.tipoImp || 0) + '</td><td class="n">' + eur.format(+f.cuota || 0) + '</td><td class="n">' + (f.tipo === 'ingreso' ? pct(+f.retencion || 0) : (f.deducible != null && +f.deducible !== 100 ? pct(+f.deducible) + ' ded.' : '')) +
      '</td><td class="n"><b>' + eur.format(total) + '</b></td>' + (conAcciones ? '<td><button class="btn mini" data-ed="' + f.id + '">Editar</button> <button class="btn mini peligro" data-del="' + f.id + '">Borrar</button></td>' : '') + '</tr>';
  }
  function cabecera(conAcciones) {
    return '<tr><th>Fecha</th><th>Tipo</th><th>Concepto</th><th>NIF</th><th class="n">Base</th><th class="n">' + impNombre() + '</th><th class="n">Cuota</th><th class="n">Ret./Ded.</th><th class="n">Total</th>' + (conAcciones ? '<th></th>' : '') + '</tr>';
  }
  function pintaFacturas() {
    var soloQ = $('filtroQ').value === 'q';
    var lista = reales().filter(function (f) { return C.anioDe(f.fecha) === ui.anio && (!soloQ || C.trimestreDe(f.fecha) === ui.q); })
      .sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
    $('tituloLista').textContent = 'Facturas ' + (soloQ ? 'del ' + ui.q + 'T ' : 'de ') + ui.anio + ' (' + lista.length + ')';
    $('tabla').innerHTML = lista.length ? cabecera(true) + lista.map(function (f) { return filaFactura(f, true); }).join('') : '<tr><td>No hay facturas en este periodo.</td></tr>';
    pintaPendientes();
  }
  $('filtroQ').onchange = pintaFacturas;
  document.addEventListener('click', function (e) {
    var t = e.target, id;
    if ((id = t.getAttribute && t.getAttribute('data-ed'))) abrirForm(st.facturas.find(function (f) { return f.id === id; }));
    if ((id = t.getAttribute && t.getAttribute('data-del'))) {
      if (confirm('¿Borrar esta factura?')) { st.facturas = st.facturas.filter(function (f) { return f.id !== id; }); guardar(); pintar(); }
    }
  });

  // Formulario
  var dlg = $('dlg');
  function abrirForm(f, opciones) {
    f = f || {}; opciones = opciones || {};
    $('fTitulo').textContent = f.id ? 'Editar factura' : (opciones.prevista ? 'Previsión' : 'Nueva factura');
    $('fId').value = f.id || ''; $('fPrev').value = (f.prevista || opciones.prevista) ? '1' : '';
    $('fTipo').value = f.tipo || opciones.tipo || 'ingreso';
    $('fFecha').value = f.fecha || (opciones.prevista ? '' : hoy.toISOString().slice(0, 10));
    $('fConcepto').value = f.concepto || ''; $('fNif').value = f.nif || '';
    $('fBase').value = f.base != null ? f.base : '';
    $('fImpLbl').textContent = impNombre();
    var tipos = tiposImp().slice(); if (f.tipoImp != null && tipos.indexOf(+f.tipoImp) < 0) tipos.push(+f.tipoImp);
    $('fTipoImp').innerHTML = tipos.map(function (t) { return '<option value="' + t + '">' + t.toLocaleString('es-ES') + ' %</option>'; }).join('');
    $('fTipoImp').value = f.tipoImp != null ? f.tipoImp : tipoGeneral();
    $('fCuota').value = f.cuota != null ? f.cuota : '';
    $('fRet').value = String(f.retencion || 0); $('fDed').value = f.deducible != null ? f.deducible : 100;
    ajustaForm(); dlg.showModal();
    dlg._onOk = opciones.onOk || null;
  }
  function ajustaForm() {
    var ing = $('fTipo').value === 'ingreso';
    $('lRet').classList.toggle('oculto', !ing); $('lDed').classList.toggle('oculto', ing);
    var base = +$('fBase').value || 0, cuota = +$('fCuota').value || 0, ret = ing ? base * (+$('fRet').value) / 100 : 0;
    $('fTotal').textContent = 'Total factura: ' + eur.format(base + cuota - ret);
  }
  var cuotaTocada = false;
  $('fCuota').oninput = function () { cuotaTocada = true; ajustaForm(); };
  ['fBase', 'fTipoImp'].forEach(function (id) {
    $(id).addEventListener('input', function () {
      if (!cuotaTocada || id === 'fTipoImp') $('fCuota').value = C.r2((+$('fBase').value || 0) * (+$('fTipoImp').value) / 100);
      ajustaForm();
    });
  });
  ['fTipo', 'fRet', 'fDed'].forEach(function (id) { $(id).addEventListener('input', ajustaForm); });
  dlg.addEventListener('close', function () {
    cuotaTocada = false;
    if (dlg.returnValue !== 'ok') return;
    var f = leerForm();
    if (dlg._onOk) { dlg._onOk(f); return; }
    guardaFactura(f);
  });
  $('fGuardar').onclick = function (e) { if (!$('fForm').reportValidity()) e.preventDefault(); };
  function leerForm() {
    var ing = $('fTipo').value === 'ingreso';
    var base = C.r2(+$('fBase').value || 0), tipo = +$('fTipoImp').value;
    var cuota = $('fCuota').value === '' ? C.r2(base * tipo / 100) : C.r2(+$('fCuota').value);
    return { id: $('fId').value || uid(), tipo: $('fTipo').value, fecha: $('fFecha').value, concepto: $('fConcepto').value.trim(), nif: $('fNif').value.trim().toUpperCase(),
      base: base, tipoImp: tipo, cuota: cuota, retencion: ing ? +$('fRet').value : 0, deducible: ing ? null : Math.min(100, Math.max(0, +$('fDed').value)), prevista: !!$('fPrev').value };
  }
  function guardaFactura(f) {
    var i = st.facturas.findIndex(function (x) { return x.id === f.id; });
    if (i < 0 && DEMO && !f.prevista && propias() >= LIMITE_DEMO) { avisoLimite(); return; }
    if (i >= 0) st.facturas[i] = f; else st.facturas.push(f);
    guardar(); montarSelectores(); pintar();
  }
  $('nuevoIngreso').onclick = function () { abrirForm(null, { tipo: 'ingreso' }); };
  $('nuevoGasto').onclick = function () { abrirForm(null, { tipo: 'gasto' }); };
  $('prevIngreso').onclick = function () { abrirForm(null, { tipo: 'ingreso', prevista: true }); };
  $('prevGasto').onclick = function () { abrirForm(null, { tipo: 'gasto', prevista: true }); };

  // ---------------- Lectura de fotos y PDF ----------------
  var ocrWorker = null;
  function cargaScript(src) { return new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { ko(new Error('No se pudo cargar ' + src)); }; document.head.appendChild(s); }); }
  function absoluta(p) { return new URL(p, location.href).href; }
  // Versión descargable: librerías incrustadas en el propio HTML (funciona sin servidor, abriendo el archivo).
  var EMB = {};
  function embebida(id, tipo) {
    if (EMB[id]) return EMB[id];
    var el = document.getElementById('lib-' + id); if (!el) return null;
    var bin = atob(el.textContent.replace(/\s/g, '')), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return (EMB[id] = { bytes: u, url: URL.createObjectURL(new Blob([u], { type: tipo || 'text/javascript' })) });
  }
  function lib(id, ruta) { var e = embebida(id); return e ? e.url : absoluta(ruta); }
  function progreso(txt, frac) { $('progreso').classList.remove('oculto'); $('progresoTxt').textContent = txt; $('pbarI').style.width = Math.round((frac || 0) * 100) + '%'; }
  function finProgreso() { $('progreso').classList.add('oculto'); }
  var ocrActual = { i: 0, n: 1 };
  async function getOcr() {
    if (ocrWorker) return ocrWorker;
    progreso('Preparando el lector de facturas (solo la primera vez)…', 0.02);
    if (!window.Tesseract) await cargaScript(lib('tess', 'vendor/tesseract/tesseract.min.js'));
    var emb = !!embebida('tessworker');
    ocrWorker = await window.Tesseract.createWorker('spa', 1, {
      workerPath: lib('tessworker', 'vendor/tesseract/worker.min.js'),
      corePath: absoluta('vendor/tesseract/core/'),
      langPath: emb ? 'https://incrustado.invalid/lang' : absoluta('vendor/tesseract/lang/'),
      cacheMethod: emb ? 'none' : undefined,
      workerBlobURL: !embebida('tessworker'),
      gzip: true,
      logger: function (m) { if (m.status === 'recognizing text') progreso('Leyendo ' + (ocrActual.i + 1) + ' de ' + ocrActual.n + '…', (ocrActual.i + m.progress) / ocrActual.n); }
    });
    return ocrWorker;
  }
  var pdfjs = null;
  async function getPdf() {
    if (pdfjs) return pdfjs;
    pdfjs = await import(lib('pdf', 'vendor/pdfjs/pdf.min.mjs'));
    pdfjs.GlobalWorkerOptions.workerSrc = lib('pdfworker', 'vendor/pdfjs/pdf.worker.min.mjs');
    return pdfjs;
  }
  async function textoDePdf(file) {
    var lib = await getPdf();
    var doc = await lib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
    var texto = '', paginas = Math.min(doc.numPages, 3);
    for (var p = 1; p <= paginas; p++) {
      var pag = await doc.getPage(p);
      var tc = await pag.getTextContent();
      // Agrupar por líneas según la coordenada vertical
      var filas = {};
      tc.items.forEach(function (it) { var y = Math.round(it.transform[5] / 3); (filas[y] = filas[y] || []).push(it); });
      Object.keys(filas).map(Number).sort(function (a, b) { return b - a; }).forEach(function (y) {
        texto += filas[y].sort(function (a, b) { return a.transform[4] - b.transform[4]; }).map(function (it) { return it.str; }).join(' ') + '\n';
      });
    }
    if (texto.replace(/\s/g, '').length > 30) return texto;
    // PDF escaneado: pasar la primera página a imagen y leerla
    var pg = await doc.getPage(1), vp = pg.getViewport({ scale: 2.2 });
    var cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
    await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    var w = await getOcr(); var r = await w.recognize(cv); return r.data.text;
  }
  async function leerArchivos(files, tipo) {
    files = [].slice.call(files); if (!files.length) return;
    ocrActual = { i: 0, n: files.length };
    for (var i = 0; i < files.length; i++) {
      ocrActual.i = i;
      var file = files[i], texto = '';
      try {
        progreso('Leyendo ' + (i + 1) + ' de ' + files.length + ': ' + file.name, i / files.length);
        if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) texto = await textoDePdf(file);
        else { var w = await getOcr(); texto = (await w.recognize(file)).data.text; }
      } catch (err) { texto = ''; console.error(err); }
      var d = C.leerFactura(texto, st.cfg.territorio);
      if (!texto) d.avisos.unshift('No se ha podido leer el archivo. Rellene los datos a mano.');
      ui.pendientes.push({ id: uid(), archivo: file.name, texto: texto, tipo: tipo, datos: d });
      pintaPendientes();
    }
    finProgreso();
  }
  $('ocrIngresos').onchange = function () { leerArchivos(this.files, 'ingreso'); this.value = ''; };
  $('ocrGastos').onchange = function () { leerArchivos(this.files, 'gasto'); this.value = ''; };

  function pintaPendientes() {
    if (!ui.pendientes.length) { $('revisar').innerHTML = ''; return; }
    $('revisar').innerHTML = '<h2>Revise los datos leídos (' + ui.pendientes.length + ')</h2>' + ui.pendientes.map(function (p) {
      var d = p.datos;
      return '<div class="card rev"><div class="fila"><b>' + esc(p.archivo) + '</b><span class="etq ' + p.tipo + '">' + (p.tipo === 'ingreso' ? 'Ingreso' : 'Gasto') + '</span></div>' +
        '<p>Fecha: <b>' + esc(d.fecha ? d.fecha.split('-').reverse().join('/') : '¿?') + '</b> · NIF: ' + esc(d.nif || '¿?') + ' · Base: <b>' + (d.base != null ? eur.format(d.base) : '¿?') + '</b> · ' + impNombre() + ': ' + (d.tipoImp != null ? pct(d.tipoImp) : '¿?') + ' = ' + (d.cuota != null ? eur.format(d.cuota) : '¿?') +
        (d.retencion ? ' · Retención ' + pct(d.retencion) : '') + (d.total != null ? ' · Total leído: ' + eur.format(d.total) : '') + '</p>' +
        (d.avisos.length ? '<p class="avisos">⚠ ' + d.avisos.map(esc).join(' ') + '</p>' : '') +
        '<div class="botones"><button class="btn p" data-rev="' + p.id + '">Revisar y guardar</button><button class="btn" data-desc="' + p.id + '">Descartar</button></div>' +
        '<details><summary>Texto leído</summary><pre>' + esc(p.texto || '(vacío)') + '</pre></details></div>';
    }).join('');
  }
  document.addEventListener('click', function (e) {
    var t = e.target, id;
    if ((id = t.getAttribute && t.getAttribute('data-desc'))) { ui.pendientes = ui.pendientes.filter(function (p) { return p.id !== id; }); pintaPendientes(); }
    if ((id = t.getAttribute && t.getAttribute('data-rev'))) {
      var p = ui.pendientes.find(function (x) { return x.id === id; }), d = p.datos;
      abrirForm({ tipo: p.tipo, fecha: d.fecha, concepto: d.concepto, nif: d.nif, base: d.base, tipoImp: d.tipoImp != null ? d.tipoImp : tipoGeneral(), cuota: d.cuota,
        retencion: p.tipo === 'ingreso' ? d.retencion : 0 }, { onOk: function (f) {
        ui.pendientes = ui.pendientes.filter(function (x) { return x.id !== id; }); guardaFactura(f);
      } });
    }
  });

  // ---------------- Importar Excel / CSV ----------------
  var CAMPOS = [['fecha', 'Fecha', /fecha|date/i], ['tipo', 'Ingreso o gasto', /^tipo$|ingreso.*gasto|clase|emitid|recibid/i], ['concepto', 'Concepto', /concepto|descrip|cliente|proveedor|raz[oó]n|nombre/i],
    ['nif', 'NIF', /nif|cif|dni/i], ['base', 'Base imponible', /base/i], ['tipoImp', '% IVA/IGIC', /%|tipo.*(iva|igic)|(iva|igic).*%|tipo impositivo/i],
    ['cuota', 'Cuota IVA/IGIC', /cuota|^iva$|^igic$|importe.*(iva|igic)/i], ['total', 'Total', /total/i], ['retencion', '% Retención', /reten|irpf/i]];
  var tablaImp = null;
  async function leerTabla(file) {
    progreso('Leyendo ' + file.name + '…', 0.3);
    if (!window.XLSX) await cargaScript(lib('xlsx', 'vendor/xlsx/xlsx.full.min.js'));
    var esTexto = /\.(csv|txt)$/i.test(file.name) || /csv|text/.test(file.type);
    var wb = esTexto ? window.XLSX.read(await file.text(), { type: 'string', raw: true })
      : window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    var filas = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
    finProgreso();
    // buscar fila de cabecera: la primera con al menos 3 textos
    var h = 0; for (var i = 0; i < Math.min(filas.length, 15); i++) { if (filas[i].filter(function (c) { return typeof c === 'string' && c.trim(); }).length >= 3) { h = i; break; } }
    tablaImp = { cab: filas[h].map(String), filas: filas.slice(h + 1).filter(function (r) { return r.some(function (c) { return c !== ''; }); }) };
    pintaMapeo();
  }
  $('impTabla').onchange = function () { if (this.files[0]) leerTabla(this.files[0]).catch(function (e) { finProgreso(); alert('No se pudo leer el archivo: ' + e.message); }); this.value = ''; };
  function pintaMapeo() {
    if (!tablaImp) { $('mapeo').innerHTML = ''; return; }
    var cab = tablaImp.cab, usados = {};
    var sel = CAMPOS.map(function (c) {
      var idx = cab.findIndex(function (x, i) { return !usados[i] && c[2].test(x); });
      if (c[0] === 'tipoImp' && idx >= 0 && /cuota/i.test(cab[idx])) idx = -1;
      if (idx >= 0) usados[idx] = 1;
      return '<label>' + c[1] + ' <select data-campo="' + c[0] + '"><option value="-1">—</option>' + cab.map(function (x, i) { return '<option value="' + i + '"' + (i === idx ? ' selected' : '') + '>' + esc(x || 'Columna ' + (i + 1)) + '</option>'; }).join('') + '</select></label>';
    }).join('');
    var prev = tablaImp.filas.slice(0, 4).map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c instanceof Date ? c.toLocaleDateString('es-ES') : c) + '</td>'; }).join('') + '</tr>'; }).join('');
    $('mapeo').innerHTML = '<div class="card"><h3>Importar ' + tablaImp.filas.length + ' filas</h3><p>Indique qué columna es cada dato. Basta con fecha y base (o total).</p><div class="form">' + sel +
      '<label>Estas filas son <select id="mTodas"><option value="col">Según la columna «Ingreso o gasto»</option><option value="ingreso">Todas ingresos</option><option value="gasto">Todas gastos</option></select></label></div>' +
      '<div class="tabla-wrap"><table><tr>' + cab.map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr>' + prev + '</table></div>' +
      '<div class="botones"><button class="btn p" id="mImportar">Importar</button><button class="btn" id="mCancelar">Cancelar</button></div></div>';
    $('mCancelar').onclick = function () { tablaImp = null; pintaMapeo(); };
    $('mImportar').onclick = importarTabla;
  }
  function fechaISO(v) {
    if (v instanceof Date) return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    if (typeof v === 'number' && v > 20000 && v < 80000) { var d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
    var s = String(v).trim(), m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/))) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    return '';
  }
  function num(v) { if (typeof v === 'number') return v; var n = C.numES(String(v).replace('%', '')); return isNaN(n) ? null : n; }
  function importarTabla() {
    var map = {}; [].forEach.call(document.querySelectorAll('[data-campo]'), function (s) { map[s.getAttribute('data-campo')] = +s.value; });
    var todas = $('mTodas').value, ok = 0, mal = 0, limitadas = 0, tipos = tiposImp();
    tablaImp.filas.forEach(function (r) {
      var g = function (k) { return map[k] >= 0 ? r[map[k]] : ''; };
      var fecha = fechaISO(g('fecha'));
      var tipo = todas !== 'col' ? todas : (/gasto|recib|compra|prov/i.test(String(g('tipo'))) ? 'gasto' : /ingreso|emit|venta|client/i.test(String(g('tipo'))) ? 'ingreso' : null);
      var base = num(g('base')), tImp = num(g('tipoImp')), cuota = num(g('cuota')), total = num(g('total')), ret = num(g('retencion')) || 0;
      if (tImp != null && tImp > 0 && tImp < 1) tImp = C.r2(tImp * 100);
      if (ret > 0 && ret < 1) ret = C.r2(ret * 100);
      if (tImp == null && base && cuota != null) { var est = C.r2(cuota / base * 100); tImp = tipos.reduce(function (a, b) { return Math.abs(b - est) < Math.abs(a - est) ? b : a; }); }
      if (tImp == null) tImp = tipoGeneral();
      if (base == null && total != null) base = C.r2(total / (1 + (tImp - (tipo === 'ingreso' ? ret : 0)) / 100));
      if (cuota == null && base != null) cuota = C.r2(base * tImp / 100);
      if (!fecha || base == null || !tipo) { mal++; return; }
      if (DEMO && propias() >= LIMITE_DEMO) { limitadas++; return; }
      st.facturas.push({ id: uid(), tipo: tipo, fecha: fecha, concepto: String(g('concepto') || '').slice(0, 80), nif: String(g('nif') || '').toUpperCase(), base: C.r2(base), tipoImp: tImp, cuota: C.r2(cuota),
        retencion: tipo === 'ingreso' ? ret : 0, deducible: tipo === 'gasto' ? 100 : null, prevista: false });
      ok++;
    });
    guardar(); tablaImp = null; pintaMapeo(); montarSelectores(); pintar();
    alert(ok + ' facturas importadas.' + (mal ? ' ' + mal + ' filas no se han podido importar (falta fecha, base o si es ingreso o gasto).' : '') +
      (limitadas ? ' ' + limitadas + ' no caben en la versión de prueba (máximo ' + LIMITE_DEMO + ').' : ''));
    if (limitadas) location.href = URL_COMPRA;
  }
  function descargar(nombre, contenido, tipo) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([contenido], { type: tipo })); a.download = nombre; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function csvDe(lista) {
    var cab = 'Fecha;Tipo;Concepto;NIF;Base;Tipo ' + impNombre() + ' %;Cuota;Retencion %;Deducible %;Total';
    return '\ufeff' + cab + '\n' + lista.map(function (f) {
      var im = C.importes(f, st.cfg);
      return [f.fecha.split('-').reverse().join('/'), f.tipo, '"' + String(f.concepto || '').replace(/"/g, '""') + '"', f.nif, f.base, f.tipoImp, f.cuota, f.retencion || 0, f.deducible == null ? '' : f.deducible, C.r2(f.base + f.cuota - im.ret)]
        .map(function (x) { return typeof x === 'number' ? String(x).replace('.', ',') : x; }).join(';');
    }).join('\n');
  }
  $('plantillaCsv').onclick = function (e) {
    e.preventDefault();
    var g = tipoGeneral();
    descargar('plantilla-facturas.csv', '\ufeffFecha;Tipo;Concepto;NIF;Base;Tipo ' + impNombre() + ' %;Cuota;Retencion %\n15/01/2026;ingreso;Cliente ejemplo;B12345678;1000,00;' + g + ';' + (g * 10) + ',00;15\n20/01/2026;gasto;Proveedor ejemplo;A87654321;200,00;' + g + ';' + (g * 2) + ',00;0\n', 'text/csv');
  };

  // ---------------- Previsión ----------------
  function pintaPrevision() {
    var prev = st.facturas.filter(function (f) { return f.prevista; }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
    $('tablaPrev').innerHTML = prev.length ? cabecera(true) + prev.map(function (f) { return filaFactura(f, true); }).join('') : '<tr><td class="aviso">Aún no ha añadido previsiones.</td></tr>';
    var a = ui.anio, cfg = st.cfg, imp = impNombre(), repep = cfg.territorio === 'canarias' && cfg.regimenIgic === 'repep';
    var filas = '<tr><th>Trimestre</th>' + (repep ? '' : '<th class="n">' + imp + ' real</th><th class="n">' + imp + ' con previsión</th>') + '<th class="n">130 real</th><th class="n">130 con previsión</th></tr>';
    for (var q = 1; q <= 4; q++) {
      var r1 = C.resumenTrimestre(st.facturas, a, q, cfg), r2 = C.resumenTrimestre(st.facturas, a, q, cfg, { conPrevistas: true });
      filas += '<tr><td>' + q + 'T</td>' + (repep ? '' : '<td class="n">' + eur.format(r1.indirecto) + '</td><td class="n"><b>' + eur.format(r2.indirecto) + '</b></td>') + '<td class="n">' + eur.format(r1.m130.pagar) + '</td><td class="n"><b>' + eur.format(r2.m130.pagar) + '</b></td></tr>';
    }
    var A = C.anual(st.facturas, a, cfg, hoy, 'real'), B = C.anual(st.facturas, a, cfg, hoy, 'previsto');
    filas += '<tr><th>Año ' + a + '</th><th colspan="' + (repep ? 1 : 2) + '" class="n">Solo real</th><th colspan="2" class="n">Real + previsto</th></tr>';
    [['Beneficio', 'rendimiento'], ['IRPF estimado', 'cuotaIrpf']].forEach(function (x) {
      filas += '<tr><td>' + x[0] + '</td><td class="n" colspan="' + (repep ? 1 : 2) + '">' + eur0.format(A[x[1]]) + '</td><td class="n" colspan="2"><b>' + eur0.format(B[x[1]]) + '</b></td></tr>';
    });
    filas += '<tr><td>Tramo marginal</td><td class="n" colspan="' + (repep ? 1 : 2) + '">' + pct(A.tramo.tipo) + '</td><td class="n" colspan="2"><b>' + pct(B.tramo.tipo) + '</b></td></tr>';
    $('comparativa').innerHTML = filas;
    var t = B.tramo;
    $('textoPrev').innerHTML = 'Con sus previsiones, su base del año sería de unos <b>' + eur0.format(B.base) + '</b> (tramo del ' + pct(t.tipo) + ').' +
      (t.siguienteTipo ? ' Margen hasta el siguiente tramo: ' + eur0.format(t.falta) + '. Por encima, solo el exceso tributaría al ' + pct(t.siguienteTipo) + '.' : '') +
      ' <span class="aviso">Las facturas se emiten cuando se realiza la operación; el panel solo le muestra el efecto de sus fechas reales.</span>';
  }

  // ---------------- Ajustes ----------------
  var AJ = { cTerritorio: 'territorio', cRegimen: 'regimenIgic', cEscala: 'escala', cCuota: 'cuotaAutonomo', cDificil: 'pctDificil', cNormal: 'directaNormal', cMinimo: 'minimoPersonal', cOtros: 'otrosRendimientos', cReduccion: 'reduccion130' };
  function pintaAjustes() {
    Object.keys(AJ).forEach(function (id) { var el = $(id), v = st.cfg[AJ[id]]; if (el.type === 'checkbox') el.checked = !!v; else el.value = v == null ? '' : v; });
    $('lRegimen').classList.toggle('oculto', st.cfg.territorio !== 'canarias');
  }
  Object.keys(AJ).forEach(function (id) {
    $(id).addEventListener('change', function () {
      var el = $(id), k = AJ[id];
      st.cfg[k] = el.type === 'checkbox' ? el.checked : (el.type === 'number' || id === 'cReduccion' ? +el.value : el.value);
      if (id === 'cTerritorio') st.cfg.escala = el.value === 'canarias' ? 'canarias' : 'general';
      guardar(); pintar();
    });
  });
  document.querySelectorAll('[data-territorio]').forEach(function (b) {
    b.onclick = function () { var t = b.getAttribute('data-territorio'); st.cfg.territorio = t; st.cfg.escala = t === 'canarias' ? 'canarias' : 'general'; guardar(); pintar(); };
  });
  $('exportar').onclick = function () { descargar('panel-trimestre-copia-' + hoy.toISOString().slice(0, 10) + '.json', JSON.stringify(st, null, 1), 'application/json'); };
  $('exportarCsv').onclick = function () { descargar('facturas.csv', csvDe(reales()), 'text/csv'); };
  $('importar').onchange = async function () {
    var f = this.files[0]; this.value = ''; if (!f) return;
    try { var d = JSON.parse(await f.text()); if (!d.facturas || !d.cfg) throw new Error('formato'); if (!confirm('Esto sustituirá sus datos actuales. ¿Continuar?')) return;
      st = { cfg: Object.assign({}, CFG_DEF, d.cfg), facturas: d.facturas }; guardar(); montarSelectores(); pintar(); alert('Copia restaurada.'); }
    catch (e) { alert('El archivo no es una copia válida del panel.'); }
  };
  $('borrarTodo').onclick = function () { if (confirm('¿Borrar todas sus facturas y ajustes de este navegador? No se puede deshacer.')) { localStorage.removeItem(CLAVE); st = cargar(); pintar(); } };

  // ---------------- Datos de ejemplo ----------------
  $('cargarEjemplo').onclick = function (e) {
    e.preventDefault();
    var a = ui.anio, can = st.cfg.territorio === 'canarias', g = can ? 7 : 21, red = can ? 3 : 10;
    var hasta = a === hoy.getFullYear() ? hoy.getMonth() + 1 : 12;
    for (var m = 1; m <= hasta; m++) {
      var mm = String(m).padStart(2, '0');
      st.facturas.push({ id: uid(), tipo: 'ingreso', fecha: a + '-' + mm + '-05', concepto: 'Ejemplo · Cliente A', nif: 'B00000000', base: 2400, tipoImp: g, cuota: C.r2(2400 * g / 100), retencion: 15, prevista: false, ejemplo: true });
      st.facturas.push({ id: uid(), tipo: 'ingreso', fecha: a + '-' + mm + '-18', concepto: 'Ejemplo · Cliente B', nif: 'B00000001', base: 900 + m * 40, tipoImp: g, cuota: C.r2((900 + m * 40) * g / 100), retencion: 0, prevista: false, ejemplo: true });
      st.facturas.push({ id: uid(), tipo: 'gasto', fecha: a + '-' + mm + '-10', concepto: 'Ejemplo · Alquiler local', nif: 'A00000000', base: 450, tipoImp: g, cuota: C.r2(450 * g / 100), deducible: 100, prevista: false, ejemplo: true });
      st.facturas.push({ id: uid(), tipo: 'gasto', fecha: a + '-' + mm + '-22', concepto: 'Ejemplo · Teléfono y luz', nif: 'A00000001', base: 120, tipoImp: can ? 3 : 21, cuota: C.r2(120 * (can ? 3 : 21) / 100), deducible: 50, prevista: false, ejemplo: true });
    }
    st.facturas.push({ id: uid(), tipo: 'gasto', fecha: a + '-0' + Math.min(hasta, 3) + '-15', concepto: 'Ejemplo · Ordenador', nif: 'A00000002', base: 1100, tipoImp: g, cuota: C.r2(1100 * g / 100), deducible: 100, prevista: false, ejemplo: true });
    st.facturas.push({ id: uid(), tipo: 'gasto', fecha: a + '-0' + Math.min(hasta, 2) + '-12', concepto: 'Ejemplo · Formación', nif: 'A00000003', base: 300, tipoImp: red, cuota: C.r2(300 * red / 100), deducible: 100, prevista: false, ejemplo: true });
    guardar(); montarSelectores(); pintar();
  };

  montarSelectores(); pintar();
})();
