# Site de pedidos (pizzaria, lanchonete, restaurante)

Uma instalação por loja. A marca "Forno Nove", os preços, custos, bairros e a chave Pix são **exemplos**: troque antes de publicar.

## Rodar no computador
1. Instale o Node.js 20 ou mais novo (nodejs.org).
2. Copie `.env.example` para `.env` e defina `ADMIN_PASSWORD`.
3. `node server.js`
4. Site: http://localhost:3000 · Painel: http://localhost:3000/admin

Não há dependências para instalar.

## O que tem
**Cliente:** página inicial, cardápio por categoria, tamanhos, meio a meio, adicionais, observação, entrega ou retirada, taxa e tempo por bairro, Pix (chave para copiar), cartão na entrega, dinheiro com troco, cupom de primeiro pedido, acompanhamento do pedido.

**Restaurante:** pedidos em tempo real com alerta sonoro, status, +10 min, nota para impressora térmica, cardápio (criar, editar, pausar, excluir, foto), insumos e ficha técnica, preço sugerido, vendas, mensagens e ajustes.

## Publicar na internet
- Use uma hospedagem que rode Node **com disco permanente** (um VPS, ou um serviço de nuvem com volume). Hospedagens sem disco permanente apagam os pedidos.
- Defina `PUBLIC_URL=https://seudominio.com.br`, use HTTPS e, se houver proxy na frente, `TRUST_PROXY=1`.
- Rode um único processo. Faça o processo reiniciar sozinho (systemd, pm2 ou o recurso da hospedagem).
- Os dados ficam em `data/db.json`. Há cópias `backup-0..6.json` no mesmo disco; copie também para fora do servidor.

## WhatsApp automático (API oficial da Meta)
Sem configurar, o sistema fica em **modo simulação**: as mensagens aparecem na aba Mensagens, com um link para envio manual.

1. Crie uma conta empresarial em business.facebook.com e um app em developers.facebook.com com o produto WhatsApp.
2. Cadastre o número da loja que vai **enviar** as mensagens e a forma de pagamento.
3. No WhatsApp Manager, crie os 4 modelos abaixo, categoria **Utilidade**, idioma **Português (BR)**, com estes nomes. Informe exemplos das variáveis e aguarde a aprovação.
4. Gere um token permanente (usuário do sistema) e preencha `WHATSAPP_TOKEN` e `WHATSAPP_PHONE_ID` no `.env`.
5. No painel, em Ajustes, informe o número que **recebe** os pedidos. Precisa ser diferente do número que envia.

A Meta cobra por mensagem (cerca de R$ 0,035 para modelos de utilidade no Brasil, em dezembro de 2026). Cada pedido gera 3 mensagens (2 na confirmação e 1 na saída). Confira a tabela atual da Meta.

### pedido_confirmado
> Olá, {{1}}! Recebemos seu pedido nº {{2}} na {{3}}. Total: {{4}}. Previsão de {{5}}: {{6}}. Acompanhe em {{7}} e obrigado pela preferência.

### novo_pedido
> Novo pedido nº {{1}} de {{2}}, telefone {{3}}. Itens: {{4}}. Total: {{5}}, pagamento: {{6}}. Destino: {{7}}. Abra o painel para imprimir.

### pedido_saiu
> Olá, {{1}}! Seu pedido nº {{2}} {{3}}. Bom apetite!

### pedido_cancelado
> Olá, {{1}}. O pedido nº {{2}} foi cancelado. Fale com a loja pelo telefone {{3}} para mais detalhes.

## Impressão
- "Ver nota" → "Imprimir" funciona com qualquer impressora. Para térmica 80 mm, escolha a impressora e margens "Nenhuma".
- A opção "Imprimir automaticamente" abre a janela de impressão a cada pedido. Para imprimir sem janela, abra o Chrome do caixa com `--kiosk-printing` e deixe a térmica como impressora padrão.
- O painel precisa ficar aberto. Clique em "Ligar alerta sonoro" ao abrir.

## Ainda não faz
- Não confirma Pix sozinho (é preciso conferir no banco) e não cobra cartão online.
- Não emite cupom fiscal.
- Não integra com iFood.
- Um login único para a equipe; a senha é trocada no `.env`.

## Testes
`node test.js`
