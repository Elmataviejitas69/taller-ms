// Pantallas del taller (versión con usuarios, funciona sin internet).
// Lee de la base del teléfono (D, de local.js) y escribe con guardar()/guardarFoto().
// Permisos en pantalla = los mismos que aplica el servidor (RLS): admin todo, editor solo avances, lector solo ve.
'use strict';

// ---------- utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const fFecha = (iso) => { if (!iso) return ''; const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}/${y}`; };
const fDinero = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' }));
const dias = (desde, hasta) => (desde ? Math.round((new Date((hasta || hoyISO()) + 'T00:00:00') - new Date(String(desde).slice(0, 10) + 'T00:00:00')) / 864e5) : null);
const sumarDias = (iso, n) => { if (!iso) return null; const d = new Date(String(iso).slice(0, 10) + 'T12:00:00'); d.setDate(d.getDate() + Number(n || 0)); return d.toISOString().slice(0, 10); };
const nivelDias = (d) => (d == null ? 'gris' : d <= 7 ? 'verde' : d <= 15 ? 'ambar' : d <= 30 ? 'naranja' : 'rojo');
const pildoraDias = (d) => (d == null ? '' : `<span class="dias dias-${nivelDias(d)}" title="Días desde que ingresó"><b>${d}</b> día${d === 1 ? '' : 's'}</span>`);
const etiquetaEstatus = (e) => (e ? `<span class="etiqueta-est" style="--c:${esc(e.color || '#64748b')}">${esc(e.nombre)}</span>` : '<span class="tenue">Sin estatus</span>');
const vehiculo = (u) => [u.marca, u.modelo, u.anio, u.color].filter(Boolean).map(esc).join(' ');
const vivos = (t) => [...D[t].values()].filter((f) => !f.borrado);
const puede = (accion) => ({ avance: ['admin', 'editor'], editar: ['admin'] }[accion] || []).includes(yo?.rol);
const pendiente = (f) => (f?._pendiente ? ' <span class="pastilla pend" title="Se sube cuando haya internet">por subir</span>' : '');

const estatusOrdenados = () => vivos('estatus').sort((a, b) => (a.orden || 0) - (b.orden || 0));
const estatusDe = (u) => D.estatus.get(u.estatus_id);
const agenciaDe = (u) => D.agencias.get(u.agencia_id);
const enTaller = (u) => !u.borrado && !u.archivada && estatusDe(u)?.tipo !== 'entregada';
const fotosDe = (id) => vivos('fotos').filter((f) => f.unidad_id === id).sort((a, b) => String(a.creado_en).localeCompare(String(b.creado_en)));

// Fotos separadas por etapa (fotos.nota). Las de antes, sin etapa, se acomodan por fecha.
const ETAPAS_FOTO = [['ingreso', 'Fotos de ingreso'], ['avance', 'Fotos de avance'], ['entrega', 'Fotos de entrega']];
function etapaDeFoto(x, u) {
  if (ETAPAS_FOTO.some(([k]) => k === x.nota)) return x.nota;
  const dia = String(x.creado_en || '').slice(0, 10);
  if (u?.fecha_entrega && dia && dia >= u.fecha_entrega) return 'entrega';
  if (!dia || !u?.fecha_ingreso || dia <= u.fecha_ingreso) return 'ingreso';
  return 'avance';
}

// Selector para juntar varias fotos antes de guardar: "Tomar foto" se puede tocar una y otra vez
// (en el celular abre la cámara cada vez) y "Elegir de galería" permite varias de golpe. Cada una se puede quitar.
// Cámara dentro de la app: se toman todas las fotos seguidas (botón redondo) y al final "Listo".
// Regresa los archivos, [] si se canceló, o null si el teléfono no dejó abrir la cámara.
async function tomarFotosSeguidas() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
  } catch { return null; }
  return new Promise((listo) => {
    const fotos = [];
    const d = Object.assign(document.createElement('dialog'), { id: 'camara' });
    d.innerHTML = `<video playsinline muted autoplay></video>
      <div class="cam-tira"></div>
      <div class="cam-barra"><button type="button" class="visor-btn" data-cancelar>✕ Cancelar</button>
        <button type="button" class="cam-disparo" aria-label="Tomar foto"></button>
        <button type="button" class="visor-btn cam-listo" data-listo>Listo (0)</button></div>`;
    document.body.appendChild(d);
    const video = $('video', d);
    video.srcObject = stream;
    const pintar = () => {
      $('.cam-tira', d).innerHTML = fotos.map((f, i) => `<img src="${f.url}" alt="Foto ${i + 1}">`).join('');
      $('.cam-tira', d).scrollLeft = 1e6;
      $('[data-listo]', d).textContent = `Listo (${fotos.length})`;
    };
    const cerrar = (archivos) => {
      stream.getTracks().forEach((t) => t.stop());
      fotos.forEach((f) => URL.revokeObjectURL(f.url));
      d.remove();
      listo(archivos);
    };
    $('.cam-disparo', d).onclick = async () => {
      if (!video.videoWidth) return;
      const c = document.createElement('canvas');
      c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
      if (!b) return;
      fotos.push({ archivo: new File([b], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' }), url: URL.createObjectURL(b) });
      d.classList.remove('destello'); void d.offsetWidth; d.classList.add('destello');
      pintar();
    };
    const cancelar = () => { if (!fotos.length || confirm(`¿Descartar ${fotos.length} foto${fotos.length === 1 ? '' : 's'}?`)) cerrar([]); };
    $('[data-cancelar]', d).onclick = cancelar;
    d.addEventListener('cancel', (e) => { e.preventDefault(); cancelar(); });
    $('[data-listo]', d).onclick = () => cerrar(fotos.map((f) => f.archivo));
    d.showModal();
  });
}
// Abre la cámara de fotos seguidas; si no se puede (permiso negado o teléfono viejo) usa la cámara normal, una a la vez.
let camaraNegada = false;
function abrirCamara(respaldo, alTener) {
  if (camaraNegada || !window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { respaldo.click(); return; }
  tomarFotosSeguidas().then((r) => {
    if (r === null) {
      camaraNegada = true;
      aviso('No se pudo abrir la cámara de fotos seguidas (revisa el permiso de cámara). Toca otra vez para usar la cámara normal.', 'roja');
    } else if (r.length) alTener(r);
  });
}

function selectorFotos(caja) {
  const lista = [];
  caja.innerHTML = `<div class="fila">
      <button type="button" class="boton" data-camara>📷 Tomar fotos</button><input type="file" accept="image/*" capture="environment" hidden>
      <label class="boton">🖼️ Elegir de galería<input type="file" accept="image/*" multiple hidden></label>
      <span class="tenue chica" data-cuenta></span></div>
    <div class="fotos-nuevas"></div>`;
  const pintar = () => {
    $('.fotos-nuevas', caja).innerHTML = lista.map((x, i) => `<div class="foto-nueva"><img src="${x.url}" alt="Foto ${i + 1}"><button type="button" data-quitar="${i}" aria-label="Quitar foto">✕</button></div>`).join('');
    $('[data-cuenta]', caja).textContent = lista.length ? `${lista.length} foto${lista.length === 1 ? '' : 's'}` : 'Puedes tomar varias seguidas.';
  };
  const agregar = (archivos) => { for (const a of archivos) lista.push({ archivo: a, url: URL.createObjectURL(a) }); pintar(); };
  $$('input', caja).forEach((inp) => inp.addEventListener('change', () => { agregar([...inp.files]); inp.value = ''; }));
  $('[data-camara]', caja).addEventListener('click', () => abrirCamara($('input[capture]', caja), agregar));
  caja.addEventListener('click', (e) => {
    const b = e.target.closest('[data-quitar]');
    if (!b) return;
    const [x] = lista.splice(Number(b.dataset.quitar), 1);
    URL.revokeObjectURL(x.url);
    pintar();
  });
  pintar();
  return { archivos: () => lista.map((x) => x.archivo) };
}
const opcionesAgencias = (sel) => vivos('agencias').filter((a) => a.activa !== false || a.id === sel).sort((a, b) => a.nombre.localeCompare(b.nombre))
  .map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.nombre)}</option>`).join('');
const opcionesEstatus = (sel) => estatusOrdenados().filter((e) => e.activo !== false || e.id === sel)
  .map((e) => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${esc(e.nombre)}</option>`).join('');
function siguienteEstatus(id) {
  const l = estatusOrdenados().filter((e) => e.activo !== false);
  const i = l.findIndex((e) => e.id === id);
  return (l[i + 1] || l[i] || l[0])?.id;
}
function normalizarFolio(folio, prefijo, digitos) {
  const f = String(folio ?? '').trim().toUpperCase().replace(/\s+/g, '');
  const p = String(prefijo ?? '').toUpperCase();
  if (!f || !p) return f;
  let resto;
  if (f.startsWith(p)) resto = f.slice(p.length);
  else if (/^\d/.test(f)) resto = f;
  else { const letras = p.replace(/[^A-Z]/g, ''); if (letras && f.startsWith(letras)) resto = f.slice(letras.length).replace(/^-/, ''); else return f; }
  const m = resto.match(/^(\d+)(.*)$/);
  if (!m) return f;
  return p + (digitos > 0 ? m[1].replace(/^0+(?=\d)/, '').padStart(digitos, '0') : m[1]) + m[2];
}
const normalizarPlaca = (p) => String(p ?? '').trim().toUpperCase().replace(/[\s-]+/g, '');
const datosForm = (f) => Object.fromEntries([...f.elements].filter((e) => e.name).map((e) => [e.name, e.type === 'checkbox' ? e.checked : e.value.trim()]));
// Solo los campos que cambiaron (para no pisar cambios de otros en campos distintos).
function cambiosDe(antes, nuevos) {
  const c = {};
  for (const [k, v] of Object.entries(nuevos)) {
    const viejo = antes?.[k] ?? (typeof v === 'boolean' ? false : '');
    if (String(viejo ?? '') !== String(v ?? '')) c[k] = v === '' ? null : v;
  }
  return c;
}

const modal = () => document.getElementById('modal');
function abrirModal(html) {
  const m = modal();
  m.innerHTML = `<div class="modal-caja"><button type="button" class="cerrar-x" aria-label="Cerrar">✕</button>${html}</div>`;
  $('.cerrar-x', m).onclick = cerrarModal;
  if (!m.open) m.showModal();
  return m;
}
const cerrarModal = () => { if (modal().open) modal().close(); };

// Visor de foto a pantalla completa. Va en su propia ventana, encima de la que esté abierta (p. ej. el ticket),
// así al cerrarlo (← , ✕, tocar fuera de la foto o Esc) se regresa a donde estabas.
function verFotoGrande(url) {
  if (!url) return;
  let v = document.getElementById('visor');
  if (!v) {
    v = Object.assign(document.createElement('dialog'), { id: 'visor' });
    v.innerHTML = `<div class="visor-barra">
        <button type="button" class="visor-btn" data-cerrar aria-label="Regresar">← Regresar</button>
        <button type="button" class="visor-btn" data-cerrar aria-label="Cerrar">✕</button></div>
      <img alt="Foto">`;
    v.addEventListener('click', (e) => { if (e.target.closest('[data-cerrar]') || e.target === v) v.close(); });
    document.body.appendChild(v);
  }
  $('img', v).src = url;
  if (!v.open) v.showModal();
}

async function reducirImagen(archivo, max = 1600, calidad = 0.82) {
  const img = await createImageBitmap(archivo, { imageOrientation: 'from-image' }).catch(() => null);
  if (!img) throw new Error(`No se pudo leer ${archivo.name}. Usa JPG o PNG.`);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, 'image/jpeg', calidad));
}

// Fotos privadas: se cargan cuando la tarjeta se ve en pantalla.
const observador = 'IntersectionObserver' in window ? new IntersectionObserver((entradas) => {
  for (const e of entradas) if (e.isIntersecting) { observador.unobserve(e.target); cargarImg(e.target); }
}, { rootMargin: '200px' }) : null;
async function cargarImg(img) {
  const url = await urlFoto(img.dataset.foto, img.dataset.tipo || 'id');
  if (url) img.src = url; else img.replaceWith(Object.assign(document.createElement('div'), { className: img.className + ' sin', textContent: navigator.onLine ? 'sin foto' : 'sin conexión' }));
}
function activarFotos(el) { $$('img[data-foto]', el).forEach((i) => (observador ? observador.observe(i) : cargarImg(i))); }

// ---------- avance (cambio de estatus) ----------
async function registrarAvance(u, estatusId, fecha, comentario) {
  const e = D.estatus.get(estatusId);
  await guardar('historial', { id: crypto.randomUUID(), unidad_id: u.id, estatus_id: estatusId || null, estatus_nombre: e?.nombre || null, fecha, comentario: comentario || null, borrado: false }, 'avance');
  // Lo mismo que hace el servidor al recibir el avance (para verlo ya, sin internet).
  if (e) await reflejarLocal('unidades', {
    id: u.id, estatus_id: e.id,
    fecha_terminacion: ['lista', 'entregada'].includes(e.tipo) ? (u.fecha_terminacion || fecha) : u.fecha_terminacion,
    fecha_entrega: e.tipo === 'entregada' ? (u.fecha_entrega || fecha) : u.fecha_entrega,
  });
}
function moverEstatus(u, alTerminar) {
  const m = abrirModal(`<h2>Cambiar estatus</h2>
    <p class="tenue">${esc(u.folio || '')} ${esc(agenciaDe(u)?.nombre || '')} · ${vehiculo(u)} <span class="mono">${esc(u.placa || '')}</span> · ahora: ${etiquetaEstatus(estatusDe(u))}</p>
    <form id="f-mover" class="rejilla">
      <label>Nuevo estatus<select name="estatus_id">${opcionesEstatus(siguienteEstatus(u.estatus_id))}</select></label>
      <label>Fecha<input type="date" name="fecha" value="${hoyISO()}" required></label>
      <label class="ancho">Comentario (opcional)<textarea name="comentario" placeholder="Ej. Ya se pintó la facia"></textarea></label>
      <div class="fila fin ancho"><button type="button" class="boton" data-cancelar>Cancelar</button><button class="boton primario">Guardar</button></div>
    </form>`);
  $('[data-cancelar]', m).onclick = cerrarModal;
  $('#f-mover', m).addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const d = datosForm(ev.target);
    try {
      await registrarAvance(u, d.estatus_id, d.fecha, d.comentario);
      cerrarModal();
      aviso(navigator.onLine ? 'Estatus actualizado.' : 'Guardado en el teléfono. Se sube cuando haya internet.', 'ok');
      alTerminar?.();
    } catch (e) { aviso(e.message, 'roja'); }
  });
}

// ================= TABLERO =================
function tarjetaUnidad(u, conEstatus) {
  const foto = fotosDe(u.id)[0];
  return `<article class="tarjeta-u" data-id="${u.id}">
    ${foto ? `<img class="miniatura" data-foto="${foto.id}" alt="">` : '<div class="miniatura sin">sin foto</div>'}
    <div class="tu-cab"><span class="mono tu-folio">${esc(u.folio || '—')}</span><span class="tu-ag">${esc(agenciaDe(u)?.nombre || '')}</span>${pildoraDias(dias(u.fecha_ingreso))}</div>
    <div class="tu-veh">${vehiculo(u) || '<span class="tenue">Sin datos del vehículo</span>'}</div>
    <div class="tu-sub"><span class="mono">${esc(u.placa || '')}</span>${u.fecha_ingreso ? ` · Ingresó ${fFecha(u.fecha_ingreso)}` : ''}${pendiente(u)}</div>
    <div class="tu-pie">${conEstatus ? etiquetaEstatus(estatusDe(u)) : ''}
      ${puede('avance') ? `<button class="boton chico" data-mover="${u.id}">Cambiar estatus</button>` : ''}</div>
  </article>`;
}

function vistaTaller() {
  const p = new URLSearchParams(location.hash.split('?')[1] || '');
  const vista = p.get('vista') === 'tiempo' ? 'tiempo' : 'estatus';
  app.innerHTML = `
    <div class="entre">
      <div><h1>Unidades en el taller <span class="tenue" id="cuantas" style="font-weight:400"></span></h1>
        <div class="leyenda">Días desde que ingresó: ${pildoraDias(3)} hasta 7 ${pildoraDias(10)} 8 a 15 ${pildoraDias(20)} 16 a 30 ${pildoraDias(45)} más de 30</div></div>
      ${puede('editar') ? '<a class="boton primario grande" href="#/nueva">+ Registrar ingreso</a>' : ''}
    </div>
    <div class="barra-filtros">
      <input type="search" id="t-buscar" placeholder="Buscar placa, folio, modelo, cliente…" value="${esc(p.get('q') || '')}">
      <select id="t-agencia"><option value="">Todas las agencias</option>${opcionesAgencias(p.get('agencia'))}</select>
      <span style="margin-left:auto" class="fila">
        <a class="chip ${vista === 'estatus' ? 'activo' : ''}" href="#/?vista=estatus">Por estatus</a>
        <a class="chip ${vista === 'tiempo' ? 'activo' : ''}" href="#/?vista=tiempo">Por tiempo</a>
      </span>
    </div>
    <div id="tablero"></div>`;
  const caja = $('#tablero');
  const pintar = () => {
    const q = $('#t-buscar').value.trim().toLowerCase();
    const ag = $('#t-agencia').value;
    const lista = vivos('unidades').filter(enTaller)
      .filter((u) => !ag || u.agencia_id === ag)
      .filter((u) => !q || [u.folio, u.placa, u.vin, u.marca, u.modelo, u.cliente, u.num_orden].some((v) => String(v || '').toLowerCase().includes(q)))
      .sort((a, b) => (dias(b.fecha_ingreso) ?? -1) - (dias(a.fecha_ingreso) ?? -1));
    $('#cuantas').textContent = `(${lista.length})`;
    if (!lista.length) { caja.innerHTML = `<div class="panel vacio">No hay unidades ${q || ag ? 'con esos filtros' : 'en el taller'}.</div>`; return; }
    if (vista === 'tiempo') caja.innerHTML = `<div class="rejilla-tarjetas">${lista.map((u) => tarjetaUnidad(u, true)).join('')}</div>`;
    else {
      const columnas = estatusOrdenados().filter((e) => e.tipo !== 'entregada' && (e.activo !== false || lista.some((u) => u.estatus_id === e.id)));
      const sin = lista.filter((u) => !columnas.some((e) => e.id === u.estatus_id));
      caja.innerHTML = `<div class="tablero">${columnas.map((e) => {
        const de = lista.filter((u) => u.estatus_id === e.id);
        return `<section class="columna" style="--c:${esc(e.color)}"><header>${esc(e.nombre)}<span class="cuenta">${de.length}</span></header>${de.length ? de.map((u) => tarjetaUnidad(u, false)).join('') : '<div class="vacia">—</div>'}</section>`;
      }).join('')}${sin.length ? `<section class="columna"><header>Sin estatus<span class="cuenta">${sin.length}</span></header>${sin.map((u) => tarjetaUnidad(u, true)).join('')}</section>` : ''}</div>`;
    }
    activarFotos(caja);
  };
  caja.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mover]');
    if (b) { e.stopPropagation(); return moverEstatus(D.unidades.get(b.dataset.mover), pintar); }
    const t = e.target.closest('.tarjeta-u');
    if (t) location.hash = `#/unidad/${t.dataset.id}`;
  });
  // Los filtros quedan en la dirección: al regresar de una unidad se conservan.
  const recordar = () => ponerEnUrl('#/', { vista: vista === 'tiempo' ? 'tiempo' : '', q: $('#t-buscar').value.trim(), agencia: $('#t-agencia').value });
  $('#t-buscar').addEventListener('input', () => { pintar(); recordar(); });
  $('#t-agencia').addEventListener('change', () => { pintar(); recordar(); });
  pintar();
  return pintar; // se vuelve a pintar al terminar una sincronización
}

// ================= UNIDAD =================
function tentativaPago(u, f) {
  if (!f?.facturada) return null;
  return sumarDias(f.fecha_portal || f.fecha_factura, f.dias_credito ?? agenciaDe(u)?.dias_credito ?? 30);
}
function estadoPago(u, f) {
  if (!f?.facturada) return '<span class="pastilla no">Sin facturar</span>';
  if (f.pagada) return `<span class="pastilla si">Pagada${f.fecha_pago ? ' ' + fFecha(f.fecha_pago) : ''}</span>`;
  const t = tentativaPago(u, f);
  return t && t < hoyISO() ? `<span class="pastilla venc">Vencida ${fFecha(t)}</span>` : `<span class="pastilla pend">Pendiente${t ? ' ' + fFecha(t) : ''}</span>`;
}

function vistaUnidad(id) {
  const u = D.unidades.get(id);
  if (!u || u.borrado) { app.innerHTML = '<div class="panel vacio">La unidad no existe en este teléfono. <a href="#/">Regresar</a></div>'; return; }
  const ag = agenciaDe(u);
  const est = estatusDe(u);
  const f = D.facturas.get(id);
  const avances = vivos('historial').filter((h) => h.unidad_id === id)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.creado_en || '').localeCompare(String(a.creado_en || '')));
  const fotos = fotosDe(id);
  const dato = (t, v) => (v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : '');
  app.innerHTML = `
    <a href="#/" class="tenue" data-atras>← Regresar</a>
    ${u.archivada ? '<p class="alerta separa">Unidad archivada: no aparece en el taller, pero su facturación sigue vigente.</p>' : ''}
    <div class="entre separa">
      <div><h1><span class="mono">${esc(u.folio || 'Sin folio')}</span> · ${esc(ag?.nombre || '')}${pendiente(u)}</h1>
        <p class="tenue">${vehiculo(u)} <span class="mono">${esc(u.placa || '')}</span></p>
        <p>${etiquetaEstatus(est)} ${pildoraDias(dias(u.fecha_ingreso, u.fecha_entrega || undefined))}</p></div>
      <div class="fila">
        ${puede('avance') ? '<button class="boton primario" id="b-mover">Cambiar estatus</button>' : ''}
        <button class="boton verde" id="b-compartir">Compartir avance</button>
        ${puede('editar') ? `<button class="boton" id="b-editar">Editar datos</button><button class="boton" id="b-archivar">${u.archivada ? 'Desarchivar' : 'Archivar'}</button>
          <button class="boton peligro" id="b-eliminar">Eliminar definitivamente</button>` : ''}
      </div>
    </div>
    <div class="columnas separa">
      <div>
        <section class="panel"><h2>Datos</h2><dl class="datos">
          ${dato('Tipo', esc(u.tipo))}${dato('No. de orden', esc(u.num_orden))}${dato('VIN', `<span class="mono">${esc(u.vin || '')}</span>`)}
          ${dato('Cliente', esc(u.cliente))}${dato('Teléfono', esc(u.telefono_cliente))}
          ${dato('Ingresó', fFecha(u.fecha_ingreso))}${dato('Terminada', fFecha(u.fecha_terminacion))}${dato('Entregada', fFecha(u.fecha_entrega))}
          ${dato('Notas / daños', esc(u.notas))}</dl></section>
        ${ETAPAS_FOTO.map(([k, titulo]) => {
          const l = fotos.filter((x) => etapaDeFoto(x, u) === k);
          return `<section class="panel"><div class="entre"><h2>${titulo} (${l.length})</h2>
            ${puede('editar') ? `<div class="fila"><button type="button" class="boton chico" data-camara="${k}">📷 Tomar</button><input type="file" data-etapa="${k}" accept="image/*" capture="environment" hidden>
              <label class="boton chico">🖼️ Galería<input type="file" data-etapa="${k}" accept="image/*" multiple hidden></label></div>` : ''}</div>
            ${l.length ? `<div class="galeria">${l.map((x) => `<a href="#" data-ver="${x.id}"><img data-foto="${x.id}" alt="Foto"></a>`).join('')}</div>` : '<p class="tenue">Sin fotos.</p>'}</section>`;
        }).join('')}
        <p class="tenue chica">Las fotos se guardan privadas en el Drive del taller.</p>
      </div>
      <div>
        <section class="panel"><h2>Avances</h2>
          ${avances.length ? `<ol class="linea-tiempo">${avances.map((h) => `<li><div><strong>${esc(D.estatus.get(h.estatus_id)?.nombre || h.estatus_nombre || 'Comentario')}</strong> <span class="tenue">${fFecha(h.fecha)}</span>${pendiente(h)}</div>${h.comentario ? `<div>${esc(h.comentario)}</div>` : ''}</li>`).join('')}</ol>` : '<p class="tenue">Sin avances.</p>'}
        </section>
        ${panelComprasUnidad(u)}
        <section class="panel"><div class="entre"><h2>Facturación y pago</h2>${puede('editar') ? '<button class="boton chico" id="b-factura">Editar</button>' : ''}</div>
          <p>${estadoPago(u, f)}${pendiente(f)}</p>
          ${f ? `<dl class="datos">${dato('Factura', esc(f.folio_factura))}${dato('Fecha factura', fFecha(f.fecha_factura))}${dato('Total', fDinero(f.total))}
            ${dato('Subida al portal', fFecha(f.fecha_portal))}${dato('Pago tentativo', fFecha(tentativaPago(u, f)))}${dato('Fecha de pago', fFecha(f.fecha_pago))}
            ${dato('Monto pagado', fDinero(f.monto_pagado))}${dato('Complemento', esc(f.complemento_folio))}${dato('Notas', esc(f.notas))}</dl>` : ''}
        </section>
      </div>
    </div>`;
  activarFotos(app);
  const repintar = () => vistaUnidad(id);
  $('#b-mover')?.addEventListener('click', () => moverEstatus(u, repintar));
  $('#b-compartir').addEventListener('click', () => compartirAvance(u, avances, fotos));
  activarComprasUnidad(u, repintar);
  $('#b-eliminar')?.addEventListener('click', () => eliminarUnidad(u, fotos.length, avances.length));
  $('#b-editar')?.addEventListener('click', () => editarUnidad(u, repintar));
  $('#b-factura')?.addEventListener('click', () => editarFactura(u, repintar));
  $('#b-archivar')?.addEventListener('click', async () => {
    await guardar('unidades', { id, archivada: !u.archivada });
    aviso(u.archivada ? 'Unidad de regreso en el taller.' : 'Unidad archivada.', 'ok');
    repintar();
  });
  const guardarEnEtapa = async (etapa, archivos) => {
    if (!archivos.length) return;
    for (const a of archivos) {
      try { await guardarFoto(id, await reducirImagen(a), a.name.replace(/\.\w+$/, '') + '.jpg', etapa); } catch (e) { aviso(e.message, 'roja'); }
    }
    aviso(navigator.onLine ? 'Fotos guardadas; subiendo a Drive…' : 'Fotos guardadas en el teléfono. Se suben cuando haya internet.', 'ok');
    repintar();
  };
  $$('[data-etapa]', app).forEach((inp) => inp.addEventListener('change', (ev) => guardarEnEtapa(inp.dataset.etapa, [...ev.target.files])));
  $$('[data-camara]', app).forEach((b) => b.addEventListener('click', () =>
    abrirCamara($(`input[data-etapa="${b.dataset.camara}"][capture]`, app), (archivos) => guardarEnEtapa(b.dataset.camara, archivos))));
  app.querySelectorAll('[data-ver]').forEach((a) => a.addEventListener('click', async (ev) => {
    ev.preventDefault();
    verFotoGrande(await urlFoto(a.dataset.ver));
  }));
  return repintar;
}

// ---------- eliminar para siempre (solo admin, con internet) ----------
function eliminarUnidad(u, nFotos, nAvances) {
  const clave = u.folio || u.placa || 'ELIMINAR';
  const f = D.facturas.get(u.id);
  const tickets = vivos('tickets').filter((t) => t.unidad_id === u.id).length;
  const m = abrirModal(`<h2>Eliminar definitivamente</h2>
    <p><b class="mono">${esc(u.folio || 'Sin folio')}</b> · ${esc(agenciaDe(u)?.nombre || '')} · ${vehiculo(u)} <span class="mono">${esc(u.placa || '')}</span></p>
    <div class="alerta roja separa"><b>No se puede deshacer.</b> Se borra de la app, de todos los celulares y de tu Drive:
      <ul style="margin:.4rem 0 0">
        <li>${nFotos} foto${nFotos === 1 ? '' : 's'} (se quitan de Google Drive)</li>
        <li>${nAvances} avance${nAvances === 1 ? '' : 's'} del historial</li>
        ${f ? `<li>Su facturación y pago${f.folio_factura ? ` (factura ${esc(f.folio_factura)})` : ''}</li>` : ''}
      </ul></div>
    ${tickets ? `<p class="tenue chica">Sus ${tickets} ticket(s) de compra se conservan en Compras (sin unidad).</p>` : ''}
    <p class="tenue chica">Si solo quieres que no estorbe en el taller, usa <b>Archivar</b>: no borra nada.</p>
    <label class="separa">Para confirmar escribe <b class="mono">${esc(clave)}</b><input id="e-clave" class="mayus mono" autocomplete="off"></label>
    <div class="fila fin separa"><button type="button" class="boton" id="e-no">Cancelar</button>
      <button type="button" class="boton primario" id="e-si" disabled style="background:#dc2626;border-color:#dc2626">Eliminar para siempre</button></div>`);
  const si = $('#e-si', m);
  $('#e-clave', m).addEventListener('input', (e) => { si.disabled = normalizarPlaca(e.target.value) !== normalizarPlaca(clave); });
  $('#e-no', m).onclick = cerrarModal;
  si.onclick = async () => {
    if (!navigator.onLine) return aviso('Eliminar necesita internet (también se borra de Drive).', 'roja');
    si.disabled = true; si.textContent = 'Eliminando…';
    try {
      await sincronizar(); // primero sube lo pendiente de esta unidad
      const r = await funcion('admin-usuarios', { accion: 'eliminar_unidad', id: u.id });
      await sincronizar(); // trae la marca de eliminada y limpia la copia del teléfono
      cerrarModal();
      aviso(`Unidad eliminada${r.fotos ? ` (${r.fotos} foto${r.fotos === 1 ? '' : 's'} quitada${r.fotos === 1 ? '' : 's'} de Drive)` : ''}.`, 'ok');
      location.hash = '#/unidades';
    } catch (e) {
      aviso(e.message, 'roja');
      si.disabled = false; si.textContent = 'Eliminar para siempre';
    }
  };
  setTimeout(() => $('#e-clave', m).focus(), 50);
}

// ---------- compartir avance (WhatsApp / correo) ----------
function textoAvance(u, avances, { todos, vin }) {
  const ag = agenciaDe(u);
  const est = estatusDe(u);
  const l = [`*${cfg('nombre_taller') || 'Taller'}* — Avance de unidad`, '', `Agencia: ${ag?.nombre || ''}`];
  if (u.folio || u.num_orden) l.push([u.folio && `Folio: ${u.folio}`, u.num_orden && `Orden: ${u.num_orden}`].filter(Boolean).join(' · '));
  l.push(`Vehículo: ${[u.marca, u.modelo, u.anio, u.color].filter(Boolean).join(' ')}`);
  if (u.placa) l.push(`Placa: ${u.placa}`);
  if (vin && u.vin) l.push(`VIN: ${u.vin}`);
  if (u.cliente) l.push(`Cliente: ${u.cliente}`);
  l.push(`Ingreso: ${fFecha(u.fecha_ingreso)}`, '');
  const ultimo = avances.find((h) => h.estatus_id);
  l.push(`*Estatus actual: ${est?.nombre || 'Sin estatus'}*${ultimo ? ` (desde ${fFecha(ultimo.fecha)})` : ''}`);
  const hist = todos ? avances : avances.slice(0, 3);
  if (hist.length) {
    l.push('', todos ? 'Avances:' : 'Últimos avances:');
    for (const h of [...hist].reverse()) l.push(`• ${fFecha(h.fecha)} — ${D.estatus.get(h.estatus_id)?.nombre || h.estatus_nombre || 'Nota'}${h.comentario ? ': ' + h.comentario : ''}`);
  }
  if (u.fecha_entrega) l.push('', `Entregada el ${fFecha(u.fecha_entrega)}.`);
  if (cfg('telefono_taller')) l.push('', `Dudas: ${cfg('telefono_taller')}`);
  return l.join('\n');
}
// Mensaje corto del alta (al registrar), para el grupo de WhatsApp de la agencia.
function textoAlta(u, { vin }) {
  const l = [`*ALTA · ${agenciaDe(u)?.nombre || ''}${u.folio ? ' · ' + u.folio : ''}*`];
  const v = [u.marca, u.modelo, u.anio, u.color].filter(Boolean).join(' ');
  if (v) l.push(v);
  if (u.placa) l.push(`Placa: ${u.placa}`);
  if (vin && u.vin) l.push(`VIN: ${u.vin}`);
  if (u.num_orden) l.push(`Orden: ${u.num_orden}`);
  l.push(`Ingreso: ${fFecha(u.fecha_ingreso)}`);
  if (u.notas) l.push(`Daños: ${u.notas}`);
  return l.join('\n');
}
// Abre WhatsApp con el texto. En Android (Huawei incluido) se pide directo a la app con un "intent";
// si no está instalada, el navegador cae a la página de WhatsApp. En PC/iPhone sigue igual que antes.
function abrirWhatsApp(num, texto) {
  const q = (num ? `phone=${num}&` : '') + `text=${encodeURIComponent(texto)}`;
  const web = `https://api.whatsapp.com/send?${q}`;
  if (/Android/i.test(navigator.userAgent)) {
    location.href = `intent://send?${q}#Intent;scheme=whatsapp;S.browser_fallback_url=${encodeURIComponent(web)};end`;
    return;
  }
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
}
function compartirAvance(u, avances, fotos, { alta = false, archivos = [] } = {}) {
  const ag = agenciaDe(u);
  if (alta) fotos = archivos.map((b, i) => ({ blob: b, url: URL.createObjectURL(b), i }));
  const puedeArchivos = !!navigator.canShare?.({ files: [new File([''], 'x.jpg', { type: 'image/jpeg' })] });
  const m = abrirModal(`<h2>${alta ? 'Enviar alta a WhatsApp' : 'Compartir avance'}</h2>
    <div class="fila">${alta ? '' : '<label class="check"><input type="checkbox" id="c-todos"> Incluir todos los avances</label>'}
      <label class="check"><input type="checkbox" id="c-vin" ${alta ? '' : 'checked'}> Incluir VIN</label></div>
    ${fotos.length ? `<div class="separa"><b>Fotos</b> <span class="tenue chica">(toca para quitar o agregar)</span>
      <div class="galeria-wa">${fotos.map((x, i) => `<label class="foto-wa"><input type="checkbox" data-fwa="${i}" ${alta || i < 6 ? 'checked' : ''}>${alta ? `<img src="${x.url}" alt="">` : `<img data-foto="${x.id}" alt="">`}</label>`).join('')}</div></div>` : ''}
    ${fotos.length && !puedeArchivos ? '<div class="alerta separa">Desde aquí solo se manda el texto. Para mandar también las fotos abre la app en el celular con la dirección https.</div>' : ''}
    <label class="separa">Mensaje (puedes editarlo)<textarea id="c-texto" class="mensaje-compartir"></textarea></label>
    <div class="rejilla separa">
      <label>WhatsApp (número)<input id="c-wa" type="tel" placeholder="Ej. 8112345678" value="${alta ? '' : esc(ag?.whatsapp || '')}"></label>
      <label ${alta ? 'hidden' : ''}>Correo<input id="c-correo" type="email" placeholder="correo@agencia.com" value="${esc(ag?.correo || '')}"></label></div>
    <p class="tenue chica">Si dejas el número vacío, WhatsApp te deja elegir el contacto o grupo. El número y correo de cada agencia se ponen en Configuración → Agencias.</p>
    <div class="fila fin separa">
      <button class="boton" id="c-copiar">Copiar</button>
      ${alta ? '<button class="boton" id="c-cerrar">Ahora no</button>' : '<button class="boton" id="c-mail">Correo</button>'}
      <button class="boton ${puedeArchivos && fotos.length ? '' : 'verde'}" id="c-whats">${puedeArchivos && fotos.length ? 'Solo texto' : 'Abrir WhatsApp'}</button>
      ${puedeArchivos ? '<button class="boton verde" id="c-compartir">Enviar con fotos</button>' : ''}</div>`);
  activarFotos(m);
  const ta = $('#c-texto', m);
  const generar = () => (ta.value = alta ? textoAlta(u, { vin: $('#c-vin', m).checked }) : textoAvance(u, avances, { todos: $('#c-todos', m).checked, vin: $('#c-vin', m).checked }));
  generar();
  if ($('#c-todos', m)) $('#c-todos', m).onchange = generar;
  if (alta) {
    $('#c-cerrar', m).onclick = cerrarModal;
    m.addEventListener('close', () => fotos.forEach((x) => URL.revokeObjectURL(x.url)), { once: true });
  }
  $('#c-vin', m).onchange = generar;
  // Las fotos se preparan al abrir, para que el menú de compartir salga al primer toque.
  const listas = new Map();
  const cargar = (i) => {
    if (alta) return Promise.resolve(new File([fotos[i].blob], `foto${i + 1}.jpg`, { type: 'image/jpeg' }));
    // Con tope de 25 s: si una foto no baja (mala señal), se manda sin ella en vez de quedarse trabado.
    if (!listas.has(i)) listas.set(i, Promise.race([
      urlFoto(fotos[i].id).then((url) => url && fetch(url).then((r) => r.blob()))
        .then((b) => (b ? new File([b], `foto${i + 1}.jpg`, { type: b.type || 'image/jpeg' }) : null)).catch(() => null),
      new Promise((ok) => setTimeout(() => ok(null), 25000)),
    ]));
    return listas.get(i);
  };
  const btnComp = $('#c-compartir', m);
  const elegidas = () => $$('[data-fwa]', m).filter((x) => x.checked).map((x) => cargar(+x.dataset.fwa));
  // El botón espera a que las fotos estén listas: así el menú se abre al instante del toque
  // (en Android, si pasa mucho entre el toque y el menú, el sistema lo bloquea y parece trabado).
  let turno = 0;
  const preparar = async () => {
    if (!btnComp) return;
    const yo = ++turno;
    btnComp.disabled = true; btnComp.textContent = 'Preparando fotos…';
    await Promise.all(elegidas());
    if (yo === turno) { btnComp.disabled = false; btnComp.textContent = 'Enviar con fotos'; }
  };
  if (puedeArchivos) preparar();
  m.addEventListener('change', (e) => { if (puedeArchivos && e.target.matches('[data-fwa]')) preparar(); });
  btnComp?.addEventListener('click', async (ev) => {
    const files = (await Promise.all(elegidas())).filter(Boolean);
    const datos = { text: ta.value, ...(files.length ? { files } : {}) };
    if (files.length && navigator.canShare && !navigator.canShare(datos)) {
      aviso('Este equipo no deja mandar esas fotos juntas. Quita algunas o usa "Solo texto".', 'roja');
      return;
    }
    try {
      await navigator.share(datos);
      cerrarModal();
    } catch (err) {
      if (err.name === 'AbortError') return; // cerró el menú
      if (err.name === 'NotAllowedError') { ev.target.textContent = 'Toca otra vez para enviar'; return; }
      aviso('No se pudo abrir el menú de compartir: ' + err.message, 'roja');
    }
  });
  $('#c-copiar', m).onclick = async () => {
    try { await navigator.clipboard.writeText(ta.value); } catch { ta.select(); document.execCommand('copy'); }
    aviso('Mensaje copiado. Pégalo en WhatsApp o en el correo.', 'ok');
  };
  $('#c-whats', m).onclick = () => {
    let num = $('#c-wa', m).value.replace(/\D/g, '');
    if (num.length === 10) num = '52' + num;
    abrirWhatsApp(num, ta.value);
  };
  if ($('#c-mail', m)) $('#c-mail', m).onclick = () => {
    const asunto = `Avance ${ag?.nombre || ''} ${u.folio || ''} ${u.modelo || ''} ${u.placa || ''}`.replace(/\s+/g, ' ').trim();
    location.href = `mailto:${encodeURIComponent($('#c-correo', m).value.trim())}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(ta.value.replace(/\*/g, ''))}`;
  };
}

function editarUnidad(u, alTerminar) {
  const campo = (n, t, extra = '') => `<label>${t}<input name="${n}" value="${esc(u[n] ?? '')}" ${extra}></label>`;
  const m = abrirModal(`<h2>Editar datos</h2><form id="f-ed" class="rejilla">
    <label>Agencia<select name="agencia_id">${opcionesAgencias(u.agencia_id)}</select></label>
    ${campo('folio', 'Folio')}${campo('num_orden', 'No. de orden')}${campo('tipo', 'Tipo')}${campo('placa', 'Placa')}${campo('vin', 'VIN', 'maxlength="17"')}
    ${campo('marca', 'Marca')}${campo('modelo', 'Modelo')}${campo('anio', 'Año', 'inputmode="numeric"')}${campo('color', 'Color')}
    ${campo('cliente', 'Cliente')}${campo('telefono_cliente', 'Teléfono', 'inputmode="tel"')}
    <label>Ingresó<input type="date" name="fecha_ingreso" value="${esc(u.fecha_ingreso || '')}"></label>
    <label>Entregada<input type="date" name="fecha_entrega" value="${esc(u.fecha_entrega || '')}"></label>
    <label class="ancho">Notas / daños<textarea name="notas">${esc(u.notas || '')}</textarea></label>
    <div class="fila fin ancho"><button type="button" class="boton" data-cancelar>Cancelar</button><button class="boton primario">Guardar</button></div></form>`);
  $('[data-cancelar]', m).onclick = cerrarModal;
  $('#f-ed', m).addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const d = datosForm(ev.target);
    const ag = D.agencias.get(d.agencia_id);
    d.folio = normalizarFolio(d.folio, ag?.prefijo_folio, ag?.digitos_folio);
    d.placa = normalizarPlaca(d.placa);
    d.vin = d.vin.toUpperCase();
    d.anio = d.anio ? Number(d.anio) || null : '';
    const c = cambiosDe(u, d);
    if (!Object.keys(c).length) return cerrarModal();
    await guardar('unidades', { id: u.id, ...c });
    cerrarModal(); aviso('Datos guardados.', 'ok'); alTerminar?.();
  });
}

function editarFactura(u, alTerminar) {
  const f = D.facturas.get(u.id) || {};
  const v = (n) => esc(f[n] ?? '');
  const m = abrirModal(`<h2>Facturación y pago</h2><form id="f-fac" class="rejilla">
    <label class="check"><input type="checkbox" name="oc_recibida" ${f.oc_recibida ? 'checked' : ''}> Orden de compra recibida</label>
    <label class="check"><input type="checkbox" name="facturada" ${f.facturada ? 'checked' : ''}> Facturada</label>
    <label>Folio de factura<input name="folio_factura" value="${v('folio_factura')}"></label>
    <label>Fecha de factura<input type="date" name="fecha_factura" value="${v('fecha_factura')}"></label>
    <label>Subtotal<input name="subtotal" inputmode="decimal" value="${v('subtotal')}"></label>
    <label>IVA<input name="iva" inputmode="decimal" value="${v('iva')}"></label>
    <label>Total<input name="total" inputmode="decimal" value="${v('total')}"></label>
    <label>Subida al portal<input type="date" name="fecha_portal" value="${v('fecha_portal')}"></label>
    <label>Días de crédito<input name="dias_credito" inputmode="numeric" value="${v('dias_credito')}" placeholder="${agenciaDe(u)?.dias_credito ?? 30} (agencia)"></label>
    <label class="check"><input type="checkbox" name="pagada" ${f.pagada ? 'checked' : ''}> Pagada</label>
    <label>Fecha de pago<input type="date" name="fecha_pago" value="${v('fecha_pago')}"></label>
    <label>Monto pagado<input name="monto_pagado" inputmode="decimal" value="${v('monto_pagado')}"></label>
    <label>Folio complemento (CRP)<input name="complemento_folio" value="${v('complemento_folio')}"></label>
    <label>Fecha complemento<input type="date" name="fecha_complemento" value="${v('fecha_complemento')}"></label>
    <label class="ancho">Notas<textarea name="notas">${v('notas')}</textarea></label>
    <div class="fila fin ancho"><button type="button" class="boton" data-cancelar>Cancelar</button><button class="boton primario">Guardar</button></div></form>`);
  $('[data-cancelar]', m).onclick = cerrarModal;
  const form = $('#f-fac', m);
  form.subtotal.addEventListener('change', () => {
    const s = Number(form.subtotal.value.replace(/[$,]/g, ''));
    if (s && !form.iva.value) form.iva.value = (s * 0.16).toFixed(2);
    if (s && !form.total.value) form.total.value = (s * 1.16).toFixed(2);
  });
  form.pagada.addEventListener('change', () => {
    if (form.pagada.checked) { form.fecha_pago.value ||= hoyISO(); form.monto_pagado.value ||= form.total.value; }
  });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const d = datosForm(form);
    for (const k of ['subtotal', 'iva', 'total', 'monto_pagado']) d[k] = d[k] === '' ? '' : Number(String(d[k]).replace(/[$,]/g, ''));
    d.dias_credito = d.dias_credito === '' ? '' : parseInt(d.dias_credito, 10);
    if (Object.values(d).some((x) => typeof x === 'number' && Number.isNaN(x))) return aviso('Revisa los importes: solo números.', 'roja');
    const c = cambiosDe(f, d);
    if (!Object.keys(c).length) return cerrarModal();
    await guardar('facturas', { unidad_id: u.id, ...c }, D.facturas.has(u.id) ? 'cambio' : 'nuevo');
    cerrarModal(); aviso('Facturación guardada.', 'ok'); alTerminar?.();
  });
}

// ================= REGISTRAR INGRESO =================
function vistaNueva() {
  if (!puede('editar')) { app.innerHTML = '<div class="panel vacio">Tu usuario no puede registrar ingresos.</div>'; return; }
  const inicial = estatusOrdenados().find((e) => e.tipo === 'inicio' && e.activo !== false) || estatusOrdenados()[0];
  app.innerHTML = `<a href="#/" class="tenue" data-atras>← Regresar</a><h1 class="separa">Registrar ingreso</h1>
    <section class="panel"><h2>1. ¿De qué agencia?</h2>
      <div class="mosaico-agencias" id="fichas">${vivos('agencias').filter((a) => a.activa !== false).sort((a, b) => a.nombre.localeCompare(b.nombre))
        .map((a) => `<button type="button" class="ficha-agencia" data-ag="${a.id}">${esc(a.nombre)}</button>`).join('')}</div></section>
    <form id="f-nueva" class="panel rejilla separa" novalidate>
      <input type="hidden" name="agencia_id">
      <label>Placa *<input name="placa" class="grande mayus" autocomplete="off"></label>
      <div id="previa" class="ancho"></div>
      <label>Folio *<input name="folio" class="grande mayus" autocomplete="off"></label>
      <label>No. de orden<input name="num_orden" autocomplete="off"></label>
      <label>Tipo<select name="tipo"><option>Siniestro</option><option>Garantía</option><option>Particular</option><option>Otro</option></select></label>
      <label>VIN<input name="vin" class="mayus" maxlength="17" autocomplete="off"></label>
      <label>Marca<input name="marca"></label><label>Modelo<input name="modelo"></label>
      <label>Año<input name="anio" inputmode="numeric" maxlength="4"></label><label>Color<input name="color"></label>
      <label>Cliente<input name="cliente"></label><label>Teléfono<input name="telefono_cliente" inputmode="tel"></label>
      <label>Fecha de ingreso<input type="date" name="fecha_ingreso" value="${hoyISO()}" required></label>
      <label>Estatus inicial<select name="estatus_id">${opcionesEstatus(inicial?.id)}</select></label>
      <label class="ancho">Daños / notas<textarea name="notas"></textarea></label>
      <div class="ancho"><b class="chica">Fotos de ingreso</b><div id="sel-fotos"></div></div>
      <div class="fila fin ancho"><label class="check"><input type="checkbox" id="enviar-wa"> Enviar alta a WhatsApp al guardar</label>
        <button class="boton primario grande">Guardar ingreso</button></div>
    </form>`;
  const f = $('#f-nueva');
  const selFotos = selectorFotos($('#sel-fotos'));
  $('#enviar-wa').checked = localStorage.getItem('enviar_wa_alta') !== '0';
  $('#enviar-wa').addEventListener('change', (e) => localStorage.setItem('enviar_wa_alta', e.target.checked ? '1' : '0'));
  $('#fichas').addEventListener('click', (e) => {
    const b = e.target.closest('.ficha-agencia');
    if (!b) return;
    const ag = D.agencias.get(b.dataset.ag);
    // Particulares llevan su propio formato (cliente, daños, gasolina, conceptos y PDF).
    if (/particular/i.test(ag?.nombre || '')) {
      const placa = normalizarPlaca(f.placa.value);
      location.hash = '#/particular/nueva' + (placa ? '?placa=' + encodeURIComponent(placa) : '');
      return;
    }
    $$('.ficha-agencia').forEach((x) => x.classList.toggle('elegida', x === b));
    f.agencia_id.value = b.dataset.ag;
    if (!f.placa.value) f.placa.focus();
  });
  f.addEventListener('input', (e) => e.target.classList.remove('falta'));
  f.placa.addEventListener('change', () => {
    const placa = normalizarPlaca(f.placa.value);
    const previa = vivos('unidades').filter((u) => u.placa === placa).sort((a, b) => String(b.fecha_ingreso).localeCompare(String(a.fecha_ingreso)))[0];
    $('#previa').innerHTML = previa ? `<div class="alerta">Esta placa ya vino el ${fFecha(previa.fecha_ingreso)} (${vehiculo(previa)}). <button type="button" class="boton chico" id="copiar">Copiar sus datos</button></div>` : '';
    $('#copiar')?.addEventListener('click', () => {
      for (const k of ['vin', 'marca', 'modelo', 'anio', 'color', 'cliente', 'telefono_cliente']) if (previa[k] && !f[k].value) f[k].value = previa[k];
    });
  });
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const d = datosForm(f);
    if (!d.agencia_id) { aviso('Elige la agencia.', 'roja'); return $('.ficha-agencia')?.focus(); }
    const ag = D.agencias.get(d.agencia_id);
    const u = {
      id: crypto.randomUUID(), agencia_id: d.agencia_id, folio: normalizarFolio(d.folio, ag?.prefijo_folio, ag?.digitos_folio) || null,
      num_orden: d.num_orden || null, tipo: d.tipo, vin: d.vin.toUpperCase() || null, placa: normalizarPlaca(d.placa) || null,
      marca: d.marca || null, modelo: d.modelo || null, anio: Number(d.anio) || null, color: d.color || null,
      cliente: d.cliente || null, telefono_cliente: d.telefono_cliente || null, fecha_ingreso: d.fecha_ingreso,
      estatus_id: d.estatus_id || null, notas: d.notas || null, origen: 'app', sin_piezas: false, archivada: false, borrado: false,
    };
    // Placa y folio son obligatorios (antes un Enter en la placa guardaba sin folio).
    const faltan = [['placa', 'Placa', u.placa], ['folio', 'Folio', u.folio]].filter(([, , v]) => !v);
    $$('.falta', f).forEach((x) => x.classList.remove('falta'));
    if (faltan.length) {
      faltan.forEach(([n]) => f[n].classList.add('falta'));
      f[faltan[0][0]].focus();
      return aviso(`Llena ${faltan.length > 1 ? 'los campos' : 'el campo'} ${faltan.map(([, t]) => t).join(' y ')} para registrar la unidad.`, 'roja');
    }
    if (f.dataset.guardando) return; // doble toque: no registrar dos veces
    const repetida = vivos('unidades').find((x) => x.folio === u.folio && x.agencia_id === u.agencia_id && enTaller(x));
    const archivosFoto = selFotos.archivos();
    if (!(await confirmarIngreso(u, archivosFoto.length, repetida))) return;
    f.dataset.guardando = '1';
    $$('button', f).forEach((b) => (b.disabled = true));
    try {
      await guardar('unidades', u, 'nuevo');
      await registrarAvance(u, u.estatus_id, u.fecha_ingreso, 'Ingreso');
      const reducidas = [];
      for (const a of archivosFoto) {
        const b = await reducirImagen(a);
        reducidas.push(b);
        await guardarFoto(u.id, b, a.name.replace(/\.\w+$/, '') + '.jpg', 'ingreso');
      }
      aviso(navigator.onLine ? 'Ingreso registrado.' : 'Ingreso guardado en el teléfono. Se sube cuando haya internet.', 'ok');
      // La ventana del alta se abre ya en la pantalla de la unidad (al cambiar de pantalla se cierran las ventanas).
      if ($('#enviar-wa').checked) window.addEventListener('hashchange', () => compartirAvance(u, [], [], { alta: true, archivos: reducidas }), { once: true });
      irReemplazando(`#/unidad/${u.id}`); // al regresar no vuelve al formulario ya guardado
    } catch (e) { aviso(e.message, 'roja'); delete f.dataset.guardando; $$('button', f).forEach((b) => (b.disabled = false)); }
  });
}

// Antes de guardar: resumen para revisar, con "Editar" (regresa al formulario) o "Listo" (guarda).
function confirmarIngreso(u, nFotos, repetida) {
  return new Promise((listo) => {
    const fila = (t, v) => (v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : '');
    const m = abrirModal(`<h2>Verifica que la información esté correcta</h2>
      ${repetida ? `<p class="alerta roja">Ya hay una unidad en el taller con el folio <b>${esc(u.folio)}</b> (${vehiculo(repetida)} <span class="mono">${esc(repetida.placa || '')}</span>).</p>` : ''}
      <dl class="datos separa">
        ${fila('Agencia', esc(D.agencias.get(u.agencia_id)?.nombre || ''))}
        ${fila('Placa', `<b class="mono grande-txt">${esc(u.placa)}</b>`)}${fila('Folio', `<b class="mono grande-txt">${esc(u.folio)}</b>`)}
        ${fila('No. de orden', esc(u.num_orden))}${fila('Tipo', esc(u.tipo))}${fila('VIN', u.vin && `<span class="mono">${esc(u.vin)}</span>`)}
        ${fila('Vehículo', [u.marca, u.modelo, u.anio, u.color].filter(Boolean).map(esc).join(' '))}
        ${fila('Cliente', esc([u.cliente, u.telefono_cliente].filter(Boolean).join(' · ')))}
        ${fila('Ingreso', fFecha(u.fecha_ingreso))}${fila('Estatus', esc(D.estatus.get(u.estatus_id)?.nombre || ''))}
        ${fila('Daños / notas', esc(u.notas))}${fila('Fotos', nFotos ? String(nFotos) : '')}
      </dl>
      <div class="fila fin separa"><button type="button" class="boton grande" id="ci-editar">Editar</button>
        <button type="button" class="boton primario grande" id="ci-listo">Listo</button></div>`);
    let hecho = false;
    const alCerrar = () => { if (!m.open) fin(false); }; // ✕ o tecla Esc (ignora el aviso tardío de una ventana anterior)
    const fin = (v) => { if (hecho) return; hecho = true; m.removeEventListener('close', alCerrar); listo(v); };
    $('#ci-editar', m).onclick = () => { fin(false); cerrarModal(); };
    $('#ci-listo', m).onclick = () => { fin(true); cerrarModal(); };
    m.addEventListener('close', alCerrar);
    $('#ci-editar', m).focus(); // un Enter de más regresa a editar, no guarda
  });
}

// ================= UNIDADES (búsqueda) =================
function vistaUnidades() {
  const p = new URLSearchParams(location.hash.split('?')[1] || '');
  app.innerHTML = `<div class="entre"><h1>Unidades</h1><button class="boton chico" data-excel>Descargar Excel</button></div>
    <div class="barra-filtros">
      <input type="search" id="u-buscar" placeholder="Buscar placa, folio, VIN, modelo, cliente…" value="${esc(p.get('q') || '')}">
      <select id="u-agencia"><option value="">Todas las agencias</option>${opcionesAgencias(p.get('agencia'))}</select>
      <select id="u-estado"><option value="taller">En el taller</option><option value="entregadas">Entregadas</option><option value="archivadas">Archivadas</option><option value="todas">Todas</option></select>
    </div><p class="conteo" id="u-conteo"></p><div class="tabla-caja"><table><thead><tr>
      <th>Folio</th><th>Agencia</th><th>Vehículo</th><th>Placa</th><th>Ingresó</th><th>Estatus</th><th>Pago</th></tr></thead><tbody id="u-filas"></tbody></table></div>`;
  const pintar = () => {
    const q = $('#u-buscar').value.trim().toLowerCase();
    const ag = $('#u-agencia').value;
    const est = $('#u-estado').value;
    const l = vivos('unidades')
      .filter((u) => est === 'todas' || (est === 'archivadas' ? u.archivada : !u.archivada && (est === 'taller' ? enTaller(u) : estatusDe(u)?.tipo === 'entregada')))
      .filter((u) => !ag || u.agencia_id === ag)
      .filter((u) => !q || [u.folio, u.placa, u.vin, u.marca, u.modelo, u.cliente, u.num_orden, D.facturas.get(u.id)?.folio_factura].some((v) => String(v || '').toLowerCase().includes(q)))
      .sort((a, b) => String(b.fecha_ingreso || '').localeCompare(String(a.fecha_ingreso || '')));
    $('#u-conteo').textContent = `${l.length} unidad${l.length === 1 ? '' : 'es'}${l.length > 300 ? ' (se muestran 300; usa la búsqueda)' : ''}`;
    $('#u-filas').innerHTML = l.slice(0, 300).map((u) => `<tr class="clic" data-id="${u.id}"><td class="mono">${esc(u.folio || '—')}</td><td>${esc(agenciaDe(u)?.nombre || '')}</td>
      <td>${vehiculo(u)}</td><td class="mono">${esc(u.placa || '')}</td><td>${fFecha(u.fecha_ingreso)}</td><td>${etiquetaEstatus(estatusDe(u))}</td><td>${estadoPago(u, D.facturas.get(u.id))}</td></tr>`).join('')
      || '<tr><td colspan="7" class="tenue">Sin resultados.</td></tr>';
  };
  $('#u-filas').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) location.hash = `#/unidad/${tr.dataset.id}`; });
  if (['taller', 'entregadas', 'archivadas', 'todas'].includes(p.get('estado'))) $('#u-estado').value = p.get('estado');
  // Los filtros quedan en la dirección: al regresar de una unidad se conservan.
  const recordar = () => ponerEnUrl('#/unidades', { q: $('#u-buscar').value.trim(), agencia: $('#u-agencia').value, estado: $('#u-estado').value === 'taller' ? '' : $('#u-estado').value });
  $('#u-buscar').addEventListener('input', () => { pintar(); recordar(); });
  $('#u-agencia').addEventListener('change', () => { pintar(); recordar(); });
  $('#u-estado').addEventListener('change', () => { pintar(); recordar(); });
  pintar();
  return pintar;
}

// ================= COBRANZA =================
function vistaCobranza() {
  const filas = vivos('facturas').filter((f) => f.facturada && !f.pagada).map((f) => ({ f, u: D.unidades.get(f.unidad_id) })).filter((x) => x.u && !x.u.borrado)
    .map((x) => ({ ...x, t: tentativaPago(x.u, x.f) })).sort((a, b) => String(a.t || '9').localeCompare(String(b.t || '9')));
  const total = filas.reduce((s, x) => s + Number(x.f.total || 0), 0);
  const vencido = filas.filter((x) => x.t && x.t < hoyISO()).reduce((s, x) => s + Number(x.f.total || 0), 0);
  const porAgencia = {};
  for (const x of filas) { const n = agenciaDe(x.u)?.nombre || 'Sin agencia'; porAgencia[n] = (porAgencia[n] || 0) + Number(x.f.total || 0); }
  app.innerHTML = `<div class="entre"><h1>Facturación y pagos</h1><div class="fila">${yo.rol === 'admin' ? '<button class="boton chico" data-xml>Subir XML de facturas</button>' : ''}<button class="boton chico" data-excel>Descargar Excel</button></div></div>
    <div class="tarjetas separa">
      <div class="tarjeta"><div class="cifra">${fDinero(total)}</div><div class="etiqueta">Por cobrar (${filas.length})</div></div>
      <div class="tarjeta"><div class="cifra">${fDinero(vencido)}</div><div class="etiqueta">Vencido</div></div>
      ${Object.entries(porAgencia).sort((a, b) => b[1] - a[1]).map(([n, v]) => `<div class="tarjeta"><div class="cifra">${fDinero(v)}</div><div class="etiqueta">${esc(n)}</div></div>`).join('')}
    </div>
    <div class="tabla-caja separa"><table><thead><tr><th>Agencia</th><th>Folio</th><th>Vehículo</th><th>Factura</th><th class="derecha">Total</th><th>Pago tentativo</th><th></th></tr></thead><tbody>
    ${filas.map(({ u, f, t }) => `<tr class="clic" data-id="${u.id}"><td>${esc(agenciaDe(u)?.nombre || '')}</td><td class="mono">${esc(u.folio || '')}</td><td>${vehiculo(u)}</td>
      <td class="mono">${esc(f.folio_factura || '')} <span class="tenue">${fFecha(f.fecha_factura)}</span></td><td class="derecha">${fDinero(f.total)}</td><td>${estadoPago(u, f)}</td>
      <td>${puede('editar') ? `<button class="boton chico" data-pagar="${u.id}">Marcar pagada</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="tenue">No hay facturas por cobrar.</td></tr>'}
    </tbody></table></div>`;
  app.querySelector('tbody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pagar]');
    if (b) { e.stopPropagation(); return editarFactura(D.unidades.get(b.dataset.pagar), vistaCobranza); }
    const tr = e.target.closest('tr[data-id]');
    if (tr) location.hash = `#/unidad/${tr.dataset.id}`;
  });
  return vistaCobranza;
}
