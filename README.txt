INTEGRACAO RAULSPAY - SITE DE DOACOES

O pacote inclui:
- public/index.html: página do abrigo com checkout PIX na própria página.
- server.js: backend que guarda a chave e conversa com a API RaulsPay.
- .env.example: modelo de configuração da chave (não publique este arquivo).
- package.json: dependências e comando de inicialização.

CONFIGURACAO
1. Hospede este projeto em uma plataforma que execute Node.js (não basta hospedagem estática).
2. No painel/ambiente da hospedagem, crie a variável RAULSPAY_API_KEY com uma NOVA chave API.
3. Instale dependências com: npm install
4. Inicie com: npm start
5. Configure no painel RaulsPay o webhook:
   https://SEU-DOMINIO/webhook/raulspay
6. Ative HTTPS no domínio.

IMPORTANTE
- A chave antiga foi compartilhada na conversa. Revogue-a e gere outra antes de colocar em produção.
- Nunca coloque a chave no HTML, JavaScript do navegador ou repositório público.
- A integração usa POST /charges, GET /charges/{id} e valida o webhook HMAC-SHA256.
- A RaulsPay pode usar formato específico no cabeçalho de assinatura; confirme com o suporte se o valor enviado é o HMAC hexadecimal puro ou "sha256=<hex>".
- Teste primeiro com uma doação pequena e confirme se a resposta real contém id, pix_code e qr_image.

ATENCAO PARA O SITE JA PUBLICADO NO HTMLY
Depois de publicar o backend no Render, copie a URL https://...onrender.com
e substitua COLE_AQUI_A_URL_DO_RENDER em public/index.html pela URL completa.
Depois publique novamente o index.html no HTMLy. O backend ja permite chamadas
vindas de https://doeagora.htmly.com.br.
