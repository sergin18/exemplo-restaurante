(() => {
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app'), modal = $('#modal');
const DEMO = !!window.DEMO;
const { money, PAY } = Core;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cents = v => Math.round(parseFloat(String(v).replace(/\s|R\$/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) * 100) || 0;
const dec = c => (c / 100).toFixed(2).replace('.', ',');
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('fn_' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('fn_' + k, JSON.stringify(v)); } catch {} }
};

const api = window.API || (async (method, path, body) => {
  const res = await fetch('/api' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({ error: 'Sem conexão com a loja.' }));
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
  return data;
});

let M, cart = store.get('cart', []), form = store.get('form', {}), D, tab = 'pedidos', poll, known, draft;

function toast(msg) {
  let t = $('#toast');
  (modal.open ? modal : document.body).appendChild(t);
  t.textContent = msg; clearTimeout(toast.t); toast.t = setTimeout(() => t.textContent = '', 3500);
}
function open(html) { document.body.appendChild($('#toast')); modal.innerHTML = `<div class="sheet">${html}</div>`; if (!modal.open) modal.showModal(); }
const close = () => modal.open && modal.close();
const head = t => `<div class="head"><h2>${esc(t)}</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div>`;
const demoBar = () => DEMO ? `<div class="demo"><div class="wrap"><span>Demonstração com loja fictícia. Nada é enviado.</span><span><a href="#inicio">Ver como cliente</a> · <a href="#admin">Ver como restaurante</a></span></div></div>` : '';
const setTheme = c => document.documentElement.style.setProperty('--accent', c);

/* ================= cliente ================= */
const prod = id => M.products.find(p => p.id === id);
const from = p => Math.min(...p.sizes.map(s => s.price));
const itemHTML = p => `<button class="item" data-act="product" data-id="${p.id}" ${p.available ? '' : 'disabled'}>
  <span><h3>${esc(p.name)}</h3><p>${esc(p.desc)}</p><span class="money">${p.available ? (p.sizes.length > 1 ? 'a partir de ' : '') + money(from(p)) : 'Esgotado hoje'}</span></span>
  ${p.photo ? `<img src="${p.photo}" alt="" loading="lazy">` : ''}<span class="plus" aria-hidden="true">+</span></button>`;
const DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const phoneFmt = p => String(p).replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');

async function home(anchor) {
  M = await api('GET', '/menu');
  const s = M.store; setTheme(s.accent); document.title = s.name;
  const cats = M.categories.filter(c => M.products.some(p => p.categoryId === c.id));
  const featured = M.products.filter(p => p.featured && p.available).slice(0, 3);
  app.innerHTML = `${demoBar()}
  <header><div class="wrap"><a class="logo" href="#inicio">${esc(s.name)}</a><span class="status ${s.open ? '' : 'off'}">${s.open ? 'Aberto agora' : 'Fechado agora'}</span></div></header>
  <main>
  <div class="wrap hero">
    <div><h1>${esc(s.tagline)}</h1>
      <p class="sub">Peça direto pelo site e acompanhe o horário previsto. Entrega a partir de ${s.prepMin + (s.zones.length ? Math.min(...s.zones.map(z => z.min)) : 0)} minutos.</p>
      <div class="actions"><a class="btn pri big" href="#cardapio">Fazer meu pedido</a>
      ${s.hasCoupon ? `<span class="small mute">${s.couponPct}% no primeiro pedido com <b>${esc(s.couponCode)}</b></span>` : ''}</div>
    </div>
    ${featured.length ? `<div class="top"><h2>Os preferidos da casa</h2>${featured.map(itemHTML).join('')}</div>` : ''}
  </div>
  <div class="wrap"><ol class="steps">
    <li><b>Escolha</b><span class="mute small">Monte o pedido no cardápio, com tamanho e adicionais.</span></li>
    <li><b>Confirme</b><span class="mute small">Informe o endereço e como vai pagar. Sem cadastro.</span></li>
    <li><b>Receba o aviso</b><span class="mute small">A confirmação e o horário previsto chegam no seu WhatsApp.</span></li>
  </ol></div>
  <div class="wrap menu" id="cardapio">
    <nav class="cats">${cats.map(c => `<button class="btn sm" data-act="goto" data-id="cat-${c.id}">${esc(c.name)}</button>`).join('')}</nav>
    ${cats.map(c => `<section id="cat-${c.id}"><h2>${esc(c.name)}</h2><div class="items">${M.products.filter(p => p.categoryId === c.id).map(itemHTML).join('')}</div></section>`).join('')}
  </div></main>
  <footer><div class="wrap small">
    <div><h3>Onde estamos</h3><p>${esc(s.address)}</p><p>${esc(phoneFmt(s.phone))}</p></div>
    <div><h3>Horários</h3>${s.hours.map((h, i) => `<div class="line"><span>${DAYS[i]}</span><span>${h.closed ? 'Fechado' : h.open + ' às ' + h.close}</span></div>`).join('')}</div>
    <div><h3>Entrega</h3>${s.zones.map(z => `<div class="line"><span>${esc(z.name)}</span><span>${money(z.fee)}</span></div>`).join('')}<p class="mute">Pedido mínimo ${money(s.minOrder)}</p><a class="link" href="#admin">Área do restaurante</a></div>
  </div></footer><div id="bar"></div>`;
  cartBar();
  if (anchor) document.getElementById(anchor)?.scrollIntoView(); else scrollTo(0, 0);
}

function cartBar() {
  const n = cart.reduce((t, i) => t + i.qty, 0), bar = $('#bar');
  if (bar) bar.innerHTML = n ? `<div class="cartbar"><button class="btn pri big block" data-act="cart"><span>Ver pedido (${n})</span><span class="money">${money(cart.reduce((t, i) => t + i.preview * i.qty, 0))}</span></button></div>` : '';
}
const saveCart = () => { store.set('cart', cart); cartBar(); };

function productModal(id) {
  const p = prod(id), c = M.categories.find(x => x.id === p.categoryId);
  const halves = c.halves ? M.products.filter(x => x.categoryId === c.id && x.id !== p.id && x.available) : [];
  draft = { p, c, qty: 1 };
  open(`${head(p.name)}<p class="mute">${esc(p.desc)}</p><form id="item">
  <div style="display:grid;gap:16px">
  ${p.sizes.length > 1 ? `<fieldset><legend>Tamanho</legend><div class="seg">${p.sizes.map((z, i) => `<label><input type="radio" name="size" value="${z.id}" ${i === Math.min(1, p.sizes.length - 1) ? 'checked' : ''}><span>${esc(z.name)}<br><b class="money">${money(z.price)}</b></span></label>`).join('')}</div></fieldset>` : `<input type="hidden" name="size" value="${p.sizes[0].id}">`}
  ${halves.length ? `<label>Meio a meio (opcional)<select name="half"><option value="">Inteira de ${esc(p.name)}</option>${halves.map(h => `<option value="${h.id}">Metade ${esc(h.name)}</option>`).join('')}</select><span class="mute small">${M.store.halfRule === 'media' ? 'Vale a média dos dois sabores.' : 'Vale o preço do sabor mais caro.'}</span></label>` : ''}
  ${c.extras.length ? `<fieldset><legend>Adicionais</legend>${c.extras.map(e => `<label class="check"><input type="checkbox" name="extra" value="${e.id}"><span>${esc(e.name)}</span><span class="money">+ ${money(e.price)}</span></label>`).join('')}</fieldset>` : ''}
  <label>Alguma observação?<input name="obs" maxlength="140" placeholder="Ex.: sem cebola"></label>
  <div class="line"><span class="qty"><button type="button" data-act="dq" data-d="-1" aria-label="Menos um">−</button><b id="q">1</b><button type="button" data-act="dq" data-d="1" aria-label="Mais um">+</button></span>
  <button class="btn pri" id="add"></button></div></div></form>`);
  unitPrice();
}
function unitPrice() {
  const f = $('#item'); if (!f) return;
  const { p, c, qty } = draft, size = p.sizes.find(z => z.id === f.elements.size.value);
  let v = size.price;
  const half = f.elements.half?.value && prod(f.elements.half.value);
  const hs = half && half.sizes.find(z => z.name === size.name);
  if (hs) v = M.store.halfRule === 'media' ? Math.round((v + hs.price) / 2) : Math.max(v, hs.price);
  const extras = $$('input[name=extra]:checked', f).map(i => c.extras.find(e => e.id === i.value));
  v += extras.reduce((t, e) => t + e.price, 0);
  draft.item = { productId: p.id, sizeId: size.id, halfId: hs ? half.id : '', extraIds: extras.map(e => e.id), preview: v,
    label: (hs ? `½ ${p.name} + ½ ${half.name}` : p.name) + (size.name === 'Único' ? '' : ' · ' + size.name), sub: extras.map(e => e.name).join(', ') };
  $('#add').textContent = `Adicionar · ${money(v * qty)}`;
  $('#q').textContent = qty;
}

function cartModal() {
  if (!cart.length) return close(), cartBar();
  const s = M.store, type = form.type || 'entrega';
  const radio = (name, val, label, cur) => `<label><input type="radio" name="${name}" value="${val}" ${cur === val ? 'checked' : ''}><span>${label}</span></label>`;
  const inp = (name, label, attrs = '') => `<label>${label}<input name="${name}" value="${esc(form[name])}" ${attrs}></label>`;
  const pays = Object.keys(PAY).filter(k => s.payments[k]);
  const pay = pays.includes(form.payment) ? form.payment : pays[0];
  open(`${head('Seu pedido')}
  ${cart.map((i, n) => `<div class="cartline"><div class="line"><span><b>${esc(i.label)}</b><br><span class="small mute">${esc([i.sub, i.obs].filter(Boolean).join(' · '))}</span></span><span class="money">${money(i.preview * i.qty)}</span></div>
    <span class="qty"><button data-act="cq" data-n="${n}" data-d="-1" aria-label="Menos um">−</button><b>${i.qty}</b><button data-act="cq" data-n="${n}" data-d="1" aria-label="Mais um">+</button></span></div>`).join('')}
  <button class="link" data-act="close">Adicionar mais itens</button>
  <form id="checkout" novalidate><div style="display:grid;gap:14px">
    <div class="seg">${radio('type', 'entrega', 'Entregar', type)}${radio('type', 'retirada', 'Retirar na loja', type)}</div>
    ${inp('name', 'Seu nome', 'autocomplete="name"')}
    ${inp('phone', 'WhatsApp com DDD', 'type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="85 91234-5678"')}
    <div id="addr" ${type === 'entrega' ? '' : 'hidden'} style="display:grid;gap:14px">
      <label>Bairro<select name="zoneId"><option value="">Escolha o bairro</option>${s.zones.map(z => `<option value="${z.id}" ${form.zoneId === z.id ? 'selected' : ''}>${esc(z.name)} · ${money(z.fee)}</option>`).join('')}</select></label>
      ${inp('street', 'Rua', 'autocomplete="address-line1"')}
      <div class="row">${inp('number', 'Número')}${inp('complement', 'Complemento')}</div>
      ${inp('ref', 'Ponto de referência (opcional)')}
    </div>
    <fieldset><legend>Pagamento</legend><div class="seg">${pays.map(k => radio('payment', k, PAY[k].replace(' na entrega', ''), pay)).join('')}</div></fieldset>
    <label id="change" ${pay === 'dinheiro' ? '' : 'hidden'}>Troco para quanto? (opcional)<input name="changeFor" inputmode="decimal" value="${esc(form.changeFor)}"></label>
    ${s.hasCoupon ? inp('coupon', 'Cupom', 'autocapitalize="characters"') : ''}
    <label class="check"><input type="checkbox" name="consent" ${form.consent ? 'checked' : ''}><span>Quero receber a confirmação e o andamento deste pedido no WhatsApp.</span></label>
    <div id="sum" style="display:grid;gap:4px"></div>
    <p class="err" id="err" role="alert"></p>
    <button class="btn pri big block" id="send" ${s.open ? '' : 'disabled'}>${s.open ? 'Confirmar pedido' : 'Loja fechada agora'}</button>
  </div></form>`);
  summary();
}
function readForm() {
  const f = $('#checkout'); if (!f) return;
  form = Object.fromEntries(new FormData(f)); form.consent = !!f.elements.consent.checked;
  store.set('form', form);
  $('#addr').hidden = form.type !== 'entrega';
  $('#change').hidden = form.payment !== 'dinheiro';
}
const payload = () => ({ ...form, changeFor: cents(form.changeFor || 0), items: cart });
let sumSeq = 0;
async function summary() {
  const n = ++sumSeq;
  try {
    const q = await api('POST', '/quote', payload());
    if (n !== sumSeq || !$('#sum')) return;
    $('#sum').innerHTML = `<div class="line"><span>Itens</span><span class="money">${money(q.subtotal)}</span></div>
      ${q.type === 'entrega' ? `<div class="line"><span>Taxa de entrega</span><span class="money">${q.zone ? money(q.fee) : 'escolha o bairro'}</span></div>` : ''}
      ${q.discount ? `<div class="line"><span>Desconto</span><span class="money">− ${money(q.discount)}</span></div>` : ''}
      <div class="line total"><span>Total</span><span class="money">${money(q.total)}</span></div>
      <p class="small mute">Previsão: ${q.etaMin} a ${q.etaMax} minutos. ${esc(q.couponMsg)}</p>`;
  } catch (e) { if ($('#err')) $('#err').textContent = e.message; }
}

async function submitOrder() {
  readForm(); const btn = $('#send'); btn.disabled = true; $('#err').textContent = '';
  form.requestId ||= uid(); store.set('form', form);
  try {
    const o = await api('POST', '/orders', payload());
    cart = []; delete form.requestId; delete form.coupon; store.set('form', form); saveCart(); close();
    location.hash = 'pedido-' + o.token;
  } catch (e) { $('#err').textContent = e.message; btn.disabled = false; }
}

const STEPS = ['novo', 'preparo', 'saiu', 'concluido'];
async function track(token) {
  let o;
  try { o = await api('GET', '/orders/' + token); }
  catch (e) { app.innerHTML = `${demoBar()}<div class="wrap track"><h2>${esc(e.message)}</h2><a class="btn" href="#inicio">Voltar ao cardápio</a></div>`; return; }
  const at = STEPS.indexOf(o.status);
  const msgs = DEMO ? window.demoMessages(o.number) : [];
  app.innerHTML = `${demoBar()}<div class="wrap track">
    <div><p class="mute">${esc(o.store)} · pedido nº ${o.number}</p>
    <h2>${o.status === 'cancelado' ? 'Pedido cancelado' : o.status === 'concluido' ? 'Pedido concluído' : `${o.type === 'entrega' ? 'Chega' : 'Fica pronto'} entre ${o.window.replace(' às ', ' e ')}`}</h2></div>
    ${o.status === 'cancelado' ? `<p>Ligue para ${esc(phoneFmt(o.phone))} para saber o motivo.</p>` : `<ol class="progress">${['Recebido', 'Em preparo', o.type === 'entrega' ? 'Saiu para entrega' : 'Pronto', 'Concluído'].map((t, i) => `<li class="${i <= at ? 'on' : ''}">${t}</li>`).join('')}</ol>`}
    <div class="box">${o.items.map(i => `<div class="line"><span>${i.qty}× ${esc(i.name)} ${esc(i.size)}</span><span class="money">${money(i.total)}</span></div>`).join('')}
      ${o.fee ? `<div class="line mute"><span>Entrega</span><span class="money">${money(o.fee)}</span></div>` : ''}${o.discount ? `<div class="line mute"><span>Desconto</span><span class="money">− ${money(o.discount)}</span></div>` : ''}
      <div class="line total"><span>Total · ${PAY[o.payment]}</span><span class="money">${money(o.total)}</span></div></div>
    ${o.pixKey && o.status !== 'cancelado' ? `<div class="box"><b>Pague com Pix</b><span style="overflow-wrap:anywhere" id="pix">${esc(o.pixKey)}</span><button class="btn" data-act="copy">Copiar chave Pix</button><span class="small mute">Valor: ${money(o.total)}. A loja confere o pagamento antes de entregar.</span></div>` : ''}
    ${msgs.length ? `<div style="display:grid;gap:8px"><b>O que chegaria no seu WhatsApp</b>${msgs.map(m => `<div class="bubble">${esc(m)}</div>`).join('')}</div>` : ''}
    <a class="btn" href="#inicio">Voltar ao cardápio</a></div>`;
  poll = setTimeout(() => location.hash === '#pedido-' + token && track(token), 8000);
}

/* ================= restaurante ================= */
async function load() { D = await api('GET', '/admin/data'); setTheme(D.settings.accent); }
async function admin() {
  try { await load(); } catch (e) { if (e.status === 401) return login(); throw e; }
  known = new Set(D.orders.map(o => o.id));
  renderAdmin();
  clearInterval(admin.t);
  admin.t = setInterval(async () => {
    try {
      await load();
      const news = D.orders.filter(o => !known.has(o.id)); news.forEach(o => known.add(o.id));
      if (news.length) {
        beep(); toast(`Novo pedido nº ${news[0].number}`);
        if (!DEMO && store.get('auto', false)) printOrders(news);
      }
      // não redesenha telas com formulário, para não apagar o que está sendo digitado
      if (['pedidos', 'vendas', 'mensagens'].includes(tab) && !modal.open) renderAdmin();
    } catch (e) { if (e.status === 401) { clearInterval(admin.t); login(); } }
  }, 5000);
}
function login() {
  app.innerHTML = `${demoBar()}<div class="wrap track"><h2>Área do restaurante</h2><form id="login" style="display:grid;gap:12px"><label>Senha<input type="password" name="password" autocomplete="current-password" required></label><p class="err" id="err" role="alert"></p><button class="btn pri">Entrar</button></form><a class="link" href="#inicio">Voltar ao site</a></div>`;
}
let actx;
function beep() {
  if (!actx) return;
  [0, .22, .44].forEach(t => { const o = actx.createOscillator(), g = actx.createGain(); o.connect(g); g.connect(actx.destination); o.frequency.value = 880; g.gain.value = .15; o.start(actx.currentTime + t); o.stop(actx.currentTime + t + .14); });
}

const when = iso => new Date(iso).toLocaleString('pt-BR', { timeZone: D.settings.timezone, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const LABEL = { novo: 'Novo', preparo: 'Em preparo', saiu: 'Saiu / pronto', concluido: 'Concluído', cancelado: 'Cancelado' };
const NEXT = { novo: ['preparo', 'Aceitar e preparar'], preparo: ['saiu', 'Saiu / está pronto'], saiu: ['concluido', 'Concluir'] };
function note(o) {
  return `<div class="note"><h3>${esc(D.settings.name)}</h3><div style="text-align:center">PEDIDO Nº ${o.number} · ${when(o.createdAt)}<br>*** ${o.type === 'entrega' ? 'ENTREGA' : 'RETIRADA'} ***</div><hr>
  ${o.items.map(i => `<div class="line"><b>${i.qty}x ${esc(i.name)}${i.size ? ' - ' + esc(i.size) : ''}</b><span>${dec(i.total)}</span></div>${i.extras.length ? `<div>  + ${esc(i.extras.join(', '))}</div>` : ''}${i.obs ? `<div><b>  OBS: ${esc(i.obs)}</b></div>` : ''}`).join('')}<hr>
  <div class="line"><span>Itens</span><span>${dec(o.subtotal)}</span></div>${o.fee ? `<div class="line"><span>Entrega</span><span>${dec(o.fee)}</span></div>` : ''}${o.discount ? `<div class="line"><span>Desconto</span><span>-${dec(o.discount)}</span></div>` : ''}
  <div class="line big"><span>TOTAL</span><span>${money(o.total)}</span></div><div>Pagamento: ${PAY[o.payment]}${o.changeFor ? `<br>Troco para ${money(o.changeFor)} (levar ${money(o.changeFor - o.total)})` : ''}</div><hr>
  <b>${esc(o.customer.name)}</b><br>${esc(phoneFmt(o.customer.phone))}<br>${o.address ? `${esc(o.address.street)}, ${esc(o.address.number)} ${esc(o.address.complement)}<br>${esc(o.address.zone)}${o.address.ref ? '<br>Ref.: ' + esc(o.address.ref) : ''}` : 'Retira no balcão'}<hr>
  <div style="text-align:center">Previsão: ${o.window}<br>Não é documento fiscal</div></div>`;
}
function printOrders(list) {
  $('#print').innerHTML = list.map(o => `<div style="break-after:page">${note(o)}</div>`).join('');
  window.print();
}

function renderAdmin() {
  const tabs = { pedidos: 'Pedidos', cardapio: 'Cardápio', precos: 'Preços', insumos: 'Insumos', vendas: 'Vendas', mensagens: 'Mensagens', ajustes: 'Ajustes' };
  const y = scrollY;
  app.innerHTML = `${demoBar()}<div class="wrap"><div class="line" style="align-items:center;padding-block:14px"><span class="logo">${esc(D.settings.name)}</span><span class="actions">${DEMO ? '' : '<button class="btn sm" data-act="logout">Sair</button>'}<a class="btn sm" href="#inicio">Ver site</a></span></div>
    <div class="tabs" role="tablist">${Object.entries(tabs).map(([k, v]) => `<button role="tab" aria-selected="${k === tab}" data-act="tab" data-id="${k}">${v}${k === 'pedidos' && D.orders.some(o => o.status === 'novo') ? ` (${D.orders.filter(o => o.status === 'novo').length})` : ''}</button>`).join('')}</div>
    <div class="panel">${views[tab]()}</div></div>`;
  scrollTo(0, y);
}
const views = {
  pedidos() {
    const active = D.orders.filter(o => !['concluido', 'cancelado'].includes(o.status)).reverse();
    const done = D.orders.filter(o => ['concluido', 'cancelado'].includes(o.status)).slice(0, 20);
    const card = o => `<article class="box"><div class="line"><b>Nº ${o.number} · ${esc(o.customer.name)}</b><span class="pill ${o.status}">${LABEL[o.status]}</span></div>
      <span class="small mute">${when(o.createdAt)} · ${o.type === 'entrega' ? esc(o.address.zone) : 'Retirada'} · previsão ${o.window}</span>
      <div>${o.items.map(i => `<div>${i.qty}× ${esc(i.name)} ${esc(i.size)}${i.extras.length ? ` <span class="mute">+ ${esc(i.extras.join(', '))}</span>` : ''}${i.obs ? ` <b>(${esc(i.obs)})</b>` : ''}</div>`).join('')}</div>
      <div class="line"><b class="money">${money(o.total)}</b><span class="small">${PAY[o.payment]}</span></div>
      <div class="actions">${NEXT[o.status] ? `<button class="btn sm pri" data-act="status" data-id="${o.id}" data-s="${NEXT[o.status][0]}">${NEXT[o.status][1]}</button>` : ''}
      <button class="btn sm" data-act="note" data-id="${o.id}">Ver nota</button>
      ${NEXT[o.status] ? `<button class="btn sm" data-act="eta" data-id="${o.id}">+10 min</button><button class="link small" data-act="cancel" data-id="${o.id}">Cancelar</button>` : ''}</div></article>`;
    return `<div class="actions"><button class="btn sm" data-act="sound">${actx ? 'Som ligado' : 'Ligar alerta sonoro'}</button>
      ${DEMO ? '' : `<label class="check"><input type="checkbox" id="auto" ${store.get('auto', false) ? 'checked' : ''}><span>Imprimir pedidos novos automaticamente neste computador</span></label>`}</div>
      ${active.length ? `<div class="cols">${active.map(card).join('')}</div>` : '<p class="mute">Nenhum pedido em andamento. Os novos aparecem aqui sozinhos.</p>'}
      ${done.length ? `<h3>Encerrados</h3><div class="cols">${done.map(card).join('')}</div>` : ''}`;
  },
  cardapio() {
    return `<div class="actions"><button class="btn pri" data-act="edit">Novo prato</button><button class="btn" data-act="editcat">Nova categoria</button></div>
    ${D.categories.map(c => `<div class="box"><div class="line"><h3>${esc(c.name)}</h3><button class="btn sm" data-act="editcat" data-id="${c.id}">Categoria e adicionais</button></div>
      ${D.products.filter(p => p.categoryId === c.id).map(p => `<div class="line cartline" style="align-items:center;flex-wrap:wrap"><span><b>${esc(p.name)}</b> <span class="small mute">${p.sizes.map(z => money(z.price)).join(' / ')}</span></span>
        <span class="actions"><button class="btn sm" data-act="toggle" data-id="${p.id}">${p.available ? 'Pausar' : 'Voltar a vender'}</button><button class="btn sm" data-act="edit" data-id="${p.id}">Editar</button></span></div>`).join('') || '<p class="mute">Sem pratos.</p>'}</div>`).join('')}`;
  },
  precos() {
    const p = D.settings.pricing;
    return `<form id="pricing" class="box"><b>Como o preço sugerido é calculado</b><div class="row">
      <label>Taxas de cartão e Pix (%)<input name="feesPct" type="number" min="0" max="90" step="0.1" value="${p.feesPct}"></label>
      <label>Custos fixos (% da venda)<input name="fixedPct" type="number" min="0" max="90" step="0.1" value="${p.fixedPct}"></label>
      <label>Lucro desejado (%)<input name="marginPct" type="number" min="0" max="90" step="0.1" value="${p.marginPct}"></label>
      <button class="btn pri">Recalcular</button></div>
      <p class="small mute">Preço sugerido = custo dos insumos ÷ (1 − taxas − custos fixos − lucro), arredondado para cima em ,90. Custos fixos são aluguel, equipe, gás e energia divididos pelo faturamento do mês.</p></form>
    <div class="table"><table><thead><tr><th>Item</th><th class="n">Custo</th><th class="n">Preço atual</th><th class="n">Lucro real</th><th class="n">Sugerido</th><th></th></tr></thead><tbody>
    ${D.products.flatMap(pr => pr.sizes.map(z => { const r = Core.pricing(D, z); return `<tr><td>${esc(pr.name)} <span class="mute">${z.name === 'Único' ? '' : esc(z.name)}</span></td>
      <td class="n">${r.cost ? money(r.cost) : 'sem ficha'}</td><td class="n">${money(z.price)}</td>
      <td class="n ${r.margin !== null && r.margin < p.marginPct ? 'low' : ''}">${r.margin === null ? '–' : r.margin.toFixed(1).replace('.', ',') + '%'}</td>
      <td class="n">${r.suggested ? money(r.suggested) : '–'}</td>
      <td class="n">${r.suggested && r.suggested !== z.price ? `<button class="btn sm" data-act="apply" data-p="${pr.id}" data-s="${z.id}" data-v="${r.suggested}">${r.suggested > z.price ? 'Aumentar' : 'Reduzir'}</button>` : ''}</td></tr>`; })).join('')}</tbody></table></div>`;
  },
  insumos() {
    return `<p class="mute">Atualize o preço quando o fornecedor mudar. O custo de todos os pratos que usam o insumo é recalculado.</p>
    <div style="display:grid;gap:8px">${[...D.ingredients, { id: '', name: '', unit: 'kg', price: 0 }].map(i => `<form class="ing row box" data-id="${i.id}">
      <label>${i.id ? 'Insumo' : 'Novo insumo'}<input name="name" value="${esc(i.name)}" required></label>
      <label>Unidade<select name="unit">${['kg', 'l', 'un'].map(u => `<option ${u === i.unit ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
      <label>Preço pago por unidade (R$)<input name="price" inputmode="decimal" value="${i.id ? dec(i.price) : ''}" required></label>
      <span class="actions"><button class="btn sm ${i.id ? '' : 'pri'}">${i.id ? 'Salvar' : 'Adicionar'}</button>${i.id ? `<button type="button" class="link small" data-act="del" data-kind="ingredients" data-id="${i.id}">Excluir</button>` : ''}</span></form>`).join('')}</div>`;
  },
  vendas() {
    const day = iso => new Date(iso).toLocaleDateString('pt-BR', { timeZone: D.settings.timezone });
    const ok = D.orders.filter(o => o.status !== 'cancelado');
    const block = (title, list) => { const t = list.reduce((s, o) => s + o.total, 0); return `<div class="box"><span class="mute">${title}</span><h2 class="money">${money(t)}</h2><span>${list.length} pedidos · ticket médio ${money(list.length ? Math.round(t / list.length) : 0)}</span></div>`; };
    const top = {}; ok.forEach(o => o.items.forEach(i => top[i.name] = (top[i.name] || 0) + i.qty));
    return `<div class="cols">${block('Hoje', ok.filter(o => day(o.createdAt) === day(Date.now())))}${block('Últimos 7 dias', ok.filter(o => Date.now() - new Date(o.createdAt) < 7 * 864e5))}</div>
      <div class="box"><h3>Mais vendidos</h3>${Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, q]) => `<div class="line"><span>${esc(n)}</span><b>${q}</b></div>`).join('') || '<p class="mute">Ainda sem vendas.</p>'}</div>`;
  },
  mensagens() {
    return `<p class="mute">${D.whatsappOn ? 'Envio automático ligado.' : 'Modo simulação: as mensagens são registradas aqui, mas não são enviadas. Veja o LEIA-ME para ligar a API do WhatsApp.'}</p>
    ${D.messages.slice(0, 50).map(m => `<div class="box"><div class="line small"><span>Pedido nº ${m.order} → ${esc(phoneFmt(m.to))}</span><span class="pill ${m.status === 'falhou' ? 'novo' : 'cancelado'}">${m.status}</span></div><div class="bubble">${esc(m.text)}</div>${m.error ? `<span class="small err">${esc(m.error)}</span>` : ''}
      ${DEMO ? '' : `<a class="small" target="_blank" rel="noopener" href="https://wa.me/55${esc(m.to)}?text=${encodeURIComponent(m.text)}">Enviar manualmente pelo WhatsApp</a>`}</div>`).join('') || '<p class="mute">Nenhuma mensagem ainda.</p>'}`;
  },
  ajustes() {
    const s = D.settings;
    const f = (n, l, v, a = '') => `<label>${l}<input name="${n}" value="${esc(v)}" ${a}></label>`;
    return `<form id="settings" style="display:grid;gap:16px">
    <div class="box"><h3>Loja</h3><div class="row">${f('name', 'Nome', s.name)}${f('phone', 'WhatsApp que recebe os pedidos', s.phone, 'inputmode="numeric"')}${f('accent', 'Cor de destaque', s.accent, 'type="color"')}</div>
      ${f('tagline', 'Frase principal do site', s.tagline)}${f('address', 'Endereço', s.address)}
      <div class="row"><label>Atendimento<select name="mode">${[['auto', 'Seguir os horários'], ['aberto', 'Abrir agora'], ['fechado', 'Fechar agora']].map(([v, l]) => `<option value="${v}" ${s.mode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${f('prepMin', 'Tempo de preparo (min)', s.prepMin, 'type="number" min="5"')}${f('minOrder', 'Pedido mínimo (R$)', dec(s.minOrder), 'inputmode="decimal"')}
      <label>Meio a meio cobra<select name="halfRule"><option value="maior">O sabor mais caro</option><option value="media" ${s.halfRule === 'media' ? 'selected' : ''}>A média</option></select></label></div></div>
    <div class="box"><h3>Horários</h3>${s.hours.map((h, i) => `<div class="row"><label class="check"><input type="checkbox" name="closed${i}" ${h.closed ? 'checked' : ''}><span>${DAYS[i]} fechado</span></label>${f('open' + i, 'Abre', h.open, 'type="time"')}${f('close' + i, 'Fecha', h.close, 'type="time"')}</div>`).join('')}</div>
    <div class="box"><h3>Bairros e taxas</h3>${[...s.zones, {}, {}].map((z, i) => `<div class="row zone" data-id="${z.id || ''}">${f('zn' + i, 'Bairro', z.name || '')}${f('zf' + i, 'Taxa (R$)', z.name ? dec(z.fee) : '', 'inputmode="decimal"')}${f('zm' + i, 'Minutos a mais', z.min ?? '', 'type="number" min="0"')}</div>`).join('')}<span class="small mute">Para remover um bairro, apague o nome. Salve para abrir novas linhas.</span></div>
    <div class="box"><h3>Pagamento e cupom</h3>${Object.entries(PAY).map(([k, v]) => `<label class="check"><input type="checkbox" name="pay_${k}" ${s.payments[k] ? 'checked' : ''}><span>${v}</span></label>`).join('')}${f('pixKey', 'Chave Pix', s.pixKey)}
      <label class="check"><input type="checkbox" name="coupon" ${s.coupon.active ? 'checked' : ''}><span>Cupom de primeiro pedido ativo</span></label><div class="row">${f('code', 'Código', s.coupon.code)}${f('pct', 'Desconto (%)', s.coupon.pct, 'type="number" min="0" max="90"')}</div></div>
    <button class="btn pri big">Salvar ajustes</button></form>`;
  }
};

function editProduct(id) {
  const p = D.products.find(x => x.id === id);
  draft = structuredClone(p || { id: '', categoryId: D.categories[0]?.id, name: '', desc: '', photo: '', available: true, featured: false, sizes: [{ id: '', name: 'Único', price: 0, recipe: [] }] });
  productForm();
}
const ingOpts = sel => D.ingredients.map(i => `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(i.name)} (${i.unit === 'un' ? 'unidades' : i.unit === 'kg' ? 'gramas' : 'ml'})</option>`).join('');
function productForm() {
  const p = draft;
  open(`${head(p.id ? 'Editar prato' : 'Novo prato')}<form id="product" style="display:grid;gap:14px">
  <label>Categoria<select name="categoryId">${D.categories.map(c => `<option value="${c.id}" ${c.id === p.categoryId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
  <label>Nome<input name="name" value="${esc(p.name)}" required maxlength="60"></label>
  <label>Descrição<textarea name="desc" maxlength="180" rows="2">${esc(p.desc)}</textarea></label>
  <label>Foto (opcional)<input type="file" id="photo" accept="image/*"></label>
  ${p.photo ? `<div class="actions"><img src="${p.photo}" alt="Foto atual" width="84"><button type="button" class="link" data-act="nophoto">Remover foto</button></div>` : ''}
  <label class="check"><input type="checkbox" name="featured" ${p.featured ? 'checked' : ''}><span>Destacar no topo do site</span></label>
  ${p.sizes.map((z, i) => `<div class="box size" data-i="${i}"><div class="row"><label>Tamanho<input name="sname" value="${esc(z.name)}"></label><label>Preço (R$)<input name="sprice" inputmode="decimal" value="${z.price ? dec(z.price) : ''}" required></label></div>
    <span class="small"><b>Ficha técnica</b> (quanto vai de cada insumo)</span>
    ${z.recipe.map((l, j) => `<div class="row recipe"><select name="ring" aria-label="Insumo">${ingOpts(l.ingredientId)}</select><input name="rqty" type="number" min="0" step="any" value="${l.qty || ''}" aria-label="Quantidade" placeholder="Quantidade"><button type="button" class="link small" data-act="rmline" data-i="${i}" data-j="${j}">Tirar</button></div>`).join('')}
    <div class="actions"><button type="button" class="btn sm" data-act="addline" data-i="${i}">Adicionar insumo</button>${p.sizes.length > 1 ? `<button type="button" class="link small" data-act="rmsize" data-i="${i}">Remover tamanho</button>` : ''}</div></div>`).join('')}
  <button type="button" class="btn" data-act="addsize">Adicionar tamanho</button>
  <button class="btn pri big">Salvar prato</button>
  ${p.id ? `<button type="button" class="link" data-act="del" data-kind="products" data-id="${p.id}">Excluir prato</button>` : ''}</form>`);
}
function readProduct() {
  const f = $('#product');
  Object.assign(draft, { categoryId: f.elements.categoryId.value, name: f.elements.name.value, desc: f.elements.desc.value, featured: f.elements.featured.checked });
  $$('.size', f).forEach((box, i) => {
    const z = draft.sizes[i];
    z.name = $('[name=sname]', box).value; z.price = cents($('[name=sprice]', box).value);
    z.recipe = $$('.recipe', box).map(r => ({ ingredientId: $('[name=ring]', r).value, qty: parseFloat($('[name=rqty]', r).value) || 0 }));
  });
}
function editCategory(id) {
  const c = D.categories.find(x => x.id === id) || { id: '', name: '', halves: false, extras: [] };
  draft = c;
  open(`${head(c.id ? 'Categoria' : 'Nova categoria')}<form id="category" style="display:grid;gap:14px">
  <label>Nome<input name="name" value="${esc(c.name)}" required></label>
  <label class="check"><input type="checkbox" name="halves" ${c.halves ? 'checked' : ''}><span>Permitir meio a meio</span></label>
  <b>Adicionais</b>${[...c.extras, {}, {}].map(e => `<div class="row extra" data-id="${e.id || ''}"><input name="en" value="${esc(e.name)}" placeholder="Nome do adicional" aria-label="Nome do adicional"><input name="ep" value="${e.name ? dec(e.price) : ''}" inputmode="decimal" placeholder="Preço (R$)" aria-label="Preço"></div>`).join('')}
  <button class="btn pri">Salvar categoria</button>${c.id ? `<button type="button" class="link" data-act="del" data-kind="categories" data-id="${c.id}">Excluir categoria</button>` : ''}</form>`);
}
function resize(file) {
  return new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 640 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', .8));
    };
    img.onerror = () => no(new Error('Não consegui ler essa imagem.')); img.src = url;
  });
}
async function send(method, path, body, msg) {
  await api(method, '/admin' + path, body);
  await load(); close(); renderAdmin(); if (msg) toast(msg);
}

/* ================= eventos ================= */
const confirmTwice = el => { if (el.dataset.sure) return true; el.dataset.sure = 1; el.textContent = 'Clique de novo para confirmar'; return false; };
const actions = {
  close, goto: el => document.getElementById(el.dataset.id).scrollIntoView(),
  product: el => productModal(el.dataset.id), cart: cartModal,
  dq: el => { draft.qty = Math.min(50, Math.max(1, draft.qty + +el.dataset.d)); unitPrice(); },
  cq: el => { const i = cart[el.dataset.n]; i.qty += +el.dataset.d; if (i.qty < 1) cart.splice(el.dataset.n, 1); saveCart(); readForm(); cartModal(); },
  copy: async el => { try { await navigator.clipboard.writeText($('#pix').textContent); toast('Chave copiada'); } catch { getSelection().selectAllChildren($('#pix')); toast('Selecione e copie a chave'); } },
  tab: el => { tab = el.dataset.id; renderAdmin(); },
  sound: () => { actx = new AudioContext(); beep(); renderAdmin(); },
  status: el => send('POST', `/orders/${el.dataset.id}/status`, { status: el.dataset.s }),
  cancel: el => confirmTwice(el) && send('POST', `/orders/${el.dataset.id}/status`, { status: 'cancelado' }, 'Pedido cancelado'),
  eta: el => send('POST', `/orders/${el.dataset.id}/eta`, { add: 10 }, 'Previsão atualizada no acompanhamento do cliente'),
  note: el => { const o = D.orders.find(x => x.id === el.dataset.id); open(`${head('Nota do pedido')}${note(o)}${DEMO ? '<p class="small mute">A impressão funciona na versão instalada.</p>' : `<button class="btn pri" data-act="print" data-id="${o.id}">Imprimir</button>`}`); },
  print: el => printOrders([D.orders.find(x => x.id === el.dataset.id)]),
  edit: el => editProduct(el.dataset.id), editcat: el => editCategory(el.dataset.id),
  toggle: el => { const p = D.products.find(x => x.id === el.dataset.id); return send('PUT', '/products', { ...p, available: !p.available }, p.available ? 'Prato pausado' : 'Prato à venda'); },
  del: el => confirmTwice(el) && send('DELETE', `/${el.dataset.kind}/${el.dataset.id}`, {}, 'Excluído'),
  apply: el => send('POST', '/price', { productId: el.dataset.p, sizeId: el.dataset.s, price: +el.dataset.v }, 'Preço atualizado no site'),
  addsize: () => { readProduct(); draft.sizes.push({ id: '', name: '', price: 0, recipe: [] }); productForm(); },
  rmsize: el => { readProduct(); draft.sizes.splice(+el.dataset.i, 1); productForm(); },
  addline: el => { if (!D.ingredients.length) return toast('Cadastre um insumo primeiro'); readProduct(); draft.sizes[el.dataset.i].recipe.push({ ingredientId: D.ingredients[0].id, qty: 0 }); productForm(); },
  rmline: el => { readProduct(); draft.sizes[el.dataset.i].recipe.splice(+el.dataset.j, 1); productForm(); },
  nophoto: () => { readProduct(); draft.photo = ''; productForm(); },
  logout: async () => { await api('POST', '/logout', {}); clearInterval(admin.t); login(); }
};
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  try { await actions[el.dataset.act](el); } catch (err) { toast(err.message); }
});
document.addEventListener('input', e => {
  if (e.target.closest('#item')) unitPrice();
  if (e.target.closest('#checkout')) { readForm(); clearTimeout(summary.t); summary.t = setTimeout(summary, 250); }
});
document.addEventListener('change', async e => {
  if (e.target.id === 'auto') store.set('auto', e.target.checked);
  if (e.target.id === 'photo' && e.target.files[0]) try { const data = await resize(e.target.files[0]); readProduct(); draft.photo = data; productForm(); } catch (err) { toast(err.message); }
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, v = n => f.elements[n]?.value, on = n => !!f.elements[n]?.checked;
  try {
    if (f.id === 'item') {
      const item = { ...draft.item, qty: draft.qty, obs: v('obs').trim() };
      cart.push(item); saveCart(); close(); toast('Adicionado ao pedido');
    } else if (f.id === 'checkout') await submitOrder();
    else if (f.id === 'login') { try { await api('POST', '/login', { password: v('password') }); await admin(); } catch (err) { $('#err').textContent = err.message; } }
    else if (f.id === 'product') { readProduct(); await send('PUT', '/products', draft, 'Prato salvo'); }
    else if (f.id === 'category') await send('PUT', '/categories', { id: draft.id, name: v('name'), halves: on('halves'), extras: $$('.extra', f).map(r => ({ id: r.dataset.id, name: $('[name=en]', r).value, price: cents($('[name=ep]', r).value) })) }, 'Categoria salva');
    else if (f.classList.contains('ing')) await send('PUT', '/ingredients', { id: f.dataset.id, name: v('name'), unit: v('unit'), price: cents(v('price')) }, 'Insumo salvo');
    else if (f.id === 'pricing') await send('PUT', '/settings', { ...D.settings, pricing: { feesPct: v('feesPct'), fixedPct: v('fixedPct'), marginPct: v('marginPct') } }, 'Preços sugeridos recalculados');
    else if (f.id === 'settings') await send('PUT', '/settings', {
      ...D.settings, name: v('name'), phone: v('phone'), accent: v('accent'), tagline: v('tagline'), address: v('address'), mode: v('mode'), prepMin: v('prepMin'),
      minOrder: cents(v('minOrder')), halfRule: v('halfRule'), pixKey: v('pixKey'),
      payments: { pix: on('pay_pix'), cartao: on('pay_cartao'), dinheiro: on('pay_dinheiro') },
      hours: D.settings.hours.map((_, i) => ({ closed: on('closed' + i), open: v('open' + i), close: v('close' + i) })),
      zones: $$('.zone', f).map((r, i) => ({ id: r.dataset.id, name: v('zn' + i), fee: cents(v('zf' + i)), min: v('zm' + i) })),
      coupon: { active: on('coupon'), code: v('code'), pct: v('pct') }
    }, 'Ajustes salvos');
  } catch (err) { toast(err.message); }
});

async function route() {
  clearTimeout(poll); clearInterval(admin.t); close();
  const h = location.hash.slice(1);
  try {
    if (h === 'admin') await admin();
    else if (h.startsWith('pedido-')) { scrollTo(0, 0); await track(h.slice(7)); }
    else await home(h === 'cardapio' || h.startsWith('cat-') ? h : '');
  } catch (e) { app.innerHTML = `<div class="wrap track"><h2>${esc(e.message)}</h2><button class="btn" onclick="location.reload()">Tentar de novo</button></div>`; }
}
addEventListener('hashchange', route);
route();
})();
