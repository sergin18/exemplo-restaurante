// node build-demo.js -> gera demo.html (um arquivo só, roda no navegador, sem servidor)
const fs = require('fs');
const read = f => fs.readFileSync(__dirname + '/public/' + f, 'utf8');
const shim = `window.DEMO = true;
(() => {
  let db;
  try { db = JSON.parse(localStorage.getItem('fn_demo')); } catch {}
  const save = () => { try { localStorage.setItem('fn_demo', JSON.stringify(db)); } catch {} };
  const run = (m, p, b) => {
    const out = Core.handle(db, m, p, b ? JSON.parse(JSON.stringify(b)) : {}, { admin: true, publicUrl: 'https://seusite.com.br' });
    db.messages.forEach(x => { if (x.status === 'pendente') x.status = 'simulada'; });
    if (m !== 'GET') save();
    return JSON.parse(JSON.stringify(out));
  };
  if (!db) {
    db = Core.seed();
    db.settings.mode = 'aberto';
    const p = db.products[0];
    run('POST', '/orders', { items: [{ productId: p.id, sizeId: p.sizes[1].id, qty: 1, obs: 'bem assada' }], name: 'Cliente Exemplo', phone: '85900000001',
      type: 'entrega', zoneId: 'z1', street: 'Rua Exemplo', number: '100', payment: 'pix', consent: true });
  }
  window.API = async (m, p, b) => run(m, p, b);
  window.demoMessages = n => db.messages.filter(x => x.order === n && x.to !== db.settings.phone).map(x => x.text).reverse();
})();`;
const safe = s => s.replace(/<\/script/gi, '<\\/script');
fs.writeFileSync(__dirname + '/demo.html', `<title>Forno Nove</title>
<meta name="claude:search" content="Demonstração de site de pedidos para pizzaria, lanchonete ou restaurante. Tem cardápio, carrinho, acompanhamento do pedido e painel do restaurante com preços, fichas técnicas e nota para impressão. Loja fictícia.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Instrument+Sans:wght@400;500;600&display=swap">
<style>${read('style.css')}</style>
<div id="app"><p class="wrap">Carregando o cardápio…</p></div>
<dialog id="modal"></dialog>
<div id="toast" role="status" aria-live="polite"></div>
<div id="print"></div>
<script>${safe(read('core.js'))}</script>
<script>${safe(shim)}</script>
<script>${safe(read('app.js'))}</script>
`);
console.log('demo.html gerado');
