# CORE Limited — E-commerce MVP

Primeira evolução da landing page para um e-commerce gerenciável focado em calçados e lifestyle.

## O que já funciona nesta versão

- catálogo responsivo com 17 produtos iniciais;
- busca, categorias e ordenação;
- tamanhos 34–44 para calçados e P/M/G para vestuário;
- estoque demonstrativo de 10 unidades por variação;
- carrinho persistido no navegador;
- painel administrativo para editar preço, status e estoque;
- modo demonstrativo sem banco;
- estrutura pronta para Supabase Auth, banco, RLS e Storage;
- Edge Function preparada para criar preferência no Mercado Pago Checkout Pro;
- webhook inicial para atualização de pedidos.

## Rodar localmente

```bash
python -m http.server 8000
```

Acesse `http://localhost:8000`. O painel fica em `/admin.html`.

## Conectar ao Supabase

1. Crie um projeto exclusivo para a CORE Limited.
2. Execute `supabase/schema.sql` no SQL Editor.
3. Crie um usuário em Authentication e defina `app_metadata` como `{ "role": "admin" }`.
4. Copie `config.example.js` para `config.js` e preencha somente URL e chave **publicável**.
5. Faça a carga inicial de `catalog.js` nas tabelas `products` e `product_variants`.
6. Publique as funções `create-payment-preference` e `mercadopago-webhook`.

## Segredos do servidor

Configure no ambiente das Edge Functions — nunca no GitHub, HTML ou JavaScript público:

```text
MERCADO_PAGO_ACCESS_TOKEN=<credencial de teste ou produção>
STORE_URL=https://sua-loja.example
```

`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` são fornecidas automaticamente às funções do projeto.

## Segurança e operação

- o preço enviado pelo navegador é ignorado; a função consulta o valor real no banco;
- RLS permite leitura pública apenas do catálogo ativo;
- somente usuários com `app_metadata.role = admin` editam produtos e imagens;
- pedidos e itens não ficam expostos pela Data API pública;
- o Access Token do Mercado Pago permanece somente no backend;
- use credenciais de teste até concluir o fluxo completo e validar o webhook.

## Observação comercial

Os nomes iniciais são internos e genéricos. Antes de publicar itens com marcas ou sinais visíveis, confirme procedência, autenticidade e autorização de uso das imagens/marcas. Não anuncie produtos como originais sem documentação.
