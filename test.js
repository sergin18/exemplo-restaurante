'use strict';
// node test.js  -> testa as regras de preço, pedido e permissões
const assert = require('node:assert/strict');
const Core = require('./public/core.js');
const db = Core.seed();
db.settings.mode = 'aberto';
const call = (m, p, b, admin) => Core.handle(db, m, p, b, { admin, publicUrl: 'https://loja.exemplo' });
const [marg, cal] = db.products;
const base = { items: [{ productId: marg.id, sizeId: marg.sizes[1].id, halfId: cal.id, extraIds: ['e1'], qty: 2, unit: 1 }],
  name: 'Ana Teste', phone: '(85) 91234-5678', type: 'entrega', zoneId: 'z1', street: 'Rua A', number: '10', payment: 'pix', consent: true, requestId: 'abc', coupon: 'primeira10' };

const o = call('POST', '/orders', base);
const saved = db.orders[0];
assert.equal(saved.subtotal, (5200 + 900) * 2, 'meio a meio cobra o maior + adicional, ignora preço do cliente');
assert.equal(saved.discount, 1220);
assert.equal(saved.total, 12200 + 500 - 1220);
assert.equal(db.messages.length, 2);
assert.ok(db.messages.every(m => !/[\n\t]/.test(m.params.join(''))));
assert.equal(call('POST', '/orders', base).token, o.token, 'duplo clique não duplica');
assert.equal(db.orders.length, 1);
assert.equal(call('POST', '/quote', base).discount, 0, 'cupom só no primeiro pedido');
assert.equal(call('GET', '/orders/' + o.token).number, 1001);
assert.throws(() => call('GET', '/admin/data'), { status: 401 });
assert.throws(() => call('POST', '/orders', { ...base, requestId: 'x', consent: false }));
assert.throws(() => call('POST', '/orders', { ...base, requestId: 'y', zoneId: '' }));
assert.ok(!JSON.stringify(call('GET', '/menu')).includes('recipe'), 'ficha técnica não vaza');
db.settings.mode = 'fechado';
assert.throws(() => call('POST', '/orders', { ...base, requestId: 'z' }), { status: 409 });
call('POST', `/admin/orders/${saved.id}/status`, { status: 'preparo' }, true);
assert.throws(() => call('POST', `/admin/orders/${saved.id}/status`, { status: 'concluido' }, true));
const s = { ...db.settings, mode: 'auto', hours: db.settings.hours.map(() => ({ closed: false, open: '18:00', close: '01:00' })) };
assert.ok(Core.isOpen(s, new Date('2026-12-14T03:30:00Z')), '00:30 em Fortaleza, virada da meia-noite');
assert.ok(!Core.isOpen(s, new Date('2026-12-14T15:00:00Z')));
call('PUT', '/admin/settings', db.settings, true);
call('PUT', '/admin/products', db.products[0], true);
console.log('Todos os testes passaram.');
