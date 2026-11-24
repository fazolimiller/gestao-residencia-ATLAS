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
O seed também cria (fictícios): serviços, feriados de 2026 e 2027, rodízio de 2026 dos 18 residentes (estágios de 30 dias e férias), escala de 24/11 a 30/11 **publicada** e de dezembro de 2026 em **rascunho** (Endoscopia, Ambulatório, diurno e noturno), com dois dias sem cobertura no ambulatório para exibir o alerta, e uma regra de folga de exemplo (ME1, plantão no sábado, folga 2 dias depois), marcada como exemplo até a coordenação confirmar.

## Escalas (o que cada tela faz)
- **Quadro de rodízio:** estágios e férias por residente e mês, agrupados por ano (todos veem). A coordenação adiciona com o + (a linha sugere o início logo depois do último período, com 30 dias), clica em um período para editar ou excluir (com confirmação), e vê o resumo de residentes por serviço por mês. Períodos sobrepostos ficam com contorno amarelo.
- **Escala do mês:** uma tabela com uma linha por dia. Colunas: Endoscopia, Ambulatório (escalas diárias, só em dia útil), Diurno 7h–19h (só fim de semana e feriado; em dia útil é rotina) e Noturno 19h–22h (todos os dias). A coordenação adiciona quantos residentes forem necessários em cada célula (o mínimo de Endoscopia e Ambulatório é 1, configurável em Serviços e feriados), remove, escala o mesmo residente em vários dias, vê os alertas e publica o mês. Itens em rascunho só a coordenação vê. O plantão é criado ao escalar a primeira pessoa e some quando a última sai.
- **Exportar PDF:** botão na Escala do mês, disponível para todos os usuários, com folgas, Endoscopia, Ambulatório, Diurno e Noturno. A coordenação recebe também os itens em rascunho (marcados com *); os demais só o publicado.
- **Minha escala:** o residente vê o que já foi publicado para ele.
- **Folgas:** o residente pede folga (tipo, período e justificativa) ou a troca de uma folga planejada, acompanha o status e cancela enquanto estiver pendente. A coordenação vê a fila com o que o residente já tem escalado no período e aprova ou recusa (recusar exige motivo). Quem pediu recebe notificação. Folga aprovada ou planejada aparece na coluna "Folga" da Escala do mês (a coordenação também adiciona e remove folgas ali) e gera alerta se houver plantão ou escala diária no período.
- **Avisos:** só a coordenação publica (título, texto, categoria Geral/Prova/Obrigação/Evento, data da prova ou evento, público: todos, residentes de um ano ou um perfil, fixar e data de expiração) e pode editar, fixar e excluir. Quem recebe vê os avisos destinados a si; abrir um aviso marca como lido. A coordenação vê "N de M leram" e quem ainda não leu. Aviso novo notifica o público.
- **Sino de notificações** (canto superior): pedidos de folga novos (coordenação), decisões (residente) escala publicada e aviso novo (quem é do público).
- **Regras de folga:** a coordenação define quantos dias depois de cada tipo de plantão o residente folga; as folgas planejadas são geradas ao escalar o plantão.
- Os alertas (`src/lib/escala/regras`) apenas avisam, não bloqueiam. O noturno não é obrigatório.

## Comandos
| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run check` | Lint, tipos e testes |
| `npm test` | Testes de unidade (Vitest) |
| `npm run e2e` | Testes de ponta a ponta (Playwright): login, escala, folgas e avisos. Usam o Microsoft Edge instalado, um banco `atlas_e2e` recriado a cada execução e uma cópia de produção na porta 3100; não mexem no banco nem no servidor de desenvolvimento. Exigem o Docker ligado. |
| `npx prisma migrate dev` | Aplica migrações no banco local |
| `npm run db:seed` | Popula contas fictícias |

## Segurança
Veja `docs/SEGURANCA.md` (revisão do MVP e o que falta antes de produção).

Sem cadastro público: a coordenação cria as contas e o primeiro acesso exige troca de senha e aceite do termo. As permissões são verificadas no servidor (`src/lib/rbac`). O texto do termo em `src/lib/termo.ts` é um **rascunho** e precisa de revisão da COREME e da TI antes do uso com pessoas reais.
