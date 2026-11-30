# Implantação em produção

Guia geral, válido para qualquer hospedagem que rode Node.js e PostgreSQL. O provedor escolhido (Google Cloud Run + Neon + Cloudflare R2) tem o passo a passo na seção 7.

## 1. O que é preciso
| Peça | Requisito |
|---|---|
| Aplicação | Node.js 24 ou mais novo, com `npm`. Um processo que fique sempre de pé (`npm start`). |
| Banco | PostgreSQL 17 ou 18 (o desenvolvimento usa 17; a produção no Neon, 18), gerenciado e com backup (ver seção 6). |
| Arquivos | Armazenamento compatível com S3, com **bucket privado** (ex.: Cloudflare R2). O disco do servidor não serve: some ao reimplantar e não tem backup. |
| Endereço | Um domínio (ex.: `atlas.seudominio.com.br`) com **HTTPS**. O login com Google e os cookies seguros exigem HTTPS. |
| Região | De preferência no Brasil (LGPD). |

## 2. Variáveis de ambiente
| Variável | Valor em produção |
|---|---|
| `DATABASE_URL` | Conexão do banco de produção (usuário e senha próprios, nunca os do `docker-compose.yml`). |
| `BETTER_AUTH_SECRET` | Segredo **novo**, gerado só para produção: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. Trocar este valor encerra todas as sessões. |
| `BETTER_AUTH_URL` | O endereço público com HTTPS, sem barra no fim (ex.: `https://atlas.seudominio.com.br`). |
| `TZ` | `America/Sao_Paulo` (a imagem Docker já define). |
| `PROXIES_CONFIAVEIS` | (opcional) Quantos proxies há à frente do app, para achar o IP do cliente (seção 4). Padrão `1`, o certo para o Cloud Run. |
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
O Atlas precisa ficar atrás de um proxy com HTTPS (o do próprio provedor, ou Caddy/Nginx numa VPS). O limite de tentativas de login usa o IP do cliente vindo de `x-forwarded-for`. Cada proxy acrescenta ao **fim** dessa lista o IP de quem se conectou a ele, e o começo da lista pode ser inventado por quem faz a requisição; por isso o Atlas conta de trás para frente, pulando `PROXIES_CONFIAVEIS` entradas (padrão 1: no Cloud Run, a última entrada é o IP real). Se um dia houver outro proxy na frente (um balanceador de carga do Google, por exemplo), use `2`. A porta do Node não pode ficar exposta diretamente na internet. Em produção, o Atlas já envia HSTS e Content-Security-Policy (`next.config.ts`).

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
- **Banco:** backup automático com retenção de alguns meses. Antes de abrir o sistema às pessoas, **teste uma restauração uma vez** numa base separada. Antes de cada atualização com migração, faça um backup manual.
- **Arquivos (bucket):** sem backup, por decisão do responsável pelos dados. O R2 já guarda cópias internas (falha de disco não é risco), mas um arquivo excluído no Atlas não pode ser recuperado. O banco guarda só as referências aos arquivos.
- No provedor escolhido, o backup do banco é feito **toda semana** pelo GitHub Actions (`.github/workflows/backup.yml`; ver seção 7.5) e cada cópia fica 180 dias. Entre um backup e outro, o Neon ainda permite voltar o banco a um ponto das últimas horas.
- **Segredos:** guarde `BETTER_AUTH_SECRET` e as chaves do bucket num cofre de senhas. Sem eles, uma restauração não funciona.

## 7. Provedor escolhido: Google Cloud Run + Neon + Cloudflare R2
| Peça | Onde | Plano |
|---|---|---|
| Aplicação | Google Cloud Run, região `southamerica-east1` (São Paulo) | Cota gratuita mensal. Exige conta de faturamento (cartão). |
| Banco | Neon, região AWS São Paulo, PostgreSQL 18 | Gratuito (1 GB por projeto). |
| Arquivos e backups | Cloudflare R2, dois buckets privados | Gratuito até 10 GB. Pode pedir cartão para ativar o R2. |
| Publicação | O Cloud Build monta a imagem do `Dockerfile` a cada push na `main` | Cota gratuita mensal de minutos de build. |

Os limites gratuitos mudam: confira nas páginas de preço de cada provedor. O R2 não oferece região no Brasil; a transferência internacional dos arquivos deve constar no termo de privacidade (LGPD).

### 7.1 Banco (Neon)
1. Em [neon.tech](https://neon.tech), crie um projeto com **PostgreSQL 18** (o padrão) na região **AWS São Paulo (sa-east-1)**.
2. Em **Connect**, copie a conexão **direta** (desligue "Connection pooling": o endereço **não** pode ter `-pooler`). Ela termina com `?sslmode=require`. É o `DATABASE_URL` do app e o `BACKUP_DATABASE_URL` do backup. A conexão direta é necessária para as migrações.
3. Não é preciso criar tabelas: o app aplica as migrações sozinho ao iniciar.

### 7.2 Arquivos (Cloudflare R2)
1. No painel da Cloudflare, em **R2**, crie dois buckets **privados** (sem acesso público e sem domínio): `atlas-documentos` e `atlas-backup`.
2. Em `atlas-backup`, crie uma **regra de ciclo de vida** que apague objetos com prefixo `banco/` depois de 180 dias (ficam cerca de 26 cópias semanais). O `atlas-documentos` não tem regra: os arquivos ficam até alguém excluí-los.
3. Em **Manage API tokens**, crie dois tokens:
   - **App:** "Object Read & Write" **só** no `atlas-documentos`. Vira `STORAGE_S3_ACCESS_KEY_ID` e `STORAGE_S3_SECRET_ACCESS_KEY`.
   - **Backup:** "Object Read & Write" **só** no `atlas-backup`. Vai para os segredos do GitHub (7.5).
4. O endpoint é `https://<id-da-conta>.r2.cloudflarestorage.com` (aparece na página do bucket). Vira `STORAGE_S3_ENDPOINT`. `STORAGE_S3_BUCKET` = `atlas-documentos`. A região fica no padrão (`auto`).

### 7.3 Aplicação (Cloud Run)
1. Em [console.cloud.google.com](https://console.cloud.google.com), crie um projeto (pode ser o mesmo do login com Google), ative o faturamento e crie um **alerta de orçamento** (Faturamento › Orçamentos e alertas, por exemplo US$ 1) para ser avisado antes de qualquer cobrança.
2. Em **Secret Manager**, crie um segredo para cada valor sensível: `DATABASE_URL`, `BETTER_AUTH_SECRET` (novo, ver seção 2), `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY` e, se usar, `GOOGLE_CLIENT_SECRET`.
3. Em **Cloud Run › Implantar contêiner › Serviço**, escolha **"Implantar continuamente a partir de um repositório"** e **Configurar com o Cloud Build**:
   - conecte o GitHub e escolha este repositório;
   - ramo `^main$` (outros ramos, como os de teste, **não** publicam);
   - tipo de build: **Dockerfile**, em `/Dockerfile`.
4. Configurações do serviço:
   - região `southamerica-east1`;
   - autenticação: **permitir acesso público** (o próprio Atlas exige login);
   - faturamento **por requisição**; instâncias mínimas **0** e máximas **2** (limita o custo e as conexões com o banco);
   - contêiner: porta **8080**, memória **1 GiB**, 1 CPU, tempo limite de requisição 300 s.
5. Em **Variáveis e secrets**: os segredos do passo 2 como variáveis de ambiente, mais `STORAGE_DRIVER=s3`, `STORAGE_S3_ENDPOINT`, `STORAGE_S3_BUCKET` e, se usar, `GOOGLE_CLIENT_ID`. Deixe `BETTER_AUTH_URL` para depois do primeiro deploy.
6. Crie o serviço. Quando o primeiro build terminar, copie o endereço `https://atlas-....run.app`, defina `BETTER_AUTH_URL` com ele (sem barra no fim) em **Editar e implantar nova revisão**, e implante.
7. **Domínio próprio (opcional):** o endereço `.run.app` já tem HTTPS. Para usar um domínio seu, veja se o "mapeamento de domínio" do Cloud Run está disponível na região; se não estiver, as alternativas são o Firebase Hosting na frente (gratuito) ou um balanceador de carga (pago). Com balanceador, use `PROXIES_CONFIAVEIS=2`. Ao trocar de endereço, atualize `BETTER_AUTH_URL` e o retorno do login com Google.

### 7.4 Rotina
- **Publicar uma nova versão:** `git push` na `main`. O Cloud Build monta a imagem, e a nova revisão aplica as migrações pendentes e entra no ar. Se o build ou a inicialização falharem, a revisão anterior continua atendendo. Acompanhe em Cloud Run › o serviço › Revisões (e os logs em Registros).
- **Testar sem publicar:** trabalhe num ramo separado. Só a `main` publica.
- **Antes de uma versão com migração:** rode o backup à mão (7.5).
- **Voltar uma versão:** em Revisões, direcione 100% do tráfego para a revisão anterior. Isso volta o código, mas **não desfaz migrações**; por isso as migrações devem só acrescentar (sem apagar colunas usadas pela versão anterior).
- **Comandos de manutenção** (o Cloud Run não tem terminal): rode no seu computador, apontando para o Neon. No PowerShell, na pasta do projeto:
  ```
  $env:DATABASE_URL = "<conexão direta do Neon>"
  npm run criar-coordenador -- --nome "Nome Completo" --email pessoa@exemplo.com
  Remove-Item Env:DATABASE_URL
  ```
  A variável definida no terminal vale mais que o `.env` local. Feche o terminal ao terminar.

### 7.5 Backup semanal do banco (GitHub Actions)
O arquivo `.github/workflows/backup.yml` roda todo domingo às 3h (Brasília): copia o banco com `pg_dump`, criptografa com GPG (AES-256) e envia para `atlas-backup/banco/`, com a data no nome (cada semana é um arquivo novo; nenhum substitui o anterior). A regra do 7.2 apaga cada cópia aos 180 dias. Os arquivos do R2 não entram no backup.
1. No GitHub, em **Settings › Secrets and variables › Actions**, crie os segredos `BACKUP_DATABASE_URL`, `BACKUP_SENHA` (senha longa e aleatória), `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` (token de backup) e `R2_BUCKET_BACKUP`.
2. Guarde a `BACKUP_SENHA` num cofre de senhas: **sem ela, o backup não abre**.
3. Rode uma vez à mão (**Actions › Backup semanal › Run workflow**) e confira o arquivo no bucket.
4. Se o GitHub avisar que desativou o agendamento por falta de atividade no repositório, reative em Actions.

**Restaurar** (e testar a restauração antes de liberar o acesso): no Neon, crie um **branch** do banco para o teste (não mexe no banco principal). Baixe o arquivo `.dump.gpg` do bucket e rode, num terminal com `gpg` e o cliente do PostgreSQL **18** (versões mais antigas do `pg_restore` não abrem o arquivo):
```
gpg --decrypt atlas-AAAA-MM-DD.dump.gpg > atlas.dump
pg_restore --no-owner --no-privileges --clean --if-exists -d "<conexão do branch de teste>" atlas.dump
```
Apague o `atlas.dump` ao terminar. Numa restauração real, use a conexão do banco principal, fora do horário de uso, e avise as pessoas antes: o que foi feito depois do backup se perde.

## 8. Lista de verificação antes de liberar o acesso
- [x] Termo de uso e privacidade definido (versão 2026-11-30-2, `src/lib/termo.ts`; ao alterar o texto, mude `TERMO_VERSAO`).
- [x] Responsável pelos dados (coordenador da residência) e retenção definidos (LGPD): registros, 10 anos (exclusão automática em `src/lib/retencao-servidor.ts`); cadastros, Científico e Biblioteca, sem prazo; backup do banco, 180 dias (regra do 7.2). COREME e TI da instituição avisadas.
- [x] HTTPS no endereço do Cloud Run (`*.run.app`), usado como definitivo por enquanto; `BETTER_AUTH_URL` igual a ele. Trocar de domínio depois exige atualizar o Google Login e reinstalar o app no celular.
- [x] Backup semanal do banco rodando (execução manual com sucesso) e restauração testada num branch do Neon (30/11/2026).
- [x] Alerta de orçamento criado no Google Cloud.
- [x] Dois coordenadores ativos.
- [x] Login com Google configurado.
- [x] Branding do Google apontando para `/privacidade`.
- [x] `npm audit` sem vulnerabilidades (30/11/2026; repetir antes de cada implantação).
