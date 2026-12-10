// Particulares: registro (entra al taller) o cotización, con el formato del taller en PDF.
// El PDF se dibuja en el mismo celular (canvas → JPEG → PDF de una página): no necesita internet ni la laptop.
// El folio lo asigna el servidor al sincronizar (dos celulares sin señal nunca repiten número).
'use strict';

const NIVELES_GAS = ['Vacío', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8', 'Lleno'];
const MARCAS_AUTO = ['Kia', 'BMW', 'MINI', 'Hyundai', 'Honda', 'Toyota', 'Nissan', 'Mazda', 'Chevrolet', 'Volkswagen', 'Ford', 'Seat', 'Audi', 'Mercedes-Benz', 'Subaru', 'Suzuki', 'MG', 'Jeep', 'Dodge', 'Ram'];
const folio4 = (n) => (n == null ? '' : String(n).padStart(4, '0'));
const red2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const dinero = (n) => Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const agenciaParticular = () => vivos('agencias').find((a) => /particular/i.test(a.nombre));

// ---------- número a letras (pagaré) ----------
const LET_U = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE', 'VEINTE', 'VEINTIUN', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
const LET_D = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const LET_C = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];
function cientosLetras(n) {
  if (n === 100) return 'CIEN';
  const r = n % 100;
  let s = LET_C[Math.floor(n / 100)];
  if (r) s += (s ? ' ' : '') + (r < 30 ? LET_U[r] : LET_D[Math.floor(r / 10)] + (r % 10 ? ' Y ' + LET_U[r % 10] : ''));
  return s;
}
function numeroALetras(monto) {
  const m = red2(monto);
  const entero = Math.floor(m);
  const cent = Math.round((m - entero) * 100);
  let s = 'CERO';
  if (entero) {
    const mill = Math.floor(entero / 1e6), miles = Math.floor((entero % 1e6) / 1000), resto = entero % 1000;
    s = [mill && (mill === 1 ? 'UN MILLÓN' : cientosLetras(mill) + ' MILLONES'), miles && (miles === 1 ? 'MIL' : cientosLetras(miles) + ' MIL'), resto && cientosLetras(resto)].filter(Boolean).join(' ');
  }
  return `${s}${entero % 1e6 === 0 && entero >= 1e6 ? ' DE' : ''} ${entero === 1 ? 'PESO' : 'PESOS'} ${String(cent).padStart(2, '0')}/100 M.N.`;
}

// "3,500" o "$ 3500" → 3500 (así lo escriben en el celular).
const aNumero = (v) => (v == null || String(v).trim() === '' ? null : Number(String(v).replace(/[$,\s]/g, '')));
function totalesOrden(conceptos, conIva) {
  const subtotal = red2(conceptos.reduce((s, c) => s + (aNumero(c.importe) || 0), 0));
  const iva = conIva ? red2(subtotal * (Number(cfg('iva')) || 0.16)) : 0;
  return { subtotal, iva, total: red2(subtotal + iva) };
}

// ================= LISTA =================
function vistaParticulares() {
  const p = new URLSearchParams(location.hash.split('?')[1] || '');
  const filtro = p.get('tipo') || '';
  const lista = vivos('ordenes').filter((o) => !filtro || o.tipo === filtro)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || (b.folio || 1e9) - (a.folio || 1e9));
  app.innerHTML = `<div class="entre"><h1>Particulares</h1>
      ${puede('editar') ? '<div class="fila"><a class="boton primario" href="#/particular/nueva">+ Registro</a><a class="boton" href="#/particular/nueva?tipo=cotizacion">+ Cotización</a></div>' : ''}</div>
    <div class="fila separa">
      <a class="chip ${!filtro ? 'activo' : ''}" href="#/particulares">Todas</a>
      <a class="chip ${filtro === 'registro' ? 'activo' : ''}" href="#/particulares?tipo=registro">Registros</a>
      <a class="chip ${filtro === 'cotizacion' ? 'activo' : ''}" href="#/particulares?tipo=cotizacion">Cotizaciones</a>
    </div>
    <div class="tabla-caja separa"><table><thead><tr><th>Folio</th><th>Tipo</th><th>Fecha</th><th>Cliente</th><th>Vehículo</th><th class="derecha">Total</th></tr></thead><tbody id="t-ordenes">
    ${lista.map((o) => `<tr class="clic" data-id="${o.id}"><td class="mono" style="color:#dc2626">${o.folio ? folio4(o.folio) : '<span class="pastilla pend">por asignar</span>'}</td>
      <td>${o.tipo === 'cotizacion' ? 'Cotización' : 'Registro'}</td><td>${fFecha(o.fecha)}</td><td>${esc(o.cliente || '')}</td>
      <td>${[o.marca, o.tipo_vehiculo, o.modelo, o.color].filter(Boolean).map(esc).join(' ')} <span class="mono">${esc(o.placas || '')}</span></td>
      <td class="derecha">${fDinero(o.total)}</td></tr>`).join('') || '<tr><td colspan="6" class="tenue">Sin órdenes todavía.</td></tr>'}
    </tbody></table></div>`;
  $('#t-ordenes').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) location.hash = `#/particular/${tr.dataset.id}`; });
  return vistaParticulares;
}

// ================= FORMULARIO =================
function medidorSvg(n) {
  const cx = 110, cy = 92, r = 74;
  const ang = (k) => Math.PI - (Math.PI * 0.72 * k) / 8 - Math.PI * 0.14;
  const pt = (k, rr) => [cx + rr * Math.cos(ang(k)), cy - rr * Math.sin(ang(k))];
  const [x0, y0] = pt(0, r), [x1, y1] = pt(8, r);
  const rayas = [0, 2, 4, 6, 8].map((k) => { const [a, b] = pt(k, r - 10), [c, d] = pt(k, r + 2); return `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="currentColor" stroke-width="2"/>`; }).join('');
  const [ax, ay] = n == null ? [cx, cy] : pt(n, r - 14);
  return `<svg viewBox="0 0 220 110" class="medidor-o" aria-hidden="true"><path d="M${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}" fill="none" stroke="currentColor" stroke-width="3"/>${rayas}
    ${n == null ? '' : `<line class="aguja-o" x1="${cx}" y1="${cy}" x2="${ax}" y2="${ay}" stroke="#dc2626" stroke-width="3" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="5" fill="#dc2626"/>`}</svg>`;
}

const tituloOrden = (tipo, nueva) => (tipo === 'cotizacion' ? (nueva ? 'Nueva cotización' : 'Cotización') : (nueva ? 'Nuevo registro' : 'Registro')) + ' particular';
function vistaOrden(id) {
  const p = new URLSearchParams(location.hash.split('?')[1] || '');
  const o = id ? D.ordenes.get(id) : null;
  if (id && (!o || o.borrado)) { app.innerHTML = '<div class="panel vacio">La orden no existe en este teléfono. <a href="#/particulares">Regresar</a></div>'; return; }
  const nueva = !o;
  const editable = puede('editar');
  if (nueva && !editable) { location.hash = '#/particulares'; return; }
  const d = o ? { ...o, marcas: [...(o.marcas || [])], conceptos: (o.conceptos || []).map((c) => ({ ...c })) }
    : { tipo: p.get('tipo') === 'cotizacion' ? 'cotizacion' : 'registro', fecha: hoyISO(), placas: p.get('placa') || '', marcas: [], conceptos: [{ cantidad: '1', descripcion: '', importe: '' }], gasolina: null, con_iva: false };
  if (!d.conceptos.length) d.conceptos.push({ cantidad: '1', descripcion: '', importe: '' });
  const estInicial = estatusOrdenados().find((e) => e.tipo === 'inicio' && e.activo !== false) || estatusOrdenados()[0];
  const dis = editable ? '' : 'disabled';
  app.innerHTML = `
    <a href="#/particulares" class="tenue">← Particulares</a>
    <div class="entre separa"><h1 id="o-titulo">${tituloOrden(d.tipo, nueva)}
        <span class="mono" style="color:#dc2626">${o?.folio ? folio4(o.folio) : ''}</span>${o && !o.folio ? ' <span class="pastilla pend">folio por asignar</span>' : ''}</h1>
      ${nueva ? '' : `<div class="fila">${o.unidad_id ? `<a class="boton" href="#/unidad/${o.unidad_id}">Ver unidad</a>` : ''}
        ${o.tipo === 'cotizacion' && editable ? '<button class="boton" id="o-convertir">Aceptada: pasar a registro</button>' : ''}
        <button class="boton verde" id="o-pdf">Enviar PDF</button></div>`}</div>
    <form id="form-orden" autocomplete="off" novalidate>
      <section class="panel"><h2>1. ¿Qué vas a hacer?</h2>
        <div class="fila">
          <label class="chip ${d.tipo === 'registro' ? 'activo' : ''}"><input type="radio" name="tipo" value="registro" ${d.tipo === 'registro' ? 'checked' : ''} ${nueva ? '' : 'disabled'}> Registro (entra al taller)</label>
          <label class="chip ${d.tipo === 'cotizacion' ? 'activo' : ''}"><input type="radio" name="tipo" value="cotizacion" ${d.tipo === 'cotizacion' ? 'checked' : ''} ${nueva ? '' : 'disabled'}> Cotización</label>
          <label style="margin-left:auto">Fecha<input type="date" name="fecha" value="${esc(d.fecha || hoyISO())}" ${dis}></label>
        </div></section>
      <section class="panel"><h2>2. Cliente</h2><div class="rejilla">
        <label style="grid-column: span 2">Nombre del cliente<input name="cliente" value="${esc(d.cliente || '')}" required ${dis}></label>
        <label>Teléfono / WhatsApp<input name="telefono" type="tel" value="${esc(d.telefono || '')}" ${dis}></label></div></section>
      <section class="panel"><h2>3. Vehículo</h2><div class="rejilla">
        <label>Marca<input name="marca" list="marcas-o" value="${esc(d.marca || '')}" placeholder="Nissan" ${dis}></label>
        <label>Tipo<input name="tipo_vehiculo" value="${esc(d.tipo_vehiculo || '')}" placeholder="Versa, Sentra…" ${dis}></label>
        <label>Modelo (año)<input name="modelo" inputmode="numeric" value="${esc(d.modelo || '')}" placeholder="2020" ${dis}></label>
        <label>Color<input name="color" value="${esc(d.color || '')}" ${dis}></label>
        <label>Placas<input name="placas" class="mayus mono" value="${esc(d.placas || '')}" ${dis}></label>
        <label>Kilometraje<input name="kilometraje" inputmode="numeric" value="${esc(d.kilometraje || '')}" ${dis}></label></div>
        <datalist id="marcas-o">${MARCAS_AUTO.map((m) => `<option value="${m}">`).join('')}</datalist></section>
      <section class="panel"><h2>4. Daños y gasolina</h2>
        <div class="orden-medio">
          <div><p class="tenue chica">${editable ? 'Toca el dibujo donde tiene golpes o rayones. Toca una marca para quitarla.' : 'Daños marcados al recibir.'}</p>
            <div class="diagrama-o" id="o-diag"><img src="../formato/diagrama.png" alt="Diagrama del vehículo" draggable="false"></div>
            ${editable ? '<button type="button" class="boton chico separa" id="o-limpiar">Borrar marcas</button>' : ''}</div>
          <div class="gas-o"><div id="o-medidor">${medidorSvg(d.gasolina)}</div>
            <label>Gasolina: <b id="o-gas-t">${d.gasolina == null ? 'sin registrar' : NIVELES_GAS[d.gasolina]}</b>
              <input type="range" min="0" max="8" step="1" id="o-gas" value="${d.gasolina ?? 4}" ${dis}></label>
            <div class="entre tenue chica"><span>Vacío</span><span>1/2</span><span>Lleno</span></div></div>
        </div></section>
      <section class="panel"><h2>5. Conceptos</h2>
        <div class="tabla-caja"><table class="conceptos-o"><thead><tr><th style="width:4.5rem">Cant.</th><th>Descripción</th><th style="width:8.5rem">Importe</th><th style="width:2.5rem"></th></tr></thead><tbody id="o-conc"></tbody></table></div>
        <div class="entre separa">${editable ? '<button type="button" class="boton" id="o-mas">+ Agregar concepto</button>' : '<span></span>'}
          <label class="check"><input type="checkbox" name="con_iva" ${d.con_iva ? 'checked' : ''} ${dis}> Agregar IVA (${Math.round((Number(cfg('iva')) || 0.16) * 100)}%)</label></div>
        <div class="totales-o" id="o-tot"></div>
        <label class="separa">Notas (salen en el PDF)<textarea name="notas" ${dis} placeholder="Ej. Incluye refacciones originales">${esc(d.notas || '')}</textarea></label></section>
      ${nueva ? `<section class="panel" id="o-sec-reg" ${d.tipo === 'registro' ? '' : 'hidden'}><h2>6. Ingreso al taller</h2>
        <div class="rejilla"><label>Estatus de ingreso<select name="estatus_id">${opcionesEstatus(estInicial?.id)}</select></label>
          <label class="ancho">¿Con qué daños ingresa? (historial)<textarea name="comentario" placeholder="Ej. Golpe en costado derecho"></textarea></label>
          <div class="ancho"><b class="chica">Fotos de ingreso</b><div id="o-fotos"></div></div></div></section>` : ''}
      ${editable ? `<div class="fila fin barra-guardar"><a class="boton" href="#/particulares">Cancelar</a>
        <button class="boton" type="submit" data-solo="1">Guardar</button>
        <button class="boton primario grande" type="submit">Guardar y enviar PDF</button></div>` : ''}
    </form>`;

  const form = $('#form-orden');
  const selFotos = $('#o-fotos') ? selectorFotos($('#o-fotos')) : null;
  // tipo
  $$('input[name="tipo"]', form).forEach((r) => r.addEventListener('change', () => {
    $$('input[name="tipo"]', form).forEach((x) => x.closest('.chip').classList.toggle('activo', x.checked));
    const sec = $('#o-sec-reg'); if (sec) sec.hidden = form.tipo.value !== 'registro';
    $('#o-titulo').firstChild.textContent = tituloOrden(form.tipo.value, true) + ' ';
  }));
  // diagrama
  const diag = $('#o-diag');
  const pintarMarcas = () => {
    $$('.marca-o', diag).forEach((m) => m.remove());
    d.marcas.forEach((m, i) => diag.insertAdjacentHTML('beforeend', `<button type="button" class="marca-o" data-m="${i}" style="left:${m.x * 100}%;top:${m.y * 100}%" aria-label="Quitar marca" ${dis}>✕</button>`));
  };
  pintarMarcas();
  if (editable) {
    diag.addEventListener('click', (e) => {
      const m = e.target.closest('.marca-o');
      if (m) { d.marcas.splice(+m.dataset.m, 1); return pintarMarcas(); }
      if (d.marcas.length >= 60) return aviso('Máximo 60 marcas.', 'roja');
      const r = diag.getBoundingClientRect();
      d.marcas.push({ x: +((e.clientX - r.left) / r.width).toFixed(4), y: +((e.clientY - r.top) / r.height).toFixed(4) });
      pintarMarcas();
      diag.lastElementChild.classList.add('nueva');
    });
    $('#o-limpiar').onclick = () => { d.marcas = []; pintarMarcas(); };
  }
  // gasolina
  const gas = $('#o-gas');
  gas.addEventListener('input', () => {
    d.gasolina = Number(gas.value);
    $('#o-gas-t').textContent = NIVELES_GAS[d.gasolina];
    $('#o-medidor').innerHTML = medidorSvg(d.gasolina);
  });
  // conceptos
  const tbody = $('#o-conc');
  const pintarTotales = () => {
    const t = totalesOrden(d.conceptos, form.con_iva.checked);
    $('#o-tot').innerHTML = `<div>Subtotal: <b>$ ${dinero(t.subtotal)}</b></div>${form.con_iva.checked ? `<div>IVA: <b>$ ${dinero(t.iva)}</b></div>` : ''}<div class="total-o">Total: <b>$ ${dinero(t.total)}</b></div>`;
  };
  const pintarConceptos = () => {
    tbody.innerHTML = d.conceptos.map((c, i) => `<tr>
      <td><input data-c="${i}" data-k="cantidad" inputmode="decimal" value="${esc(c.cantidad ?? '')}" ${dis} aria-label="Cantidad"></td>
      <td><input data-c="${i}" data-k="descripcion" value="${esc(c.descripcion ?? '')}" ${dis} aria-label="Descripción"></td>
      <td><input data-c="${i}" data-k="importe" class="num" inputmode="decimal" value="${esc(c.importe ?? '')}" ${dis} aria-label="Importe"></td>
      <td>${editable && d.conceptos.length > 1 ? `<button type="button" class="cerrar-x quitar-c" data-quitar="${i}" aria-label="Quitar concepto">✕</button>` : ''}</td></tr>`).join('');
    pintarTotales();
  };
  pintarConceptos();
  tbody.addEventListener('input', (e) => {
    const el = e.target.closest('[data-c]');
    if (!el) return;
    d.conceptos[+el.dataset.c][el.dataset.k] = el.value;
    if (el.dataset.k === 'importe') pintarTotales();
  });
  tbody.addEventListener('click', (e) => { const b = e.target.closest('[data-quitar]'); if (b) { d.conceptos.splice(+b.dataset.quitar, 1); pintarConceptos(); } });
  $('#o-mas')?.addEventListener('click', () => { d.conceptos.push({ cantidad: '1', descripcion: '', importe: '' }); pintarConceptos(); tbody.querySelector('tr:last-child [data-k="descripcion"]').focus(); });
  form.con_iva.addEventListener('change', pintarTotales);

  // guardar
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const solo = ev.submitter?.dataset.solo;
    const f = datosForm(form);
    if (!f.cliente) { form.cliente.focus(); return aviso('Escribe el nombre del cliente.', 'roja'); }
    const conceptos = d.conceptos.map((c) => ({ cantidad: String(c.cantidad ?? '').trim(), descripcion: String(c.descripcion ?? '').trim(), importe: aNumero(c.importe) }))
      .filter((c) => c.descripcion || c.importe != null);
    if (conceptos.some((c) => c.importe != null && !Number.isFinite(c.importe))) return aviso('Revisa los importes: solo números.', 'roja');
    conceptos.forEach((c) => { if (c.importe != null) c.importe = red2(c.importe); });
    const t = totalesOrden(conceptos, form.con_iva.checked);
    if (form.dataset.guardando) return; // doble toque: no guardar dos veces
    form.dataset.guardando = '1';
    $$('button[type="submit"]', form).forEach((b) => (b.disabled = true));
    const fila = {
      tipo: nueva ? form.tipo.value : o.tipo, fecha: f.fecha || hoyISO(), cliente: f.cliente, telefono: f.telefono || null,
      marca: f.marca || null, tipo_vehiculo: f.tipo_vehiculo || null, modelo: f.modelo || null, color: f.color || null,
      placas: normalizarPlaca(f.placas) || null, kilometraje: f.kilometraje || null, gasolina: d.gasolina, marcas: d.marcas, conceptos,
      con_iva: form.con_iva.checked, ...t, notas: f.notas || null,
    };
    try {
      let oid = o?.id;
      if (nueva) {
        oid = crypto.randomUUID();
        let unidadId = null;
        if (fila.tipo === 'registro') unidadId = await crearUnidadParticular(fila, f.estatus_id, f.comentario, selFotos?.archivos());
        await guardar('ordenes', { id: oid, ...fila, unidad_id: unidadId, borrado: false }, 'nuevo');
      } else {
        const c = cambiosOrden(o, fila);
        if (Object.keys(c).length) await guardar('ordenes', { id: oid, ...c });
      }
      aviso('Guardado.', 'ok');
      history.replaceState(null, '', `#/particular/${oid}`);
      vistaOrden(oid);
      if (!solo) enviarPdfOrden(D.ordenes.get(oid));
    } catch (e) { aviso(e.message, 'roja'); delete form.dataset.guardando; $$('button[type="submit"]', form).forEach((b) => (b.disabled = false)); }
  });

  $('#o-pdf')?.addEventListener('click', () => enviarPdfOrden(D.ordenes.get(id)));
  $('#o-convertir')?.addEventListener('click', async () => {
    if (!confirm('¿El cliente aceptó? La unidad entra al taller como registro.')) return;
    $('#o-convertir').disabled = true;
    const actual = D.ordenes.get(id);
    if (actual.unidad_id) return vistaOrden(id);
    const unidadId = await crearUnidadParticular(actual, estInicial?.id, 'Cotización aceptada', null);
    await guardar('ordenes', { id, tipo: 'registro', fecha: hoyISO(), unidad_id: unidadId });
    aviso('Pasó a registro: la unidad ya está en el taller.', 'ok');
    vistaOrden(id);
  });
  return null; // no se repinta solo (para no borrar lo que se está capturando)
}

function cambiosOrden(antes, nuevos) {
  const c = {};
  for (const [k, v] of Object.entries(nuevos)) if (JSON.stringify(antes[k] ?? null) !== JSON.stringify(v ?? null)) c[k] = v;
  return c;
}

// La unidad entra al taller en la agencia de particulares. Su folio lo pone el servidor (= folio de la orden).
async function crearUnidadParticular(o, estatusId, comentario, fotos) {
  const ag = agenciaParticular();
  if (!ag) throw new Error('No existe una agencia de particulares. Créala en Configuración → Agencias (con "Particular" en el nombre).');
  const anio = /^\d{4}$/.test(o.modelo || '') ? Number(o.modelo) : null;
  const u = {
    id: crypto.randomUUID(), agencia_id: ag.id, folio: null, tipo: 'Particular', placa: o.placas, marca: o.marca,
    modelo: o.tipo_vehiculo || (anio ? null : o.modelo), anio, color: o.color, cliente: o.cliente, telefono_cliente: o.telefono,
    fecha_ingreso: o.fecha || hoyISO(), estatus_id: estatusId || null, notas: o.notas, origen: 'particular', sin_piezas: false, archivada: false, borrado: false,
  };
  await guardar('unidades', u, 'nuevo');
  await registrarAvance(u, u.estatus_id, u.fecha_ingreso, comentario || 'Ingreso — orden particular');
  for (const a of fotos || []) await guardarFoto(u.id, await reducirImagen(a), a.name.replace(/\.\w+$/, '') + '.jpg', 'ingreso');
  return u.id;
}

// ================= PDF (en el celular) =================
const cargarImagen = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

// Dibuja el formato en mm sobre un canvas. Regresa la altura usada (para crecer la hoja si hay muchos conceptos).
function dibujarFormato(g, o, img) {
  const X = 11, ANCHO = 193.9, GRIS = '#3a3a3a';
  const px = (n) => n * 0.2646; // tamaño CSS → mm
  const fuente = (n, b = false) => `${b ? '700 ' : ''}${px(n)}px Arial, Helvetica, sans-serif`;
  const texto = (t, x, y, { n = 11, b = false, color = '#111', al = 'left' } = {}) => { g.font = fuente(n, b); g.fillStyle = color; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(String(t ?? ''), x, y); };
  const caja = (x, y, w, h, grosor = 0.26) => { g.lineWidth = grosor; g.strokeStyle = '#333'; g.strokeRect(x, y, w, h); };
  const barra = (x, y, w, h, t, n = 10.5) => { g.fillStyle = GRIS; g.fillRect(x, y, w, h); texto(t, x + w / 2, y + h / 2, { n, color: '#fff', al: 'center' }); };
  const recortar = (t, w, n, b) => { g.font = fuente(n, b); let s = String(t ?? ''); if (g.measureText(s).width <= w) return s; while (s && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; };
  const partirLineas = (t, w, n, b = false) => {
    g.font = fuente(n, b);
    const out = [];
    for (const parrafo of String(t ?? '').split(/\r?\n/)) {
      let linea = '';
      for (const p of parrafo.split(/\s+/)) {
        const prueba = linea ? linea + ' ' + p : p;
        if (g.measureText(prueba).width > w && linea) { out.push(linea); linea = p; } else linea = prueba;
      }
      out.push(linea);
    }
    return out;
  };
  const cot = o.tipo === 'cotizacion';
  const nombre = cfg('nombre_taller') || '';
  let y = 9;

  // Encabezado: logo · dirección · folio
  if (img.logo) {
    g.fillStyle = '#000'; g.fillRect(X, y, 52, 33);
    const k = Math.min(52 / img.logo.width, 33 / img.logo.height);
    const w = img.logo.width * k, h = img.logo.height * k;
    g.drawImage(img.logo, X + (52 - w) / 2, y + (33 - h) / 2, w, h);
  } else { caja(X, y, 52, 33); texto(nombre, X + 26, y + 16.5, { n: 16, b: true, al: 'center' }); }
  const dir = [...(nombre ? [[nombre, 13, true]] : []), ...(cfg('direccion_taller') || '').split(/\r?\n/).filter(Boolean).map((l) => [l, 11.5, false]), ...(cfg('telefono_taller') ? [[`CEL: ${cfg('telefono_taller')}`, 11.5, false]] : [])];
  dir.forEach(([t, n, b], i) => texto(recortar(t, 70, n, b), 105, y + 16.5 + (i - (dir.length - 1) / 2) * 4.6, { n, b, al: 'center' }));
  const fx = X + ANCHO - 58;
  caja(fx, y, 58, 33, 0.4); barra(fx, y, 58, 6.5, 'F O L I O');
  texto(o.folio ? folio4(o.folio) : 'S/F', fx + 29, y + 17, { n: 26, color: '#d00', al: 'center' });
  texto(cot ? 'COTIZACIÓN' : 'ORDEN DE SERVICIO', fx + 29, y + 28.5, { n: 10, b: true, al: 'center' });
  y += 37;

  // Cliente / fecha
  const celda = (x, w, t, v, centro) => { caja(x, y, w, 14); barra(x, y, w, 6, t); texto(recortar(v, w - 4, 12), centro ? x + w / 2 : x + 2, y + 10, { n: 12, al: centro ? 'center' : 'left' }); };
  const wc = ANCHO * 0.72;
  celda(X, wc, 'C L I E N T E', [o.cliente, o.telefono && `Tel. ${o.telefono}`].filter(Boolean).join('  ·  '));
  celda(X + wc, ANCHO - wc, 'F E C H A', fFecha(o.fecha), true);
  y += 18;
  [['M A R C A', o.marca], ['T I P O', o.tipo_vehiculo], ['M O D E L O', o.modelo], ['C O L O R', o.color], ['P L A C A S', o.placas]]
    .forEach(([t, v], i) => celda(X + (ANCHO / 5) * i, ANCHO / 5, t, v, true));
  y += 17;

  // Diagrama + gasolina
  const dw = ((ANCHO - 6) * 1.25) / 2.25;
  const dh = img.diagrama ? (dw * img.diagrama.height) / img.diagrama.width : dw * 0.646;
  if (img.diagrama) g.drawImage(img.diagrama, X, y, dw, dh);
  g.strokeStyle = '#c00'; g.lineWidth = 0.5;
  for (const m of o.marcas || []) {
    const cx = X + m.x * dw, cy = y + m.y * dh, r = 0.016 * dw;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    const e = r * 0.62; g.beginPath(); g.moveTo(cx - e, cy - e); g.lineTo(cx + e, cy + e); g.moveTo(cx + e, cy - e); g.lineTo(cx - e, cy + e); g.stroke();
  }
  const s = 0.2767, gx = X + dw + 6 + (ANCHO - dw - 6) / 2 - 110 * s, gy = y + (dh - 42) / 2;
  const P = (ux, uy) => [gx + ux * s, gy + uy * s];
  const ang = (k) => Math.PI - (Math.PI * 0.72 * k) / 8 - Math.PI * 0.14;
  const pt = (k, rr) => P(110 + rr * Math.cos(ang(k)), 92 - rr * Math.sin(ang(k)));
  g.strokeStyle = '#111'; g.lineWidth = 3 * s; g.beginPath(); g.arc(...P(110, 92), 74 * s, -ang(0), -ang(8)); g.stroke();
  g.lineWidth = 2 * s;
  for (const k of [0, 2, 4, 6, 8]) { g.beginPath(); g.moveTo(...pt(k, 64)); g.lineTo(...pt(k, 76)); g.stroke(); }
  const [vx, vy] = pt(0, 74), [lx, ly] = pt(8, 74);
  texto('VACÍO', vx - 6 * s, vy + 16 * s, { n: 10 * s / 0.2646, b: true, al: 'center' });
  texto('LLENO', lx + 6 * s, ly + 16 * s, { n: 10 * s / 0.2646, b: true, al: 'center' });
  texto('GASOLINA', ...P(110, 106), { n: 9 * s / 0.2646, b: true, al: 'center' });
  if (o.gasolina != null) {
    g.strokeStyle = '#c00'; g.lineWidth = 3 * s; g.lineCap = 'round';
    g.beginPath(); g.moveTo(...P(110, 92)); g.lineTo(...pt(o.gasolina, 60)); g.stroke(); g.lineCap = 'butt';
    g.fillStyle = '#c00'; g.beginPath(); g.arc(...P(110, 92), 5 * s, 0, Math.PI * 2); g.fill();
  }
  const kmY = gy + 110 * s + 6, kmX = gx + 110 * s;
  texto('Kilometraje:', kmX - 2, kmY, { n: 12, b: true, al: 'right' });
  texto(o.kilometraje || '', (kmX + Math.min(kmX + 48, X + ANCHO)) / 2, kmY, { n: 12, al: 'center' });
  g.strokeStyle = '#111'; g.lineWidth = 0.26; g.beginPath(); g.moveTo(kmX, kmY + 2.2); g.lineTo(Math.min(kmX + 48, X + ANCHO), kmY + 2.2); g.stroke();
  y += dh + 3;

  // Conceptos
  const wCant = 20, wImp = 38, wDesc = ANCHO - wCant - wImp;
  g.fillStyle = GRIS; g.fillRect(X, y, ANCHO, 6.5);
  texto('CANTIDAD', X + wCant / 2, y + 3.25, { n: 10, color: '#fff', al: 'center' });
  texto('D E S C R I P C I O N', X + wCant + wDesc / 2, y + 3.25, { n: 10.5, color: '#fff', al: 'center' });
  texto('I M P O R T E', X + ANCHO - wImp / 2, y + 3.25, { n: 10.5, color: '#fff', al: 'center' });
  y += 6.5;
  const filas = [...(o.conceptos || [])];
  while (filas.length < 9) filas.push(null);
  const y0 = y;
  for (const c of filas) {
    const lineas = c ? partirLineas(c.descripcion, wDesc - 4, 11.5) : [''];
    const h = Math.max(6.2, lineas.length * 4.2 + 2);
    if (c) {
      texto(c.cantidad, X + wCant / 2, y + 3.1, { n: 11.5, al: 'center' });
      lineas.forEach((l, i) => texto(l, X + wCant + 2, y + 3.1 + i * 4.2, { n: 11.5 }));
      if (c.importe != null) texto('$ ' + dinero(c.importe), X + ANCHO - 2, y + 3.1, { n: 11.5, al: 'right' });
    }
    y += h;
  }
  g.strokeStyle = '#333'; g.lineWidth = 0.26;
  for (const x of [X, X + wCant, X + wCant + wDesc, X + ANCHO]) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y); g.stroke(); }
  g.beginPath(); g.moveTo(X, y); g.lineTo(X + ANCHO, y); g.stroke();

  // Pie: pagaré / leyenda + totales
  const wTot = 76, wPag = ANCHO - wTot;
  const n = 10.5, alto = 3.8;
  const corridas = cot
    ? [['Cotización', true], [' válida por 15 días a partir de la fecha. Los precios pueden cambiar si al desarmar se encuentran daños ocultos.', false]]
    : [['Por el presente pagaré reconozco deber y me obligo a pagar en esta ciudad o en cualquier otra parte que se me requiera de pago a ', false], [nombre, true],
       [' su orden del día ', false], [fFecha(o.fecha), true], [' la cantidad de ', false], [`$ ${dinero(o.total)} (${numeroALetras(o.total)})`, true],
       [' valor recibido en mercancía. Este pagaré mercantil está regido por la Ley General de Títulos y Operaciones de Crédito en su artículo 173 parte final y demás correlativos por no ser pagaré domiciliado.', false]];
  // Acomoda palabra por palabra respetando negritas (subrayadas, como en el formato en papel).
  const palabras = corridas.flatMap(([t, b]) => t.split(/(\s+)/).filter((w) => w !== '').map((w) => ({ w, b })));
  const lineasPie = [[]];
  let ancho = 0;
  for (const p of palabras) {
    g.font = fuente(n, p.b);
    const w = g.measureText(p.w).width;
    if (/^\s+$/.test(p.w)) { if (ancho) { lineasPie.at(-1).push({ ...p, w: ' ', ancho: g.measureText(' ').width }); ancho += g.measureText(' ').width; } continue; }
    if (ancho + w > wPag - 4 && ancho) { lineasPie.push([]); ancho = 0; }
    lineasPie.at(-1).push({ ...p, ancho: w }); ancho += w;
  }
  const notas = o.notas ? partirLineas(`${cot ? '' : 'Notas: '}${o.notas}`, wPag - 4, n) : [];
  const altoPie = Math.max(21, (lineasPie.length + notas.length) * alto + 4);
  let ly2 = y + 2 + alto / 2;
  for (const l of lineasPie) {
    let x = X + 2;
    for (const p of l) {
      texto(p.w, x, ly2, { n, b: p.b });
      if (p.b && p.w.trim()) { g.strokeStyle = '#111'; g.lineWidth = 0.2; g.beginPath(); g.moveTo(x, ly2 + 1.6); g.lineTo(x + p.ancho, ly2 + 1.6); g.stroke(); }
      x += p.ancho;
    }
    ly2 += alto;
  }
  for (const l of notas) { texto(l, X + 2, ly2, { n }); ly2 += alto; }
  caja(X, y, ANCHO, altoPie); g.beginPath(); g.moveTo(X + wPag, y); g.lineTo(X + wPag, y + altoPie); g.stroke();
  const tx = X + wPag, hFila = 7;
  [['SUBTOTAL', o.subtotal], [o.con_iva ? 'IVA' : '', o.con_iva ? o.iva : null], ['TOTAL', o.total]].forEach(([t, v], i) => {
    const fy = y + i * hFila;
    { g.beginPath(); g.moveTo(tx, fy + hFila); g.lineTo(tx + wTot, fy + hFila); g.stroke(); }
    g.beginPath(); g.moveTo(tx + wTot / 2, fy); g.lineTo(tx + wTot / 2, fy + hFila); g.stroke();
    texto(t, tx + wTot / 4, fy + hFila / 2, { n: 12, b: true, al: 'center' });
    if (v != null) texto('$ ' + dinero(v), tx + wTot - 2, fy + hFila / 2, { n: i === 2 ? 13 : 12, b: i === 2, al: 'right' });
  });
  y += altoPie;

  // Firmas (solo registro)
  if (!cot) {
    y += 16;
    const wf = (ANCHO - 20) / 2;
    [['Firma del cliente', X], [`Recibió (${nombre || 'taller'})`, X + wf + 20]].forEach(([t, x]) => {
      g.strokeStyle = '#111'; g.lineWidth = 0.26; g.beginPath(); g.moveTo(x, y); g.lineTo(x + wf, y); g.stroke();
      texto(t, x + wf / 2, y + 3, { n: 10.5, al: 'center' });
    });
    y += 6;
  }
  return y;
}

// PDF de una página con la imagen JPEG del formato (lo abre cualquier celular o WhatsApp).
async function pdfDeCanvas(c, anchoMm, altoMm) {
  const jpg = new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88))).arrayBuffer());
  const W = (anchoMm * 72 / 25.4).toFixed(2), H = (altoMm * 72 / 25.4).toFixed(2);
  const enc = new TextEncoder();
  const partes = [], pos = [];
  let largo = 0;
  const add = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; partes.push(b); largo += b.length; };
  const obj = (n, s) => { pos[n] = largo; add(`${n} 0 obj\n${s}\nendobj\n`); };
  add('%PDF-1.4\n%âãÏÓ\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  pos[4] = largo;
  add(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
  add(jpg); add('\nendstream\nendobj\n');
  const cont = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
  obj(5, `<< /Length ${cont.length} >>\nstream\n${cont}\nendstream`);
  const xref = largo;
  add(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => String(pos[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(partes, { type: 'application/pdf' });
}

async function crearPdfOrden(o) {
  const img = { logo: cfg('logo') ? await cargarImagen(cfg('logo')) : null, diagrama: await cargarImagen('../formato/diagrama.png') };
  const ANCHO = 215.9, CARTA = 279.4, K = 150 / 25.4; // 150 ppp
  // 1ª pasada para medir; 2ª para dibujar (la hoja crece si hay muchos conceptos).
  const medir = document.createElement('canvas').getContext('2d');
  const alto = Math.max(CARTA, dibujarFormato(medir, o, img) + 9);
  const c = document.createElement('canvas');
  c.width = Math.round(ANCHO * K); c.height = Math.round(alto * K);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.scale(K, K);
  dibujarFormato(g, o, img);
  return pdfDeCanvas(c, ANCHO, alto);
}

async function enviarPdfOrden(o) {
  if (!o) return;
  if (!o.folio && navigator.onLine) {
    // Se sube ya para que el servidor le dé folio (2 vueltas: por si había una sincronización a medias).
    aviso('Asignando folio…');
    for (let i = 0; i < 2 && !D.ordenes.get(o.id)?.folio; i++) await sincronizar();
    o = D.ordenes.get(o.id) || o;
    if (location.hash.startsWith('#/particular/')) vistaOrden(o.id);
    document.querySelectorAll('.alerta.flotante').forEach((x) => x.remove());
  }
  if (!o.folio) return aviso('Guardado en el teléfono. El PDF sale cuando haya internet y el servidor le asigne folio.', 'roja');
  const nombre = `${o.tipo === 'cotizacion' ? 'Cotizacion' : 'Orden'} ${folio4(o.folio)} ${o.cliente || ''}`.replace(/[\\/:*?"<>|]+/g, '').trim() + '.pdf';
  let blob;
  try { blob = await crearPdfOrden(o); } catch (e) { return aviso('No se pudo crear el PDF: ' + e.message, 'roja'); }
  const archivo = new File([blob], nombre, { type: 'application/pdf' });
  const texto = `${o.tipo === 'cotizacion' ? 'Cotización' : 'Orden de servicio'} ${folio4(o.folio)} — ${cfg('nombre_taller') || ''}`;
  const url = URL.createObjectURL(blob);
  const m = abrirModal(`<h2>${o.tipo === 'cotizacion' ? 'Cotización' : 'Orden'} ${folio4(o.folio)}</h2>
    <p class="tenue">${esc(o.cliente || '')} · Total $ ${dinero(o.total)}</p>
    <div class="fila separa">
      ${navigator.canShare?.({ files: [archivo] }) ? '<button class="boton verde grande" id="pdf-compartir">Enviar por WhatsApp…</button>' : ''}
      <a class="boton grande" href="${url}" download="${esc(nombre)}">Descargar PDF</a>
      <a class="boton" href="${url}" target="_blank" rel="noopener">Ver</a>
    </div>
    ${navigator.canShare?.({ files: [archivo] }) ? '' : '<p class="tenue chica separa">Para mandarlo directo por WhatsApp abre la app desde el celular con la dirección https.</p>'}`);
  $('#pdf-compartir', m)?.addEventListener('click', async () => {
    try { await navigator.share({ files: [archivo], text: texto }); cerrarModal(); } catch (e) { if (e.name !== 'AbortError') aviso('No se pudo compartir: ' + e.message, 'roja'); }
  });
  m.addEventListener('close', () => setTimeout(() => URL.revokeObjectURL(url), 60_000), { once: true });
}
