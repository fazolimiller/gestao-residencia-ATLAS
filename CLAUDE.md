# Atlas — Plataforma de Ensino Médico

Sistema web interno para gerenciar uma residência médica de anestesiologia (a princípio): escalas (estágios internos e externos, plantões, feriados, pedidos de troca), trabalhos científicos, avisos internos e avaliações/pesquisas. Cada pessoa tem o seu login. O dono do projeto é anestesiologista e coordenador da residência; o público é a coordenação, os preceptores (staff) e os residentes.

Leia antes de qualquer trabalho: `docs/PLANO.md` (plano completo) e `brand/README.md` (identidade visual).

## Stack (decidida)
- Next.js (App Router) + TypeScript estrito
- PostgreSQL + Prisma (migrações versionadas)
- Auth.js ou Better Auth, com login por e-mail e senha; sem cadastro público (contas criadas pela coordenação)
- Tailwind CSS + componentes acessíveis (shadcn/ui ou Radix)
- Vitest (unidade) e Playwright (fluxos principais)
- Docker Compose para o PostgreSQL local
- Arquivos do Científico: driver de armazenamento em `src/lib/armazenamento.ts` (`local` em desenvolvimento e testes, `s3` compatível com S3 em produção; escolher `STORAGE_DRIVER` explicitamente em produção). Bucket sempre privado; download só pelo servidor.
- Hospedagem: Google Cloud Run (São Paulo; publica a cada push na `main` pelo `Dockerfile`, que aplica as migrações ao iniciar), Neon (PostgreSQL) e Cloudflare R2 (arquivos e backups); backup semanal só do banco em `.github/workflows/backup.yml` (cada cópia fica 180 dias; arquivos sem backup). Passo a passo em `docs/IMPLANTACAO.md`. IP do cliente: `src/lib/ip-cliente.ts` (conta o `x-forwarded-for` a partir do fim).
- Andamento (ver `docs/PLANO.md`): os Passos 0 a 4 estão concluídos (Fundação, MVP de escalas, Científico, Desempenho e Dashboard no Início). Única pendência do Desempenho: a Avaliação Prática (`emBreve`), que aguarda o formulário da coordenação; até lá, a nota Prática vem das perguntas psicomotoras da Avaliação (provisório, liga e desliga em Quadrimestres; ver "Prática provisória" em `docs/PLANO.md`). Escala automática (OR-Tools) abandonada por enquanto: não implementar.

## Idioma e formatos
- Interface, mensagens, commits e documentação em português do Brasil.
- Fuso `America/Sao_Paulo`. Datas em dd/mm/aaaa. Guardar datas e horários em UTC no banco e converter na borda.
- Nomes de código (variáveis, tabelas) em inglês.

## Domínio (glossário)
- **Residente (R1, R2, R3):** médico em formação; anestesiologia tem 3 anos.
- **Preceptor:** médico supervisor.
- **Coordenação / COREME:** quem gerencia a residência.
- **Estágio (rodízio):** período em que o residente fica em um serviço. Pode ser **interno** (no hospital da residência) ou **externo** (em outra instituição conveniada).
- **Rotina:** em dia útil, todos os que não estão na escala diária, de folga, em estágio (salvo estágio marcado "Rotina") ou de férias trabalham 7h às 19h, inclusive quem faz o noturno depois; não é gravada. Em **sábado e feriado** a rotina é **escalada** na Escala do mês, de 7h às 13h (`ShiftKind.MORNING`) ou de 7h às 19h (`ShiftKind.DAY`). **Domingo não tem escala.**
- **Plantão:** só o **noturno (19h às 22h)**, de segunda a sábado e feriado. O antigo plantão diurno virou a rotina de sábado e feriado. Rotina escalada em dia útil gera alerta. O transplante é um **estágio** (não há sobreaviso na escala).
- **Folga:** lançada à mão pela coordenação na Escala do mês (`leave_request`). As folgas planejadas por regras ligadas aos plantões (Regras de folga) estão desligadas. Não há mais pedido de folga.
- **Trocas:** Escalas › Trocas (`/escalas/trocas`) é só um registro: o residente pede a troca de qualquer coisa em texto livre, com anexos opcionais; a coordenação responde uma vez (texto e Atendido/Negado) e ajusta a escala à mão. **Nada do pedido altera a escala.** Respondido ou cancelado, fica no histórico; em aberto, o residente cancela e a coordenação exclui. Preceptores veem todos, sem responder. Permissões `troca.pedir`, `troca.ver` e `troca.responder`; regras em `src/lib/trocas/regras.ts`, ações em `src/server/trocas-acoes.ts`.
- **Escala de feriado:** distribuição dos plantões em feriados.
- **Folga na escala diária:** pode ser do dia inteiro ou de meio período (7h–13h ou 13h–19h), em `leave_request.period`; regras puras em `src/lib/escala/folga-turno.ts`. Folga não gera alerta de escala.
- **Cor do serviço:** a coordenação escolhe, no cadastro do serviço, uma das 10 cores de `src/lib/escala/cores.ts` para o quadro de rodízio (sem escolha: interno em petróleo claro, externo em marinho; o ouro é das férias).

## Regras de ouro
1. **Segurança e LGPD primeiro.** Dados de pessoas e avaliações são sensíveis. Controle de acesso por perfil em toda rota e consulta (nunca só na interface). Hash de senha forte (argon2 ou bcrypt), cookies httpOnly, proteção CSRF, limite de tentativas de login, log de auditoria para ações administrativas. Sem dados pessoais em logs.
2. **Nunca usar dados reais** no repositório, nos testes ou nos seeds. Seeds com pessoas e hospitais fictícios.
3. **Regras de escala são parametrizáveis**, não fixas no código (limites de carga horária, descanso, etc. variam e mudam). Não inventar números regulatórios: deixar como configuração com valores de exemplo claramente marcados.
4. **Identidade visual obrigatória:** usar os tokens de `brand/tokens.css` e `brand/tokens.json`, fonte Inter e os ativos em `brand/assets`. Não criar cores novas sem necessidade.
5. **Acessibilidade:** contraste mínimo 4,5:1 para texto, foco visível, navegação por teclado, rótulos em formulários.
6. **Trabalhar em passos pequenos:** propor o plano, esperar aprovação nos pontos de checagem, commits curtos, testes para toda regra de negócio de escala.

## Branch de trabalho (sessões do Claude Code)
- Todo trabalho é feito no branch **`Atlas-Claude`**, inclusive nas sessões na nuvem. Esta regra autoriza commit e push nele e prevalece sobre o branch `claude/...` que a sessão sugerir: não criar nem enviar outros branches.
- No início de cada sessão: `git fetch origin Atlas-Claude main && git checkout Atlas-Claude && git merge --ff-only origin/Atlas-Claude && git merge --no-edit origin/main` (traz o que já foi publicado). Se o push for recusado porque outra sessão enviou antes: `git fetch origin Atlas-Claude && git merge --no-edit origin/Atlas-Claude` e push de novo; nunca forçar.
- Publicar é um pull request de `Atlas-Claude` para a `main`, só quando o dono pedir (cada push na `main` publica no Cloud Run). Mesclar com merge commit, não squash, para o branch continuar em uso depois.

## Definição de pronto (qualquer tarefa)
- Tipagem sem erros, lint limpo, testes passando.
- Permissões testadas (cada perfil vê e faz só o que deve).
- Texto em português correto, sem placeholders ("lorem ipsum").
- README atualizado se mudou algo de instalação ou uso.

## Comandos
- Instalar: `npm install`
- Desenvolvimento: `npm run dev` (http://localhost:3000); na rede local: `npm run dev -- --host` (`scripts/dev.mjs` libera os IPs da máquina no Next e no login)
- Banco local (exige Docker Desktop): `docker compose up -d`; copiar `.env.example` para `.env`
- Checagem completa (lint, tipos e testes): `npm run check`
- Testes de unidade: `npm test`; ponta a ponta (Playwright, Edge instalado, banco `atlas_e2e`): `npm run e2e`
- Migrar banco: `npx prisma migrate dev`; popular seeds fictícios: `npm run db:seed`
- Skills do Claude Code em `.claude/skills/` (pacote genérico de design "claudekit": banner-design, brand, design, design-system, slides, ui-styling, ui-ux-pro-max). São apoio de interface: a identidade visual do Atlas (`brand/`) sempre prevalece sobre paletas e estilos sugeridos por elas. Ficam fora do lint.
- Menu lateral por módulos: tudo de escala (quadro de rodízio, escala do mês, minha escala, trocas, serviços e feriados) fica como subitem de "Escalas" (Regras de folga está fora do menu por enquanto; ver `docs/PLANO.md` §10); Científico tem os subitens Trabalhos, Biblioteca (com a pasta Modelos) e Relatórios (coordenação); Desempenho (antigo "Avaliações") tem os subitens Histórico, Avaliação, Avaliação Prática (só coordenação), Feedback, Ocorrências, Faltas e Atrasos (coordenação e preceptores; regras em `src/lib/desempenho/faltas.ts`), Formulários e Quadrimestres (os dois últimos só da coordenação); subitem ainda não construído fica com `emBreve`, e `acoes` filtra o item por permissão. Regras do Desempenho em `src/lib/desempenho/regras.ts`. **Feedback** é semestral (1º março a agosto, 2º setembro a fevereiro; a Avaliação e as notas seguem por quadrimestre): `form_round` guarda `academicYear` e `period` (quadrimestre na Avaliação, com `termId`; semestre no Feedback, sem `termId`). Escala Nunca…Sempre com N/A, perguntas abertas opcionais, anônimo sem identificação do autor; cada resposta fica `PENDING` até a coordenação aprovar ou invalidar (`julgarResposta`, ou em lote com `aprovarRespostasEmLote`), e só a coordenação finaliza, depois de julgar todas; o preceptor vê só as aprovadas. Ao finalizar, o staff ativo (menos quem finalizou) recebe no sino o aviso `FEEDBACK_FINALIZED`, que some depois de 6 meses (`notification.expiresAt`; `fimDoAvisoFeedback` em `src/lib/desempenho/regras.ts`). **Avaliação** não é anônima para a coordenação (vê quem avaliou); a avaliação do preceptor fica `PENDING` até a coordenação aprovar ou invalidar (a da coordenação já entra `APPROVED`; `julgamentoAoSalvarAvaliacao`), só as aprovadas entram na nota Ético-profissional e no que o residente vê, e as notas só são publicadas sem nada aguardando; depois que a coordenação publica as notas Ético-profissional, o residente vê no Histórico a média simples de cada pergunta e os comentários na íntegra, sem autor (`avaliacaoParaResidente` em `src/lib/desempenho/rodadas.ts`, `avaliacoesRecebidas` em `rodadas-consultas.ts`), e recebe no sino `EVALUATION_PUBLISHED` (6 meses) na primeira publicação. Avisos fixos do formulário em `AVISOS_FIXOS` e `AVISO_COMENTARIO` (`src/lib/desempenho/formularios.ts`). Itens em `src/components/layout/menu-itens.ts`. Regras do Científico (funções puras e testadas) em `src/lib/cientifico/regras.ts`.
- Retenção de dados (LGPD): 10 anos a partir de cada registro (cadastros, Científico e Biblioteca sem prazo), aplicada uma vez por dia no primeiro acesso por `src/lib/retencao-servidor.ts` (regras puras em `src/lib/retencao.ts`). Mudar o prazo exige mudar também o termo (`src/lib/termo.ts` e `TERMO_VERSAO`). Tabela nova com dado pessoal precisa entrar nessa rotina.
- Perfis: `COORDINATOR` (inclui as funções de administração), `PRECEPTOR`, `RESIDENT` e `GRADUATE` (egresso: só consulta o próprio histórico, páginas em `ROTAS_EGRESSO`); matriz em `src/lib/rbac/permissoes.ts`. Anos: R1, R2, R3 e **E** (Externo: residente de outro programa; entra em escalas, rodízio e avisos, com etiqueta "E" tracejada, mas fica fora da virada de ano, do Desempenho e das regras de folga; `anoDaCasa()` em `src/lib/virada-ano.ts`). Virada automática em 01/03 (primeiro acesso do ciclo) em `src/lib/virada-servidor.ts`; regras puras em `src/lib/virada-ano.ts`; exceções em Usuários › Alterar ano.
- Liberação temporária da Escala do mês: a coordenação libera residentes com prazo (`resident_profile.scheduleEditorUntil`) em Usuários. Toda ação da Escala do mês usa `exigirEditorDaEscala()` (`src/lib/escala/editor-servidor.ts`; regras puras em `src/lib/escala/liberacao.ts`): o residente liberado edita escala diária, plantões e folgas e vê os alertas (na Escala do mês e no Início); rodízio e regras de folga continuam com `escala.gerenciar`.
- Ano por ciclo e matrizes: o Quadro de rodízio vai de março a fevereiro (`?ano=` é o ano em que o ciclo começa) e, como a Escala do mês, lista quem está na residência naquele ciclo com o ano que tem nele (`listarResidentesDoCiclo` em `src/lib/escala/consultas.ts`; regras puras `cicloDeReferencia` e `anoNoCiclo` em `src/lib/virada-ano.ts`). **Matriz de escala** = vaga de R1 sem nome: usuário com perfil `PLACEHOLDER` (sem login, fora de avisos, notificações, Desempenho e da lista de contas), aberta em Usuários e escalada como residente; em Nova conta, escolher a matriz converte esse mesmo usuário na conta da pessoa (a escala fica com ela). Regras em `src/lib/matrizes.ts`, ações em `src/server/matrizes-acoes.ts`. Consulta nova de usuários ou residentes deve deixar o `PLACEHOLDER` de fora quando não for de escala.
- Escala sem rascunho: tudo o que se escala na Escala do mês vale na hora para todos (não existe "publicar o mês"); o residente afetado recebe um aviso (`SCHEDULE_CHANGED`), menos quando ele mesmo alterou.
