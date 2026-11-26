# Atlas — Plano do projeto

Documento de referência. Ele resume o que foi decidido na conversa de concepção e define o escopo, a arquitetura e as fases. Itens marcados com **[decidir]** dependem do dono do projeto.

## 0. Decisões tomadas durante o MVP (substituem o que estiver em conflito abaixo)

- **Perfis:** o admin foi fundido na coordenação. Perfis: Coordenador (inclui administração), Preceptor e Residente. Anos: ME1, ME2, ME3.
- **Rotina e plantões:** todos trabalham 7h às 19h em dia útil; isso é rotina e não entra como plantão. Plantões: **noturno (19h às 22h)** e **diurno (7h às 19h) só em sábado, domingo e feriado**. Não há sobreaviso na escala (o transplante é um estágio). Os plantões não têm local nem vagas: quantos residentes forem necessários.
- **Estágios:** 30 dias cada, mais 1 mês de férias por residente. Internos: Intensiva, UTI Neonatal, Transplante. Externos: Optativo, Trauma, Obstetrícia.
- **Escala do mês:** uma tela única (uma linha por dia) com Endoscopia e Ambulatório (escalas diárias, só em dia útil, mínimo de 1 residente configurável), Diurno, Noturno e Folga. Substitui as telas separadas de plantões e escalas diárias.
- **Folga planejada:** gerada ao escalar o plantão, por regras editáveis pela coordenação (ano de residência × tipo de plantão/dia → dias depois). A coordenação também adiciona e remove folgas na escala.
- **Pedidos de folga:** o residente pede folga ou a troca de uma folga planejada; a coordenação decide (recusar exige motivo); há notificação dentro do sistema (sino).
- **Avisos:** só a coordenação publica; público: todos, residentes de um ano ou um perfil; categorias Geral, Prova, Obrigação e Evento; confirmação de leitura com contador.
- **Exportação:** a Escala do mês pode ser exportada em PDF por qualquer usuário (folgas, Endoscopia, Ambulatório, Diurno e Noturno), com a mesma visibilidade da tela.
- **Menu:** grupos com subitens são recolhíveis e começam recolhidos (abrem sozinhos se a página atual estiver dentro deles); a escolha fica lembrada no navegador.
- **Início:** provisório (saudação e atalhos); virará dashboard no Passo 4.
- **Próximos passos:** 2 Científico, 3 Avaliações (com Pesquisa), 4 Dashboard. A escala inteligente foi abandonada por enquanto.
- **Segurança:** limite de tentativas de login no banco (por IP e por IP + e-mail), cabeçalhos HTTP e CSP em produção, auditoria das ações administrativas. Veja `docs/SEGURANCA.md`.

## 1. Visão

Uma plataforma única para a residência de anestesiologia, que substitui planilhas e grupos de mensagem:
- **Escalas:** estágios internos e externos, plantões, escala de feriados e pedidos de folga.
- **Trabalhos científicos:** reunir documentos, manter modelos padronizados e acompanhar prazos.
- **Comunicação:** avisos internos para residentes e staff.
- **Avaliação:** desempenho dos residentes e pesquisa de satisfação/disposição dos chefes, com anonimato quando fizer sentido.

Cada usuário entra com o seu login e vê só o que o perfil permite.

## 2. Perfis e permissões

| Perfil | O que faz |
|---|---|
| **Coordenador** | Tudo: usuários, configurações, auditoria, monta e publica escalas, aprova folgas, publica avisos, vê relatórios e resultados agregados. Tem função de admin |
| **Preceptor** | Vê escalas, lê avisos, responde pesquisas; no Científico orienta e edita os trabalhos em que participa e envia arquivos à Biblioteca (incluindo a pasta Modelos); na fase futura avalia residentes. |
| **Residente** | Vê a própria escala e a geral, pede folga, lê avisos; no Científico cria trabalhos, edita aqueles em que participa e vê e baixa todos os outros; na fase futura responde avaliações. |

Regra transversal: toda permissão é verificada no servidor (rota e consulta).

## 3. Módulos

### 3.1 Escalas (MVP)
- Dashboard com aviso de plantões, folgas e prazos, 
- Cadastro de **serviços/locais** (internos e externos) e de **feriados**.
- **Estágios (rodízio):** residente, serviço, data inicial e final, tipo interno/externo. Visão por residente e visão geral (quadro de rodízio do ano).
- **Plantões:** data, turno, local, vagas; atribuição de residentes. Visão em calendário e em lista.
- **Escala de feriados:** plantões vinculados a feriados cadastrados.
- **Alertas de conflito** (não bloqueiam, avisam): dois plantões sobrepostos, plantão em dia de folga aprovada, estágios sobrepostos, residente no estágio externo escalado em plantão interno.
- Publicação da escala (rascunho → publicada) com histórico.

### 3.2 Pedidos de folga (MVP)
- Residente cria pedido (período, tipo, justificativa). Status: pendente, aprovado, recusado, cancelado.
- Coordenador aprova ou recusa com observação. Residente é avisado.
- Folga aprovada aparece na escala e gera alerta se houver plantão no período.
- Troca de plantão entre residentes: fora do plano por enquanto.

### 3.3 Avisos internos (MVP)
- Coordenador e staff autorizado publicam avisos com título e texto, direcionados a todos, a um ano (R1/R2/R3) ou a um perfil.
- Fixar aviso, expirar aviso, confirmação de leitura, contador de lidos.
- Notificações dentro do sistema (sino). E-mail e WhatsApp estão fora do plano por enquanto.

### 3.4 Científico (Passo 2)
Aba "Científico" no menu lateral (hoje aparece como "Em breve"; substitui o antigo "Pesquisa"), com três subitens: **Trabalhos**, **Biblioteca** (que inclui a pasta **Modelos**) e **Relatórios** (só coordenação). **Implementado** (Passo 2). Esquema do banco em `prisma/schema.prisma` (modelos `Project`, `ProjectMember`, `ProjectStep`, `EthicsReview`, `ProjectProduction`, `ProjectUpdate`, `Folder` e `Document`) e regras de integridade na migração `cientifico`.

**Trabalhos (gerenciador de projetos científicos).** Cada projeto tem:
- Título, descrição e **tipo de estudo**: Relato de caso, Série de casos, Observacional retrospectivo, Observacional prospectivo, Ensaio clínico, Metanálise ou Outro (com descrição). Não há campo de "finalidade" (TCC, publicação etc.).
- **Programa de residência:** Anestesiologia, fixo por enquanto (guardado no banco para permitir outros programas no futuro).
- **Participantes:** um **responsável** (residente), um **orientador** (preceptor ou coordenador da instituição) e **colaboradores** (residentes ou preceptores).
- Data de início e **prazo previsto**, próprios de cada projeto.
- **Linha do tempo gráfica** com a lista completa das 11 etapas, na ordem: Planejamento, Elaboração do projeto, Submissão ao CEP, Aguardando aprovação, Coleta de dados, Análise estatística, Redação, Submetido, Em revisão, Publicado e Encerrado. Cada etapa fica *pendente*, *em andamento*, *concluída* ou *não se aplica* (só a coordenação e o orientador concluem, avançam ou pulam as etapas que não valem para aquele tipo de trabalho), com data prevista e data de conclusão opcionais. O **status** do projeto é a etapa atual; *atrasada* é calculada (data prevista vencida e etapa não concluída). Além disso, o projeto pode ficar **Suspenso** ou **Cancelado**.
- **Comitê de ética (CEP):** bloco de campos preenchido pelo próprio residente: número do protocolo (CAAE), data de submissão, data do parecer e resultado (submetido, com pendência, aprovado, reprovado).
- **Produções:** vários registros por projeto (apresentação em congresso ou publicação), com evento ou periódico, modalidade, data, situação, link/DOI e arquivos anexos (por exemplo, o .pdf do artigo publicado ou o .ppt apresentado): o primeiro pode ir junto no registro da produção, e outros são anexados depois.
- **Arquivos do projeto** (upload ou link) e **histórico de atualizações**: eventos automáticos (mudança de etapa, arquivo enviado, produção registrada) e comentários.
- **Quem vê e quem edita:** todos os usuários veem todos os projetos e baixam todos os arquivos. Editam o projeto (dados, CEP, produções, arquivos) o responsável, os colaboradores, o orientador e a coordenação. **Etapas e prazos só a coordenação e o orientador.** Só a coordenação exclui um projeto, com aviso de confirmação; a exclusão é definitiva (sem retenção) e apaga também os arquivos.
- **Avisos de atraso:** prazo vencido (do projeto ou de uma etapa) marca o item como atrasado. O aviso é **calculado ao abrir o sistema** e aparece no painel de Avisos do Início e na seção "Pendências" do sino de todos os participantes (responsável, orientador e colaboradores) e da coordenação; só a coordenação e o orientador definem prazos; **só some quando a pendência é resolvida** (etapa concluída ou dispensada, data ajustada, trabalho suspenso, cancelado ou encerrado). Não há agendador: nada é gravado como notificação.
- **Prazos próximos (só residentes):** no painel de Avisos do Início (não no sino), o residente que participa do trabalho (responsável ou colaborador) vê o prazo do trabalho e as datas previstas das etapas em aberto que vencem nos próximos 30 dias (`DIAS_AVISO_PRAZO_PROXIMO` em `src/lib/cientifico/regras.ts`), com quantos dias faltam.
- **Quem cria:** qualquer usuário. O residente é o autor e responsável, e o trabalho nasce sem orientador e sem colaboradores; o preceptor é o orientador e escolhe o residente responsável; a coordenação escolhe o responsável, o orientador e os colaboradores. **Depois de criado, só a coordenação muda o responsável, inclui o orientador e os demais participantes.**

**Biblioteca.** Pastas e subpastas (até 4 níveis) com materiais de apoio. Preceptores e coordenação enviam arquivos ou links; todos baixam. Só a coordenação cria e organiza pastas e edita ou substitui documentos; o preceptor que enviou um arquivo pode **apagar apenas os que ele mesmo enviou**.

**Modelos (pasta da Biblioteca).** Pasta na raiz da Biblioteca, com as mesmas regras, que já vem com as subpastas: Modelos de projetos científicos, TCLE, Documentos CEP/CONEP, Relatos de caso, Artigos científicos, Apresentações, Protocolos, Regulamentos, Documentos administrativos e Outros. A coordenação pode criar subpastas dentro delas.

**Documentos (em projetos e na Biblioteca).** Cada documento mostra título, **responsável** (quem enviou), **data da última atualização** e tem download aberto a todos. **Não há histórico de versões:** ao substituir o arquivo, só a versão mais nova é mantida. Quem edita o projeto (ou, na Biblioteca e nos Modelos, a coordenação) pode substituir; apagar segue a mesma regra, e o preceptor apaga na Biblioteca e nos Modelos só o que ele mesmo enviou. Pode ser um **arquivo** (.pdf, .docx, .xlsx, .pptx e imagens, até cerca de 20 MB, guardado em armazenamento de objetos compatível com S3, inicialmente Cloudflare R2) ou um **link externo** (por exemplo, Google Drive) para arquivos maiores ou edição colaborativa. A tela de envio avisa para **anonimizar dados de pacientes**. Arquivos com macros (.docm, .xlsm) são recusados.

**Relatórios da COREME** (coordenação): trabalhos ativos por ano e por orientador, pendências por residente e por orientador, produção do período (congressos e publicações), com exportação em PDF.

**Fora do primeiro corte:** checklists por etapa, busca de texto dentro dos arquivos e edição simultânea dentro do sistema.

### 3.5 Avaliações (Passo 3)
Aba "Avaliações" no menu lateral (hoje aparece como "Em breve"), com subseções:
- **Pesquisa:** pesquisas anônimas dos residentes sobre preceptores e chefes (satisfação, ensino, supervisão), criadas pela coordenação. **Anonimato por desenho:** a identidade de quem respondeu fica separada das respostas (só se registra *quem* já respondeu, nunca *o quê*); resultados só aparecem com um número mínimo de respostas; a coordenação vê só resultados agregados.
- **Desempenho:** avaliação de desempenho dos residentes por competências, ligada a cada estágio do rodízio, com **histórico de notas** por residente. Preceptores avaliam; o residente vê as próprias avaliações; a coordenação acompanha o consolidado por residente e por ano.

### 3.6 Dashboard (Passo 4)
A tela Início será um painel com os principais indicadores da residência, consolidando as demais seções (escala, folgas, avisos, trabalhos ativos, avaliações pendentes). Até lá ela é provisória: saudação e atalhos.

### 3.7 Fora do plano por enquanto
Escala automática com otimização (OR-Tools), pontos de equidade, trocas de plantão entre residentes, exportação de calendário (iCal), e-mail e WhatsApp, logbook de procedimentos, PWA com notificações push e autenticação em dois fatores. Ficam registrados aqui para uma avaliação futura; a revisão de segurança (`docs/SEGURANCA.md`) recomenda 2FA antes do uso em produção.

## 4. Arquitetura e stack

| Camada | Escolha | Por quê |
|---|---|---|
| App | Next.js (App Router) + TypeScript | Uma base para telas e API, ótima com o Claude Code, boa para PWA no celular. |
| Banco | PostgreSQL + Prisma | Dados muito relacionais e regras de integridade; migrações versionadas. |
| Autenticação | Auth.js ou Better Auth | Sessões seguras, sem cadastro público. |
| Interface | Tailwind + Radix/shadcn | Acessível e fácil de aplicar os tokens da marca. |
| Testes | Vitest + Playwright | Regras de escala em unidade; fluxos principais ponta a ponta. |
| Otimização (fora do plano por enquanto) | Serviço Python com Google OR-Tools (CP-SAT) | Melhor ecossistema para problemas de escala; Timefold em Python é mais lento que em Java. |
| Infra | Docker Compose; hospedagem no Brasil, backup diário, HTTPS | LGPD e simplicidade. **[decidir]** onde hospedar (nuvem própria ou TI da instituição). |

Alternativa considerada: Django + PostgreSQL (painel administrativo pronto e OR-Tools no mesmo processo). Fica como plano B se a prioridade passar a ser velocidade de entrega sobre a interface.

## 5. Modelo de dados (rascunho para o MVP)

- `User` (id, nome, e-mail único, senhaHash, perfil, ativo, trocarSenha, criadoEm)
- `ResidentProfile` (userId, ano R1/R2/R3, dataInício, dataPrevistaFim, ativo)
- `StaffProfile` (userId, especialidade/observações)
- `Site` (id, nome, tipo INTERNO/EXTERNO, ativo)
- `Rotation` (id, residentId, siteId, início, fim, observações)
- `Holiday` (id, data, nome)
- `Shift` (id, data, início, fim, siteId, tipo DIURNO/NOTURNO/24H/SOBREAVISO, vagas, holidayId?, status RASCUNHO/PUBLICADO)
- `ShiftAssignment` (id, shiftId, residentId, criadoPor)
- `LeaveRequest` (id, residentId, início, fim, tipo, justificativa, status, decididoPor, decididoEm, observaçãoDecisão)
- `Announcement` (id, título, texto, autorId, público {TODOS, ANO, PERFIL}, anoAlvo?, perfilAlvo?, fixado, publicadoEm, expiraEm)
- `AnnouncementRead` (announcementId, userId, lidoEm)
- `Notification` (id, userId, tipo, mensagem, link, lidaEm)
- `AuditLog` (id, atorId, ação, entidade, entidadeId, antes/depois resumidos, criadoEm)

Índices e restrições: e-mail único; sem atribuição duplicada do mesmo residente no mesmo plantão; datas com início menor ou igual ao fim.

## 6. Regras de escala (parametrizáveis)

Guardar em tabela de configuração, editável pelo administrador, com valores de exemplo claramente rotulados como exemplo:
- Máximo de horas semanais e de plantões por mês.
- Descanso mínimo após plantão.
- Limite de plantões em fim de semana por residente.

**[decidir]** quais regras valem para a sua instituição (conferir a resolução vigente da CNRM e o regimento interno da COREME). No MVP elas geram **alertas**, não bloqueios.

## 7. Segurança, LGPD e auditoria

- Contas criadas pela coordenação; primeiro acesso exige troca de senha.
- Senhas com argon2/bcrypt, limite de tentativas, cookies httpOnly, CSRF, cabeçalhos de segurança.
- Perfis aplicados no servidor; testes de permissão por perfil.
- Auditoria de ações administrativas (criar/editar usuário, publicar escala, decidir folga).
- Minimização de dados; sem dados pessoais em logs; política de retenção definida antes de produção.
- Avaliações (Passo 3): anonimato por desenho nas pesquisas e acesso mínimo às avaliações.
- Antes de usar com pessoas reais: avisar a COREME e a TI da instituição e definir responsável pelos dados.

## 8. Identidade visual

Ver `brand/README.md`. Resumo: bússola em rosa dos ventos, azul-marinho #17324D, azul-petróleo #287C89, turquesa #48A6A6, dourado #C9A24A, fundos #FFFFFF e #F5F7FA, fonte Inter. Aplicar nos tokens do Tailwind, no favicon, no ícone do app e no menu lateral.

## 9. Roadmap

| Fase | Entrega | Pronto quando |
|---|---|---|
| **0. Fundação** | Repositório, Docker, Next.js, tokens da marca, login, perfis, seeds, CI (lint, tipos, testes). | Login por perfil funciona e as rotas respeitam permissões. |
| **1. MVP** | Escalas (estágios e plantões, calendário, feriados, alertas), pedidos de folga, avisos, notificações internas, menu lateral e telas com a marca. | Coordenação monta e publica uma escala de um mês; residente pede folga e é avisado da decisão; avisos chegam por perfil. |
| **2. Científico** | Aba Científico: Trabalhos (participantes, linha do tempo de 11 etapas, CEP, produções, arquivos e histórico), Biblioteca com a pasta Modelos (pastas, upload/link) e relatórios da COREME. Armazenamento de arquivos em S3 compatível, com link externo para arquivos grandes. | Cada residente acompanha seu trabalho; qualquer usuário encontra e baixa documentos; coordenação vê os trabalhos ativos, as pendências e exporta o relatório. |
| **3. Avaliações** | Aba Avaliações: subseção Pesquisa (pesquisas anônimas sobre preceptores e chefes) e Desempenho (avaliação por competências e histórico de notas). | Pesquisas anônimas com resultados agregados e mínimo de respostas; preceptores avaliam ao fim do estágio e o residente vê o histórico. |
| **4. Dashboard** | Tela Início como painel de indicadores. | Coordenação e residentes enxergam o essencial da residência em uma tela. |

Escala inteligente e demais itens: veja 3.7 (fora do plano por enquanto).

## 10. Riscos e decisões em aberto

- **[decidir]** Serviços, locais e estágios reais da residência; número de residentes por ano; quem aprova folgas.
- **[decidir]** Hospedagem e responsável pelos dados (LGPD).
- **[decidir]** Canal de notificação preferido (e-mail, WhatsApp, ambos).
- Risco de adoção: começar pela escala, que é a dor mais sentida, e testar com poucos usuários.
- Risco de regras complexas: manter regras parametrizáveis e testadas.
- Risco de dependência de uma pessoa: documentar e manter o repositório organizado.

## 11. Referências levantadas

Não achamos um sistema aberto que cubra tudo. Fontes úteis para ideias e regras:
- stefiosif/rota (escala mensal de residentes, MIT): https://codeberg.org/stefiosif/rota
- NethumL/roster-scheduler (Node.js, escala de plantão): https://github.com/NethumL/roster-scheduler
- ericcf/saturn (rodízio acadêmico, MIT): https://github.com/ericcf/saturn
- Timefold Solver: https://github.com/TimefoldAI/timefold-solver
- Google OR-Tools, Workforce Scheduling: https://developers.google.com/optimization/service/scheduling/workforce_scheduling
- Escala de residentes de anestesiologia com programação inteira e sistema de pontos: https://pmc.ncbi.nlm.nih.gov/articles/PMC8489289
- Sistema de progresso do residente (JMIR Formative, 2024): https://formative.jmir.org/2024/1/e53314
- Osler (gestão de residência open source): https://osler.sourceforge.net
- MedRez.net (referência de recursos de escala): https://medrez.net/medical_residency_scheduling/screenshots.php
