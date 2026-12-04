// Subir XML de facturas (CFDI del SAT). Funciona con el XML de cualquier sistema de facturación
// (Aspel, CONTPAQi, Facturama, el portal del SAT, etc.) porque todos usan el mismo formato oficial.
// Acepta varios .xml o un .zip. Nada se guarda hasta que el administrador revisa y presiona "Aplicar".

// ---------- lectura del CFDI ----------
const decodXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
const attrsXml = (t) => Object.fromEntries([...t.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((m) => [m[1].replace(/^\w+:/, ''), decodXml(m[2] ?? m[3])]));
const etiqXml = (xml, nombre) => [...xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${nombre}\\b([^>]*?)/?>`, 'g'))].map((m) => attrsXml(m[1]));
const numX = (v) => (v == null || v === '' ? null : Number(v));
const fechaX = (v) => (v ? String(v).slice(0, 10) : null);
const soloDigitos = (s) => String(s || '').replace(/\D/g, '').replace(/^0+/, '');
const normX = (s) => String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function leerCfdi(xml) {
  const c = etiqXml(xml, 'Comprobante')[0];
  if (!c) return null;
  const emisor = etiqXml(xml, 'Emisor')[0] || {};
  const receptor = etiqXml(xml, 'Receptor')[0] || {};
  const timbre = etiqXml(xml, 'TimbreFiscalDigital')[0] || {};
  const tipo = (c.TipoDeComprobante || '').toUpperCase();
  const base = {
    tipo, serie: c.Serie || '', folio: c.Folio || '', folioCompleto: `${c.Serie || ''}${c.Folio || ''}`, fecha: fechaX(c.Fecha),
    uuid: (timbre.UUID || '').toUpperCase(), emisor: (emisor.Rfc || '').toUpperCase(), receptor: (receptor.Rfc || '').toUpperCase(),
    receptorNombre: receptor.Nombre || '', conceptos: etiqXml(xml, 'Concepto').map((x) => x.Descripcion).filter(Boolean), xml,
  };
  if (tipo === 'P') {
    const pagos = [...xml.matchAll(/<(?:[\w-]+:)?Pago\b([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?Pago>/g)].map((m) => {
      const p = attrsXml(m[1]);
      return { fechaPago: fechaX(p.FechaPago), docs: etiqXml(m[2], 'DoctoRelacionado').map((d) => ({ uuid: (d.IdDocumento || '').toUpperCase(), serie: d.Serie || '', folio: d.Folio || '', pagado: numX(d.ImpPagado), saldo: numX(d.ImpSaldoInsoluto) })) };
    });
    return { ...base, pagos };
  }
  if (tipo === 'I') {
    const subtotal = numX(c.SubTotal), total = numX(c.Total), desc = numX(c.Descuento) || 0;
    const imp = etiqXml(xml, 'Impuestos').find((i) => i.TotalImpuestosTrasladados != null);
    const iva = imp ? numX(imp.TotalImpuestosTrasladados) : total != null && subtotal != null ? +(total - subtotal + desc).toFixed(2) : null;
    return { ...base, subtotal: subtotal != null ? +(subtotal - desc).toFixed(2) : null, iva, total };
  }
  return { ...base };
}

// ---------- ZIP (descargas del SAT o de otros sistemas) ----------
async function inflar(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador no abre ZIP. Descomprime y sube los XML.');
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
}
async function xmlsDeZip(buf) {
  const b = new Uint8Array(buf), v = new DataView(buf);
  let fin = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error('El ZIP está dañado.');
  const n = v.getUint16(fin + 10, true);
  let p = v.getUint32(fin + 16, true);
  const dec = new TextDecoder();
  const salida = [];
  for (let k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const metodo = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true);
    const ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
    const nombre = dec.decode(b.subarray(p + 46, p + 46 + ln));
    p += 46 + ln + le + lc;
    if (!/\.xml$/i.test(nombre)) continue;
    const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const datos = b.subarray(ini, ini + tam);
    if (metodo === 0) salida.push({ nombre, texto: dec.decode(datos) });
    else if (metodo === 8) salida.push({ nombre, texto: dec.decode(await inflar(datos)) });
  }
  return salida;
}
async function leerArchivosXml(archivos) {
  const textos = [];
  for (const a of archivos) {
    if (/\.zip$/i.test(a.name)) textos.push(...(await xmlsDeZip(await a.arrayBuffer())));
    else textos.push({ nombre: a.name, texto: await a.text() });
  }
  return textos;
}

// ---------- análisis: a qué unidad va cada factura y cada pago ----------
const diasEntre = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

function analizarCfdis(docs) {
  const unicos = new Map();
  for (const d of docs) if (d.uuid && !unicos.has(d.uuid)) unicos.set(d.uuid, d);
  const lista = [...unicos.values()];
  // RFC del taller: el de Configuración, o el que más se repite como emisor.
  let rfc = (cfg('rfc_taller') || '').toUpperCase().trim();
  if (!rfc) { const c = {}; for (const d of lista) c[d.emisor] = (c[d.emisor] || 0) + 1; rfc = Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || ''; }
  const propios = lista.filter((d) => d.emisor === rfc);
  const facturas = propios.filter((d) => d.tipo === 'I').sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const complementos = propios.filter((d) => d.tipo === 'P').sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const unidades = vivos('unidades');
  const fac = (u) => D.facturas.get(u.id) || {};
  const porUuid = new Map(unidades.filter((u) => fac(u).uuid).map((u) => [fac(u).uuid.toUpperCase(), u]));
  const propuestas = [];
  const usadas = new Set();

  for (const f of facturas) {
    const ya = porUuid.get(f.uuid);
    if (ya) { propuestas.push({ clase: 'factura', f, estado: 'ya', unidad: ya }); continue; }
    // 1) por folio de factura capturado a mano
    const mismoFolio = unidades.filter((u) => fac(u).folio_factura && soloDigitos(fac(u).folio_factura) === soloDigitos(f.folio) && !fac(u).uuid);
    if (mismoFolio.length === 1) { propuestas.push({ clase: 'factura', f, estado: 'listo', unidad: mismoFolio[0], motivo: 'folio de factura', opciones: [] }); usadas.add(mismoFolio[0].id); continue; }
    // 2) por VIN, placa o folio de la unidad escritos en la factura
    // Sin sellos ni certificados (texto al azar que podría parecer una placa).
    const textoN = normX(f.conceptos.join(' ') + ' ' + f.xml.replace(/\b(?:No)?(?:Sello|Certificado)\w*\s*=\s*"[^"]*"/gi, ''));
    const plano = textoN.replace(/[^A-Z0-9]/g, '');
    const cands = [];
    for (const u of unidades) {
      if (u.fecha_ingreso && f.fecha) { const d = diasEntre(u.fecha_ingreso, f.fecha); if (d < -3 || d > 240) continue; }
      let puntos = 0; const motivos = [];
      const vin = normX(u.vin).replace(/[^A-Z0-9]/g, '');
      if (vin.length >= 11 && plano.includes(vin)) { puntos += 10; motivos.push('VIN'); }
      else if (vin.length >= 8 && plano.includes(vin.slice(-8))) { puntos += 5; motivos.push('final del VIN'); }
      const placa = normX(u.placa).replace(/[^A-Z0-9]/g, '');
      if (placa.length >= 5 && plano.includes(placa)) { puntos += 6; motivos.push('placa'); }
      const fm = normX(u.folio).match(/^([A-Z]+)[\s-]*0*(\d+)$/);
      if (fm && new RegExp(`(^|[^A-Z0-9])${fm[1]}[\\s-]*0*${fm[2]}([^0-9]|$)`).test(textoN)) { puntos += 4; motivos.push('folio ' + u.folio); }
      if (!puntos) continue;
      const ag = agenciaDe(u);
      if (ag?.rfc && ag.rfc.toUpperCase() === f.receptor) { puntos += 2; motivos.push('RFC de la agencia'); }
      if (!fac(u).facturada) puntos += 1;
      cands.push({ u, puntos, motivos });
    }
    cands.sort((a, b) => b.puntos - a.puntos);
    const top = cands[0];
    const claro = top && top.puntos >= 5 && (!cands[1] || top.puntos > cands[1].puntos) && !usadas.has(top.u.id);
    const otraFactura = claro && fac(top.u).folio_factura && soloDigitos(fac(top.u).folio_factura) !== soloDigitos(f.folio);
    if (claro && !otraFactura) usadas.add(top.u.id);
    propuestas.push({ clase: 'factura', f, estado: claro && !otraFactura ? 'listo' : cands.length ? 'elegir' : 'sin', unidad: claro ? top.u : null,
      motivo: top?.motivos.join(' + '), aviso: otraFactura ? `ya tiene la factura ${fac(top.u).folio_factura}` : '', opciones: cands.slice(0, 6).map((c) => c.u) });
  }

  // Pagos: ligados por el UUID de la factura (o su folio), incluyendo las facturas de este mismo lote.
  const uuidUnidad = new Map(porUuid);
  for (const p of propuestas) if (p.clase === 'factura' && p.unidad && p.estado !== 'ya') uuidUnidad.set(p.f.uuid, p.unidad);
  const pagos = new Map();
  for (const c of complementos) for (const pg of c.pagos) for (const d of pg.docs) {
    let u = uuidUnidad.get(d.uuid);
    if (!u && d.folio) { const l = unidades.filter((x) => soloDigitos(fac(x).folio_factura) === soloDigitos(d.folio)); if (l.length === 1) u = l[0]; }
    if (!u) { propuestas.push({ clase: 'pago', c, d, estado: 'sin' }); continue; }
    const r = pagos.get(u.id) || { clase: 'pago', unidad: u, estado: 'listo', partes: [] };
    r.partes.push({ c, d, fecha: pg.fechaPago });
    pagos.set(u.id, r);
  }
  for (const r of pagos.values()) {
    r.partes.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const ult = r.partes[r.partes.length - 1];
    r.liquidada = ult.d.saldo == null || ult.d.saldo < 0.01;
    r.monto = Math.round(r.partes.reduce((s, x) => s + (x.d.pagado || 0), 0) * 100) / 100;
    r.ult = ult;
    const f = fac(r.unidad);
    if (f.complemento_uuid && f.complemento_uuid.toUpperCase() === ult.c.uuid && f.pagada === r.liquidada) r.estado = 'ya';
    propuestas.push(r);
  }
  const otros = lista.length - facturas.length - complementos.length;
  return { rfc, propuestas, otros };
}

function cambiosFactura(p, u) {
  const f = p.f;
  return { facturada: true, folio_factura: f.folioCompleto || f.folio, uuid: f.uuid, fecha_factura: f.fecha, subtotal: f.subtotal, iva: f.iva, total: f.total };
}
function cambiosPago(r) {
  const c = { monto_pagado: r.monto || null, complemento_folio: r.ult.c.folioCompleto, complemento_uuid: r.ult.c.uuid, fecha_complemento: r.ult.c.fecha };
  if (r.liquidada) Object.assign(c, { pagada: true, fecha_pago: r.ult.fecha || r.ult.c.fecha });
  return c;
}

// ---------- pantalla ----------
function subirXmlFacturas() {
  if (yo?.rol !== 'admin') return aviso('Solo el administrador puede subir facturas.', 'roja');
  const m = abrirModal(`<h2>Subir XML de facturas</h2>
    <p class="tenue">Sirve el XML (CFDI) de <b>cualquier sistema de facturación</b>: Aspel, CONTPAQi, Facturama, el portal del SAT, etc.
      Puedes elegir varios XML a la vez o un ZIP. Se ligan solos a la unidad por folio de factura, VIN, placa o folio; los complementos de pago marcan la factura como pagada.</p>
    <label class="separa">Archivos XML o ZIP<input type="file" id="x-archivos" accept=".xml,.zip,text/xml,application/xml,application/zip" multiple></label>
    <div id="x-res" class="separa"></div>`);
  $('#x-archivos', m).addEventListener('change', async (e) => {
    const res = $('#x-res', m);
    res.innerHTML = '<p class="tenue">Leyendo…</p>';
    try {
      const textos = await leerArchivosXml([...e.target.files]);
      const docs = textos.map((t) => leerCfdi(t.texto)).filter(Boolean);
      if (!docs.length) { res.innerHTML = '<p class="alerta roja">No encontré facturas (CFDI) en esos archivos.</p>'; return; }
      mostrarRevisionXml(m, analizarCfdis(docs), textos.length);
    } catch (err) { res.innerHTML = `<p class="alerta roja">${esc(err.message)}</p>`; }
  });
}

function mostrarRevisionXml(m, { rfc, propuestas, otros }, nArchivos) {
  const res = $('#x-res', m);
  const desc = (u) => `${esc(agenciaDe(u)?.nombre || '')} <span class="mono">${esc(u.folio || '')}</span> ${vehiculo(u)} <span class="mono">${esc(u.placa || '')}</span>`;
  const nuevas = propuestas.filter((p) => p.estado !== 'ya');
  const ya = propuestas.length - nuevas.length;
  const fila = (p, i) => {
    if (p.clase === 'factura') {
      const f = p.f;
      const cab = `<b>Factura ${esc(f.folioCompleto || f.folio)}</b> · ${fFecha(f.fecha)} · ${fDinero(f.subtotal)} + IVA <span class="tenue chica">${esc(f.receptorNombre)}</span>
        <div class="tenue chica">${esc(f.conceptos.join(' / ').slice(0, 140))}</div>`;
      if (p.estado === 'sin') return `<li>${cab}<div class="chica">No encontré a qué unidad va. Captúrala a mano en la unidad.</div></li>`;
      const opciones = [...new Map([p.unidad, ...(p.opciones || [])].filter(Boolean).map((u) => [u.id, u])).values()];
      return `<li><label class="check"><input type="checkbox" data-x="${i}" ${p.estado === 'listo' ? 'checked' : ''}> <span>${cab}</span></label>
        <div class="fila chica xml-unidad">→ <select data-xu="${i}">${p.estado === 'listo' ? '' : '<option value="">Elige la unidad…</option>'}${opciones.map((u) => `<option value="${u.id}" ${p.unidad?.id === u.id && p.estado === 'listo' ? 'selected' : ''}>${esc([agenciaDe(u)?.nombre, u.folio, u.marca, u.modelo, u.placa].filter(Boolean).join(' · '))}</option>`).join('')}</select>
        ${p.motivo ? `<span class="tenue">(${esc(p.motivo)})</span>` : ''}${p.aviso ? ` <span class="pastilla no">${esc(p.aviso)}</span>` : ''}</div></li>`;
    }
    if (p.estado === 'sin') return `<li><b>Pago ${esc(p.c.folioCompleto)}</b> · ${fFecha(p.c.fecha)} · factura ${esc(p.d.serie + p.d.folio)} <div class="chica">No encontré esa factura en ninguna unidad (súbela primero o captúrala).</div></li>`;
    return `<li><label class="check"><input type="checkbox" data-x="${i}" checked> <span><b>Pago ${esc(p.ult.c.folioCompleto)}</b> · ${fFecha(p.ult.fecha)} · ${fDinero(p.monto)}
      ${p.liquidada ? '<span class="pastilla si">liquidada</span>' : '<span class="pastilla no">pago parcial</span>'}<div class="chica">→ ${desc(p.unidad)}</div></span></label></li>`;
  };
  res.innerHTML = `<p>${nArchivos} archivo${nArchivos === 1 ? '' : 's'} · RFC del taller <span class="mono">${esc(rfc || '¿?')}</span>${ya ? ` · ${ya} ya estaba${ya === 1 ? '' : 'n'} registrado${ya === 1 ? '' : 's'}` : ''}${otros ? ` · ${otros} de otro tipo (se ignoran)` : ''}</p>
    ${nuevas.length ? `<ul class="lista-xml">${propuestas.map((p, i) => (p.estado === 'ya' ? '' : fila(p, i))).join('')}</ul>
      <div class="fila fin separa"><button class="boton" data-cerrar-x>Cancelar</button><button class="boton primario" id="x-aplicar">Aplicar marcadas</button></div>`
      : '<p class="alerta">No hay nada nuevo: todo ya estaba registrado.</p>'}`;
  $('[data-cerrar-x]', res)?.addEventListener('click', cerrarModal);
  res.addEventListener('change', (e) => { if (e.target.matches('[data-xu]')) { const c = $(`[data-x="${e.target.dataset.xu}"]`, res); if (c) c.checked = !!e.target.value; } });
  $('#x-aplicar', res)?.addEventListener('click', async (ev) => {
    const b = ev.target;
    b.disabled = true;
    let n = 0;
    const tocadas = new Map(); // una sola escritura por unidad (factura + pago juntos)
    try {
      for (const c of $$('[data-x]', res).filter((x) => x.checked)) {
        const p = propuestas[+c.dataset.x];
        let u = p.unidad;
        if (p.clase === 'factura') { const id = $(`[data-xu="${c.dataset.x}"]`, res)?.value; u = id ? D.unidades.get(id) : null; if (!u) continue; }
        const cambios = p.clase === 'factura' ? cambiosFactura(p, u) : cambiosPago(p);
        tocadas.set(u.id, { ...(tocadas.get(u.id) || {}), ...cambios });
        n++;
      }
      for (const [id, c] of tocadas) await guardar('facturas', { unidad_id: id, ...c }, D.facturas.has(id) ? 'cambio' : 'nuevo');
      if (!cfg('rfc_taller') && rfc) await guardarConfig('rfc_taller', rfc);
      cerrarModal();
      aviso(n ? `Listo: ${n} cambio${n === 1 ? '' : 's'} en ${tocadas.size} unidad${tocadas.size === 1 ? '' : 'es'}.` : 'No se marcó nada.', 'ok');
      if (typeof repintar === 'function') repintar();
    } catch (err) { aviso(err.message, 'roja'); b.disabled = false; }
  });
}
