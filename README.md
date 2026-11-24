# Atlas — Plataforma Integrada de Formação Médica

Sistema web interno da residência médica de anestesiologia: escalas (com folgas e escalas diárias), avisos e, nas próximas fases, pesquisa e avaliações. Veja `docs/PLANO.md` e `CLAUDE.md`.

## Requisitos
- Node.js 24 ou superior
- Docker Desktop (para o PostgreSQL local)

## Instalação
```powershell
npm install
Copy-Item .env.example .env   # depois ajuste BETTER_AUTH_SECRET
docker compose up -d
npx prisma migrate dev
npm run db:seed
npm run dev
```
O app abre em http://localhost:3000.

## Variáveis de ambiente (`.env`)
| Variável | Para que serve |
|---|---|
| `DATABASE_URL` | Conexão com o PostgreSQL (o padrão do `.env.example` funciona com o Docker Compose). |
| `BETTER_AUTH_SECRET` | Segredo das sessões. Gere um valor aleatório longo. |
| `BETTER_AUTH_URL` | Endereço do app (`http://localhost:3000` em desenvolvimento). |
| `SEED_PASSWORD` | (opcional) senha temporária das contas fictícias do seed. |

## Usuários de teste (somente desenvolvimento)
Criados por `npm run db:seed`, todos fictícios (domínio `.test`). A senha temporária inicial é `Atlas-Dev-2026`; no primeiro acesso cada conta troca a senha e aceita o termo.

**Atalho de administrador (só desenvolvimento):** `admin@atlas.test` / senha `admin`. Entra direto, sem troca de senha nem termo. A senha é fraca de propósito; o seed recusa rodar com `NODE_ENV=production`, mas nunca crie essa conta fora do ambiente local.

| Perfil | E-mail |
|---|---|
| Coordenador | `coordenacao@atlas.test` |
| Preceptores | `preceptor1@atlas.test` a `preceptor3@atlas.test` |
| Residentes | `me1.1@atlas.test` a `me1.6@atlas.test`, `me2.1@...`, `me3.1@...` (6 por ano) |

Para voltar ao estado inicial do banco de desenvolvimento: `npx prisma migrate reset` (apaga os dados locais e roda o seed).

## Dados de demonstração das escalas
O seed também cria (fictícios): serviços, feriados de 2026 e 2027, rodízio de 2026 dos 18 residentes (estágios de 30 dias e férias), plantões de 24/11 a 30/11 **publicados** e de dezembro de 2026 em **rascunho**, escalas diárias de dezembro (com dois dias sem cobertura no ambulatório, para exibir o alerta) e uma regra de folga de exemplo (ME1, plantão no sábado, folga 2 dias depois). Os valores de exemplo aparecem marcados na tela Regras de folga até a coordenação confirmá-los.

## Escalas (o que cada tela faz)
- **Quadro de rodízio:** estágios e férias por residente e mês (todos veem).
- **Plantões:** calendário e lista do mês; a coordenação cria plantões (um ou vários), atribui residentes respeitando as vagas, vê os alertas de conflito e publica o mês. Rascunhos só a coordenação vê.
- **Escalas diárias:** Centro Cirúrgico, Endoscopia e Ambulatório; alerta quando falta cobertura em dia útil ou o residente está em estágio/férias.
- **Minha escala:** o residente vê o que já foi publicado para ele.
- **Regras de folga:** a coordenação define quantos dias depois de cada tipo de plantão o residente folga; as folgas planejadas são geradas ao atribuir o plantão.
- Os alertas (`src/lib/escala/regras`) apenas avisam, não bloqueiam. Sobreaviso nunca gera alerta.

## Comandos
| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run check` | Lint, tipos e testes |
| `npm test` | Testes de unidade (Vitest) |
| `npx prisma migrate dev` | Aplica migrações no banco local |
| `npm run db:seed` | Popula contas fictícias |

## Segurança
Sem cadastro público: a coordenação cria as contas e o primeiro acesso exige troca de senha e aceite do termo. As permissões são verificadas no servidor (`src/lib/rbac`). O texto do termo em `src/lib/termo.ts` é um **rascunho** e precisa de revisão da COREME e da TI antes do uso com pessoas reais.
