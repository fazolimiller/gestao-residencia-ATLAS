# Implantação em produção

Guia geral, válido para qualquer hospedagem que rode Node.js e PostgreSQL. Os passos específicos do provedor escolhido entram na seção 7.

## 1. O que é preciso
| Peça | Requisito |
|---|---|
| Aplicação | Node.js 24 ou mais novo, com `npm`. Um processo que fique sempre de pé (`npm start`). |
| Banco | PostgreSQL 17 (a mesma versão do desenvolvimento), **gerenciado e com backup diário** (ver seção 6). |
| Arquivos | Armazenamento compatível com S3, com **bucket privado** (ex.: Cloudflare R2). O disco do servidor não serve: some ao reimplantar e não tem backup. |
| Endereço | Um domínio (ex.: `atlas.seudominio.com.br`) com **HTTPS**. O login com Google e os cookies seguros exigem HTTPS. |
| Região | De preferência no Brasil (LGPD). |

## 2. Variáveis de ambiente
| Variável | Valor em produção |
|---|---|
| `DATABASE_URL` | Conexão do banco de produção (usuário e senha próprios, nunca os do `docker-compose.yml`). |
| `BETTER_AUTH_SECRET` | Segredo **novo**, gerado só para produção: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. Trocar este valor encerra todas as sessões. |
| `BETTER_AUTH_URL` | O endereço público com HTTPS, sem barra no fim (ex.: `https://atlas.seudominio.com.br`). |
| `TZ` | `America/Sao_Paulo`. |
| `STORAGE_DRIVER` | `s3`. |
| `STORAGE_S3_ENDPOINT`, `STORAGE_S3_BUCKET`, `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY`, `STORAGE_S3_REGION` | Dados do bucket privado. A chave de acesso deve valer **só para esse bucket**. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | (opcional) Login com Google. No Google Cloud Console, acrescente ao ID do cliente o retorno `https://<seu-domínio>/api/auth/callback/google` e publique o app (veja "Login com Google" no README). |

**Não definir em produção:** `LOGIN_RATE_MAX` (só para testes automatizados), `SEED_PASSWORD`, `ATLAS_IPS_REDE` e `ATLAS_PORTA_DEV` (só desenvolvimento). Os segredos ficam no painel de variáveis do provedor, nunca no Git.

## 3. Construir e iniciar
```
npm ci
npx prisma migrate deploy
npm run build
npm start
```
- `npm ci` instala as versões exatas do `package-lock.json`. Mantenha as dependências de desenvolvimento instaladas: o build e o comando `criar-coordenador` usam algumas delas.
- `prisma migrate deploy` aplica as migrações pendentes e **nunca** apaga dados. Rode a cada nova versão, antes de `npm start`.
- **Nunca rode `npm run db:seed` em produção.** O seed cria pessoas fictícias e o `admin@atlas.test`, e ele recusa rodar com `NODE_ENV=production`.
- `npm start` escuta na porta `3000` (ou na variável `PORT`, se o provedor definir).

## 4. HTTPS e proxy reverso
O Atlas precisa ficar atrás de um proxy com HTTPS (o do próprio provedor, ou Caddy/Nginx numa VPS). O limite de tentativas de login usa o IP do cliente vindo de `x-forwarded-for`. Por isso, **o proxy tem que sobrescrever esse cabeçalho**, e a porta do Node não pode ficar exposta diretamente na internet. Em produção, o Atlas já envia HSTS e Content-Security-Policy (`next.config.ts`).

## 5. Primeiro acesso
1. Com o banco migrado e vazio, crie a primeira conta da coordenação **no servidor** (ou num terminal com o `DATABASE_URL` de produção):
   ```
   npm run criar-coordenador -- --nome "Nome Completo" --email pessoa@exemplo.com
   ```
   O comando mostra uma senha temporária, que é trocada no primeiro acesso. Com o login com Google configurado, `--google` cria a conta "Só Google", sem senha.
2. Entre com essa conta e crie a **segunda conta da coordenação**. O sistema não envia e-mail de recuperação de senha, então dois coordenadores ativos são a proteção contra perda de acesso.
3. Cadastre os dados reais pelas telas: em Escalas › Serviços e feriados, os serviços e os feriados (botão "Importar nacionais" e os locais); em Regras de folga, as regras; em Desempenho, os quadrimestres; em Usuários, as demais contas.
4. **Recuperar o acesso de um coordenador** (por exemplo, o único que restou esqueceu a senha):
   ```
   npm run criar-coordenador -- --redefinir-senha --email pessoa@exemplo.com
   ```
   Gera uma nova senha temporária, reativa a conta e registra a ação na auditoria.

## 6. Backup e restauração
- **Banco:** backup diário automático, com retenção de pelo menos 7 dias (ideal: 30). Antes de abrir o sistema às pessoas, **teste uma restauração uma vez** numa base separada. Antes de cada atualização com migração, faça um backup manual.
- **Arquivos (bucket):** ative o versionamento do bucket, ou faça uma cópia periódica dele. O banco guarda só as referências aos arquivos.
- **Segredos:** guarde `BETTER_AUTH_SECRET` e as chaves do bucket num cofre de senhas. Sem eles, uma restauração não funciona.

## 7. Provedor escolhido
_A preencher quando a hospedagem for decidida: onde criar o banco, o app e o bucket, onde ficam as variáveis, como rodar comandos no servidor e como publicar uma nova versão._

## 8. Lista de verificação antes de liberar o acesso
- [ ] Termo de uso e privacidade revisado com a COREME (`src/lib/termo.ts`; ao alterar o texto, mude `TERMO_VERSAO`).
- [ ] Responsável pelos dados e política de retenção definidos (LGPD); COREME e TI da instituição avisadas.
- [ ] HTTPS funcionando no domínio definitivo; `BETTER_AUTH_URL` igual ao endereço público.
- [ ] Backup diário ativo e uma restauração testada.
- [ ] Dois coordenadores ativos.
- [ ] Login com Google testado com uma conta real (se for usado).
- [ ] `npm audit` sem vulnerabilidades altas.
