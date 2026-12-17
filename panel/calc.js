/* Panel del trimestre: cálculos (estimaciones informativas, no sustituyen al asesor).
   Funciones puras: se pueden probar en Node. */
(function (root) {
  'use strict';

  // Escala IRPF base general 2026 (estatal + autonómica). Límite superior del tramo y tipo total %.
  // General: estatal + escala autonómica "tipo" (igual que la estatal); cada comunidad tiene la suya.
  // Canarias: estatal + escala autonómica de Canarias (art. 18 bis DL 1/2009).
  var ESCALAS = {
    general: { nombre: 'General orientativa (resto de España)', tramos: [
      [12450, 19], [20200, 24], [35200, 30], [60000, 37], [300000, 45], [Infinity, 47]] },
    canarias: { nombre: 'Canarias', tramos: [
      [12450, 18.5], [13748, 21], [19422, 23.5], [20200, 26], [35200, 29], [35924, 32.5],
      [57566, 37], [60000, 42], [93268, 46], [123745, 47.5], [300000, 48.5], [Infinity, 50.5]] }
  };

  // Tipos del impuesto indirecto.
  var TIPOS = {
    iva: [21, 10, 4, 0],
    igic: [7, 3, 0, 1, 5, 9.5, 15, 20]
  };

  // Cotización de autónomos por rendimientos (cuota mensual aproximada 2026, 200 a 590 €).
  // [límite superior del rendimiento neto mensual, cuota aprox.]
  var TRAMOS_RETA = [
    [670, 200], [900, 220], [1166.70, 260], [1300, 291], [1500, 294], [1700, 294],
    [1850, 350], [2030, 370], [2330, 390], [2760, 415], [3190, 440], [3620, 465],
    [4050, 490], [6000, 530], [Infinity, 590]
  ];

  function r2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

  function trimestreDe(fecha) { // 'YYYY-MM-DD'
    var m = parseInt(fecha.slice(5, 7), 10);
    return Math.ceil(m / 3);
  }
  function anioDe(fecha) { return parseInt(fecha.slice(0, 4), 10); }

  function cuotaEscala(base, tramos) {
    var cuota = 0, desde = 0;
    for (var i = 0; i < tramos.length; i++) {
      var hasta = tramos[i][0], tipo = tramos[i][1];
      if (base <= desde) break;
      var tramo = Math.min(base, hasta) - desde;
      cuota += tramo * tipo / 100;
      desde = hasta;
    }
    return cuota;
  }

  function tramoDe(base, tramos) {
    var desde = 0;
    for (var i = 0; i < tramos.length; i++) {
      if (base < tramos[i][0]) {
        var sig = tramos[i + 1];
        return { indice: i, desde: desde, hasta: tramos[i][0], tipo: tramos[i][1],
          siguienteTipo: sig ? sig[1] : null, falta: tramos[i][0] - base };
      }
      desde = tramos[i][0];
    }
    var u = tramos[tramos.length - 1];
    return { indice: tramos.length - 1, desde: desde, hasta: Infinity, tipo: u[1], siguienteTipo: null, falta: Infinity };
  }

  // Importes de una factura para cada impuesto según la configuración.
  function importes(f, cfg) {
    var base = +f.base || 0, cuota = +f.cuota || 0;
    var ded = f.tipo === 'gasto' ? (f.deducible == null ? 100 : +f.deducible) / 100 : 1;
    var repep = cfg.territorio === 'canarias' && cfg.regimenIgic === 'repep';
    var o = { base: base, cuota: cuota, ret: 0, indirecto: 0, irpf: 0 };
    if (f.tipo === 'ingreso') {
      o.indirecto = repep ? 0 : cuota;            // repercutido
      o.irpf = base;                              // ingreso computable
      o.ret = base * (+f.retencion || 0) / 100;   // retención soportada
    } else {
      // gasto: si el impuesto no es deducible (REPEP), su cuota es mayor gasto en IRPF
      o.indirecto = repep ? 0 : cuota * ded;
      o.irpf = (base + (repep ? cuota : 0)) * ded;
    }
    return o;
  }

  function filtra(facturas, anio, opts) {
    opts = opts || {};
    return facturas.filter(function (f) {
      if (!f.fecha || anioDe(f.fecha) !== anio) return false;
      if (f.prevista && !opts.conPrevistas) return false;
      return true;
    });
  }

  // Suma por trimestre (1..4) de un año.
  function sumasTrimestre(facturas, anio, q, cfg, opts) {
    var s = { ingresos: 0, gastos: 0, repercutido: 0, soportado: 0, retenciones: 0, nIngresos: 0, nGastos: 0, ingresosConRet: 0 };
    filtra(facturas, anio, opts).forEach(function (f) {
      if (trimestreDe(f.fecha) !== q) return;
      var im = importes(f, cfg);
      if (f.tipo === 'ingreso') {
        s.ingresos += im.irpf; s.repercutido += im.indirecto; s.retenciones += im.ret; s.nIngresos++;
        if (+f.retencion > 0) s.ingresosConRet += im.irpf;
      } else {
        s.gastos += im.irpf; s.soportado += im.indirecto; s.nGastos++;
      }
    });
    return s;
  }

  // Modelo 130 acumulado hasta el trimestre q (estimación directa simplificada).
  function modelo130(facturas, anio, q, cfg, opts) {
    var I = 0, G = 0, RET = 0, ICR = 0, pagosPrevios = 0, detalle = [];
    var ss = +cfg.cuotaAutonomo || 0;
    var pctDJ = (cfg.pctDificil == null ? 5 : +cfg.pctDificil) / 100;
    var red = +cfg.reduccion130 || 0; // art. 110.3.c RIRPF, por trimestre
    for (var t = 1; t <= q; t++) {
      var s = sumasTrimestre(facturas, anio, t, cfg, opts);
      I += s.ingresos; G += s.gastos; RET += s.retenciones; ICR += s.ingresosConRet;
      var ssAcum = ss * 3 * t;
      var previo = I - G - ssAcum;
      var dj = cfg.directaNormal ? 0 : Math.min(Math.max(0, previo) * pctDJ, 2000);
      var R = previo - dj;
      var bruto = Math.max(0, R) * 0.20;
      var res = bruto - red * t - RET - pagosPrevios;
      var pagar = Math.max(0, res);
      detalle.push({ q: t, ingresos: I, gastos: G, ss: ssAcum, dificil: dj, rendimiento: R, bruto: bruto,
        reduccion: red * t, retenciones: RET, pagosPrevios: pagosPrevios, resultado: res, pagar: pagar });
      pagosPrevios += pagar;
    }
    var d = detalle[detalle.length - 1];
    d.pctConRetencion = I > 0 ? ICR / I : 0;
    return d;
  }

  function resumenTrimestre(facturas, anio, q, cfg, opts) {
    var s = sumasTrimestre(facturas, anio, q, cfg, opts);
    var repep = cfg.territorio === 'canarias' && cfg.regimenIgic === 'repep';
    return {
      sumas: s,
      indirecto: repep ? null : r2(s.repercutido - s.soportado),
      m130: modelo130(facturas, anio, q, cfg, opts),
      beneficio: s.ingresos - s.gastos - (+cfg.cuotaAutonomo || 0) * 3
    };
  }

  // Año: real acumulado y proyección.
  // modo 'ritmo': extrapola lo real al año completo según la fracción del año transcurrida.
  // modo 'previsto': real + previsiones introducidas (sin extrapolar).
  function anual(facturas, anio, cfg, hoy, modo) {
    var conPrev = modo === 'previsto';
    var I = 0, G = 0, RET = 0;
    filtra(facturas, anio, { conPrevistas: conPrev }).forEach(function (f) {
      var im = importes(f, cfg);
      if (f.tipo === 'ingreso') { I += im.irpf; RET += im.ret; } else { G += im.irpf; }
    });
    var fraccion = 1;
    var y = hoy.getFullYear();
    if (modo === 'ritmo' && anio === y) {
      var ini = new Date(y, 0, 1), fin = new Date(y + 1, 0, 1);
      fraccion = Math.max((hoy - ini) / (fin - ini), 1 / 24);
    } else if (anio > y) { fraccion = 1; }
    var k = modo === 'ritmo' ? 1 / fraccion : 1;
    var Ip = I * k, Gp = G * k, RETp = RET * k;
    var ss = (+cfg.cuotaAutonomo || 0) * 12;
    var previo = Ip - Gp - ss;
    var pctDJ = (cfg.pctDificil == null ? 5 : +cfg.pctDificil) / 100;
    var dj = cfg.directaNormal ? 0 : Math.min(Math.max(0, previo) * pctDJ, 2000);
    var rend = previo - dj;
    var otros = +cfg.otrosRendimientos || 0;
    var base = Math.max(0, rend + otros);
    var esc = ESCALAS[cfg.escala] || ESCALAS.general;
    var minimo = cfg.minimoPersonal == null ? 5550 : +cfg.minimoPersonal;
    var cuota = Math.max(0, cuotaEscala(base, esc.tramos) - cuotaEscala(Math.min(minimo, base), esc.tramos));
    var tramo = tramoDe(base, esc.tramos);
    // Cotización: rendimiento mensual para la Seguridad Social (aprox.: (ingresos - gastos) - 7 %)
    var rendSS = Math.max(0, (Ip - Gp) * 0.93 / 12);
    var tramoSS = null;
    for (var i = 0; i < TRAMOS_RETA.length; i++) {
      if (rendSS <= TRAMOS_RETA[i][0]) { tramoSS = { indice: i, hasta: TRAMOS_RETA[i][0], cuota: TRAMOS_RETA[i][1],
        desde: i ? TRAMOS_RETA[i - 1][0] : 0, siguienteCuota: TRAMOS_RETA[i + 1] ? TRAMOS_RETA[i + 1][1] : null }; break; }
    }
    return {
      real: { ingresos: I, gastos: G, retenciones: RET }, fraccion: fraccion,
      ingresos: Ip, gastos: Gp, ss: ss, dificil: dj, rendimiento: rend, base: base,
      cuotaIrpf: cuota, tipoMedio: base > 0 ? cuota / base : 0, tramo: tramo, escala: esc,
      retenciones: RETp, rendSSMensual: rendSS, tramoSS: tramoSS
    };
  }

  // Plazos orientativos de presentación del trimestre.
  function plazo(q, anio, territorio) {
    var meses = ['abril', 'julio', 'octubre', 'enero'];
    var y = q === 4 ? anio + 1 : anio;
    var fin = q === 4 ? (territorio === 'canarias' ? 31 : 30) : 20;
    var f = new Date(y, q === 4 ? 0 : q * 3, fin);
    while (f.getDay() === 0 || f.getDay() === 6) f.setDate(f.getDate() + 1); // sábado/domingo: pasa al lunes
    var MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    var texto = f.getDate() === fin ? 'del 1 al ' + fin + ' de ' + meses[q - 1] + ' de ' + y
      : 'hasta el ' + f.getDate() + ' de ' + MES[f.getMonth()] + ' de ' + f.getFullYear() + ' (el ' + fin + ' es fin de semana)';
    return { texto: texto, fecha: f };
  }

  // ---------- Lectura de textos de facturas (OCR / PDF) ----------
  function numES(s) {
    if (s == null) return NaN;
    s = String(s).replace(/[€\s]/g, '').replace(/EUR/i, '');
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
    else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    return parseFloat(s);
  }
  var RE_IMPORTE = /-?\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})|-?\d+(?:[.,]\d{1,2})/g;

  function importesEn(linea) {
    var sinPct = linea.replace(/\d+(?:[.,]\d+)?\s*%/g, ' ');
    var m = sinPct.match(RE_IMPORTE) || [];
    return m.map(function (x) { return numES(x.replace(/\s/g, '')); }).filter(function (n) { return !isNaN(n); });
  }

  function leerFactura(texto, territorio) {
    var t = String(texto || '');
    var lineas = t.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var out = { fecha: '', nif: '', base: null, tipoImp: null, cuota: null, total: null, retencion: 0, concepto: '', avisos: [] };

    var mf = t.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/);
    if (mf) {
      var y = mf[3].length === 2 ? '20' + mf[3] : mf[3];
      var mm = +mf[2], dd = +mf[1];
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) out.fecha = y + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
    } else {
      var mi = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
      if (mi) out.fecha = mi[0];
    }
    var mn = t.toUpperCase().match(/\b([ABCDEFGHJNPQRSUVW][-\s]?\d{7}[0-9A-J]|\d{8}[-\s]?[A-Z]|[XYZ]\d{7}[A-Z])\b/);
    if (mn) out.nif = mn[1].replace(/[-\s]/g, '');

    var nombreImp = territorio === 'canarias' ? 'IGIC' : 'IVA';
    var tiposValidos = TIPOS[territorio === 'canarias' ? 'igic' : 'iva'];
    var totales = [];
    lineas.forEach(function (l) {
      var L = l.toUpperCase();
      var nums = importesEn(l);
      var pct = l.match(/(\d+(?:[.,]\d+)?)\s*%/);
      var p = pct ? numES(pct[1]) : null;
      if (/BASE\s*IMPONIBLE|^BASE\b|SUBTOTAL|IMPORTE\s*NETO|NETO/.test(L) && nums.length && out.base == null) {
        out.base = nums[nums.length - 1];
      }
      if (/\b(IVA|IGIC|I\.V\.A|I\.G\.I\.C)\b/.test(L)) {
        if (p != null && tiposValidos.indexOf(p) >= 0 && out.tipoImp == null) out.tipoImp = p;
        if (nums.length && out.cuota == null && !/TOTAL/.test(L) && !/INCLUIDO|INCL\./.test(L)) out.cuota = nums[nums.length - 1];
      }
      if (/IRPF|RETENCI/.test(L) && p != null) out.retencion = p;
      if (/TOTAL/.test(L) && !/SUBTOTAL/.test(L) && nums.length) totales.push(nums[nums.length - 1]);
    });
    if (totales.length) out.total = Math.max.apply(null, totales);
    if (out.tipoImp == null) {
      var tp = t.match(new RegExp('(\\d+(?:[.,]\\d+)?)\\s*%', 'g')) || [];
      for (var i = 0; i < tp.length; i++) { var v = numES(tp[i].replace('%', '')); if (tiposValidos.indexOf(v) >= 0 && !(out.retencion && v === out.retencion)) { out.tipoImp = v; break; } }
    }
    // Reconciliar
    var tipo = out.tipoImp, ret = out.retencion || 0;
    if (out.base == null && out.total != null && tipo != null) out.base = r2(out.total / (1 + (tipo - ret) / 100));
    if (out.base != null && tipo != null && (out.cuota == null || Math.abs(out.cuota - out.base * tipo / 100) > 0.05 * Math.max(1, out.base * tipo / 100))) {
      if (out.cuota != null) out.avisos.push('La cuota leída no cuadra con base × tipo; se ha recalculado.');
      out.cuota = r2(out.base * tipo / 100);
    }
    if (out.base != null && out.cuota != null && out.total != null) {
      var esperado = out.base + out.cuota - out.base * ret / 100;
      if (Math.abs(esperado - out.total) > 0.02 * Math.max(1, out.total)) out.avisos.push('El total no cuadra con base + ' + nombreImp + ' − retención. Revíselo.');
    }
    if (!out.fecha) out.avisos.push('No se ha encontrado la fecha.');
    if (out.base == null) out.avisos.push('No se ha encontrado la base imponible.');
    if (tipo == null) out.avisos.push('No se ha encontrado el tipo de ' + nombreImp + '.');
    var prim = lineas.find(function (l) { return /[A-Za-zÁÉÍÓÚÑáéíóúñ]{3,}/.test(l) && !/FACTURA/i.test(l); });
    out.concepto = (prim || '').slice(0, 60);
    return out;
  }

  var Calc = { ESCALAS: ESCALAS, TIPOS: TIPOS, TRAMOS_RETA: TRAMOS_RETA, r2: r2, trimestreDe: trimestreDe, anioDe: anioDe,
    cuotaEscala: cuotaEscala, tramoDe: tramoDe, importes: importes, sumasTrimestre: sumasTrimestre, modelo130: modelo130,
    resumenTrimestre: resumenTrimestre, anual: anual, plazo: plazo, numES: numES, leerFactura: leerFactura };
  if (typeof module !== 'undefined' && module.exports) module.exports = Calc; else root.Calc = Calc;
})(this);
