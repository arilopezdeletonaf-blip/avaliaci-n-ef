import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

/* ================= Utilidades ================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 2) => (n == null || n === '' || isNaN(n)) ? '—' : Number(n).toFixed(d).replace('.', ',');
const num = s => { if (s == null) return null; const t = String(s).trim().replace(',', '.'); if (t === '') return null; const n = Number(t); return isNaN(n) ? null : n; };
const hoxe = () => new Date().toLocaleDateString('sv-SE');
const dataGl = d => d ? new Date(d.length === 10 ? d + 'T12:00' : d).toLocaleDateString('gl-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const dataHoraGl = d => new Date(d).toLocaleString('gl-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const idade = (nac, ref) => { const a = new Date(nac), r = new Date(ref); let y = r.getFullYear() - a.getFullYear(); const m = r.getMonth() - a.getMonth(); if (m < 0 || (m === 0 && r.getDate() < a.getDate())) y--; return y; };
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { } } };

function toast(msg, bad = false) {
  const d = document.createElement('div'); d.textContent = msg; if (bad) d.className = 'bad';
  $('#toast').appendChild(d); setTimeout(() => d.remove(), bad ? 6000 : 3000);
}
const MENSAXES = {
  'Invalid login credentials': 'Correo ou contrasinal incorrectos.',
  'Email not confirmed': 'Aínda non confirmaches o correo. Revisa a túa caixa de entrada.',
  'User already registered': 'Xa existe unha conta con ese correo.',
};
const tradErr = e => MENSAXES[e?.message] || (e?.code === '23505' ? 'Xa existe un rexistro con eses datos.' : e?.code === '42501' ? 'Non tes permiso para facer isto.' : e?.message || String(e));
async function q(p) { const { data, error } = await p; if (error) { toast(tradErr(error), true); throw error; } return data; }

const ITEMS = [
  { k: 'puntualidade', h: 'Puntualidade', t: 'xesto' },
  { k: 'roupa_hixiene', h: 'Roupa e hixiene', t: 'tres' },
  { k: 'participacion_esforzo', h: 'Participación', t: 'tres' },
  { k: 'companeirismo_xogo_limpo', h: 'Compañeirismo', t: 'xesto' },
  { k: 'coidado_material', h: 'Material', t: 'xesto' },
  { k: 'respecto', h: 'Respecto', t: 'xesto' },
  { k: 'atencion_explicacions', h: 'Atención', t: 'tres' },
];
const SYM = { up: '👍', down: '👎', ok: '✓', blank: '☐', x: '✗' };
const PTS = { up: 1, down: 0, ok: 1, blank: .5, x: 0 };
const CYC = { xesto: ['up', 'down'], tres: ['ok', 'blank', 'x'] };
const defItems = () => Object.fromEntries(ITEMS.map(i => [i.k, CYC[i.t][0]]));
const notaDia = v => ITEMS.reduce((a, i) => a + PTS[v[i.k]], 0) / ITEMS.length * 10;

/* ================= Estado e arranque ================= */
const S = { session: null, uid: null, profe: null, alumno: null, cache: {} };

sb.auth.onAuthStateChange((ev, session) => {
  const prev = S.uid; S.session = session; S.uid = session?.user?.id ?? null;
  if (ev === 'INITIAL_SESSION' || prev !== S.uid) setTimeout(boot, 0);
});
window.addEventListener('hashchange', route);
$('#saír').addEventListener('click', () => sb.auth.signOut());

async function boot() {
  S.cache = {};
  if (!S.session) { S.profe = S.alumno = null; $('#top').hidden = true; return renderAuth(); }
  const [p, a] = await Promise.all([
    sb.from('profesores').select('*').eq('user_id', S.uid).maybeSingle(),
    sb.from('alumnos').select('*').eq('user_id', S.uid).maybeSingle(),
  ]);
  S.profe = p.data; S.alumno = a.data;
  if (!S.profe && !S.alumno) { $('#top').hidden = true; return renderOnboarding(); }
  $('#top').hidden = false;
  $('#who').textContent = S.profe ? S.profe.nome : S.alumno.nome_apelidos;
  route();
}

const RUTAS_PROFE = [['clase', 'Clase de hoxe', vClase], ['probas', 'Día de probas', vProbas], ['notas', 'Notas', vNotas], ['grupos', 'Grupos e alumnado', vGrupos], ['config', 'Configuración', vConfig]];
const RUTAS_ALUMNO = [['as-minas-notas', 'As miñas notas', vMinasNotas], ['unirse', 'Unirse a un grupo', vUnirse]];

function route() {
  if (!S.session || (!S.profe && !S.alumno)) return;
  const rutas = S.profe ? RUTAS_PROFE : RUTAS_ALUMNO;
  const id = location.hash.replace(/^#\/?/, '') || rutas[0][0];
  const r = rutas.find(x => x[0] === id) || rutas[0];
  $('#nav').innerHTML = rutas.map(([k, t]) => `<a href="#/${k}" ${k === r[0] ? 'aria-current="page"' : ''}>${t}</a>`).join('');
  const v = $('#view'); v.innerHTML = '<p class="muted">Cargando…</p>';
  r[2](v).catch(e => { console.error(e); v.innerHTML = `<div class="panel"><p>Non se puido cargar esta pantalla.</p><p class="note">${esc(tradErr(e))}</p></div>`; });
}

/* ================= Acceso ================= */
function renderAuth(modo = 'entrar') {
  const v = $('#view');
  v.innerHTML = `<div class="auth panel">
    <h1>Avaliación <span style="color:var(--accent)">EF</span></h1>
    <p class="muted" style="margin:0">Avaliación continua de Educación Física.</p>
    <div class="seg" role="group">
      <button data-m="entrar" aria-pressed="${modo === 'entrar'}">Entrar</button>
      <button data-m="crear" aria-pressed="${modo === 'crear'}">Crear conta</button>
    </div>
    <form id="f" class="panel" style="padding:0;border:0">
      ${modo === 'crear' ? `<div class="seg" role="group" aria-label="Rol">
        <button type="button" data-rol="profe" aria-pressed="true">Son profe</button>
        <button type="button" data-rol="alumno" aria-pressed="false">Son alumno/a</button></div>` : ''}
      <label class="f">Correo<input type="email" name="email" required autocomplete="email"></label>
      <label class="f">Contrasinal<input type="password" name="pw" required minlength="6" autocomplete="${modo === 'crear' ? 'new-password' : 'current-password'}"></label>
      <button class="btn">${modo === 'crear' ? 'Crear conta' : 'Entrar'}</button>
    </form>
    <p class="note" id="msg"></p>
  </div>`;
  $$('[data-m]', v).forEach(b => b.onclick = () => renderAuth(b.dataset.m));
  let rol = 'profe';
  $$('[data-rol]', v).forEach(b => b.onclick = () => { rol = b.dataset.rol; $$('[data-rol]', v).forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('#f', v).onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target), email = fd.get('email').trim(), password = fd.get('pw');
    const btn = $('button.btn', e.target); btn.disabled = true;
    try {
      if (modo === 'entrar') {
        const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error;
      } else {
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { rol }, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        if (!data.session) $('#msg', v).innerHTML = '<b>Conta creada.</b> Enviámosche un correo: preme a ligazón para confirmala e despois entra.';
      }
    } catch (err) { $('#msg', v).textContent = tradErr(err); }
    btn.disabled = false;
  };
}

function renderOnboarding() {
  const v = $('#view');
  let rol = S.session.user.user_metadata?.rol === 'alumno' ? 'alumno' : 'profe';
  const draw = () => {
    v.innerHTML = `<div class="auth panel" style="max-width:520px">
      <h2>Completa o teu perfil</h2>
      <div class="seg" role="group"><button data-rol="profe" aria-pressed="${rol === 'profe'}">Son profe</button><button data-rol="alumno" aria-pressed="${rol === 'alumno'}">Son alumno/a</button></div>
      <form id="f" class="panel" style="padding:0;border:0">${rol === 'profe' ? `
        <label class="f">DNI<input name="dni" required></label>
        <label class="f">Nome e apelidos<input name="nome" required></label>
        <div class="row"><label class="f" style="flex:1">Data de nacemento<input type="date" name="nac"></label>
        <label class="f" style="flex:1">Teléfono<input name="tel" inputmode="tel"></label></div>`
        : `
        <label class="f">Código de clase (dáchelo o teu profe)<input name="codigo" required maxlength="12" style="text-transform:uppercase;font-family:var(--f-mono);letter-spacing:.1em"></label>
        <label class="f">Nº de expediente<input name="exp" required></label>
        <label class="f">Nome e apelidos<input name="nome" required></label>
        <div class="row"><label class="f" style="flex:1">Data de nacemento<input type="date" name="nac" required></label>
        <label class="f" style="flex:1">Sexo (para o baremo)<select name="sexo" required><option value="">—</option><option value="F">Rapaza</option><option value="M">Rapaz</option></select></label></div>`}
        <button class="btn">Gardar</button>
      </form>
      <p class="note">Sesión iniciada como ${esc(S.session.user.email)} · <a href="#" id="out">saír</a></p></div>`;
    $$('[data-rol]', v).forEach(b => b.onclick = () => { rol = b.dataset.rol; draw(); });
    $('#out', v).onclick = e => { e.preventDefault(); sb.auth.signOut(); };
    $('#f', v).onsubmit = async e => {
      e.preventDefault(); const f = new FormData(e.target);
      if (rol === 'profe') {
        await q(sb.from('profesores').insert({ dni: f.get('dni').trim().toUpperCase(), nome: f.get('nome').trim(), correo: S.session.user.email, data_nacemento: f.get('nac') || null, telefono: f.get('tel') || null, user_id: S.uid }));
      } else {
        await q(sb.rpc('unirse_clase', { p_codigo: f.get('codigo'), p_expediente: f.get('exp'), p_nome: f.get('nome'), p_data_nacemento: f.get('nac'), p_sexo: f.get('sexo'), p_correo: S.session.user.email }));
      }
      toast('Perfil gardado'); boot();
    };
  };
  draw();
}

/* ================= Datos compartidos ================= */
async function cached(k, fn) { if (!(k in S.cache)) S.cache[k] = await fn(); return S.cache[k]; }
const catalogo = () => cached('cat', async () => {
  const [probas, tipos, trimestres, avaliacions] = await Promise.all([
    q(sb.from('probas').select('*').order('nome_proba')),
    q(sb.from('tipo_resultado').select('*')),
    q(sb.from('trimestres').select('*').order('curso_academico', { ascending: false }).order('numero')),
    q(sb.from('avaliacions').select('*')),
  ]);
  return { probas, tipos: Object.fromEntries(tipos.map(t => [t.medida, t])), trimestres, avaliacions };
});
const meusGrupos = () => cached('grupos', () => q(sb.from('codigos_clase').select('*').eq('dni_profe', S.profe.dni).order('curso_academico', { ascending: false }).order('grupo')));
async function alumnosGrupo(g) {
  const r = await q(sb.from('rexistra').select('expediente, alumnos(*)').eq('dni_profe', S.profe.dni).eq('curso_academico', g.curso_academico).eq('grupo', g.grupo));
  return r.map(x => x.alumnos).filter(Boolean).sort((a, b) => a.nome_apelidos.localeCompare(b.nome_apelidos, 'gl'));
}
const gKey = g => `${g.curso_academico}|${g.grupo}`;
function trimestreDe(data, trimestres) { return trimestres.find(t => data >= t.data_inicio && data <= t.data_fin); }

async function selectorGrupo(el, onChange) {
  const gs = await meusGrupos();
  if (!gs.length) { el.innerHTML = `<div class="panel"><p>Aínda non tes grupos.</p><p><a class="btn" href="#/grupos">Crear o primeiro grupo</a></p></div>`; return null; }
  const saved = store.get('grupo'); let g = gs.find(x => gKey(x) === saved) || gs[0];
  el.innerHTML = `<label class="f">Grupo<select id="selG">${gs.map(x => `<option value="${esc(gKey(x))}" ${x === g ? 'selected' : ''}>${esc(x.grupo)} · ${esc(x.curso)} · ${esc(x.curso_academico)}</option>`).join('')}</select></label>`;
  $('#selG', el).onchange = e => { g = gs.find(x => gKey(x) === e.target.value); store.set('grupo', gKey(g)); onChange(g); };
  return g;
}

/* ================= PROFE · Clase de hoxe ================= */
async function vClase(v) {
  v.innerHTML = `<div class="panel no-print">
    <div class="row"><div id="g"></div>
      <label class="f">Data e hora<input type="datetime-local" id="dh" step="900"></label>
      <label class="f" style="flex:1;min-width:160px">Obxectivo<input id="obx" placeholder="p. ex. Resistencia e xogos"></label>
      <label class="f">Lugar<input id="lug" placeholder="Pista, ximnasio…" list="lugares"></label>
      <label class="f">Profe de apoio<select id="apoio"><option value="">Ningún</option></select></label>
    </div>
    <datalist id="lugares"><option>Pista</option><option>Ximnasio</option><option>Patio</option><option>Aula</option></datalist>
    <p class="note" id="estado"></p>
  </div>
  <div class="panel"><div class="row" style="justify-content:space-between"><h2>Rexistro diario</h2><button class="btn" id="gardar">Gardar clase</button></div>
    <p class="note">Por defecto todo está ben. <b>Só tes que tocar o que falla.</b> Toca un símbolo para cambialo ou marca «Faltou».</p>
    <div id="taboa"></div></div>
  <div class="panel"><h3>Clases anteriores deste grupo</h3><div id="hist"></div></div>`;
  const d = new Date(); d.setMinutes(0, 0, 0);
  $('#dh', v).value = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const profes = await q(sb.from('profesores').select('dni,nome').neq('dni', S.profe.dni).order('nome'));
  $('#apoio', v).insertAdjacentHTML('beforeend', profes.map(p => `<option value="${esc(p.dni)}">${esc(p.nome)}</option>`).join(''));

  let g, alumnos = [], filas = {};
  const iso = () => new Date($('#dh', v).value).toISOString();

  async function cargar() {
    if (!g || !$('#dh', v).value) return;
    alumnos = await alumnosGrupo(g);
    const [cl] = await q(sb.from('clases_diarias').select('*, imparte(dni_profe,funcion), asisten_a(*)').eq('grupo', g.grupo).eq('data_hora', iso()));
    filas = {};
    alumnos.forEach(a => {
      const r = cl?.asisten_a.find(x => x.expediente === a.expediente);
      filas[a.expediente] = { absent: !!cl && !r, v: r ? Object.fromEntries(ITEMS.map(i => [i.k, r[i.k]])) : defItems() };
    });
    $('#obx', v).value = cl?.obxectivo || ''; $('#lug', v).value = cl?.lugar || '';
    $('#apoio', v).value = cl?.imparte.find(x => x.funcion === 'Apoio')?.dni_profe || '';
    $('#estado', v).innerHTML = cl ? '<span class="badge ok">Clase xa gardada</span> Podes modificala e gardar de novo.' : 'Clase nova: aínda non está gardada.';
    debuxar(); historial();
  }
  function debuxar() {
    if (!alumnos.length) { $('#taboa', v).innerHTML = `<p class="empty">Este grupo aínda non ten alumnado. Dálles o código <span class="code">${esc(g.codigo)}</span> para que se unan.</p>`; return; }
    $('#taboa', v).innerHTML = `<div class="scroll"><table><thead><tr><th>Alumno/a</th><th>Asistencia</th>${ITEMS.map(i => `<th>${i.h}</th>`).join('')}<th>Nota do día</th></tr></thead><tbody>
      ${alumnos.map(a => { const f = filas[a.expediente]; return `<tr class="${f.absent ? 'absent' : ''}"><td class="name">${esc(a.nome_apelidos)}</td>
        <td class="abs"><button class="abs-btn" data-abs="${esc(a.expediente)}" aria-pressed="${f.absent}">${f.absent ? 'Faltou' : 'Presente'}</button></td>
        ${ITEMS.map(i => `<td><button class="cell-btn v-${f.v[i.k]}" data-e="${esc(a.expediente)}" data-k="${i.k}" ${f.absent ? 'disabled' : ''} aria-label="${i.h}: ${f.v[i.k]}">${SYM[f.v[i.k]]}</button></td>`).join('')}
        <td><span class="calc">${f.absent ? '—' : fmt(notaDia(f.v), 1)}</span></td></tr>`; }).join('')}</tbody></table></div>
      <p class="note">Nota do día: 1 punto por 👍 ou ✓, medio por ☐ e 0 por 👎 ou ✗, sobre 10. Se alguén falta, non se garda a súa fila.</p>`;
    $$('.cell-btn', v).forEach(b => b.onclick = () => { const f = filas[b.dataset.e], it = ITEMS.find(i => i.k === b.dataset.k), c = CYC[it.t]; f.v[it.k] = c[(c.indexOf(f.v[it.k]) + 1) % c.length]; debuxar(); });
    $$('.abs-btn', v).forEach(b => b.onclick = () => { filas[b.dataset.abs].absent = !filas[b.dataset.abs].absent; debuxar(); });
  }
  async function historial() {
    const cs = await q(sb.from('clases_diarias').select('data_hora,obxectivo,lugar,asisten_a(count)').eq('grupo', g.grupo).order('data_hora', { ascending: false }).limit(12));
    $('#hist', v).innerHTML = cs.length ? `<div class="scroll"><table><thead><tr><th>Data</th><th>Obxectivo</th><th>Lugar</th><th>Asistiron</th></tr></thead><tbody>${cs.map(c => `<tr class="clickable" data-dh="${esc(c.data_hora)}"><td>${dataHoraGl(c.data_hora)}</td><td>${esc(c.obxectivo || '')}</td><td>${esc(c.lugar || '')}</td><td>${c.asisten_a[0]?.count ?? 0}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Aínda non hai clases gardadas.</p>';
    $$('#hist tr[data-dh]', v).forEach(tr => tr.onclick = () => { const d = new Date(tr.dataset.dh); $('#dh', v).value = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); cargar(); scrollTo({ top: 0, behavior: 'smooth' }); });
  }
  $('#gardar', v).onclick = async () => {
    if (!alumnos.length) return;
    const b = $('#gardar', v); b.disabled = true;
    try {
      const dh = iso(), grupo = g.grupo;
      await q(sb.from('clases_diarias').upsert({ data_hora: dh, grupo, obxectivo: $('#obx', v).value || null, lugar: $('#lug', v).value || null }));
      await q(sb.from('imparte').upsert({ dni_profe: S.profe.dni, data_hora: dh, grupo, funcion: 'Titular' }));
      await q(sb.from('imparte').delete().eq('data_hora', dh).eq('grupo', grupo).eq('funcion', 'Apoio'));
      const ap = $('#apoio', v).value; if (ap) await q(sb.from('imparte').upsert({ dni_profe: ap, data_hora: dh, grupo, funcion: 'Apoio' }));
      const pres = alumnos.filter(a => !filas[a.expediente].absent), aus = alumnos.filter(a => filas[a.expediente].absent).map(a => a.expediente);
      if (pres.length) await q(sb.from('asisten_a').upsert(pres.map(a => ({ expediente: a.expediente, data_hora: dh, grupo, ...filas[a.expediente].v }))));
      if (aus.length) await q(sb.from('asisten_a').delete().eq('data_hora', dh).eq('grupo', grupo).in('expediente', aus));
      toast(`Clase gardada · ${pres.length} presentes${aus.length ? `, ${aus.length} faltas` : ''}`);
      cargar();
    } finally { b.disabled = false; }
  };
  $('#dh', v).onchange = cargar;
  g = await selectorGrupo($('#g', v), x => { g = x; cargar(); });
  if (!g) { v.innerHTML = $('#g', v).innerHTML; return; }
  cargar();
}

/* ================= PROFE · Día de probas ================= */
async function vProbas(v) {
  const cat = await catalogo();
  if (!cat.probas.length) { v.innerHTML = `<div class="panel"><p>Aínda non hai probas. Créaas en <a href="#/config">Configuración</a>.</p></div>`; return; }
  let proba = cat.probas.find(p => p.nome_proba === store.get('proba')) || cat.probas[0];
  v.innerHTML = `<div class="panel no-print"><div class="row"><div id="g"></div>
    <label class="f">Proba<select id="pr">${cat.probas.map(p => `<option ${p === proba ? 'selected' : ''}>${esc(p.nome_proba)}</option>`).join('')}</select></label>
    <label class="f">Data da proba<input type="date" id="dt" value="${hoxe()}"></label></div>
    <p class="note" id="info"></p></div>
    <div class="panel"><div class="row" style="justify-content:space-between"><h2>Marcas</h2><button class="btn" id="gardar">Gardar marcas</button></div><div id="taboa"></div></div>`;
  let g, alumnos = [], marcas = {}, notas = {};
  const t = () => cat.tipos[proba.medida];
  const marcaConta = arr => { const xs = arr.map(num).filter(x => x != null); if (!xs.length) return null; if (proba.marca_que_conta === 'Media') return xs.reduce((a, b) => a + b, 0) / xs.length; return t().mellor_resultado === 'Maior' ? Math.max(...xs) : Math.min(...xs); };

  async function cargar() {
    if (!g) return;
    const data = $('#dt', v).value; alumnos = await alumnosGrupo(g);
    const ex = alumnos.map(a => a.expediente);
    const tr = trimestreDe(data, cat.trimestres);
    $('#info', v).innerHTML = `${esc(proba.tipo)} · <b>${proba.intentos_permitidos} ${proba.intentos_permitidos === 1 ? 'intento' : 'intentos'}</b> · conta ${proba.marca_que_conta === 'Media' ? 'a media' : 'o mellor intento'} · ${esc(proba.medida)} en ${esc(t().unidade)} (${t().mellor_resultado === 'Maior' ? 'maior' : 'menor'} é mellor)` + (tr ? ` · ${tr.numero}º trimestre ${esc(tr.curso_academico)}` : ' · <span class="badge bad">a data non está dentro de ningún trimestre</span>');
    marcas = {}; notas = {};
    if (ex.length) {
      const rs = await q(sb.from('realizan').select('*').eq('nome_proba', proba.nome_proba).eq('data', data).in('expediente', ex));
      rs.forEach(r => { (marcas[r.expediente] ??= [])[r.n_intento - 1] = String(r.marca).replace('.', ','); });
      if (tr) (await q(sb.from('v_nota_proba').select('expediente,nota,marca').eq('nome_proba', proba.nome_proba).eq('curso_academico', tr.curso_academico).eq('trimestre', tr.numero).in('expediente', ex))).forEach(n => notas[n.expediente] = n);
    }
    debuxar();
  }
  function debuxar() {
    if (!alumnos.length) { $('#taboa', v).innerHTML = '<p class="empty">Este grupo aínda non ten alumnado.</p>'; return; }
    const data = $('#dt', v).value, u = t().unidade.slice(0, 3);
    $('#taboa', v).innerHTML = `<div class="scroll"><table><thead><tr><th>Alumno/a</th><th>Idade · sexo</th><th>Intentos</th><th>Marca que conta hoxe</th><th>Nota no trimestre</th></tr></thead><tbody>
      ${alumnos.map(a => { const m = marcas[a.expediente] || [], n = notas[a.expediente]; return `<tr><td class="name">${esc(a.nome_apelidos)}</td><td>${idade(a.data_nacemento, data)} · ${a.sexo === 'F' ? 'rapaza' : 'rapaz'}</td>
        <td>${Array.from({ length: proba.intentos_permitidos }, (_, i) => `<label class="att"><input inputmode="decimal" data-e="${esc(a.expediente)}" data-i="${i}" value="${esc(m[i] || '')}" aria-label="Intento ${i + 1} de ${esc(a.nome_apelidos)}"><span>${esc(u)}</span></label>`).join('')}</td>
        <td><span class="calc" id="mc-${esc(a.expediente)}">${fmt(marcaConta(m))}</span></td>
        <td>${n ? (n.nota == null ? '<span class="badge bad" title="Falta o baremo para esa idade e sexo">sen baremo</span>' : `<span class="calc big">${fmt(n.nota, 1)}</span>`) : '<span class="muted">—</span>'}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="note">A nota do trimestre calcúlase co baremo (idade na data da proba e sexo) despois de gardar. As caixas baleiras non se gardan.</p>`;
    $$('.att input', v).forEach(inp => inp.oninput = () => { const e = inp.dataset.e; (marcas[e] ??= [])[+inp.dataset.i] = inp.value; $(`#mc-${CSS.escape(e)}`, v).textContent = fmt(marcaConta(marcas[e])); });
  }
  $('#gardar', v).onclick = async () => {
    const data = $('#dt', v).value, ex = alumnos.map(a => a.expediente); if (!ex.length) return;
    const malas = []; const filas = [];
    alumnos.forEach(a => (marcas[a.expediente] || []).forEach((s, i) => { if (s == null || String(s).trim() === '') return; const n = num(s); if (n == null) malas.push(a.nome_apelidos); else filas.push({ expediente: a.expediente, nome_proba: proba.nome_proba, data, n_intento: i + 1, marca: n }); }));
    if (malas.length) return toast(`Revisa as marcas de: ${malas.join(', ')}`, true);
    const b = $('#gardar', v); b.disabled = true;
    try {
      await q(sb.from('realizan').delete().eq('nome_proba', proba.nome_proba).eq('data', data).in('expediente', ex));
      if (filas.length) await q(sb.from('realizan').insert(filas));
      toast(`Gardadas ${filas.length} marcas`); cargar();
    } finally { b.disabled = false; }
  };
  $('#pr', v).onchange = e => { proba = cat.probas.find(p => p.nome_proba === e.target.value); store.set('proba', proba.nome_proba); cargar(); };
  $('#dt', v).onchange = cargar;
  g = await selectorGrupo($('#g', v), x => { g = x; cargar(); });
  if (!g) { v.innerHTML = $('#g', v).innerHTML; return; }
  cargar();
}

/* ================= PROFE · Notas ================= */
async function vNotas(v) {
  const cat = await catalogo();
  v.innerHTML = `<div class="panel no-print"><div class="row"><div id="g"></div><label class="f">Trimestre<select id="tr"></select></label>
    <div style="flex:1"></div><button class="btn ghost" id="csv">Descargar CSV</button><button class="btn ghost" id="imp">Imprimir</button><button class="btn" id="pechar">Pechar trimestre</button></div>
    <p class="note">Todas estas notas calcúlaas a base de datos cada vez que as abres: se corrixes unha marca, recalcúlanse soas. <b>Pechar o trimestre</b> garda a nota oficial en NOTAS e deixa de cambiar.</p></div>
    <div class="panel"><h2 id="tit">Notas</h2><div id="taboa"></div></div><div id="det"></div>`;
  let g, tr, alumnos = [], filas = [], sel = null;
  function opcionsTrim() {
    const ts = cat.trimestres.filter(t => t.curso_academico === g.curso_academico);
    const act = trimestreDe(hoxe(), ts) || ts[0];
    $('#tr', v).innerHTML = ts.map(t => `<option value="${t.numero}" ${t === act ? 'selected' : ''}>${t.numero}º trimestre</option>`).join('') + '<option value="final">Nota final do curso</option>';
    tr = act ? String(act.numero) : 'final';
  }
  async function cargar() {
    alumnos = await alumnosGrupo(g); const ex = alumnos.map(a => a.expediente);
    const nome = Object.fromEntries(alumnos.map(a => [a.expediente, a.nome_apelidos]));
    if (!ex.length) { $('#taboa', v).innerHTML = '<p class="empty">Este grupo aínda non ten alumnado.</p>'; $('#det', v).innerHTML = ''; filas = []; return; }
    if (tr === 'final') {
      $('#tit', v).textContent = `Nota final · ${g.grupo} · ${g.curso_academico}`;
      const [nts, nf, conten] = await Promise.all([
        q(sb.from('v_nota_trimestre').select('expediente,trimestre,nota_trimestre').eq('curso_academico', g.curso_academico).in('expediente', ex)),
        q(sb.from('v_nota_final').select('*').eq('curso_academico', g.curso_academico).in('expediente', ex)),
        q(sb.from('conten').select('*').eq('curso_academico', g.curso_academico).eq('curso', g.curso).order('numero')),
      ]);
      filas = alumnos.map(a => ({ a, t: [1, 2, 3].map(n => nts.find(x => x.expediente === a.expediente && x.trimestre === n)?.nota_trimestre), f: nf.find(x => x.expediente === a.expediente) }));
      $('#taboa', v).innerHTML = `<div class="scroll"><table><thead><tr><th>Alumno/a</th>${[1, 2, 3].map(n => `<th>${n}º trim. (${conten.find(c => c.numero === n)?.peso_trimestre ?? '?'} %)</th>`).join('')}<th>Nota final</th></tr></thead><tbody>
        ${filas.map(r => `<tr><td class="name">${esc(r.a.nome_apelidos)}</td>${r.t.map(x => `<td><span class="calc">${fmt(x)}</span></td>`).join('')}<td><span class="calc big">${fmt(r.f?.nota_final)}</span>${r.f && r.f.trimestres_con_nota < 3 ? '<span class="badge">provisional</span>' : ''}</td></tr>`).join('')}</tbody></table></div>
        ${conten.length ? '' : '<p class="note">Falta definir o peso de cada trimestre (CONTÉN) en Configuración.</p>'}`;
      $('#det', v).innerHTML = ''; return;
    }
    $('#tit', v).textContent = `${tr}º trimestre · ${g.grupo} · ${g.curso_academico}`;
    const [nt, of] = await Promise.all([
      q(sb.from('v_nota_trimestre').select('*').eq('curso_academico', g.curso_academico).eq('trimestre', +tr).in('expediente', ex)),
      q(sb.from('notas').select('*').eq('curso_academico', g.curso_academico).eq('numero', +tr).eq('tipo_nota', 'Trimestre').in('expediente', ex)),
    ]);
    filas = alumnos.map(a => ({ a, n: nt.find(x => x.expediente === a.expediente) || {}, of: of.find(x => x.expediente === a.expediente) }));
    $('#taboa', v).innerHTML = `<div class="scroll"><table><thead><tr><th>Alumno/a</th><th>Probas físicas</th><th>Probas escritas</th><th>Diaria</th><th>Porcentaxes</th><th>Nota trimestre</th><th>Oficial</th></tr></thead><tbody>
      ${filas.map(({ a, n, of }) => `<tr class="clickable ${sel === a.expediente ? 'sel' : ''}" data-e="${esc(a.expediente)}"><td class="name">${esc(a.nome_apelidos)}${n.adaptada ? '<span class="badge">adaptación</span>' : ''}</td>
        <td><span class="calc">${fmt(n.fisica)}</span></td><td><span class="calc">${fmt(n.escrita)}</span></td><td><span class="calc">${fmt(n.diaria)}</span> <span class="note">${n.n_clases ? `(${n.n_clases} clases)` : ''}</span></td>
        <td>${n.pct_fisicas ?? '—'} / ${n.pct_escritas ?? '—'} / ${n.pct_diaria ?? '—'} %</td>
        <td><span class="calc big">${fmt(n.nota_trimestre)}</span>${n.nota_trimestre != null && !n.completa ? '<span class="badge" title="Falta algunha parte: calcúlase coas que hai">incompleta</span>' : ''}</td>
        <td>${of ? `<b>${fmt(of.nota)}</b> <span class="note">${dataGl(of.data_peche)}</span>${Math.abs(of.nota - (n.nota_trimestre ?? of.nota)) > .005 ? '<span class="badge bad" title="A nota actual xa non coincide coa oficial">cambiou</span>' : ''}` : '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">Toca un alumno ou alumna para ver o cálculo paso a paso.</p>`;
    $$('#taboa tr[data-e]', v).forEach(r => r.onclick = () => { sel = r.dataset.e; $$('#taboa tr[data-e]', v).forEach(x => x.classList.toggle('sel', x === r)); detalle(); });
    detalle();
  }
  async function detalle() {
    const r = filas.find(x => x.a.expediente === sel); if (!r || tr === 'final') { $('#det', v).innerHTML = ''; return; }
    $('#det', v).innerHTML = await htmlDetalle(r.a, g.curso_academico, +tr, r.n, cat);
  }
  $('#tr', v).onchange = e => { tr = e.target.value; cargar(); };
  $('#imp', v).onclick = () => print();
  $('#csv', v).onclick = () => {
    const sep = ';', n2 = x => x == null ? '' : String(x).replace('.', ',');
    const rows = tr === 'final'
      ? [['Alumno/a', 'Expediente', 'T1', 'T2', 'T3', 'Nota final'], ...filas.map(r => [r.a.nome_apelidos, r.a.expediente, ...r.t.map(n2), n2(r.f?.nota_final)])]
      : [['Alumno/a', 'Expediente', 'Físicas', 'Escritas', 'Diaria', '% físicas', '% escritas', '% diaria', 'Nota trimestre', 'Oficial'], ...filas.map(({ a, n, of }) => [a.nome_apelidos, a.expediente, n2(n.fisica), n2(n.escrita), n2(n.diaria), n.pct_fisicas, n.pct_escritas, n.pct_diaria, n2(n.nota_trimestre), n2(of?.nota)])];
    const csv = '﻿' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(sep)).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `notas_${g.grupo}_${tr === 'final' ? 'final' : 'T' + tr}.csv`.replace(/[^\w.-]/g, '_'); a.click();
  };
  let confirmar = false;
  $('#pechar', v).onclick = async () => {
    const b = $('#pechar', v);
    if (tr === 'final') return toast('Escolle un trimestre para pechalo.', true);
    if (!confirmar) { confirmar = true; b.textContent = 'Seguro? Preme outra vez'; b.classList.add('bad'); setTimeout(() => { confirmar = false; b.textContent = 'Pechar trimestre'; b.classList.remove('bad'); }, 4000); return; }
    confirmar = false; b.textContent = 'Pechar trimestre'; b.classList.remove('bad');
    const n = await q(sb.rpc('pechar_trimestre', { p_curso_academico: g.curso_academico, p_numero: +tr, p_grupo: g.grupo }));
    toast(`Trimestre pechado: ${n} notas oficiais gardadas`); cargar();
  };
  g = await selectorGrupo($('#g', v), x => { g = x; opcionsTrim(); cargar(); });
  if (!g) { v.innerHTML = $('#g', v).innerHTML; return; }
  opcionsTrim(); cargar();
}

async function htmlDetalle(a, curso_academico, trimestre, n, cat) {
  const [probas, pesos] = await Promise.all([
    q(sb.from('v_nota_proba').select('*').eq('expediente', a.expediente).eq('curso_academico', curso_academico).eq('trimestre', trimestre)),
    q(sb.from('pertencen_a').select('nome_proba,peso_probas,curso').eq('curso_academico', curso_academico).eq('trimestre', trimestre)),
  ]);
  const peso = p => pesos.find(x => x.nome_proba === p)?.peso_probas;
  const parte = tipo => { const xs = probas.filter(p => p.tipo === tipo && p.nota != null && peso(p.nome_proba)); return xs.length ? `(${xs.map(p => `${fmt(p.nota, 1)} × ${peso(p.nome_proba)}`).join(' + ')}) ÷ ${xs.reduce((s, p) => s + Number(peso(p.nome_proba)), 0)} = ${fmt(n[tipo === 'Física' ? 'fisica' : 'escrita'])}` : 'aínda sen probas'; };
  const un = p => cat.tipos[cat.probas.find(x => x.nome_proba === p.nome_proba)?.medida]?.unidade || '';
  return `<div class="calcbox"><h3>Cálculo de ${esc(a.nome_apelidos)} · ${trimestre}º trimestre</h3>
    ${probas.length ? `<div class="scroll"><table><thead><tr><th>Proba</th><th>Data</th><th>Marca que conta</th><th>Idade · sexo</th><th>Nota</th><th>Peso</th></tr></thead><tbody>${probas.map(p => `<tr><td>${esc(p.nome_proba)}</td><td>${dataGl(p.data)}</td><td>${fmt(p.marca)} ${esc(un(p))}</td><td>${p.idade} · ${p.sexo}</td><td>${p.nota == null ? '<span class="badge bad">sen baremo</span>' : fmt(p.nota, 1)}</td><td>${peso(p.nome_proba) ?? '<span class="badge bad" title="Esta proba non está en PERTENCEN A para este trimestre">non conta</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Aínda non ten marcas neste trimestre.</p>'}
    <ol class="steps">
      <li><b>Probas físicas</b> <span class="fx">${parte('Física')}</span></li>
      <li><b>Probas escritas</b> <span class="fx">${parte('Escrita')}</span></li>
      <li><b>Avaliación diaria:</b> media de ${n.n_clases || 0} clases <span class="fx">= ${fmt(n.diaria)}</span></li>
      <li><b>Nota do trimestre</b> ${n.adaptada ? '(porcentaxes adaptadas)' : ''} <span class="fx">${n.pct_fisicas}% × ${fmt(n.fisica)} + ${n.pct_escritas}% × ${fmt(n.escrita)} + ${n.pct_diaria}% × ${fmt(n.diaria)} = ${fmt(n.nota_trimestre)}</span></li>
    </ol>${n.nota_trimestre != null && !n.completa ? '<p class="note">Falta algunha parte: a nota calcúlase repartindo a porcentaxe entre as partes que xa teñen nota.</p>' : ''}</div>`;
}

/* ================= PROFE · Grupos e alumnado ================= */
async function vGrupos(v) {
  const cat = await catalogo();
  const anos = [...new Set(cat.trimestres.map(t => t.curso_academico))];
  const cursos = [...new Set(cat.avaliacions.map(a => a.curso))];
  v.innerHTML = `<div class="panel"><h2>Novo grupo</h2>
    <form id="fg" class="row">
      <label class="f">Curso académico<input name="ca" required list="anos" value="${esc(anos[0] || '')}" placeholder="2026-27"></label>
      <label class="f">Curso<input name="curso" required list="cursos" placeholder="2º ESO"></label>
      <label class="f">Grupo<input name="grupo" required placeholder="2ºB"></label>
      <button class="btn">Crear grupo e código</button></form>
    <datalist id="anos">${anos.map(a => `<option>${esc(a)}</option>`).join('')}</datalist><datalist id="cursos">${cursos.map(a => `<option>${esc(a)}</option>`).join('')}</datalist>
    <p class="note">Cada grupo ten un código. O alumnado crea a súa conta e únese con ese código; así queda rexistrado contigo (REXISTRA).</p></div>
    <div id="lista" style="display:flex;flex-direction:column;gap:16px"></div>`;
  $('#fg', v).onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target);
    await q(sb.from('codigos_clase').insert({ dni_profe: S.profe.dni, curso_academico: f.get('ca').trim(), curso: f.get('curso').trim(), grupo: f.get('grupo').trim() }));
    delete S.cache.grupos; toast('Grupo creado'); e.target.reset(); lista();
  };
  async function lista() {
    const gs = await meusGrupos();
    if (!gs.length) { $('#lista', v).innerHTML = '<p class="empty">Aínda non tes grupos.</p>'; return; }
    const parts = await Promise.all(gs.map(async g => [g, await alumnosGrupo(g)]));
    const ex = parts.flatMap(([, as]) => as.map(a => a.expediente));
    const adapt = ex.length ? await q(sb.from('avalianse').select('*').in('expediente', ex)) : [];
    $('#lista', v).innerHTML = parts.map(([g, as]) => `<div class="panel">
      <div class="row" style="justify-content:space-between"><div><h2>${esc(g.grupo)} <span class="muted" style="font-size:1rem">${esc(g.curso)} · ${esc(g.curso_academico)}</span></h2></div>
        <div class="row" style="align-items:center">Código: <span class="code">${esc(g.codigo)}</span>
        <label class="row" style="align-items:center;gap:6px;font-size:.88rem"><input type="checkbox" data-act="${esc(g.codigo)}" ${g.activo ? 'checked' : ''}> activo</label></div></div>
      ${as.length ? `<div class="scroll"><table><thead><tr><th>Alumno/a</th><th>Expediente</th><th>Nacemento</th><th>Sexo</th><th>Conta</th><th>Porcentaxes propias</th><th></th></tr></thead><tbody>
        ${as.map(a => { const ad = adapt.filter(x => x.expediente === a.expediente && x.curso_academico === g.curso_academico); return `<tr><td class="name">${esc(a.nome_apelidos)}</td><td>${esc(a.expediente)}</td><td>${dataGl(a.data_nacemento)}</td><td>${a.sexo}</td><td>${a.user_id ? '<span class="badge ok">activa</span>' : '<span class="badge">sen conta</span>'}</td>
          <td>${ad.length ? ad.map(x => `<span class="badge">T${x.numero}: ${x.pct_fisicas}/${x.pct_escritas}/${x.pct_diaria}</span>`).join(' ') : '<span class="muted">as do curso</span>'}</td>
          <td><button class="btn ghost sm" data-ad="${esc(a.expediente)}" data-ca="${esc(g.curso_academico)}">Adaptación</button> <button class="btn ghost sm" data-quitar="${esc(a.expediente)}" data-ca="${esc(g.curso_academico)}">Quitar</button></td></tr>`; }).join('')}</tbody></table></div>`
        : `<p class="empty">Ninguén se uniu aínda. Comparte o código <b>${esc(g.codigo)}</b> co teu alumnado.</p>`}
      <details><summary>Engadir alumno/a a man</summary>
        <form class="row" data-novo="${esc(gKey(g))}" style="margin-top:10px">
          <label class="f">Expediente<input name="exp" required></label><label class="f">Nome e apelidos<input name="nome" required></label>
          <label class="f">Nacemento<input type="date" name="nac" required></label><label class="f">Sexo<select name="sexo" required><option value="F">Rapaza</option><option value="M">Rapaz</option></select></label>
          <button class="btn">Engadir</button></form>
        <p class="note">Se despois o alumno se une co código e o mesmo expediente e data de nacemento, a conta enlázase con esta ficha.</p></details>
      <div data-adform="${esc(gKey(g))}"></div></div>`).join('');

    $$('[data-act]', v).forEach(c => c.onchange = async () => { await q(sb.from('codigos_clase').update({ activo: c.checked }).eq('codigo', c.dataset.act)); delete S.cache.grupos; toast(c.checked ? 'Código activado' : 'Código desactivado: xa non se pode usar'); });
    $$('[data-quitar]', v).forEach(b => b.onclick = async () => {
      if (b.dataset.ok !== '1') { b.dataset.ok = '1'; b.textContent = 'Seguro?'; b.classList.add('bad'); return; }
      await q(sb.from('rexistra').delete().eq('dni_profe', S.profe.dni).eq('curso_academico', b.dataset.ca).eq('expediente', b.dataset.quitar)); toast('Alumno/a quitado do grupo'); lista();
    });
    $$('form[data-novo]', v).forEach(f => f.onsubmit = async e => {
      e.preventDefault(); const d = new FormData(f), g = gs.find(x => gKey(x) === f.dataset.novo), exp = d.get('exp').trim();
      const { error } = await sb.from('alumnos').insert({ expediente: exp, nome_apelidos: d.get('nome').trim(), data_nacemento: d.get('nac'), sexo: d.get('sexo') });
      if (error && error.code !== '23505') return toast(tradErr(error), true);
      await q(sb.from('rexistra').insert({ curso_academico: g.curso_academico, dni_profe: S.profe.dni, expediente: exp, grupo: g.grupo, curso: g.curso }));
      toast('Alumno/a engadido'); lista();
    });
    $$('[data-ad]', v).forEach(b => b.onclick = () => {
      const exp = b.dataset.ad, ca = b.dataset.ca, cont = b.closest('.panel').querySelector('[data-adform]');
      const ts = cat.trimestres.filter(t => t.curso_academico === ca); const ad = adapt.filter(x => x.expediente === exp && x.curso_academico === ca);
      const nome = b.closest('tr').querySelector('.name').textContent;
      cont.innerHTML = `<div class="calcbox"><h3>Porcentaxes adaptadas · ${esc(nome)}</h3>
        <p class="note">Deixa as caixas baleiras para usar as porcentaxes xerais do curso. As tres teñen que sumar 100.</p>
        <div class="scroll"><table><thead><tr><th>Trimestre</th><th>% físicas</th><th>% escritas</th><th>% diaria</th></tr></thead><tbody>
        ${ts.map(t => { const x = ad.find(y => y.numero === t.numero) || {}; return `<tr data-n="${t.numero}"><td>${t.numero}º</td><td><input inputmode="decimal" name="f" value="${x.pct_fisicas ?? ''}"></td><td><input inputmode="decimal" name="e" value="${x.pct_escritas ?? ''}"></td><td><input inputmode="decimal" name="d" value="${x.pct_diaria ?? ''}"></td></tr>`; }).join('')}
        </tbody></table></div><div class="row"><button class="btn" id="gAd">Gardar</button><button class="btn ghost" id="cAd">Pechar</button></div></div>`;
      $('#cAd', cont).onclick = () => cont.innerHTML = '';
      $('#gAd', cont).onclick = async () => {
        for (const tr of $$('tr[data-n]', cont)) {
          const [f, e, d] = ['f', 'e', 'd'].map(k => num($(`[name=${k}]`, tr).value)), n = +tr.dataset.n;
          if (f == null && e == null && d == null) { await q(sb.from('avalianse').delete().eq('expediente', exp).eq('curso_academico', ca).eq('numero', n)); continue; }
          if (f == null || e == null || d == null || Math.abs(f + e + d - 100) > .001) return toast(`Trimestre ${n}: as tres porcentaxes teñen que sumar 100.`, true);
          await q(sb.from('avalianse').upsert({ expediente: exp, curso_academico: ca, numero: n, pct_fisicas: f, pct_escritas: e, pct_diaria: d }));
        }
        toast('Porcentaxes gardadas'); lista();
      };
    });
  }
  lista();
}

/* ================= PROFE · Configuración (catálogos) ================= */
const TAB = {
  probas: { t: 'Probas', d: 'Cada proba mídese nun tipo de resultado (MÍDESE EN).', pk: ['nome_proba'], ord: 'nome_proba', cols: [['nome_proba', 'Nome da proba'], ['tipo', 'Tipo', ['Física', 'Escrita']], ['intentos_permitidos', 'Intentos', 'n'], ['marca_que_conta', 'Marca que conta', ['Mellor intento', 'Media']], ['medida', 'Medida', 'tipo_resultado']] },
  tipo_resultado: { t: 'Tipos de resultado', d: 'Que unidade ten cada medida e se é mellor unha marca maior ou menor.', pk: ['medida'], ord: 'medida', cols: [['medida', 'Medida'], ['unidade', 'Unidade'], ['mellor_resultado', 'Mellor resultado', ['Maior', 'Menor']]] },
  baremo: { t: 'Baremos', d: 'Marca mínima (ou máxima, se é de tempo) para cada nota, por proba, idade e sexo (PUNTÚASE CON). As probas sen baremo usan a marca como nota.', pk: ['nome_proba', 'idade', 'sexo', 'nota'], ord: 'idade', filtro: 'nome_proba', cols: [['nome_proba', 'Proba', 'probas'], ['idade', 'Idade', 'n'], ['sexo', 'Sexo', ['F', 'M']], ['nota', 'Nota', 'n'], ['marca_necesaria', 'Marca necesaria', 'n']] },
  trimestres: { t: 'Trimestres', pk: ['curso_academico', 'numero'], ord: 'curso_academico', cols: [['curso_academico', 'Curso académico'], ['numero', 'Número', 'n'], ['data_inicio', 'Inicio', 'date'], ['data_fin', 'Fin', 'date']] },
  avaliacions: { t: 'Avaliacións', d: 'Unha por curso e curso académico. As porcentaxes por defecto úsanse se o alumno non ten adaptación.', pk: ['curso_academico', 'curso'], ord: 'curso_academico', cols: [['curso_academico', 'Curso académico'], ['curso', 'Curso'], ['data_avaliacion_final', 'Avaliación final', 'date'], ['pct_fisicas_defecto', '% físicas', 'n'], ['pct_escritas_defecto', '% escritas', 'n'], ['pct_diaria_defecto', '% diaria', 'n']] },
  pertencen_a: { t: 'Probas de cada trimestre', d: 'Que probas contan en cada trimestre e con que peso (PERTENCEN A).', pk: ['nome_proba', 'curso_academico', 'curso', 'trimestre'], ord: 'trimestre', cols: [['nome_proba', 'Proba', 'probas'], ['curso_academico', 'Curso académico'], ['curso', 'Curso'], ['trimestre', 'Trimestre', 'n'], ['peso_probas', 'Peso', 'n']] },
  conten: { t: 'Peso de cada trimestre', d: 'Canto conta cada trimestre na nota final (CONTÉN).', pk: ['curso_academico', 'curso', 'numero'], ord: 'numero', cols: [['curso_academico', 'Curso académico'], ['curso', 'Curso'], ['numero', 'Trimestre', 'n'], ['peso_trimestre', 'Peso (%)', 'n']] },
};
async function vConfig(v) {
  let tab = store.get('cfg') in TAB ? store.get('cfg') : 'probas';
  v.innerHTML = `<div class="panel"><div class="seg" role="group">${Object.entries(TAB).map(([k, x]) => `<button data-t="${k}" aria-pressed="${k === tab}">${x.t}</button>`).join('')}</div><div id="ed"></div></div>`;
  $$('[data-t]', v).forEach(b => b.onclick = () => { tab = b.dataset.t; store.set('cfg', tab); $$('[data-t]', v).forEach(x => x.setAttribute('aria-pressed', x === b)); editor($('#ed', v), tab); });
  editor($('#ed', v), tab);
}
async function editor(el, nome, filtroVal) {
  const T = TAB[nome];
  const opts = {};
  for (const [, , ty] of T.cols) if (ty === 'probas' || ty === 'tipo_resultado') opts[ty] ??= (await q(sb.from(ty).select(ty === 'probas' ? 'nome_proba' : 'medida'))).map(r => r.nome_proba ?? r.medida);
  if (T.filtro && filtroVal === undefined) filtroVal = opts.probas?.[0] ?? '';
  let qy = sb.from(nome).select('*').order(T.ord);
  if (T.filtro && filtroVal) qy = qy.eq(T.filtro, filtroVal);
  if (nome === 'baremo') qy = qy.order('sexo').order('nota');
  const rows = await q(qy);
  const inp = ([k, , ty], val) => Array.isArray(ty) || ty === 'probas' || ty === 'tipo_resultado'
    ? `<select name="${k}">${(Array.isArray(ty) ? ty : opts[ty]).map(o => `<option ${String(o) === String(val ?? (k === T.filtro ? filtroVal : '')) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
    : `<input name="${k}" ${ty === 'date' ? 'type="date"' : ty === 'n' ? 'inputmode="decimal"' : ''} value="${esc(val ?? '')}">`;
  el.innerHTML = `${T.d ? `<p class="note">${T.d}</p>` : ''}
    ${T.filtro ? `<label class="f" style="max-width:280px">Proba<select id="flt">${opts.probas.map(o => `<option ${o === filtroVal ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>` : ''}
    <div class="scroll"><table><thead><tr>${T.cols.map(c => `<th>${c[1]}</th>`).join('')}<th></th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr data-i="${i}">${T.cols.map(c => `<td>${inp(c, r[c[0]])}</td>`).join('')}<td><button class="btn sm" data-g="${i}">Gardar</button> <button class="btn ghost sm" data-b="${i}">Borrar</button></td></tr>`).join('')}
      <tr data-i="novo">${T.cols.map(c => `<td>${inp(c, null)}</td>`).join('')}<td><button class="btn sm" data-g="novo">Engadir</button></td></tr>
    </tbody></table></div>`;
  const val = tr => Object.fromEntries(T.cols.map(([k, , ty]) => { const x = $(`[name="${k}"]`, tr).value.trim(); return [k, x === '' ? null : ty === 'n' ? num(x) : x]; }));
  const porPk = (qq, r) => T.pk.reduce((a, k) => a.eq(k, r[k]), qq);
  if (T.filtro) $('#flt', el).onchange = e => editor(el, nome, e.target.value);
  $$('[data-g]', el).forEach(b => b.onclick = async () => {
    const i = b.dataset.g, tr = b.closest('tr'), d = val(tr);
    if (i === 'novo') await q(sb.from(nome).insert(d)); else await q(porPk(sb.from(nome).update(d), rows[+i]));
    S.cache = {}; toast('Gardado'); editor(el, nome, filtroVal);
  });
  $$('[data-b]', el).forEach(b => b.onclick = async () => {
    if (b.dataset.ok !== '1') { b.dataset.ok = '1'; b.textContent = 'Seguro?'; b.classList.add('bad'); return; }
    await q(porPk(sb.from(nome).delete(), rows[+b.dataset.b])); S.cache = {}; toast('Borrado'); editor(el, nome, filtroVal);
  });
}

/* ================= ALUMNADO ================= */
async function vMinasNotas(v) {
  const a = S.alumno, cat = await catalogo();
  const rex = await q(sb.from('rexistra').select('curso_academico,grupo,curso,profesores(nome)').eq('expediente', a.expediente));
  const anos = [...new Set(rex.map(r => r.curso_academico))].sort().reverse();
  if (!anos.length) { v.innerHTML = `<div class="panel"><p>Aínda non estás en ningún grupo.</p><p><a class="btn" href="#/unirse">Unirme cun código</a></p></div>`; return; }
  let ano = anos[0];
  const ts = () => cat.trimestres.filter(t => t.curso_academico === ano);
  let tr = (trimestreDe(hoxe(), ts()) || ts()[0])?.numero ?? 1;
  v.innerHTML = `<div class="panel"><div class="row"><h1 style="flex:1">Ola, ${esc(a.nome_apelidos.split(' ')[0])}</h1>
      ${anos.length > 1 ? `<label class="f">Curso<select id="ano">${anos.map(x => `<option>${esc(x)}</option>`).join('')}</select></label>` : ''}
      <label class="f">Trimestre<select id="tr"></select></label></div>
    <p class="note" id="grp"></p></div><div id="c" style="display:flex;flex-direction:column;gap:16px"></div>`;
  const fillTr = () => { $('#tr', v).innerHTML = ts().map(t => `<option value="${t.numero}" ${t.numero === tr ? 'selected' : ''}>${t.numero}º trimestre</option>`).join(''); };
  async function cargar() {
    const rs = rex.filter(r => r.curso_academico === ano);
    $('#grp', v).textContent = `${rs[0]?.grupo} · ${rs[0]?.curso} · ${ano} · Profe: ${[...new Set(rs.map(r => r.profesores?.nome).filter(Boolean))].join(', ')}`;
    const t = ts().find(x => x.numero === tr);
    const [nt, nf, of, dias, asis] = await Promise.all([
      q(sb.from('v_nota_trimestre').select('*').eq('curso_academico', ano).eq('trimestre', tr).maybeSingle()),
      q(sb.from('v_nota_final').select('*').eq('curso_academico', ano).maybeSingle()),
      q(sb.from('notas').select('*').eq('curso_academico', ano).eq('numero', tr)),
      q(sb.from('v_nota_dia').select('*').eq('curso_academico', ano).eq('trimestre', tr).order('data_hora', { ascending: false })),
      t ? q(sb.from('asisten_a').select('*').gte('data_hora', t.data_inicio).lte('data_hora', t.data_fin + 'T23:59:59')) : [],
    ]);
    const n = nt || {}; const ofT = of.find(x => x.tipo_nota === 'Trimestre');
    const clases = t ? await q(sb.from('clases_diarias').select('data_hora,grupo,obxectivo,lugar').gte('data_hora', t.data_inicio).lte('data_hora', t.data_fin + 'T23:59:59').order('data_hora', { ascending: false })) : [];
    $('#c', v).innerHTML = `<div class="panel"><h2>${tr}º trimestre</h2>
      <div class="cards">
        <div class="card main"><div class="l">${ofT ? 'Nota oficial' : 'Nota do trimestre'}</div><div class="v">${fmt(ofT ? ofT.nota : n.nota_trimestre)}</div>${!ofT && n.nota_trimestre != null && !n.completa ? '<div class="l">provisional</div>' : ''}</div>
        <div class="card"><div class="l">Probas físicas · ${n.pct_fisicas ?? '—'}%</div><div class="v">${fmt(n.fisica)}</div></div>
        <div class="card"><div class="l">Probas escritas · ${n.pct_escritas ?? '—'}%</div><div class="v">${fmt(n.escrita)}</div></div>
        <div class="card"><div class="l">Avaliación diaria · ${n.pct_diaria ?? '—'}%</div><div class="v">${fmt(n.diaria)}</div></div>
        <div class="card"><div class="l">Nota final do curso</div><div class="v">${fmt(nf?.nota_final)}</div>${nf && nf.trimestres_con_nota < 3 ? '<div class="l">provisional</div>' : ''}</div>
      </div>${ofT ? `<p class="note">O teu profe pechou este trimestre o ${dataGl(ofT.data_peche)}.</p>` : ''}</div>
      <div class="panel"><h3>Probas</h3><div id="pr"></div></div>
      <div class="panel"><h3>Clases</h3>${clases.length ? `<div class="scroll"><table><thead><tr><th>Data</th><th>Obxectivo</th><th>Asistencia</th>${ITEMS.map(i => `<th>${i.h}</th>`).join('')}<th>Nota</th></tr></thead><tbody>
        ${clases.map(c => { const r = asis.find(x => new Date(x.data_hora).getTime() === new Date(c.data_hora).getTime() && x.grupo === c.grupo); const d = dias.find(x => new Date(x.data_hora).getTime() === new Date(c.data_hora).getTime());
          return `<tr><td>${dataHoraGl(c.data_hora)}</td><td>${esc(c.obxectivo || '')}</td><td>${r ? 'Presente' : '<span class="badge bad">Faltaches</span>'}</td>${ITEMS.map(i => `<td>${r ? `<span class="cell-btn v-${r[i.k]}" style="display:inline-grid;place-items:center">${SYM[r[i.k]]}</span>` : ''}</td>`).join('')}<td>${d ? `<span class="calc">${fmt(d.nota_dia, 1)}</span>` : '—'}</td></tr>`; }).join('')}
        </tbody></table></div>` : '<p class="empty">Aínda non hai clases rexistradas neste trimestre.</p>'}</div>`;
    $('#pr', v).innerHTML = t ? (await htmlDetalle(a, ano, tr, n, cat)).replace(/<h3>.*?<\/h3>/, '') : '';
  }
  fillTr();
  $('#tr', v).onchange = e => { tr = +e.target.value; cargar(); };
  if ($('#ano', v)) $('#ano', v).onchange = e => { ano = e.target.value; tr = ts()[0]?.numero ?? 1; fillTr(); cargar(); };
  cargar();
}

async function vUnirse(v) {
  v.innerHTML = `<div class="panel" style="max-width:480px"><h2>Unirse a un grupo</h2>
    <p class="note">Úsao cando cambies de curso ou teñas outro profe. Pídelle o código.</p>
    <form id="f" class="row"><label class="f" style="flex:1">Código de clase<input name="c" required style="text-transform:uppercase;font-family:var(--f-mono);letter-spacing:.1em"></label><button class="btn">Unirme</button></form></div>`;
  $('#f', v).onsubmit = async e => {
    e.preventDefault(); const a = S.alumno;
    const g = await q(sb.rpc('unirse_clase', { p_codigo: new FormData(e.target).get('c'), p_expediente: a.expediente, p_nome: a.nome_apelidos, p_data_nacemento: a.data_nacemento, p_sexo: a.sexo }));
    toast(`Xa estás no grupo ${g}`); location.hash = '#/as-minas-notas';
  };
}
