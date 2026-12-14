/* Regras do negócio. Usado pelo servidor (Node) e pela demonstração (navegador).
   Todo valor em dinheiro é guardado em centavos. Preço sempre é recalculado aqui. */
(function (root, factory) {
  if (typeof module === 'object') module.exports = factory();
  else root.Core = factory();
})(this, function () {
  'use strict';
  const fail = (msg, status = 400) => { const e = new Error(msg); e.status = status; throw e; };
  const money = c => 'R$ ' + (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.');
  const uid = () => {
    const a = new Uint8Array(12);
    globalThis.crypto.getRandomValues(a);
    return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
  };
  const str = (v, max = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const int = (v, min = 0, max = 100000000) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  };
  const num = (v, max = 1e7) => Math.min(max, Math.max(0, Number(v) || 0));

  function seed() {
    let n = 0;
    const id = p => p + (++n);
    const ing = (name, unit, price) => ({ id: id('i'), name, unit, price });
    const I = {
      massa: ing('Massa pronta (farinha, fermento, azeite)', 'kg', 900),
      molho: ing('Molho de tomate', 'kg', 1400),
      mussa: ing('Mussarela', 'kg', 4200),
      calab: ing('Calabresa', 'kg', 2800),
      frango: ing('Frango desfiado', 'kg', 2600),
      catup: ing('Requeijão cremoso', 'kg', 3200),
      tomate: ing('Tomate e manjericão', 'kg', 1200),
      pao: ing('Pão brioche', 'un', 220),
      carne: ing('Blend bovino', 'kg', 3900),
      cheddar: ing('Queijo cheddar', 'kg', 4800),
      caixa: ing('Caixa de pizza', 'un', 260),
      emb: ing('Embalagem de lanche', 'un', 110)
    };
    const r = list => list.map(([k, qty]) => ({ ingredientId: I[k].id, qty }));
    const pizza = (name, desc, p, top, featured) => ({
      id: id('p'), categoryId: 'pizzas', name, desc, photo: '', available: true, featured: !!featured,
      sizes: [['Média (6 fatias)', p[0], .7], ['Grande (8 fatias)', p[1], 1], ['Família (12 fatias)', p[2], 1.45]]
        .map(([size, price, f]) => ({
          id: id('s'), name: size, price,
          recipe: [...r([['massa', 350], ['molho', 90], ...top]).map(x => ({ ...x, qty: Math.round(x.qty * f) })), ...r([['caixa', 1]])]
        }))
    });
    const one = (categoryId, name, desc, price, recipe, featured) => ({
      id: id('p'), categoryId, name, desc, photo: '', available: true, featured: !!featured,
      sizes: [{ id: id('s'), name: 'Único', price, recipe: r(recipe) }]
    });
    return {
      settings: {
        name: 'Forno Nove', tagline: 'Pizza de fermentação lenta, assada na hora.',
        address: 'Rua Exemplo, 123 · Centro', phone: '85900000000', accent: '#c2361b', timezone: 'America/Fortaleza',
        prepMin: 30, mode: 'auto', minOrder: 2500, halfRule: 'maior', pixKey: 'pix@exemplo.com.br',
        payments: { pix: true, cartao: true, dinheiro: true },
        hours: Array.from({ length: 7 }, (_, d) => ({ closed: d === 1, open: '18:00', close: '23:30' })),
        zones: [
          { id: 'z1', name: 'Centro', fee: 500, min: 10 },
          { id: 'z2', name: 'Aldeota', fee: 800, min: 20 },
          { id: 'z3', name: 'Benfica', fee: 700, min: 15 }
        ],
        coupon: { active: true, code: 'PRIMEIRA10', pct: 10 },
        pricing: { feesPct: 4, fixedPct: 30, marginPct: 20 }
      },
      categories: [
        { id: 'pizzas', name: 'Pizzas', halves: true, extras: [{ id: 'e1', name: 'Borda de requeijão', price: 900 }, { id: 'e2', name: 'Mussarela extra', price: 700 }] },
        { id: 'lanches', name: 'Lanches', halves: false, extras: [{ id: 'e3', name: 'Bacon', price: 500 }, { id: 'e4', name: 'Ovo', price: 300 }] },
        { id: 'bebidas', name: 'Bebidas', halves: false, extras: [] }
      ],
      ingredients: Object.values(I),
      products: [
        pizza('Margherita', 'Molho de tomate, mussarela, tomate e manjericão fresco.', [3900, 4900, 6500], [['mussa', 200], ['tomate', 100]], true),
        pizza('Calabresa', 'Mussarela, calabresa fatiada e cebola roxa.', [4100, 5200, 5500], [['mussa', 180], ['calab', 180]], true),
        pizza('Frango com requeijão', 'Frango desfiado, requeijão cremoso e milho.', [4300, 5500, 7200], [['mussa', 120], ['frango', 200], ['catup', 100]]),
        one('lanches', 'Smash da casa', 'Dois discos de 80 g, cheddar, picles e molho da casa.', 2800, [['pao', 1], ['carne', 160], ['cheddar', 40], ['emb', 1]], true),
        one('lanches', 'Clássico', 'Hambúrguer de 150 g, cheddar, alface e tomate.', 2600, [['pao', 1], ['carne', 150], ['cheddar', 30], ['tomate', 40], ['emb', 1]]),
        one('bebidas', 'Refrigerante 2 L', 'Cola ou guaraná. Diga qual nas observações.', 1400, []),
        one('bebidas', 'Suco natural 500 ml', 'Laranja ou maracujá.', 1000, [])
      ],
      orders: [], messages: [], seq: 1000
    };
  }

  function localNow(tz, date) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(date).map(x => [x.type, x.value]));
    return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), min: +p.hour * 60 + +p.minute };
  }
  const mins = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };
  function isOpen(s, date = new Date()) {
    if (s.mode !== 'auto') return s.mode === 'aberto';
    const { day, min } = localNow(s.timezone, date);
    const today = s.hours[day], prev = s.hours[(day + 6) % 7];
    // horários que passam da meia-noite (ex.: 18:00 às 01:00)
    if (!prev.closed && mins(prev.close) <= mins(prev.open) && min < mins(prev.close)) return true;
    if (today.closed) return false;
    const o = mins(today.open), c = mins(today.close);
    return c > o ? min >= o && min < c : min >= o;
  }

  function cost(db, size) {
    return Math.round((size.recipe || []).reduce((t, l) => {
      const i = db.ingredients.find(x => x.id === l.ingredientId);
      return i ? t + i.price * l.qty / (i.unit === 'un' ? 1 : 1000) : t;
    }, 0));
  }
  function pricing(db, size) {
    const p = db.settings.pricing, c = cost(db, size);
    const over = (p.feesPct + p.fixedPct) / 100, div = 1 - over - p.marginPct / 100;
    let suggested = null;
    if (c > 0 && div > 0) suggested = Math.ceil((c / div - 90) / 100) * 100 + 90; // arredonda para cima em ,90
    const margin = c > 0 && size.price > 0 ? (size.price * (1 - over) - c) / size.price * 100 : null;
    return { cost: c, suggested, margin };
  }

  function priceItem(db, raw) {
    const prod = db.products.find(p => p.id === raw.productId);
    if (!prod || !prod.available) fail('Um item do carrinho não está mais disponível. Remova e escolha outro.', 409);
    const cat = db.categories.find(c => c.id === prod.categoryId);
    const size = prod.sizes.find(s => s.id === raw.sizeId) || fail('Escolha um tamanho.');
    let unit = size.price, half = null;
    if (raw.halfId) {
      half = db.products.find(p => p.id === raw.halfId && p.categoryId === prod.categoryId && p.available);
      const hs = half && half.sizes.find(s => s.name === size.name);
      if (!cat.halves || !hs) fail('Esse meio a meio não está disponível.', 409);
      unit = db.settings.halfRule === 'media' ? Math.round((size.price + hs.price) / 2) : Math.max(size.price, hs.price);
    }
    const extras = [...new Set(Array.isArray(raw.extraIds) ? raw.extraIds : [])]
      .map(x => cat.extras.find(e => e.id === x) || fail('Um adicional não está mais disponível.', 409));
    unit += extras.reduce((t, e) => t + e.price, 0);
    const qty = int(raw.qty, 1, 50);
    return {
      productId: prod.id, name: half ? `½ ${prod.name} + ½ ${half.name}` : prod.name,
      size: size.name === 'Único' ? '' : size.name, extras: extras.map(e => e.name),
      obs: str(raw.obs, 140), qty, unit, total: unit * qty
    };
  }

  function quote(db, body) {
    const s = db.settings;
    if (!Array.isArray(body.items) || !body.items.length) fail('Seu carrinho está vazio.');
    if (body.items.length > 40) fail('Pedido grande demais. Ligue para a loja.');
    const items = body.items.map(i => priceItem(db, i));
    const subtotal = items.reduce((t, i) => t + i.total, 0);
    const type = body.type === 'retirada' ? 'retirada' : 'entrega';
    const zone = type === 'entrega' ? s.zones.find(z => z.id === body.zoneId) : null;
    const fee = zone ? zone.fee : 0;
    let discount = 0, couponMsg = '';
    const code = str(body.coupon, 30).toUpperCase();
    if (code) {
      const phone = String(body.phone || '').replace(/\D/g, '');
      if (!s.coupon.active || code !== s.coupon.code.toUpperCase()) couponMsg = 'Cupom não encontrado.';
      else if (phone && db.orders.some(o => o.customer.phone === phone && o.status !== 'cancelado')) couponMsg = 'Esse cupom vale só no primeiro pedido.';
      else { discount = Math.round(subtotal * s.coupon.pct / 100); couponMsg = `${s.coupon.pct}% de desconto aplicado.`; }
    }
    const etaMin = s.prepMin + (zone ? zone.min : 0);
    return { items, subtotal, fee, discount, total: subtotal + fee - discount, type, zone, couponMsg, etaMin, etaMax: etaMin + 15 };
  }

  const clock = (db, iso, add) => new Intl.DateTimeFormat('pt-BR', { timeZone: db.settings.timezone, hour: '2-digit', minute: '2-digit' })
    .format(new Date(new Date(iso).getTime() + add * 60000));
  const window_ = (db, o) => `${clock(db, o.createdAt, o.etaMin)} às ${clock(db, o.createdAt, o.etaMax)}`;
  const PAY = { pix: 'Pix', cartao: 'Cartão na entrega', dinheiro: 'Dinheiro' };

  /* Modelos a cadastrar no WhatsApp Manager (categoria Utilidade, idioma pt_BR).
     A Meta não aceita quebra de linha dentro das variáveis. */
  const TEMPLATES = {
    pedido_confirmado: 'Olá, {{1}}! Recebemos seu pedido nº {{2}} na {{3}}. Total: {{4}}. Previsão de {{5}}: {{6}}. Acompanhe em {{7}} e obrigado pela preferência.',
    novo_pedido: 'Novo pedido nº {{1}} de {{2}}, telefone {{3}}. Itens: {{4}}. Total: {{5}}, pagamento: {{6}}. Destino: {{7}}. Abra o painel para imprimir.',
    pedido_saiu: 'Olá, {{1}}! Seu pedido nº {{2}} {{3}}. Bom apetite!',
    pedido_cancelado: 'Olá, {{1}}. O pedido nº {{2}} foi cancelado. Fale com a loja pelo telefone {{3}} para mais detalhes.'
  };
  const render = (t, params) => TEMPLATES[t].replace(/\{\{(\d)\}\}/g, (_, i) => params[i - 1]);
  function queue(db, order, to, template, params) {
    params = params.map(p => str(p, 500) || '-');
    db.messages.unshift({ id: uid(), at: new Date().toISOString(), order: order.number, to, template, params, text: render(template, params), status: 'pendente' });
    db.messages.length = Math.min(db.messages.length, 300);
  }
  const where = o => o.type === 'retirada' ? 'retirada na loja'
    : `${o.address.street}, ${o.address.number}${o.address.complement ? ' ' + o.address.complement : ''}, ${o.address.zone}`;

  function createOrder(db, body, opts) {
    const reqId = str(body.requestId, 40);
    const dup = reqId && db.orders.find(o => o.requestId === reqId);
    if (dup) return dup;
    if (!isOpen(db.settings)) fail('A loja está fechada agora. Volte no horário de atendimento.', 409);
    const q = quote(db, body), s = db.settings;
    const name = str(body.name, 60); if (name.length < 2) fail('Informe seu nome.');
    const phone = String(body.phone || '').replace(/\D/g, '');
    if (!/^[1-9]\d9\d{8}$/.test(phone)) fail('Informe um WhatsApp com DDD, como 85 91234-5678.');
    if (!body.consent) fail('Marque a autorização para receber a confirmação no WhatsApp.');
    let address = null;
    if (q.type === 'entrega') {
      if (!q.zone) fail('Escolha o bairro da entrega.');
      address = { zone: q.zone.name, street: str(body.street, 100), number: str(body.number, 15), complement: str(body.complement, 60), ref: str(body.ref, 100) };
      if (!address.street || !address.number) fail('Informe a rua e o número.');
    }
    if (q.subtotal < s.minOrder) fail(`O pedido mínimo é ${money(s.minOrder)}.`);
    const payment = s.payments[body.payment] ? body.payment : fail('Escolha a forma de pagamento.');
    let changeFor = 0;
    if (payment === 'dinheiro' && body.changeFor) {
      changeFor = int(body.changeFor);
      if (changeFor < q.total) fail('O valor para troco é menor que o total.');
    }
    const order = {
      id: uid(), token: uid(), requestId: reqId, number: ++db.seq, createdAt: new Date().toISOString(), status: 'novo',
      type: q.type, customer: { name, phone }, address, items: q.items, subtotal: q.subtotal, fee: q.fee,
      discount: q.discount, total: q.total, payment, changeFor, etaMin: q.etaMin, etaMax: q.etaMax
    };
    db.orders.unshift(order);
    const link = `${opts.publicUrl || ''}/#pedido-${order.token}`;
    queue(db, order, phone, 'pedido_confirmado', [name.split(' ')[0], order.number, s.name, money(order.total),
      order.type === 'entrega' ? 'entrega' : 'retirada', window_(db, order), link]);
    queue(db, order, s.phone, 'novo_pedido', [order.number, name, phone,
      order.items.map(i => `${i.qty}x ${i.name}${i.size ? ' ' + i.size : ''}${i.extras.length ? ' + ' + i.extras.join(', ') : ''}${i.obs ? ' (' + i.obs + ')' : ''}`).join('; '),
      money(order.total), PAY[payment] + (changeFor ? `, troco para ${money(changeFor)}` : ''), where(order)]);
    return order;
  }

  const publicOrder = (db, o) => ({
    number: o.number, status: o.status, type: o.type, items: o.items, subtotal: o.subtotal, fee: o.fee, discount: o.discount,
    total: o.total, payment: o.payment, window: window_(db, o), pixKey: o.payment === 'pix' ? db.settings.pixKey : '',
    store: db.settings.name, phone: db.settings.phone
  });

  function menu(db) {
    const s = db.settings;
    return {
      store: {
        name: s.name, tagline: s.tagline, address: s.address, phone: s.phone, accent: s.accent, hours: s.hours, zones: s.zones,
        minOrder: s.minOrder, payments: s.payments, halfRule: s.halfRule, prepMin: s.prepMin, open: isOpen(s), hasCoupon: s.coupon.active,
        couponCode: s.coupon.active ? s.coupon.code : '', couponPct: s.coupon.pct
      },
      categories: db.categories,
      products: db.products.map(p => ({ ...p, sizes: p.sizes.map(z => ({ id: z.id, name: z.name, price: z.price })) }))
    };
  }

  const FLOW = { novo: ['preparo', 'cancelado'], preparo: ['saiu', 'cancelado'], saiu: ['concluido', 'cancelado'], concluido: [], cancelado: [] };

  function upsert(list, item) {
    const i = list.findIndex(x => x.id === item.id);
    if (i < 0) list.push(item); else list[i] = item;
    return item;
  }
  function cleanProduct(db, b) {
    if (!db.categories.some(c => c.id === b.categoryId)) fail('Escolha a categoria.');
    const name = str(b.name, 60) || fail('Dê um nome ao prato.');
    const sizes = (b.sizes || []).slice(0, 8).map(z => ({
      id: z.id || uid(), name: str(z.name, 40) || 'Único', price: int(z.price),
      recipe: (z.recipe || []).filter(l => db.ingredients.some(i => i.id === l.ingredientId) && l.qty > 0)
        .map(l => ({ ingredientId: l.ingredientId, qty: num(l.qty) }))
    }));
    if (!sizes.length || sizes.some(z => !z.price)) fail('Informe o preço de cada tamanho.');
    const photo = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b.photo || '') ? b.photo : '';
    if (photo.length > 400000) fail('A foto ficou grande demais. Use outra imagem.');
    return { id: b.id || uid(), categoryId: b.categoryId, name, desc: str(b.desc, 180), photo, available: b.available !== false, featured: !!b.featured, sizes };
  }
  function cleanSettings(old, b) {
    const hm = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fail('Horário inválido.');
    return {
      ...old,
      name: str(b.name, 40) || old.name, tagline: str(b.tagline, 100), address: str(b.address, 120),
      phone: String(b.phone || '').replace(/\D/g, '').slice(0, 13),
      accent: /^#[0-9a-f]{6}$/i.test(b.accent) ? b.accent : old.accent,
      prepMin: int(b.prepMin, 5, 240), mode: ['auto', 'aberto', 'fechado'].includes(b.mode) ? b.mode : 'auto',
      minOrder: int(b.minOrder), halfRule: b.halfRule === 'media' ? 'media' : 'maior', pixKey: str(b.pixKey, 100),
      payments: { pix: !!b.payments?.pix, cartao: !!b.payments?.cartao, dinheiro: !!b.payments?.dinheiro },
      hours: old.hours.map((h, i) => ({ closed: !!b.hours?.[i]?.closed, open: hm(b.hours?.[i]?.open), close: hm(b.hours?.[i]?.close) })),
      zones: (b.zones || []).filter(z => str(z.name)).map(z => ({ id: z.id || uid(), name: str(z.name, 40), fee: int(z.fee), min: int(z.min, 0, 180) })),
      coupon: { active: !!b.coupon?.active, code: str(b.coupon?.code, 30).toUpperCase(), pct: int(b.coupon?.pct, 0, 90) },
      pricing: { feesPct: num(b.pricing?.feesPct, 90), fixedPct: num(b.pricing?.fixedPct, 90), marginPct: num(b.pricing?.marginPct, 90) }
    };
  }

  /* Uma única porta de entrada: (método, caminho, corpo). */
  function handle(db, method, path, body = {}, opts = {}) {
    const [a, b, c, d] = path.split('/').filter(Boolean);
    if (a === 'menu' && method === 'GET') return menu(db);
    if (a === 'quote' && method === 'POST') return quote(db, body);
    if (a === 'orders' && method === 'POST') { const o = createOrder(db, body, opts); return { token: o.token, number: o.number }; }
    if (a === 'orders' && method === 'GET') {
      const o = db.orders.find(x => x.token === b) || fail('Pedido não encontrado.', 404);
      return publicOrder(db, o);
    }
    if (a !== 'admin') fail('Não encontrado.', 404);
    if (!opts.admin) fail('Entre com a senha para continuar.', 401);
    if (b === 'data') return {
      settings: db.settings, categories: db.categories, products: db.products, ingredients: db.ingredients,
      orders: db.orders.slice(0, 500).map(o => ({ ...o, window: window_(db, o) })), messages: db.messages
    };
    if (b === 'orders' && method === 'POST') {
      const o = db.orders.find(x => x.id === c) || fail('Pedido não encontrado.', 404);
      if (d === 'eta') {
        const m = int(body.add, -60, 120);
        o.etaMin = Math.max(5, o.etaMin + m); o.etaMax = Math.max(o.etaMin, o.etaMax + m);
        return { ok: true };
      }
      if (!FLOW[o.status].includes(body.status)) fail('Esse pedido já mudou de status. Atualize a tela.', 409);
      o.status = body.status;
      const first = o.customer.name.split(' ')[0];
      if (o.status === 'saiu') queue(db, o, o.customer.phone, 'pedido_saiu', [first, o.number, o.type === 'entrega' ? 'saiu para entrega' : 'está pronto para retirada']);
      if (o.status === 'cancelado') queue(db, o, o.customer.phone, 'pedido_cancelado', [first, o.number, db.settings.phone]);
      return { ok: true };
    }
    if (b === 'products') {
      if (method === 'DELETE') db.products = db.products.filter(p => p.id !== c);
      else upsert(db.products, cleanProduct(db, body));
      return { ok: true };
    }
    if (b === 'categories') {
      if (method === 'DELETE') {
        if (db.products.some(p => p.categoryId === c)) fail('Mova ou exclua os pratos dessa categoria antes.');
        db.categories = db.categories.filter(x => x.id !== c);
      } else upsert(db.categories, {
        id: body.id || uid(), name: str(body.name, 30) || fail('Dê um nome à categoria.'), halves: !!body.halves,
        extras: (body.extras || []).filter(e => str(e.name)).map(e => ({ id: e.id || uid(), name: str(e.name, 40), price: int(e.price) }))
      });
      return { ok: true };
    }
    if (b === 'ingredients') {
      if (method === 'DELETE') {
        if (db.products.some(p => p.sizes.some(z => z.recipe.some(l => l.ingredientId === c)))) fail('Esse insumo está em uma ficha técnica. Tire de lá antes.');
        db.ingredients = db.ingredients.filter(x => x.id !== c);
      } else upsert(db.ingredients, { id: body.id || uid(), name: str(body.name, 60) || fail('Dê um nome ao insumo.'), unit: ['kg', 'l', 'un'].includes(body.unit) ? body.unit : 'kg', price: int(body.price) });
      return { ok: true };
    }
    if (b === 'price' && method === 'POST') {
      const size = db.products.find(p => p.id === body.productId)?.sizes.find(z => z.id === body.sizeId) || fail('Item não encontrado.', 404);
      size.price = int(body.price, 1);
      return { ok: true };
    }
    if (b === 'settings' && method === 'PUT') { db.settings = cleanSettings(db.settings, body); return { ok: true }; }
    fail('Não encontrado.', 404);
  }

  return { seed, handle, pricing, money, isOpen, quote, TEMPLATES, PAY };
});
