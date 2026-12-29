'use strict';
const app = document.getElementById('app'), bar = document.getElementById('bar'), toastEl = document.getElementById('toast');
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* gizli sekme */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* gizli sekme */ } }
};
const isId = s => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s || '');
// Bu cihazın rastgele kimliği. Odadaki kimseye gösterilmez.
const dev = (() => {
  const q = new URLSearchParams(location.search).get('d');
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);
  let d = store.get('kz_cihaz');
  if (!isId(d)) { d = isId(q) ? q : crypto.randomUUID(); store.set('kz_cihaz', d); }
  return d;
})();
document.head.append(el('link', { rel: 'manifest', href: '/manifest.json?d=' + dev }));
let room = null;      // {code, token}
let S = null;         // sunucudan gelen son durum
let endsAt = 0, total = 0, viewKey = '', pollTimer = 0, ideas = [], draft = '', sentStep = -1, sending = false;
let opened = new Set(), fails = 0;

const MESSAGES = {
  oda_yok: 'Böyle bir oda yok. Kodu kontrol et.', dolu: 'Oda dolu. En fazla 8 kişi oynayabilir.',
  cikti: 'Odadan çıkmışsın. Kodla yeniden katılabilirsin.', az_kisi: 'Oynamak için en az 2 kişi gerekiyor.',
  yogun: 'Şu an çok fazla oda açılıyor. Bir dakika sonra dene.', gec: 'Süre doldu, bu tura yetişmedi.',
  kurucu_degil: 'Bunu yalnızca odayı yöneten yapabilir.', bos: 'Önce bir şey yaz.', gecersiz: 'Bu şu an yapılamıyor.',
  ag: 'Bağlanılamadı. İnternetini kontrol edip tekrar dene.'
};

async function rpc(name, body) {
  try {
    const r = await fetch('/api/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(8000) });
    return r.ok ? await r.json() : { error: 'ag' };
  } catch { return { error: 'ag' }; }
}

/* ---------- canlı bağlantı ---------- */
let ws = null, heard = 0, msgId = 0;
const waiting = new Map();
function connect() {
  clearTimeout(pollTimer);
  if (ws) { const old = ws; ws = null; old.close(); }
  if (!room) return;
  const mine = room, sock = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/' + room.code + '?t=' + room.token);
  ws = sock; heard = Date.now();
  sock.onmessage = e => {
    if (ws !== sock || room !== mine) return;
    heard = Date.now();
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.re) { const f = waiting.get(m.re); if (f) { waiting.delete(m.re); f(m); } return; }
    if (m.error) {
      const c = room.code; store.del('kz_' + c); home(m.error === 'cikti' ? c : ''); fail(m.error); return;
    }
    fails = 0; S = m;
    if (S.ms_left != null) endsAt = performance.now() + S.ms_left;
    render();
  };
  sock.onclose = () => {
    if (ws !== sock) return;
    ws = null;
    if (++fails === 3) toast('Bağlantı koptu, yeniden deneniyor.');
    pollTimer = setTimeout(connect, Math.min(8000, 400 * 2 ** fails));
  };
}
function ask(msg) {
  return new Promise(done => {
    if (!ws || ws.readyState !== 1) return done({ error: 'ag' });
    const id = ++msgId;
    waiting.set(id, done);
    setTimeout(() => { if (waiting.delete(id)) done({ error: 'ag' }); }, 6000);
    ws.send(JSON.stringify({ id, step: S && S.step, ...msg }));
  });
}
setInterval(() => {
  if (!ws || ws.readyState !== 1) return;
  if (Date.now() - heard > 35000) return connect();
  ws.send('ping');
}, 15000);
const act = (action, answer) => ask({ a: action, answer });

function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'style') n.style.cssText = v;
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  n.append(...kids.flat().filter(k => k != null && k !== false));
  return n;
}
const petals = (d, from, fill) => '<g fill="' + fill + '" stroke="#0C142B" stroke-width="3">' + [0, 90, 180, 270].map(x => '<path d="' + d + '" transform="rotate(' + (from + x) + ' 62 70)"/>').join('') + '</g>';
const BACK = '<svg viewBox="0 0 124 186"><rect x="1.5" y="1.5" width="121" height="183" rx="8" fill="#0C142B" stroke="#F2B632" stroke-width="3"/><path d="M12 174V62Q12 18 62 12Q112 18 112 62V174Z" fill="#1F7A5C"/><path d="M12 120H112V174H12Z" fill="#B3202E" stroke="#0C142B" stroke-width="3"/><path d="M37 120V174M62 120V174M87 120V174M12 147H112" stroke="#0C142B" stroke-width="3"/><path d="M37 147L49 120H25ZM87 147L99 120H75Z" fill="#F2B632" stroke="#0C142B" stroke-width="2.5"/><circle cx="62" cy="70" r="42" fill="#2C62C8" stroke="#0C142B" stroke-width="4"/>'
  + petals('M62 70Q48 46 62 30Q76 46 62 70Z', 0, '#D8303F') + petals('M62 70Q50 48 62 34Q74 48 62 70Z', 45, '#F2B632') + '<circle cx="62" cy="70" r="9" fill="#F6EFDC" stroke="#0C142B" stroke-width="3"/></svg>';
function card(cls, style) {
  const n = el('span', { class: 'card ' + (cls || ''), 'aria-hidden': 'true', style });
  n.innerHTML = BACK;
  return n;
}
const qCard = (text, ...more) => { const l = letter(el('p', { class: 'typed' + (text.length > 80 ? ' long' : '') }, text), ...more); l.classList.add('arch'); return l; };
// Kapalı kart dönüp yüzünü gösterir
const flipped = face => { face.classList.add('flip'); return el('div', { class: 'turn' }, face, card()); };
let toastTimer;
function toast(t) { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('on'), 3500); }
const fail = e => toast(MESSAGES[e] || MESSAGES.ag);

function busy(btn, fn) {
  return async () => { if (btn().disabled) return; btn().disabled = true; try { await fn(); } finally { if (btn()) btn().disabled = false; } };
}
function button(label, cls, fn, extra) {
  const b = el('button', { class: cls, type: 'button', ...extra }, label);
  b.addEventListener('click', busy(() => b, fn));
  return b;
}
function show(...nodes) { app.replaceChildren(...nodes.flat().filter(Boolean)); }

/* ---------- giriş ---------- */
function home(invite) {
  clearTimeout(pollTimer); room = null; S = null; if (ws) { const old = ws; ws = null; old.close(); } viewKey = ''; bar.hidden = true;
  const input = el('input', { class: 'code', id: 'code', maxlength: 5, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: '5 harf', 'aria-label': 'Oda kodu' });
  input.value = invite || '';
  input.addEventListener('input', () => { input.value = input.value.toUpperCase().replace(/[^A-Z]/g, ''); });
  const join = async () => {
    if (input.value.length !== 5) return toast('Oda kodu 5 harften oluşur.');
    const r = await rpc('join', { code: input.value, dev });
    r.error ? fail(r.error) : enter(r);
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
  const title = el('div', { class: 'stack' }, el('h1', {}, 'Kapalı Kart'), el('p', { class: 'mid' }, 'Herkes bir soru yazar, kartlar karılır, biri açılır. Cevapları kimin yazdığı görünmez.'));

  const make = el('div', { class: 'letter' }, el('div', {},
    el('h2', {}, 'Oda aç'),
    el('fieldset', {}, el('legend', {}, 'Kimlerle oynuyorsun?'),
      el('label', { class: 'tone' }, el('input', { type: 'radio', name: 'tone', value: 'arkadas', checked: true }), el('span', {}, el('b', {}, 'Arkadaşlar'), 'Daha cesur itiraflar')),
      el('label', { class: 'tone' }, el('input', { type: 'radio', name: 'tone', value: 'aile' }), el('span', {}, el('b', {}, 'Aile'), 'Hafif ve komik'))),
    el('fieldset', { class: 'turns' }, el('legend', {}, 'Kaç tur?'),
      [[1, '1 tur'], [3, '3 tur'], [5, '5 tur'], [0, 'Sınırsız']].map(([v, t]) => el('label', { class: 'tone' }, el('input', { type: 'radio', name: 'rounds', value: v, checked: v === 3 }), el('span', {}, el('b', {}, t))))),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', id: 'haber', checked: true }), 'Daha önce oynadıklarıma haber ver'),
    button('Oda aç', 'btn', async () => {
      const r = await rpc('create', { tone: document.querySelector('[name=tone]:checked').value, rounds: +document.querySelector('[name=rounds]:checked').value, dev });
      if (r.error) return fail(r.error);
      const tell = document.getElementById('haber').checked;
      enter(r);
      if (tell) rpc('notify', { code: r.code, dev }).then(n => {
        if (n.sent) toast(n.sent + ' kişiye bildirim gitti.');
        else if (n.wait) toast('Az önce haber verdin, yeni bildirim gitmedi.');
        else if (n.met) toast('Birlikte oynadıklarından bildirimi açık olan yok. Linki gönder.');
      });
    })));
  const joinBox = el('div', { class: 'stack' }, el('h2', {}, invite ? 'Bir odaya davetlisin' : 'Kodun varsa katıl'), el('div', { class: 'row' }, input, button('Katıl', invite ? 'btn' : 'btn alt', join)));
  show(title, invite ? [joinBox, make] : [make, joinBox], bell());
}

function enter(r) {
  room = { code: r.code, token: r.token };
  store.set('kz_' + r.code, r.token);
  history.replaceState(null, '', '#' + r.code);
  viewKey = ''; sentStep = -1; opened = new Set(); ideas = []; fails = 0;
  connect();
}
async function leave() {
  if (S && S.phase !== 'lobby' && !confirm('Odadan çıkmak istiyor musun?')) return;
  await act('leave');
  store.del('kz_' + room.code); history.replaceState(null, '', location.pathname); home();
}

async function doAct(a, id) { const r = await act(a, id); if (r.error) fail(r.error); }

/* ---------- ekranlar ---------- */
function render() {
  bar.hidden = false;
  const me = S.players.find(p => p.me);
  bar.replaceChildren(el('span', {}, 'Oda ', el('b', {}, room.code)), el('span', { class: 'soft' }, S.players.length + ' kişi' + (S.round ? ' · Tur ' + S.round + (S.rounds ? '/' + S.rounds : '') : '')), el('button', { class: 'link', type: 'button', onclick: leave }, 'Çık'));
  const key = [S.step, S.phase, S.submitted].join();
  const fresh = key !== viewKey;
  viewKey = key;
  if (S.phase === 'lobby') return lobby(me);
  if (S.phase === 'reveal') return reveal(fresh);
  if (S.phase === 'end') return ending(fresh);
  if (fresh) {
    if (S.phase === 'draw') drawView();
    else if (S.submitted) waitView();
    else writeView();
    scrollTo(0, 0);
  }
  update();
}

const few = () => S.players.length < 2;

function invite() {
  const url = location.origin + location.pathname + '#' + room.code, text = 'Kapalı Kart oyununa katıl: ' + url;
  const field = el('input', { class: 'code url', readonly: true, value: url, 'aria-label': 'Davet linki' });
  const mark = () => { field.focus(); field.setSelectionRange(0, url.length); };
  field.addEventListener('click', mark);
  const copy = async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch { mark(); try { ok = document.execCommand('copy'); } catch { /* izin yok */ } }
    if (!ok) mark();
    toast(ok ? 'Link kopyalandı.' : 'Link seçildi. Ctrl+C ile ya da basılı tutup kopyala.');
  };
  return el('div', { class: 'stack' }, el('p', {}, 'Arkadaşlarına bu linki gönder:'),
    el('div', { class: 'row' }, field, button('Kopyala', 'btn alt', copy)),
    el('a', { class: 'btn alt', href: 'https://wa.me/?text=' + encodeURIComponent(text), target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp ile gönder'),
    navigator.share ? el('button', { class: 'link', type: 'button', onclick: () => { navigator.share({ title: 'Kapalı Kart', text: 'Kapalı Kart oyununa katıl', url }).catch(e => { if (e.name !== 'AbortError') copy(); }); } }, 'Başka uygulamayla paylaş') : null);
}
let lobbySig = '';
function lobby(me) {
  const sig = JSON.stringify([S.players, S.host]);
  if (sig === lobbySig && app.querySelector('.stamp')) return;
  lobbySig = sig;
  const spots = S.players.map(p => el('li', {}, p.nick, p.me ? el('small', {}, ' (sen)') : null, p.bot ? el('small', {}, ' · bot') : null, p.host ? el('small', {}, ' · yönetiyor') : null));
  for (let i = spots.length; i < 8; i++) spots.push(el('li', { class: 'empty' }, 'Boş yer'));
  show(
    el('div', { class: 'fan' }, card(), card(), card()),
    el('div', { class: 'stamp' }, 'Oda kodu', el('b', {}, room.code)),
    invite(),
    el('div', { class: 'stack' }, el('p', {}, S.rounds ? S.rounds + ' tur oynanacak. ' : 'Tur sınırı yok. ', 'Bu odadaki adın ', el('b', {}, me ? me.nick : ''), '. Rastgele verildi, soruların ve cevapların yanında görünmez.'), el('ul', { class: 'people' }, spots)),
    S.host
      ? button(few() ? 'Başlamak için ' + (2 - S.players.length) + ' kişi daha gerek' : 'Oyunu başlat', 'btn go', () => doAct('round'), { disabled: few() })
      : el('p', { class: 'soft' }, few() ? 'En az 2 kişi olunca oyun başlayabilir.' : 'Odayı yöneten kişi başlatınca oyun açılacak.'),
    S.host && el('div', { class: 'bots' }, S.players.length < 8 && button('Test botu ekle', 'link', () => doAct('bot')),
      S.players.some(p => p.bot) && button('Botları çıkar', 'link', () => doAct('nobots'))),
    bell()
  );
  if (S.host && few()) app.querySelector('.go').disabled = true;
}

function clock(sec) {
  total = sec * 1000;
  return el('div', { class: 'time' }, el('output', { id: 'sec', 'aria-label': 'Kalan süre' }, Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')), el('div', { class: 'track' }, el('i', { id: 'fill' })));
}
function letter(...kids) { return el('div', { class: 'letter' }, el('div', {}, ...kids)); }

function writeView() {
  const isQ = S.phase === 'question', step = S.step, max = isQ ? 160 : 400;
  draft = '';
  const count = el('span', {}, '0 / ' + max);
  const ta = el('textarea', { maxlength: max, id: 'text', 'aria-label': isQ ? 'Sorun' : 'Cevabın', placeholder: isQ ? 'Mesela: En son hangi yalanı söyleyip kurtuldun?' : 'Kimse senin yazdığını görmeyecek.' });
  const sync = () => { draft = ta.value; count.textContent = draft.length + ' / ' + max; };
  ta.addEventListener('input', sync);
  const idea = isQ ? button('Fikir ver', 'link', async () => {
    if (!ideas.length) { const r = await rpc('ideas', { tone: S.tone }); if (r.error) return fail(r.error); ideas = r; }
    ta.value = ideas.pop() || ''; sync();
  }) : null;
  show(clock(isQ ? 30 : 90),
    isQ ? el('h2', {}, 'Gruba bir itiraf sorusu yaz') : qCard(S.question),
    isQ ? letter(ta, el('div', { class: 'foot' }, count, idea)) : el('div', { class: 'open stack' }, ta, el('div', { class: 'foot' }, count)),
    button(isQ ? 'Desteye at' : 'Cevabı kapat', 'btn', () => send(step)),
    el('p', { class: 'soft' }, 'Süre bitince yazdığın neyse o gönderilir.' + (isQ ? ' Boş kalırsa yerine hazır bir soru konur.' : '')),
    el('p', { class: 'soft', id: 'done' }),
    !isQ && skipBtn());
  ta.focus({ preventScroll: true });
}
async function send(step, auto) {
  if (sending || sentStep === step) return;
  if (!draft.trim()) { if (!auto) toast(MESSAGES.bos); return; }
  sending = true;
  const r = await ask({ a: 'submit', step, text: draft });
  sending = false;
  if (r.error) { fail(r.error); return; }
  sentStep = step;
}
function skipBtn() {
  return S.host && S.left > 0 ? button('Bu soruyu geç, başka kart çek', 'link', () => doAct('next')) : null;
}
function waitView() {
  const isQ = S.phase === 'question';
  show(clock(isQ ? 30 : 90),
    card('solo'),
    el('h2', { class: 'mid' }, isQ ? 'Sorun destede' : 'Cevabın kapalı duruyor'),
    el('p', { class: 'soft mid' }, 'Herkes bitirince süreyi beklemeden devam edeceğiz.'),
    el('p', { id: 'done', class: 'mid' }),
    !isQ && skipBtn());
}
function drawView() {
  const deck = el('div', { class: 'deck' });
  for (let i = 0; i < 8; i++) deck.append(card('', '--i:' + i));
  show(el('h2', { class: 'mid' }, 'Kartlar karılıyor'), deck);
  const step = S.step, q = S.question;
  setTimeout(() => {
    if (!S || S.step !== step) return;
    show(el('h2', { class: 'mid' }, 'Çekilen kart'), flipped(qCard(q)), el('p', { class: 'soft mid' }, 'Birazdan cevap süresi başlıyor.'));
  }, Math.max(0, endsAt - performance.now() - 3000));
}
const REACT = [['😂', 'En komik', 'komik'], ['😱', 'En şaşırtan', 'şaşırtıcı'], ['👻', 'En korkunç', 'korkunç'], ['😢', 'En üzen', 'üzücü'], ['💖', 'En beğenilen', 'beğendim']];
let paints = []; // tepki sayılarını ekranı baştan çizmeden günceller
function tapped(btn, msg) {
  btn.addEventListener('click', async () => { const r = await ask(msg); if (r.error) fail(r.error); });
  return btn;
}
function reactions(id) {
  const btns = REACT.map(([icon, , word], e) => {
    const n = el('span', {}), b = tapped(el('button', { type: 'button' }, icon, n), { a: 'react', answer: id, e });
    b.paint = x => { n.textContent = x.c[e] || ''; b.setAttribute('aria-pressed', x.mine === e); b.setAttribute('aria-label', word + ', ' + x.c[e]); };
    return b;
  });
  const paint = () => { const x = S.answers && S.answers.find(o => o.id === id); if (x) btns.forEach(b => b.paint(x)); };
  paint(); paints.push(paint);
  return el('div', { class: 'react' }, btns);
}
function likeBtn() {
  const b = tapped(el('button', { type: 'button', class: 'like' }), { a: 'like' });
  const paint = () => { b.textContent = '👍 ' + (S.liked ? 'Soruyu beğendin' : 'Soruyu beğen') + (S.likes ? ' · ' + S.likes : ''); b.setAttribute('aria-pressed', S.liked); };
  paint(); paints.push(paint);
  return b;
}
let revealSig = '';
function reveal(fresh) {
  if (fresh) { opened = new Set(S.answers.filter(x => x.body != null).map(x => x.id)); scrollTo(0, 0); }
  const up = S.answers.filter(x => x.body != null).sort((x, y) => y.open - x.open), down = S.answers.length - up.length;
  const sig = JSON.stringify([S.step, S.answers.map(x => [x.id, x.open]), S.host, S.left, few()]);
  if (!fresh && sig === revealSig) return paints.forEach(p => p());
  revealSig = sig; paints = [];
  const list = el('div', { class: 'answers' }, up.map(x => {
    const face = el('div', { class: 'open' }, el('p', { class: 'typed' }, x.body), reactions(x.id),
      S.host ? button('Herkesten gizle', 'link', () => doAct('hide', x.id)) : null);
    if (opened.has(x.id)) return face;
    opened.add(x.id);
    return flipped(face);
  }));
  const last = S.rounds > 0 && S.round >= S.rounds, canNext = S.left > 0, cls = canNext ? 'btn alt' : 'btn';
  const next = canNext && button('Başka kart çek (' + S.left + ' soru kaldı)', 'btn', () => doAct('next'));
  const again = last ? button('Oyunu bitir', cls, () => doAct('finish')) : button('Yeni tur: herkes yeni soru yazsın', cls, () => doAct('round'));
  if (few()) { again.disabled = !last; if (next) next.disabled = true; }
  const tools = !S.host ? el('p', { class: 'soft mid' }, down ? 'Kartları odayı yöneten kişi çeviriyor.' : 'Sıradaki soruyu odayı yöneten kişi açacak.')
    : down ? el('div', { class: 'stack' }, button(up.length ? 'Sıradaki kartı çevir' : 'İlk kartı çevir', 'btn', () => doAct('flip')), down > 1 && button('Hepsini çevir', 'link', () => doAct('flip', 'all')))
      : el('div', { class: 'stack' }, next, again, !last && button('Oyunu bitir', 'link', () => doAct('finish')), few() && el('p', { class: 'soft' }, MESSAGES.az_kisi));
  show(qCard(S.question, likeBtn()),
    S.answers.length ? el('h2', { class: 'mid' }, down ? down + ' kapalı cevap' : S.answers.length + ' isimsiz cevap') : el('p', { class: 'mid' }, 'Gösterilecek cevap yok.'),
    down > 0 && el('div', { class: 'left' }, Array.from({ length: down }, () => card())),
    down > 0 && tools,
    up.length > 0 && el('p', { class: 'soft' }, 'Tepkini ver: ' + REACT.map(x => x[0] + ' ' + x[2]).join(', ')),
    list, !down && tools);
  const turned = list.querySelector('.turn');
  if (turned) turned.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function awards(w) {
  if (!w || (!w.question && !w.answers.length)) return el('p', { class: 'soft' }, 'Bu oyunda tepki veren olmadı, o yüzden “en”ler listesi boş.');
  return el('div', { class: 'answers' },
    w.question && el('div', { class: 'open award' }, el('h2', {}, '👍 En beğenilen soru'), el('p', { class: 'typed' }, w.question.q),
      w.question.answer && el('p', { class: 'soft' }, 'Bu sorunun en çok tepki alan cevabı:'), w.question.answer && el('p', { class: 'typed' }, w.question.answer)),
    w.answers.map(x => el('div', { class: 'open award' }, el('h2', {}, REACT[x.e][0] + ' ' + REACT[x.e][1] + ' cevap'), el('p', { class: 'typed' }, x.body), el('p', { class: 'soft' }, 'Soru: ' + x.q))));
}
let endSig = '';
function ending(fresh) {
  const sig = [S.host, few()].join();
  if (!fresh && sig === endSig) return;
  endSig = sig; scrollTo(0, 0);
  const again = S.host && button('Baştan oyna', 'btn', () => doAct('round'));
  if (again && few()) again.disabled = true;
  show(letter(el('h2', {}, 'Oyun bitti'), el('p', {}, S.round + ' turda ' + S.played + ' soru açtınız.')), awards(S.awards),
    again || el('p', { class: 'soft' }, 'Odayı yöneten kişi isterse oyunu baştan başlatabilir.'), bell());
}
function update() {
  const d = document.getElementById('done');
  if (d) d.textContent = S.done + ' / ' + S.players.length + ' kişi bitirdi';
}

/* ---------- bildirim ---------- */
const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
async function subscribe() {
  const k = await rpc('key'); if (k.error) throw k.error;
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(k.key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const r = await rpc('subscribe', { dev, sub: sub.toJSON() }); if (r.error) throw r.error;
  store.set('kz_bildirim', '1');
}
function bell() {
  const box = el('div', { class: 'stack bell' });
  const draw = () => {
    if (!canPush) return box.replaceChildren(el('p', { class: 'soft' }, isIOS
      ? 'Oda açılınca bildirim almak için: Safari’de Paylaş’a, sonra Ana Ekrana Ekle’ye bas. Oyunu ana ekrandan açınca bildirim düğmesi burada çıkar.'
      : 'Bu tarayıcı bildirim göndermiyor. Chrome ile açarsan bildirim alabilirsin.'));
    if (Notification.permission === 'granted' && store.get('kz_bildirim')) return box.replaceChildren(
      el('p', { class: 'soft' }, 'Bildirimler açık. Birlikte oynadığın biri oda açınca haber alırsın.'),
      button('Bildirimleri kapat', 'link', async () => {
        const r = await rpc('unsubscribe', { dev }); if (r.error) return fail(r.error);
        store.del('kz_bildirim');
        const reg = await navigator.serviceWorker.getRegistration(), s = reg && await reg.pushManager.getSubscription();
        if (s) await s.unsubscribe();
        draw();
      }));
    if (Notification.permission === 'denied') return box.replaceChildren(el('p', { class: 'soft' }, 'Bildirimler bu tarayıcıda engelli. Açmak için tarayıcının site ayarlarından izin ver.'));
    box.replaceChildren(el('p', {}, 'Birlikte oynadığın biri yeni oda açınca haberin olsun mu?'), button('Bildirimleri aç', 'btn alt', async () => {
      if (await Notification.requestPermission() === 'granted') {
        try { await subscribe(); toast('Bildirimler açıldı.'); } catch { toast('Bildirim açılamadı. Başka bir tarayıcıyla dene.'); }
      }
      draw();
    }));
  };
  draw();
  return box;
}
if (canPush && Notification.permission === 'granted' && store.get('kz_bildirim')) subscribe().catch(() => {});

/* ---------- saat ---------- */
setInterval(() => {
  if (!S || !['question', 'answer'].includes(S.phase)) return;
  const left = Math.max(0, endsAt - performance.now()), out = document.getElementById('sec');
  if (!out) return;
  const s = Math.ceil(left / 1000);
  out.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  document.getElementById('fill').style.transform = 'scaleX(' + Math.min(1, left / total) + ')';
  out.parentNode.classList.toggle('low', s <= 10);
  if (left < 400 && !S.submitted) send(S.step, true);
}, 200);
document.addEventListener('visibilitychange', () => { if (document.hidden || !room) return; if (!ws || ws.readyState > 1 || Date.now() - heard > 20000) { fails = 0; connect(); } });
addEventListener('hashchange', start);

function start() {
  const code = location.hash.slice(1).toUpperCase();
  if (room && room.code === code) return;
  if (!/^[A-Z]{5}$/.test(code)) return home();
  const token = store.get('kz_' + code);
  if (token) enter({ code, token }); else home(code);
}
start();
