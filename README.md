# Atlas — Plataforma de Ensino Médico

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
O app abre em http://localhost:3000 (só neste computador).

**Na rede local** (celular ou outro computador na mesma rede): `npm run dev -- --host`. O terminal mostra os endereços (`http://<IP-desta-máquina>:3000`). Se o outro aparelho não abrir, libere o Node.js no Firewall do Windows para redes privadas. É só para desenvolvimento: o acesso é por HTTP, sem criptografia.

## Variáveis de ambiente (`.env`)
| Variável | Para que serve |
|---|---|
| `DATABASE_URL` | Conexão com o PostgreSQL (o padrão do `.env.example` funciona com o Docker Compose). |
| `BETTER_AUTH_SECRET` | Segredo das sessões. Gere um valor aleatório longo. |
| `BETTER_AUTH_URL` | Endereço do app (`http://localhost:3000` em desenvolvimento). |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | (opcional) Login com Google. Sem os dois, o botão não aparece. Veja "Login com Google" abaixo. |
| `SEED_PASSWORD` | (opcional) senha temporária das contas fictícias do seed. |
| `STORAGE_DRIVER` | Onde ficam os arquivos do Científico: `local` (disco, padrão em desenvolvimento) ou `s3` (armazenamento de objetos compatível com S3, como Cloudflare R2). **Em produção, escolha explicitamente.** |
| `STORAGE_LOCAL_DIR` | Pasta do driver `local` (padrão `armazenamento`, ignorada pelo git). |
| `STORAGE_S3_ENDPOINT`, `STORAGE_S3_BUCKET`, `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY`, `STORAGE_S3_REGION` | Dados do driver `s3` (região padrão `auto`). O bucket deve ser **privado**: o download passa pelo servidor, que confere a sessão. |

## Usuários de teste (somente desenvolvimento)
Criados por `npm run db:seed`, todos fictícios (domínio `.test`). A senha temporária inicial é `Atlas-Dev-2026`; no primeiro acesso cada conta troca a senha e aceita o termo.

**Atalho de administrador (só desenvolvimento):** `admin@atlas.test` / senha `admin`. Entra direto, sem troca de senha nem termo. A senha é fraca de propósito; o seed recusa rodar com `NODE_ENV=production`, mas nunca crie essa conta fora do ambiente local.

| Perfil | E-mail |
|---|---|
| Coordenador | `coordenacao@atlas.test` |
| Preceptores | `preceptor1@atlas.test` a `preceptor3@atlas.test` |
| Residentes | `r1.1@atlas.test` a `r1.6@atlas.test`, `r2.1@...`, `r3.1@...` (6 por ano) |

Para voltar ao estado inicial do banco de desenvolvimento: `npx prisma migrate reset` (apaga os dados locais e roda o seed).

## Dados de demonstração das escalas
O seed também cria (fictícios): serviços, feriados de 2026 e 2027, um residente Externo (`e.1@atlas.test`, etiqueta "E", sem escala de demonstração), rodízio de 2026 dos 18 residentes (estágios de 30 dias e férias), escala de 24/11 a 31/12/2026 (Endoscopia, Ambulatório, noturno e rotina de sábado e feriado em 7h–13h e 7h–19h; domingo sem escala), com dois dias sem cobertura no ambulatório para exibir o alerta, e uma regra de folga de exemplo **desativada** (R1, sábado, folga 2 dias depois).

## Dados de demonstração do Científico
O seed também cria (fictícios) três trabalhos: um relato de caso com a etapa "Aguardando aprovação" **atrasada** (gera pendência no sino do responsável `r2.1` e do orientador `preceptor1`), um observacional retrospectivo com prazo vencido e uma metanálise já publicada, além de duas produções e dois documentos de exemplo (em forma de link) na Biblioteca. As pastas padrão (a pasta "Geral", a pasta "Modelos" e suas 10 categorias) vêm das migrações.

## Escalas (o que cada tela faz)
- **Quadro de rodízio:** estágios e férias por residente e mês, no ano da residência (de março a fevereiro, como "2027/28"), agrupados pelo ano que cada um tem nesse período: no quadro de 2027/28, quem é R1 hoje aparece como R2, e quem concluiu antes sai (todos veem). Os ciclos já encerrados mostram também os egressos, só para consulta. A Escala do mês segue a mesma regra.
- **Matrizes de escala** (coordenação, em Usuários): vagas dos R1 que ainda não têm nome ("Matriz 2027 (1)" e assim por diante; o padrão é abrir 6 por vez). As matrizes entram no rodízio e na Escala do mês como residentes, mas não entram no sistema, não recebem avisos e ficam fora do Desempenho. Em Nova conta, escolha a matriz no campo "Matriz de escala": ela vira a conta da pessoa, com toda a escala já feita, e some das opções. Excluir uma matriz apaga o que estava escalado nela. A coordenação adiciona com o + (a linha sugere o início logo depois do último período, com 30 dias), clica em um período para editar ou excluir (com confirmação), e vê o resumo de residentes por serviço por mês. Períodos sobrepostos ficam com contorno amarelo.
- **Escala do mês:** uma tabela com uma linha por dia. Colunas, nesta ordem: Endoscopia, Ambulatório (escalas diárias, só em dia útil), Noturno 19h–22h (menos domingo), Folga (7h–13h e 13h–19h; a folga do dia inteiro aparece nas duas) e Rotina (7h–13h e 7h–19h, só em sábado e feriado; em dia útil a rotina é de quem não está escalado). Domingo não tem escala. A coordenação adiciona quantos residentes forem necessários em cada célula (o mínimo de Endoscopia e Ambulatório é 1, configurável em Serviços e feriados), remove, escala o mesmo residente em vários dias, e vê os alertas. Não há rascunho: o que é escalado vale na hora para todos, e o residente afetado recebe um aviso. Folga não gera alerta.
- **Liberação temporária da escala:** em Usuários (menu ⋯ do residente › Liberar edição da escala), a coordenação libera um ou mais residentes, sempre com prazo (até um ano), para editar a Escala do mês: escala diária, rotina, noturno e folgas. O que o residente liberado altera entra publicado na hora, e o residente afetado recebe um aviso. Ele vê os alertas do que está publicado, mas não vê nem altera rascunhos, não publica o mês e não mexe no rodízio nem nas regras de folga. A liberação vence sozinha no fim do último dia, e a coordenação pode encerrá-la antes.
- **Exportar PDF:** botão na Escala do mês, disponível para todos os usuários, com as colunas na mesma ordem da tela (Endoscopia, Ambulatório, Noturno, Folga 7h–13h e 13h–19h, Rotina 7h–13h e 7h–19h). Nos PDFs da escala e do rodízio, cada residente aparece com o primeiro nome e a inicial do primeiro sobrenome ("João Silva" vira "João S.").
- **Minha escala:** o residente vê a escala dele num calendário do mês (ou em lista; no celular, sempre em lista), com o estágio atual e o progresso, o resumo do mês (noturnos, rotinas de sábado e feriado e horas) e as próximas folgas, com atalho para Trocas. "Exportar PDF do mês" baixa só a escala dele (`/escalas/minha/pdf`).
- **Trocas:** registro simples de pedidos de troca. O residente escreve o que quer trocar, em texto livre, com até 3 anexos (PDF, PNG ou JPG, até 10 MB cada), e acompanha os próprios pedidos; enquanto não há resposta, pode cancelar. A coordenação responde uma única vez (texto e "Atendido" ou "Negado") e faz os ajustes à mão na Escala do mês: a resposta não altera a escala. Respondido ou cancelado, o pedido fica no histórico (filtros por residente e situação). Pedido em aberto pode ser excluído pela coordenação. Preceptores veem todos os pedidos, sem responder. Avisos no sino: pedido novo (coordenação), resposta e exclusão (residente).
- **Avisos:** só a coordenação publica (título, texto, categoria Geral/Prova/Obrigação/Evento, data da prova ou evento, público: todos, residentes de um ano ou um perfil, fixar e data de expiração) e pode editar, fixar e excluir. Quem recebe vê os avisos destinados a si; abrir um aviso marca como lido. A coordenação vê "N de M leram" e quem ainda não leu. Aviso novo notifica o público.
- **Avisos automáticos (Avaliação e Feedback):** enquanto houver Avaliação ou Feedback aberto, quem ainda tem formulário a responder vê no topo do quadro de avisos um aviso fixado com o prazo e um botão direto para o formulário (Avaliação: preceptores e coordenadores; Feedback: residentes). O aviso some quando a pessoa termina ou quando a rodada é finalizada. A coordenação vê sempre os dois, com o andamento, e edita o título, o texto e o botão pelo próprio quadro (botão Editar); não dá para excluí-los.
- **Sino de notificações** (canto superior): pedidos de troca novos (coordenação), respostas (residente), alterações na escala e aviso novo (quem é do público).
- **Serviços e feriados** (coordenação): duas abas. Serviços em tabela, com tipo (interno ou externo, na cor escolhida para o quadro de rodízio), onde é usado, a marca "Rotina" (quem está no estágio aparece na Rotina do Início), mínimo por dia útil e quantos residentes têm estágio no serviço no ano; criar e editar num painel lateral; ativar e desativar com um interruptor; só dá para excluir serviço inativo que nunca foi usado. Feriados com o ano inteiro em calendário (nacional em vermelho, local em dourado: é nacional o que está na lista da importação), cadastro rápido de feriado local e importação dos nacionais.
- **Regras de folga (fora do menu desde 01/12/2026; geração automática desligada em `FOLGAS_PLANEJADAS_ATIVAS`, `src/lib/escala/servico.ts`):** a coordenação define quantos dias depois de cada tipo de plantão o residente folga (contadores com a tradução do dia, ex.: "sábado + 2 → segunda"); as folgas planejadas são geradas ao escalar o plantão. Um simulador mostra a semana com o plantão e a folga usando a mesma regra do sistema. Valores de exemplo podem ser confirmados de uma vez; a tela mostra quantos plantões serão recalculados e o histórico das últimas mudanças (da auditoria).
- Os alertas (`src/lib/escala/regras`) apenas avisam, não bloqueiam. O noturno não é obrigatório.

## Científico (o que cada tela faz)
- **Trabalhos:** lista de todos os projetos científicos (todos veem), com resumo no topo (em andamento, atrasados, prazos nos próximos 30 dias, concluídos no ano), filtros (todos, meus, atrasados, concluídos, tipo de estudo e orientador), busca pelo título, uma mini linha do tempo e o próximo prazo em linguagem simples ("vence em 12 dias") em cada cartão. O modo **Quadro** mostra os trabalhos em colunas por fase (Projeto, Execução, Publicação, Encerrados). O detalhe tem duas colunas (linha do tempo vertical, arquivos e produções; equipe, datas e CEP, histórico). Qualquer usuário cria um trabalho: o **residente** é o autor e responsável (o trabalho nasce sem orientador e sem outros participantes); o **preceptor** é o orientador e escolhe o residente responsável; a **coordenação** escolhe o responsável, o orientador e os colaboradores.
- **Página do trabalho:** dados, equipe, **linha do tempo gráfica com as 11 etapas** (concluir, marcar em andamento, "não se aplica", data prevista de cada etapa), arquivos do trabalho, **produções** (congressos e publicações; o arquivo pode ir junto no registro e outros são anexados pelo botão **Anexar arquivo**), bloco do **CEP** (protocolo, datas e resultado) e **histórico** (eventos automáticos e comentários). Edita quem participa (responsável, orientador, colaboradores) e a coordenação; os demais só veem e baixam. **Só a coordenação e o orientador conduzem as etapas** (concluir, avançar, reabrir, "não se aplica"); os demais participantes acompanham. **Só a coordenação** muda o responsável, inclui o orientador e os demais participantes. **Só a coordenação exclui** um trabalho (com confirmação, definitivo, apaga os arquivos).
- **Prazos:** também só a coordenação e o orientador do trabalho definem prazos (prazo do trabalho e data prevista de cada etapa, salva com o botão **Salvar data**). Prazos vencidos aparecem no painel de Avisos do **Início** e no sino de todos os participantes do trabalho (responsável, orientador e colaboradores) e de toda a coordenação, e somem quando resolvidos no trabalho (concluir a etapa, mudar a data ou a situação). **Residentes** também veem nos Avisos do Início os **prazos próximos**: prazo do trabalho e datas previstas de etapas em aberto que vencem nos próximos 30 dias, nos trabalhos de que participam.
- **Biblioteca:** pastas e subpastas (até 4 níveis). A pasta **Modelos** fica na raiz e já traz as 10 categorias (projetos científicos, TCLE, CEP/CONEP, relatos de caso, artigos, apresentações, protocolos, regulamentos, documentos administrativos e outros). Preceptores e coordenação enviam arquivos ou links; todos baixam; só a coordenação edita, substitui, gerencia pastas e apaga qualquer documento. O preceptor apaga apenas o que ele mesmo enviou. A tela funciona como um explorador de arquivos: árvore de pastas com a quantidade de arquivos (somando as subpastas), subpastas em cartões e documentos em tabela com ícone por tipo; editar e apagar ficam no menu ⋯ de cada linha e o gerenciamento de pastas no menu "⋯ Pasta". Busca pelo título ou nome do arquivo em toda a Biblioteca; enviar pelo botão do topo ou arrastando o arquivo para a pasta. Pasta só com subpastas (como Modelos) mostra os arquivos mais recentes delas.
- **Arquivos:** `.pdf`, `.docx`, `.xlsx`, `.pptx`, `.doc`, `.xls`, `.ppt`, `.png` e `.jpg` até 20 MB (formatos com macro são recusados). Acima disso, use um **link externo** (https). Substituir um arquivo mantém só a versão mais nova. A tela de envio lembra de anonimizar dados de pacientes.
- **Relatórios** (coordenação): números do topo (ativos, com pendência, residentes sem trabalho, encerrados, produções do ano), trabalhos por fase e por tipo de estudo, carga por orientador (com a parte atrasada em vermelho), tabela de todos os residentes por ano com a situação (em dia, prazo perto, atrasado, concluído, sem trabalho) e a produção do ano mês a mês, com exportação em PDF.
- **TCIsim:** link do menu para o simulador de anestesia alvo-controlada (site externo, abre em outra aba), visível para todos os perfis, inclusive egressos.

## Desempenho (o que cada tela faz)

- **Histórico:** a coordenação abre na **visão da turma** do ano da residência atual: todos os residentes por ano, com a média do ano em Teórica, Prática e Ético-profissional, uma minilinha dos quadrimestres e a coluna **Atenção** (abaixo do mínimo, nota faltando num quadrimestre que já terminou, ou em dia), com busca e o filtro "Precisa de atenção". O histórico de um residente mostra três cartões (média do ano e variação em relação ao quadrimestre anterior), o gráfico da residência inteira (R1 a R3, com a linha do mínimo) e a tabela por quadrimestre. O residente vê a mesma tela com as próprias notas. Em **Lançar notas**, a coordenação marca **Recuperação** por dimensão em cada quadrimestre; a nota da recuperação substitui a inicial e as duas ficam visíveis para o residente e a coordenação.
- **Avaliação e Feedback:** "Para você responder" mostra o progresso ("3 de 12"), o prazo em dias e o botão Continuar. A coordenação vê a faixa do ano da residência (os três quadrimestres da Avaliação ou os dois semestres do Feedback, e hoje) e um cartão por período; o período atual fica destacado e, só na Avaliação, a rodada aberta lista quem ainda não terminou e quanto falta (no Feedback, anônimo, nunca há nomes). Na tela de responder, o progresso fica no topo com o atalho "Próximo pendente", e os pendentes aparecem primeiro. No Feedback (semestral, anônimo, com N/A e perguntas abertas opcionais), a coordenação aprova ou invalida cada resposta e só finaliza depois de julgar todas; o preceptor vê apenas o que foi aprovado. Na tela Acompanhar da Avaliação aberta, em **Avaliadores**, a coordenação pode copiar a média anterior dos preceptores com pendência (de todos, de um preceptor ou de um residente).
- **Prática provisória:** até o checklist da Avaliação Prática ficar pronto, as perguntas da seção psicomotora da Avaliação geram a nota Prática e as demais, a Ético-profissional. A coordenação liga e desliga em **Quadrimestres**; vale nas próximas publicações. Uma Prática já digitada só é substituída se a coordenação marcar na tela de publicação.
- **Ocorrências:** a coordenação vê no topo quantas aguardam resposta, o tempo médio de resposta e quantas foram respondidas no ano. A lista é uma tabela (protocolo, pessoa envolvida, quem enviou, data do ocorrido, há quanto tempo aguarda e situação); o tempo aguardando fica amarelo a partir de 7 dias e vermelho a partir de 15 (valores de exemplo em `DIAS_AGUARDANDO`, `src/lib/ocorrencias/regras.ts`). O detalhe tem o relato e a linha do tempo à esquerda e a resposta da coordenação à direita. Quem envia continua vendo só as próprias ocorrências. A pessoa envolvida é opcional. Quem envia pode marcar "Enviar de forma anônima": a coordenação vê "Anônima" no lugar do nome e só identifica o autor com justificativa, que vai para a auditoria; quem enviou continua acompanhando e recebe a resposta.

- **Faltas e Atrasos** (coordenação e preceptores): o preceptor registra a falta ou o atraso (horário previsto e de chegada; o atraso é calculado) e acompanha em **Meus registros**; a coordenação aprecia em **Apreciação** (aceita como justificado ou injustificado, ou recusa com motivo). O **Histórico** é um quadro com os residentes ativos e o total de faltas, atrasos e horas de atraso, só dos injustificados, com filtro pelo ano da residência. O residente não vê este módulo.

## Meu perfil
Clicando no próprio nome (no pé do menu), cada pessoa abre **Meu perfil** e edita nome completo, telefone (WhatsApp), contato de emergência (nome e telefone), endereço, data de nascimento, CRM (número e estado), CPF (com conferência dos dígitos verificadores) e RG. Os telefones são guardados só com os dígitos (com DDD) e viram botões de ligar e de WhatsApp. A **foto** vem da conta Google e é atualizada a cada entrada pelo Google (lida do id_token antes de ele ser descartado; a política de conteúdo libera `*.googleusercontent.com`); sem Google, aparecem as iniciais. A própria pessoa edita, e a coordenação também pode corrigir o perfil de qualquer um em Usuários (clicando no nome ou em ⋯ › Ver perfil); a auditoria distingue quem alterou. A auditoria registra só quais campos mudaram, nunca os valores. Regras em `src/lib/perfil.ts`.

## Administração (o que cada tela faz)

- **Usuários:** resumo de contas por perfil (residentes por ano), quantas aguardam o primeiro acesso e quantas estão inativas; busca por nome ou e-mail, filtros por perfil e situação, lista agrupada por perfil. Redefinir senha, desativar/reativar e excluir ficam no menu ⋯ de cada linha, com confirmação. Em residentes e egressos, o mesmo menu tem **Alterar ano** (R1, R2, R3 ou Egresso), para as exceções à virada automática.
- **Virada do ano (automática):** o ano da residência vai de 01/03 a 28 ou 29/02. No primeiro acesso ao Atlas a partir de 01/03, o R1 vira R2, o R2 vira R3 e o R3 vira **egresso** (conclusão no último dia de fevereiro). Residentes com início em 01/03 do novo ano, ou cadastrados depois dessa data, não mudam. A virada acontece uma vez por ciclo (tabela `annual_rollover`), vai para a auditoria e a coordenação recebe uma notificação com o resumo. Regras em `src/lib/virada-ano.ts`.
- **Egresso:** sai das escalas, das folgas, dos avisos e das listas de residentes, mas continua entrando para consultar o próprio Histórico de desempenho e os Trabalhos de que participou (só leitura, sem a Biblioteca) e para abrir o link do TCIsim. As páginas permitidas estão em `ROTAS_EGRESSO` (`src/lib/rbac/permissoes.ts`).
- **Auditoria:** as ações aparecem em português, com a área (Escalas, Científico, Desempenho, Contas, Avisos) e uma linha de detalhe quando o registro guarda informação útil (sem identificadores); o código técnico fica em letra pequena. Filtros por área, pessoa e período (7 dias, 30 dias, tudo), registros agrupados por dia e "Carregar mais". Tradução em `src/lib/auditoria.ts`.

## Comandos
| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento (só localhost) |
| `npm run dev -- --host` | Servidor de desenvolvimento acessível na rede local |
| `npm run check` | Lint, tipos e testes |
| `npm test` | Testes de unidade (Vitest) |
| `npm run e2e` | Testes de ponta a ponta (Playwright): login, escala, trocas, avisos, PDF e Científico. Usam o Microsoft Edge instalado, um banco `atlas_e2e` recriado a cada execução e uma cópia de produção na porta 3100; não mexem no banco nem no servidor de desenvolvimento. Exigem o Docker ligado. |
| `npx prisma migrate dev` | Aplica migrações no banco local |
| `npm run db:seed` | Popula contas fictícias |
| `npm run criar-coordenador` | Cria a primeira conta da coordenação ou recupera o acesso de um coordenador (pode rodar em produção). Veja `docs/IMPLANTACAO.md`. |

## Segurança
Veja `docs/SEGURANCA.md` (revisão do MVP e o que falta antes de produção).

Sem cadastro público: a coordenação cria as contas e o primeiro acesso exige troca de senha e aceite do termo (contas "Só Google" não têm senha no Atlas e só aceitam o termo). As permissões são verificadas no servidor (`src/lib/rbac`). O texto do termo em `src/lib/termo.ts` é um **rascunho** e precisa de revisão da COREME e da TI antes do uso com pessoas reais.

## Login com Google
Opcional. O Google só **autentica**: a pessoa precisa ter sido cadastrada pela coordenação com o **mesmo e-mail** da conta Google (Gmail pessoal ou Google Workspace). Conta Google com e-mail não cadastrado recebe uma mensagem de erro; nada é criado. A senha do Google é digitada no próprio Google, e o Atlas não guarda tokens do Google. Contas desativadas não entram, por nenhum dos dois caminhos. A tela Usuários mostra a etiqueta **Google** em quem já vinculou, e a auditoria registra o vínculo.

**Forma de acesso (Nova conta):** com o Google configurado, a coordenação escolhe **Só Google** (padrão) ou **E-mail e senha**. Na conta "Só Google" não existe senha do Atlas nem senha temporária: a pessoa clica em "Entrar com Google" e, no primeiro acesso, só aceita o termo; na lista ela aparece com a etiqueta **Só Google**. Se um dia precisar de senha (por exemplo, sem acesso ao Google), a coordenação usa **Redefinir senha**, que cria uma senha temporária. Quem tem senha e também entra pelo Google pode, no primeiro acesso, deixar a senha em branco: a temporária deixa de valer.

Para ligar:
1. No [Google Cloud Console](https://console.cloud.google.com), crie um projeto e configure a **tela de consentimento OAuth** (público externo; só os escopos básicos `openid`, `email` e `profile`). Enquanto o app estiver em modo **Teste**, só entram os e-mails listados como usuários de teste; para liberar a todos, complete o **Branding** (página inicial: o endereço do Atlas; política de privacidade e termos: `<endereço>/privacidade`, página pública com o termo; domínio autorizado: o do Atlas) e publique o app.
2. Em **Credenciais**, crie um **ID do cliente OAuth** do tipo *Aplicativo da Web* e cadastre como URI de redirecionamento `http://localhost:3000/api/auth/callback/google` (desenvolvimento) e, quando houver, `https://<seu-domínio>/api/auth/callback/google` (produção). O mesmo ID aceita os dois.
3. Copie o ID e a chave secreta para `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no `.env` e reinicie o servidor.

O Google só aceita retorno para `localhost` ou `https`: no acesso pela rede local (`npm run dev -- --host`, por IP) use e-mail e senha.

## Produção
Hospedagem: **Google Cloud Run** (app, publicado a cada push na `main` pelo `Dockerfile`), **Neon** (PostgreSQL) e **Cloudflare R2** (arquivos e backups). Veja `docs/IMPLANTACAO.md`: variáveis, passo a passo de cada provedor, migrações (aplicadas sozinhas ao iniciar), criação do primeiro coordenador (`npm run criar-coordenador`), backup semanal (`.github/workflows/backup.yml`) e a lista de verificação antes de liberar o acesso.

## Licença

© 2026 Residência Médica - Santa Casa de São José dos Campos. Todos os direitos reservados. Veja o arquivo [LICENSE](LICENSE).
