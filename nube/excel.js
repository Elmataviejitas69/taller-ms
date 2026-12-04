// Exportar a Excel (.xlsx) desde el teléfono, sin internet ni librerías: zip propio + compresión del navegador.
// Una celda puede ser: null/'' (vacía), número, texto, o { v, s } donde s es uno de ESTILOS_X.
const ESTILOS_X = { normal: 0, encabezado: 1, dinero: 2, fecha: 3, entero: 4, titulo: 5, negrita: 6, dineroNegrita: 7 };

const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const letraCol = (i) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const serialFecha = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 + 25569 : null; };

function celdaX(ref, c) {
  if (c == null || c === '') return '';
  let v = c, s = 0;
  if (typeof c === 'object') {
    v = c.v; s = ESTILOS_X[c.s] ?? 0;
    if (v == null || v === '') return s ? `<c r="${ref}" s="${s}"/>` : '';
    if (c.s === 'fecha') { const n = serialFecha(v); if (n == null) return `<c r="${ref}" t="inlineStr"><is><t>${xmlEsc(v)}</t></is></c>`; v = n; }
    if ((c.s === 'dinero' || c.s === 'dineroNegrita' || c.s === 'entero') && typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) v = Number(v);
  }
  if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${s ? ` s="${s}"` : ''}><v>${v}</v></c>`;
  return `<c r="${ref}"${s ? ` s="${s}"` : ''} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
}

function hojaX(h) {
  const cols = (h.anchos || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const filas = h.filas.map((f, r) => `<row r="${r + 1}">${(f || []).map((c, i) => celdaX(letraCol(i) + (r + 1), c)).join('')}</row>`).join('');
  const vista = h.congelar
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${h.congelar}" topLeftCell="A${h.congelar + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${vista}${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${filas}</sheetData>${h.filtro ? `<autoFilter ref="${h.filtro}"/>` : ''}</worksheet>`;
}

const ESTILOS_XLSX = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

async function crearXlsx(hojas) {
  const nombres = hojas.map((h) => h.nombre.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  const rango = (r) => r.replace(/([A-Z]+)(\d+)/g, (_, a, b) => `$${a}$${b}`);
  const filtros = hojas.map((h, i) => (h.filtro ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xmlEsc(nombres[i])}'!${rango(h.filtro)}</definedName>` : '')).join('');
  const archivos = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nombres.map((n, i) => `<sheet name="${xmlEsc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${filtros ? `<definedNames>${filtros}</definedNames>` : ''}</workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': ESTILOS_XLSX,
  };
  hojas.forEach((h, i) => (archivos[`xl/worksheets/sheet${i + 1}.xml`] = hojaX(h)));
  return zipArchivos(archivos);
}

// ---------- zip ----------
let TABLA_CRC = null;
function crc32(datos) {
  if (!TABLA_CRC) {
    TABLA_CRC = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; TABLA_CRC[n] = c >>> 0; }
  }
  let c = 0xffffffff;
  for (let i = 0; i < datos.length; i++) c = TABLA_CRC[(c ^ datos[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function comprimir(datos) {
  if (typeof CompressionStream === 'undefined') return null;
  try { return new Uint8Array(await new Response(new Blob([datos]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch { return null; }
}
async function zipArchivos(archivos) {
  const partes = [], central = [];
  let offset = 0;
  const d = new Date();
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const fecha = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const enc = new TextEncoder();
  for (const [nombre, contenido] of Object.entries(archivos)) {
    const datos = enc.encode(contenido);
    const comp = await comprimir(datos);
    const metodo = comp ? 8 : 0; // si el navegador no comprime, se guarda tal cual (Excel lo abre igual)
    const cuerpo = comp || datos;
    const crc = crc32(datos);
    const n = enc.encode(nombre);
    const cab = new DataView(new ArrayBuffer(30));
    cab.setUint32(0, 0x04034b50, true); cab.setUint16(4, 20, true); cab.setUint16(6, 0x0800, true); cab.setUint16(8, metodo, true);
    cab.setUint16(10, hora, true); cab.setUint16(12, fecha, true); cab.setUint32(14, crc, true);
    cab.setUint32(18, cuerpo.length, true); cab.setUint32(22, datos.length, true); cab.setUint16(26, n.length, true);
    partes.push(cab, n, cuerpo);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, metodo, true);
    c.setUint16(12, hora, true); c.setUint16(14, fecha, true); c.setUint32(16, crc, true);
    c.setUint32(20, cuerpo.length, true); c.setUint32(24, datos.length, true); c.setUint16(28, n.length, true); c.setUint32(42, offset, true);
    central.push(c, n);
    offset += 30 + n.length + cuerpo.length;
  }
  const tamCentral = central.reduce((s, x) => s + x.byteLength, 0);
  const fin = new DataView(new ArrayBuffer(22));
  const total = Object.keys(archivos).length;
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, total, true); fin.setUint16(10, total, true);
  fin.setUint32(12, tamCentral, true); fin.setUint32(16, offset, true);
  return new Blob([...partes, ...central, fin], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ---------- reporte del taller ----------
const enc = (titulos) => titulos.map((t) => ({ v: t, s: 'encabezado' }));
const din = (v) => ({ v: v === '' || v == null ? null : Number(v), s: 'dinero' });
const fec = (v) => ({ v: v || null, s: 'fecha' });
const filtroDe = (n, filas) => `A1:${letraCol(n - 1)}${Math.max(1, filas)}`;

function hojasDelTaller() {
  const ag = (u) => agenciaDe(u)?.nombre || '';
  const unidades = vivos('unidades').sort((a, b) => String(b.fecha_ingreso || '').localeCompare(String(a.fecha_ingreso || '')));
  const tU = ['Folio', 'Agencia', 'No. orden', 'Tipo', 'Placa', 'VIN', 'Marca', 'Modelo', 'Año', 'Color', 'Cliente', 'Ingreso', 'Estatus', 'Entrega', 'Archivada',
    'Factura', 'Fecha factura', 'Subtotal', 'IVA', 'Total', 'Subida al portal', 'Pago tentativo', 'Pagada', 'Fecha de pago', 'Monto pagado', 'Complemento'];
  const filasU = unidades.map((u) => {
    const f = D.facturas.get(u.id) || {};
    return [u.folio, ag(u), u.num_orden, u.tipo, u.placa, u.vin, u.marca, u.modelo, u.anio ? { v: Number(u.anio), s: 'entero' } : '', u.color, u.cliente,
      fec(u.fecha_ingreso), estatusDe(u)?.nombre || '', fec(u.fecha_entrega), u.archivada ? 'Sí' : '',
      f.folio_factura, fec(f.fecha_factura), din(f.subtotal), din(f.iva), din(f.total), fec(f.fecha_portal),
      fec(f.facturada && !f.pagada ? tentativaPago(u, f) : null), f.pagada ? 'Sí' : (f.facturada ? 'No' : ''), fec(f.fecha_pago), din(f.monto_pagado), f.complemento_folio];
  });
  const porCobrar = vivos('facturas').filter((f) => f.facturada && !f.pagada).map((f) => ({ f, u: D.unidades.get(f.unidad_id) })).filter((x) => x.u && !x.u.borrado)
    .map((x) => ({ ...x, t: tentativaPago(x.u, x.f) })).sort((a, b) => String(a.t || '9').localeCompare(String(b.t || '9')));
  const tC = ['Agencia', 'Folio', 'Vehículo', 'Placa', 'Factura', 'Fecha factura', 'Total', 'Subida al portal', 'Pago tentativo', 'Vencida'];
  const filasC = porCobrar.map(({ u, f, t }) => [ag(u), u.folio, [u.marca, u.modelo, u.anio, u.color].filter(Boolean).join(' '), u.placa, f.folio_factura, fec(f.fecha_factura),
    din(f.total), fec(f.fecha_portal), fec(t), t && t < hoyISO() ? 'Sí' : '']);
  const totalC = porCobrar.reduce((s, x) => s + (Number(x.f.total) || 0), 0);
  const tickets = vivos('tickets').sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
  const tT = ['Fecha', 'Proveedor', 'Folio', 'Categoría', 'Descripción', 'Unidad', 'Forma de pago', 'Con factura', 'Total', 'Notas'];
  const filasT = tickets.map((t) => { const u = D.unidades.get(t.unidad_id); return [fec(t.fecha), t.proveedor, t.folio, t.categoria, t.descripcion,
    u ? [u.folio, u.placa].filter(Boolean).join(' · ') : '', t.forma_pago, t.con_factura ? 'Sí' : '', din(t.total), t.notas]; });
  return [
    { nombre: 'Unidades', anchos: [10, 16, 12, 11, 11, 20, 11, 14, 7, 11, 22, 12, 18, 12, 9, 12, 12, 13, 12, 13, 12, 12, 8, 12, 13, 12],
      filas: [enc(tU), ...filasU], congelar: 1, filtro: filtroDe(tU.length, filasU.length + 1) },
    { nombre: 'Por cobrar', anchos: [16, 10, 28, 11, 12, 12, 14, 13, 13, 8],
      filas: [enc(tC), ...filasC, [], ['', '', '', '', '', { v: 'Total', s: 'negrita' }, { v: totalC, s: 'dineroNegrita' }]], congelar: 1, filtro: filtroDe(tC.length, filasC.length + 1) },
    { nombre: 'Compras', anchos: [12, 22, 10, 16, 36, 16, 14, 10, 13, 30], filas: [enc(tT), ...filasT], congelar: 1, filtro: filtroDe(tT.length, filasT.length + 1) },
  ];
}

// Descarga (o comparte en el celular) el Excel con Unidades, Por cobrar y Compras.
async function exportarExcel(boton) {
  const antes = boton?.textContent;
  if (boton) { boton.disabled = true; boton.textContent = 'Preparando…'; }
  try {
    const blob = await crearXlsx(hojasDelTaller());
    const nombre = `Taller ${hoyISO()}.xlsx`;
    const archivo = new File([blob], nombre, { type: blob.type });
    // En el celular el menú de compartir deja guardarlo en Archivos/Drive o mandarlo por WhatsApp.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo], title: nombre }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nombre;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } catch (e) { aviso('No se pudo crear el Excel: ' + e.message, 'roja'); }
  finally { if (boton) { boton.disabled = false; boton.textContent = antes; } }
}
