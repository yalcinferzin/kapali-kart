import { DurableObject } from 'cloudflare:workers';
import BANK from './bank.js';
import HTML from './index.html';
import CSS from './style.css';
import APP from './app.js.txt';
import SW from './sw.js.txt';
import ICON from './icon.png';
import { newKeys, sendPush } from './push.js';

const ABC = 'ABCDEFGHJKMNPRSTUVYZ', DAY = 864e5, GRACE = 20000, LATE = 2000;
const NICKS = ['Tilki', 'Baykuş', 'Ahtapot', 'Kirpi', 'Panda', 'Karga', 'Sincap', 'Penguen', 'Kaplumbağa', 'Yunus', 'Kunduz', 'Bukalemun', 'Flamingo', 'Rakun', 'Martı', 'Zürafa'];
// Tek başına deneme için botların cevapları
const BOT_SAYS = ['Bunu söylersem gruptan atılırım.', 'Dün gece oldu, hâlâ kimseye anlatmadım.', 'Annem duymasın ama evet.', 'Bir kere yaptım, bir daha asla. Tamam, iki kere.', 'Hiç hatırlamıyorum desem inanır mısınız?', 'Suçu kediye attım, kedimiz bile yok.', 'Lise 2, matematik sınavı. Gerisini sormayın.', 'Üç yıldır saklıyorum, bugün de saklayacağım.', 'O kişi şu an bu odada olabilir.', 'Buzdolabının önünde, gece üçte, elimde kaşıkla.', 'Yaptım ve hiç pişman değilim.', 'Ağlayarak kaçtım, sonra geri dönüp özür diledim.'];
const wait = (a, b) => Date.now() + 1000 * pick(Array.from({ length: b - a + 1 }, (_, i) => a + i));
const pick = a => a[crypto.getRandomValues(new Uint32Array(1))[0] % a.length];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const DEV = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, ROUNDS = [1, 3, 5, 0];
const room = (env, code) => env.ROOMS.get(env.ROOMS.idFromName(code)), person = (env, id) => env.PEOPLE.get(env.PEOPLE.idFromName(id));
// Yalnızca gerçek bildirim servislerine istek atılır.
const PUSH_HOST = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)+(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))$/;
function cleanSub(b, env) {
  try {
    const u = new URL(b.endpoint), p256dh = b.keys.p256dh, auth = b.keys.auth;
    const ok = (u.protocol === 'https:' && !u.port && PUSH_HOST.test(u.hostname)) || (env.PUSH_TEST && u.host === env.PUSH_TEST);
    return ok && u.href.length < 1000 && /^[\w-]{87}$/.test(p256dh) && /^[\w-]{22}$/.test(auth) ? { endpoint: u.href, p256dh, auth } : null;
  } catch { return null; }
}
const tally = a => [0, 1, 2, 3, 4].map(e => (a.r || []).filter(x => x.e === e).length); // komik, şaşırtan, korkunç, üzen, beğenilen
const json = o => Response.json(o, { headers: { 'cache-control': 'no-store' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (p.startsWith('/ws/')) {
      const code = p.slice(4);
      if (!/^[A-Z]{5}$/.test(code) || req.headers.get('Upgrade') !== 'websocket') return new Response('', { status: 400 });
      const o = req.headers.get('Origin');
      if (o && new URL(o).host !== url.host) return new Response('', { status: 403 });
      return room(env, code).fetch(req);
    }
    if (p.startsWith('/api/') && req.method === 'POST') {
      let b; try { b = await req.json(); } catch { b = null; }
      b = b || {};
      const dev = DEV.test(b.dev) ? b.dev : null;
      const tone = Object.hasOwn(BANK, b.tone) && b.tone;
      if (p === '/api/ideas') return tone ? json(shuffle([...BANK[tone]])) : json({ error: 'gecersiz' });
      if (p === '/api/create') {
        if (!tone || !ROUNDS.includes(b.rounds)) return json({ error: 'gecersiz' });
        for (let i = 0; i < 5; i++) {
          const code = Array.from({ length: 5 }, () => pick(ABC)).join('');
          const r = await room(env, code).create(code, tone, b.rounds, dev);
          if (r) return json(r);
        }
        return json({ error: 'yogun' });
      }
      if (p === '/api/join') return json(/^[A-Z]{5}$/.test(b.code) ? await room(env, b.code).join(dev) : { error: 'oda_yok' });
      if (p === '/api/key') return json({ key: (await person(env, 'vapid').keys()).pub });
      if (!dev) return json({ error: 'gecersiz' });
      if (p === '/api/subscribe') {
        const sub = cleanSub(b.sub, env);
        if (!sub) return json({ error: 'gecersiz' });
        await person(env, dev).save(sub);
        return json({ ok: true });
      }
      if (p === '/api/unsubscribe') { await person(env, dev).save(null); return json({ ok: true }); }
      if (p === '/api/notify') {
        if (!/^[A-Z]{5}$/.test(b.code) || !await room(env, b.code).opened(dev)) return json({ error: 'gecersiz' });
        return json(await person(env, dev).announce(b.code, url.origin));
      }
    }
    if (p === '/vitray.png' || p === '/icon.png') return new Response(Uint8Array.from(atob(ICON), c => c.charCodeAt(0)), { headers: { 'content-type': 'image/png', 'cache-control': 'max-age=86400' } });
    if (p === '/manifest.json') {
      // iPhone'da ana ekrana eklenen uygulama aynı cihaz kimliğiyle açılsın diye
      const d = url.searchParams.get('d');
      return json({ name: 'Kapalı Kart', short_name: 'Kapalı Kart', lang: 'tr', id: '/', start_url: DEV.test(d) ? '/?d=' + d : '/', display: 'standalone', background_color: '#17305E', theme_color: '#17305E', icons: [{ src: '/vitray.png', sizes: '192x192', type: 'image/png' }] });
    }
    const file = { '/': [HTML, 'text/html'], '/style.css': [CSS, 'text/css'], '/app.js': [APP, 'text/javascript'], '/sw.js': [SW, 'text/javascript'] }[p];
    if (!file) return new Response('Sayfa bulunamadı', { status: 404 });
    return new Response(file[0], { headers: {
      'content-type': file[1] + '; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
      'content-security-policy': `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src https://cdn.jsdelivr.net; img-src 'self' data:; manifest-src 'self'; worker-src 'self'; connect-src 'self' wss://${url.host}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
    } });
  }
};

// Her oda bir Durable Object: durumu tutar, süreleri işletir, herkese anında bildirir.
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.s = await ctx.storage.get('s'); });
  }
  async create(code, tone, rounds, dev) {
    if (this.s) return null;
    this.s = { code, tone, rounds, dev, phase: 'lobby', step: 0, round: 0, played: 0, liked: [], log: [], deadline: null, q: null, players: [], questions: [], answers: [], touched: Date.now() };
    return this.add(dev);
  }
  async opened(dev) { return !!this.s && this.s.dev === dev; }
  async join(dev) {
    const s = this.s;
    if (!s) return { error: 'oda_yok' };
    const now = Date.now();
    s.players = s.players.filter(p => this.live(p) || now - p.seen < 120000);
    if (s.players.length >= 8) { // gerçek oyuncuya yer açmak için bir bot çıkar
      const b = s.players.findIndex(p => p.bot);
      if (b < 0) return { error: 'dolu' };
      s.players.splice(b, 1);
    }
    const r = await this.add(dev);
    if (s.phase !== 'lobby') this.link();
    return r;
  }
  async add(dev) {
    const s = this.s, used = s.players.map(p => p.nick);
    const p = { id: crypto.randomUUID(), token: crypto.randomUUID(), nick: pick(NICKS.filter(n => !used.includes(n))), dev, seen: Date.now() };
    s.players.push(p);
    await this.commit();
    return { code: s.code, token: p.token };
  }
  async fetch(req) {
    const [client, server] = Object.values(new WebSocketPair());
    const p = this.s?.players.find(x => x.token === new URL(req.url).searchParams.get('t'));
    if (!p) {
      server.accept();
      server.send(JSON.stringify({ error: this.s ? 'cikti' : 'oda_yok' }));
      server.close(1000);
    } else {
      this.ctx.getWebSockets(p.id).forEach(w => w.close(1000));
      this.ctx.acceptWebSocket(server, [p.id]);
      server.serializeAttachment({ id: p.id, at: Date.now() });
      p.seen = Date.now();
      await this.commit();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // Birlikte oynayanları birbirine bağlar, sonraki odada haber verilebilsin diye.
  link() {
    const devs = [...new Set(this.active().map(p => p.dev).filter(Boolean))];
    if (devs.length > 1) this.ctx.waitUntil(Promise.allSettled(devs.map(d => person(this.env, d).meet(devs.filter(x => x !== d)))));
  }
  live(p) {
    return !!p.bot || this.ctx.getWebSockets(p.id).some(w => w.readyState === 1 &&
      Date.now() - Math.max(w.deserializeAttachment().at, +(this.ctx.getWebSocketAutoResponseTimestamp(w) || 0)) < 45000);
  }
  active() { const now = Date.now(); return this.s.players.filter(p => this.live(p) || now - p.seen < GRACE); }
  host() { return this.active().find(p => !p.bot) || this.s.players.find(p => !p.bot) || this.s.players[0]; }
  left() { return new Set(this.s.questions.filter(q => !q.used).map(q => q.body)).size; }

  to(phase, ms) { const s = this.s; s.phase = phase; s.step++; s.deadline = ms ? Date.now() + ms : null; s.players.forEach(p => { if (p.bot) p.at = phase === 'question' ? wait(2, 7) : wait(4, 12); }); }
  // Tepki alan soru ve cevapları, kimin tepki verdiğini silerek oyun sonuna saklar.
  archive() {
    const s = this.s;
    if (s.phase !== 'reveal') return;
    const answers = s.answers.filter(a => !a.hidden && a.r?.length).map(a => ({ body: a.body, c: tally(a) }));
    const likes = s.liked?.length || 0;
    if (likes || answers.length) s.log = [...(s.log || []), { q: s.q, likes, answers }].slice(-60);
    s.liked = [];
  }
  awards() {
    const log = this.s.log || [], all = log.flatMap(x => x.answers.map(a => ({ ...a, q: x.q })));
    const top = (list, score) => list.reduce((best, x) => score(x) > (best ? score(best) : 0) ? x : best, null);
    const total = a => a.c.reduce((n, x) => n + x, 0), best = top(log, x => x.likes);
    return {
      question: best && { q: best.q, n: best.likes, answer: top(best.answers, a => a.c[4] * 100 + total(a))?.body || null },
      answers: [4, 0, 1, 2, 3].map(e => { const a = top(all, x => x.c[e]); return a && { e, n: a.c[e], q: a.q, body: a.body }; }).filter(Boolean)
    };
  }
  draw() {
    this.archive();
    const s = this.s, q = pick(s.questions.filter(x => !x.used));
    s.questions.forEach(x => { if (x.body === q.body) x.used = true; });
    s.q = q.body; s.answers = []; s.played = (s.played || 0) + 1;
    this.to('draw', 7000);
  }
  // Zamanı gelen botlar sorusunu ya da cevabını yazar
  bots(now) {
    const s = this.s, isQ = s.phase === 'question';
    if (!isQ && s.phase !== 'answer') return;
    const list = isQ ? s.questions : s.answers;
    for (const p of s.players) {
      if (!p.bot || !p.at || now < p.at) continue;
      p.at = null;
      const have = list.map(x => x.body), all = isQ ? BANK[s.tone] : BOT_SAYS.map(x => '🤖 ' + x), fresh = all.filter(x => !have.includes(x));
      list.push({ pid: p.id, body: pick(fresh.length ? fresh : all), ...(isQ && { used: false }) });
    }
  }
  advance() {
    const s = this.s, now = Date.now(), act = this.active();
    this.bots(now);
    if (s.phase === 'question') {
      const wrote = p => s.questions.some(q => q.pid === p.id), missing = act.filter(p => !wrote(p));
      if ((act.length && !missing.length) || now >= s.deadline + LATE) {
        for (const _ of missing) { // yazmayanların yerine hazır soru
          const have = s.questions.map(q => q.body), fresh = BANK[s.tone].filter(b => !have.includes(b));
          s.questions.push({ body: pick(fresh.length ? fresh : BANK[s.tone]), used: false });
        }
        s.questions.forEach(q => { delete q.pid; });
        s.questions.some(q => !q.used) ? this.draw() : this.to('lobby');
      }
    } else if (s.phase === 'draw') {
      if (now >= s.deadline) this.to('answer', 90000);
    } else if (s.phase === 'answer') {
      if ((act.length && act.every(p => s.answers.some(a => a.pid === p.id))) || now >= s.deadline + LATE) {
        // cevap ile yazan arasındaki bağ burada silinir
        s.answers = shuffle(s.answers.map(a => ({ id: crypto.randomUUID(), body: a.body })));
        this.to('reveal');
      }
    }
  }
  async commit() {
    const s = this.s, now = Date.now();
    s.touched = now;
    this.advance();
    await this.ctx.storage.put('s', s);
    await this.plan();
    this.broadcast();
  }
  async plan() {
    const s = this.s, now = Date.now(), t = [s.touched + DAY];
    if (s.deadline) t.push(s.deadline + (s.phase === 'draw' ? 0 : LATE));
    if (['question', 'answer'].includes(s.phase)) for (const p of s.players) if (p.at) t.push(p.at + 10);
    for (const p of s.players) if (!this.live(p) && now - p.seen < GRACE) t.push(p.seen + GRACE + 50);
    await this.ctx.storage.setAlarm(Math.max(now + 20, Math.min(...t)));
  }
  async alarm() {
    const s = this.s;
    if (!s) return;
    if (Date.now() - s.touched >= DAY) {
      this.ctx.getWebSockets().forEach(w => w.close(1000));
      this.s = undefined;
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      return;
    }
    this.advance();
    await this.ctx.storage.put('s', s);
    await this.plan();
    this.broadcast();
  }
  view(me, act, host) {
    const s = this.s, list = s.phase === 'question' ? s.questions.filter(q => q.pid) : s.phase === 'answer' ? s.answers : [];
    return {
      phase: s.phase, step: s.step, round: s.round, rounds: s.rounds || 0, played: s.played || 0, tone: s.tone, ms_left: s.deadline ? Math.max(0, s.deadline - Date.now()) : null,
      host: host.id === me.id, players: act.map(p => ({ nick: p.nick, bot: !!p.bot, me: p.id === me.id, host: p.id === host.id })),
      submitted: list.some(x => x.pid === me.id), done: list.length,
      question: ['draw', 'answer', 'reveal'].includes(s.phase) ? s.q : null, left: this.left(),
      answers: s.phase === 'reveal' ? s.answers.filter(a => !a.hidden).map(a => !a.open ? { id: a.id } : ({ id: a.id, open: a.open, body: a.body, c: tally(a), mine: a.r?.find(x => x.p === me.id)?.e ?? null })) : null,
      likes: s.liked?.length || 0, liked: !!s.liked?.includes(me.id), awards: s.phase === 'end' ? s.awards || null : null
    };
  }
  broadcast() {
    const act = this.active(), host = this.host();
    for (const w of this.ctx.getWebSockets()) {
      const me = this.s.players.find(p => p.id === w.deserializeAttachment()?.id);
      if (me && w.readyState === 1) try { w.send(JSON.stringify(this.view(me, act, host))); } catch { /* kapanıyor */ }
    }
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 4000) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const me = this.s?.players.find(p => p.id === ws.deserializeAttachment()?.id);
    const error = me ? this.handle(me, m) : 'cikti';
    try { ws.send(JSON.stringify(error ? { re: m.id, error } : { re: m.id, ok: true })); } catch { /* kapanıyor */ }
    if (!error) await this.commit();
    if (!error && m.a === 'leave') ws.close(1000);
  }
  handle(me, m) {
    const s = this.s;
    if (m.a === 'leave') { s.players = s.players.filter(p => p !== me); return; }
    if (m.a === 'submit') {
      const text = typeof m.text === 'string' ? m.text.trim() : '';
      if (m.step !== s.step || !['question', 'answer'].includes(s.phase)) return 'gec';
      if (!text) return 'bos';
      const isQ = s.phase === 'question', list = isQ ? s.questions : s.answers;
      if (!list.some(x => x.pid === me.id)) list.push(isQ ? { pid: me.id, body: text.slice(0, 160), used: false } : { pid: me.id, body: text.slice(0, 400) });
      return;
    }
    if (m.a === 'react' || m.a === 'like') {
      if (m.step !== s.step || s.phase !== 'reveal') return 'gec';
      if (m.a === 'like') {
        s.liked = s.liked?.includes(me.id) ? s.liked.filter(x => x !== me.id) : [...(s.liked || []), me.id];
        return;
      }
      const a = s.answers.find(x => x.id === m.answer && x.open && !x.hidden);
      if (!a || ![0, 1, 2, 3, 4].includes(m.e)) return 'gecersiz';
      const old = a.r?.find(x => x.p === me.id)?.e;
      a.r = (a.r || []).filter(x => x.p !== me.id);
      if (old !== m.e) a.r.push({ p: me.id, e: m.e });
      return;
    }
    if (this.host() !== me) return 'kurucu_degil';
    if (m.step !== s.step) return 'gec';
    if (m.a === 'hide' && s.phase === 'reveal') {
      const a = s.answers.find(x => x.id === m.answer);
      if (a) a.hidden = true;
      return;
    }
    if (m.a === 'bot' && ['lobby', 'end'].includes(s.phase)) {
      if (s.players.length >= 8) return 'dolu';
      const used = s.players.map(p => p.nick);
      s.players.push({ id: crypto.randomUUID(), token: crypto.randomUUID(), nick: pick(NICKS.filter(n => !used.includes(n))), bot: true, seen: Date.now() });
      return;
    }
    if (m.a === 'nobots' && ['lobby', 'end'].includes(s.phase)) { s.players = s.players.filter(p => !p.bot); return; }
    if (m.a === 'flip' && s.phase === 'reveal') { // sıradaki kartı herkes için çevirir
      const rest = s.answers.filter(a => !a.open && !a.hidden);
      (m.answer === 'all' ? rest : rest.slice(0, 1)).forEach((a, i) => { a.open = Date.now() + i;
        for (const p of s.players) if (p.bot && pick([1, 1, 0])) a.r = [...(a.r || []), { p: p.id, e: pick([0, 1, 2, 3, 4]) }];
      });
      return;
    }
    if (m.a === 'finish' && s.phase === 'reveal') {
      this.archive(); s.awards = this.awards(); s.log = [];
      s.questions = s.questions.filter(q => q.used).slice(-40); s.answers = []; s.q = null; this.to('end'); return; }
    if (this.active().length < 2) return 'az_kisi';
    if (m.a === 'round' && (['lobby', 'end'].includes(s.phase) || (s.phase === 'reveal' && !(s.rounds && s.round >= s.rounds)))) {
      if (s.phase === 'end') { s.round = 0; s.played = 0; s.log = []; s.awards = null; }
      this.archive();
      s.questions = s.questions.filter(q => q.used).slice(-40); s.answers = []; s.q = null; s.round++;
      this.to('question', 30000);
      this.link();
      return;
    }
    if (m.a === 'next' && ['answer', 'reveal'].includes(s.phase) && this.left()) { this.draw(); return; }
    return 'gecersiz';
  }
  async webSocketClose(ws) { await this.gone(ws); }
  async webSocketError(ws) { await this.gone(ws); }
  async gone(ws) {
    const p = this.s?.players.find(x => x.id === ws.deserializeAttachment()?.id);
    if (!p) return;
    p.seen = Date.now();
    await this.commit();
  }
}

// Her cihaz için: bildirim adresi ve birlikte oynadığı cihazlar. İsim ya da cevap tutulmaz.
export class Person extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => { this.s = await ctx.storage.get('s') || { met: [] }; });
  }
  async keep() { await this.ctx.storage.put('s', this.s); await this.ctx.storage.setAlarm(Date.now() + 180 * DAY); }
  async alarm() { this.s = { met: [] }; await this.ctx.storage.deleteAll(); }
  async meet(devs) { this.s.met = [...new Set([...devs, ...this.s.met])].slice(0, 40); await this.keep(); }
  async save(sub) { this.s.sub = sub || undefined; await this.keep(); }
  async keys() {
    return this.ctx.blockConcurrencyWhile(async () => {
      let k = await this.ctx.storage.get('k');
      if (!k) { k = await newKeys(); await this.ctx.storage.put('k', k); }
      return k;
    });
  }
  async announce(code, origin) {
    if (Date.now() - (this.s.last || 0) < 120000) return { wait: true };
    this.s.last = Date.now();
    await this.keep();
    const keys = await person(this.env, 'vapid').keys();
    const r = await Promise.allSettled(this.s.met.map(d => person(this.env, d).push(code, keys, origin)));
    const sent = r.filter(x => x.value === true).length;
    if (!sent) { this.s.last = 0; await this.keep(); }
    return { sent, met: this.s.met.length };
  }
  async push(code, keys, origin) {
    if (!this.s.sub) return false;
    const status = await sendPush(this.s.sub, JSON.stringify({ code }), keys, origin);
    if (status === 404 || status === 410) { this.s.sub = undefined; await this.keep(); }
    return status >= 200 && status < 300;
  }
}
