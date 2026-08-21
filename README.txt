CORE Limited — Landing Page + Loja (front-end)

Como rodar (jeito mais simples):
1) Abra o arquivo "index.html" no seu navegador.

Recomendado (servidor local, evita limitações de alguns navegadores):
1) Abra um terminal dentro da pasta "core-landing"
2) Rode:  python -m http.server 8000
3) Acesse: http://localhost:8000

Configurar WhatsApp:
- Abra "app.js" e defina WA_PHONE com seu número oficial (apenas dígitos, com DDI):
  Ex.: const WA_PHONE = '5511999999999'
- Se deixar vazio, o botão abre o WhatsApp e você escolhe o contato.

Personalizações rápidas:
- Textos: index.html
- Cores/estilo: styles.css (variáveis no topo)
- Produtos, preços e imagens: app.js (array PRODUCTS)

Arquivos:
- index.html
- styles.css
- app.js
- assets/ (imagens do material enviado)
