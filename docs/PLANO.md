# Atlas — Plano do projeto

Documento de referência. Ele resume o que foi decidido na conversa de concepção e define o escopo, a arquitetura e as fases. Itens marcados com **[decidir]** dependem do dono do projeto.

## 0. Decisões tomadas durante o MVP (substituem o que estiver em conflito abaixo)

- **Perfis:** o admin foi fundido na coordenação. Perfis: Coordenador (inclui administração), Preceptor e Residente. Anos: R1, R2, R3.
- **Rotina e plantões:** em dia útil, quem não está escalado em outro lugar está na rotina (7h às 19h), que não é gravada. Em **sábado e feriado** a rotina é **escalada**, de 7h às 13h ou de 7h às 19h (dezembro de 2026: substituiu o antigo plantão diurno). Plantão é só o **noturno (19h às 22h)**. **Domingo não tem escala.** Não há sobreaviso na escala (o transplante é um estágio). Rotina e noturno não têm local nem vagas: quantos residentes forem necessários.
- **Estágios:** 30 dias cada, mais 1 mês de férias por residente. Internos: Intensiva, UTI Neonatal, Transplante. Externos: Optativo, Trauma, Obstetrícia.
- **Escala do mês:** uma tela única (uma linha por dia) com Endoscopia e Ambulatório (escalas diárias, só em dia útil, mínimo de 1 residente configurável), Noturno, Folga (7h–13h e 13h–19h) e Rotina de sábado e feriado (7h–13h e 7h–19h). Substitui as telas separadas de plantões e escalas diárias.
- **Folga planejada:** gerada ao escalar o plantão, por regras editáveis pela coordenação (ano de residência × tipo de plantão/dia → dias depois). A coordenação também adiciona e remove folgas na escala.
- **Trocas (03/12/2026, substituiu os pedidos de folga):** Escalas › Trocas (`/escalas/trocas`; o endereço antigo `/escalas/folgas` redireciona). Só registro: o residente (inclusive o Externo) pede a troca de qualquer coisa em texto livre, com até 3 anexos (PDF, PNG ou JPG, mesmas regras das Ocorrências); a coordenação responde uma única vez, com texto e "Atendido" ou "Negado", e faz os ajustes à mão na Escala do mês. Nada do pedido altera a escala. Respondido ou cancelado, o pedido fica arquivado no histórico. Enquanto aguarda resposta, o residente pode cancelar e a coordenação pode excluir (some de vez, com os anexos). Preceptores veem todos os pedidos, sem responder; o residente vê só os seus. Avisos no sino: pedido novo (coordenação), resposta e exclusão (residente). Tabelas `swap_request` e `swap_request_attachment`; regras em `src/lib/trocas/regras.ts`; ações em `src/server/trocas-acoes.ts`. A folga na Escala do mês continua lançada à mão (`leave_request`); a função de pedido de folga nunca foi usada e saiu do código.
- **Avisos:** só a coordenação publica; público: todos, residentes de um ano ou um perfil; categorias Geral, Prova, Obrigação e Evento; confirmação de leitura com contador.
- **Avisos automáticos da Avaliação e do Feedback (05/12/2026):** dois avisos fixados no topo do quadro de avisos do Início. O da **Avaliação** aparece para preceptores e coordenadores que ainda têm residentes para avaliar; o do **Feedback**, para residentes que ainda têm preceptores para avaliar. Mostram o prazo (vermelho depois de vencido), quantos faltam e um botão direto para o formulário da rodada; somem para cada pessoa quando ela termina e para todos quando a rodada é finalizada. A coordenação vê sempre os dois (com o andamento e quem ainda não terminou) e edita pelo próprio quadro só o título, o texto e o rótulo do botão; o público, o prazo e o link são automáticos, e os avisos não podem ser excluídos nem contam como "para ler". Substituem as linhas de Avaliação/Feedback em "Prazos próximos" e "Prazos vencidos" do painel (o sino continua mostrando o prazo vencido). Tabela `automatic_announcement` (sem registro, valem os textos padrão); regras em `src/lib/avisos-automaticos.ts`, consulta em `src/lib/avisos-automaticos-servidor.ts`, edição em `salvarAvisoAutomatico` (`src/server/avisos-acoes.ts`, auditoria `aviso.automatico_editado`). É configuração, sem dado pessoal além de quem editou: fica fora da retenção.
- **Exportação:** a Escala do mês pode ser exportada em PDF por qualquer usuário (Endoscopia, Ambulatório, Noturno, Folga e Rotina), com a mesma visibilidade da tela.
- **Menu:** grupos com subitens são recolhíveis e começam recolhidos (abrem sozinhos se a página atual estiver dentro deles); a escolha fica lembrada no navegador.
- **Início:** painel (Passo 4) com os estágios do mês, o que precisa de atenção, hoje no serviço, a escala do residente, avisos e prazos, e acesso rápido.
- **Andamento:** Passos 0 a 4 concluídos (Fundação, MVP, Científico, Desempenho e Dashboard). Falta só a Avaliação Prática, que aguarda o formulário da coordenação. A escala inteligente foi abandonada por enquanto.
- **Segurança:** limite de tentativas de login no banco (por IP e por IP + e-mail), cabeçalhos HTTP e CSP em produção, auditoria das ações administrativas. Veja `docs/SEGURANCA.md`.

## 1. Visão

Uma plataforma única para a residência de anestesiologia, que substitui planilhas e grupos de mensagem:
- **Escalas:** estágios internos e externos, plantões, escala de feriados e pedidos de folga.
- **Trabalhos científicos:** reunir documentos, manter modelos padronizados e acompanhar prazos.
- **Comunicação:** avisos internos para residentes e staff.
- **Desempenho:** histórico de notas dos residentes (Teórica, Prática e Ético-profissional), avaliação dos residentes pelo staff, feedback anônimo dos residentes sobre o staff e ocorrências enviadas à coordenação.

Cada usuário entra com o seu login e vê só o que o perfil permite.

## 2. Perfis e permissões

| Perfil | O que faz |
|---|---|
| **Coordenador** | Tudo: usuários, configurações, auditoria, monta e publica escalas, responde as trocas, publica avisos, vê relatórios e resultados agregados. Tem função de admin |
| **Preceptor** | Vê escalas e os pedidos de troca, lê avisos, no Científico orienta e edita os trabalhos em que participa e envia arquivos à Biblioteca (incluindo a pasta Modelos); no Desempenho avalia os residentes, vê o próprio feedback (sem ver nota de ninguém) e envia ocorrências. |
| **Residente** | Vê a própria escala e a geral, pede trocas, lê avisos; no Científico cria trabalhos, edita aqueles em que participa e vê e baixa todos os outros; no Desempenho vê o próprio histórico de notas, dá feedback anônimo ao staff e envia ocorrências. |

Regra transversal: toda permissão é verificada no servidor (rota e consulta).

## 3. Módulos

### 3.1 Escalas (MVP)
- Dashboard com aviso de plantões, folgas e prazos, 
- Cadastro de **serviços/locais** (internos e externos) e de **feriados**.
- **Estágios (rodízio):** residente, serviço, data inicial e final, tipo interno/externo. Visão por residente e visão geral (quadro de rodízio do ano).
- **Plantões:** data, turno, local, vagas; atribuição de residentes. Visão em calendário e em lista.
- **Escala de feriados:** plantões vinculados a feriados cadastrados.
- **Alertas de conflito** (não bloqueiam, avisam): dois plantões sobrepostos, plantão em dia de folga aprovada, estágios sobrepostos, residente no estágio externo escalado em plantão interno.
- Sem rascunho nem publicação: o que a coordenação (ou o residente liberado) escala vale na hora para todos, e o residente afetado recebe um aviso. (O fluxo de rascunho e "Publicar escala do mês" foi removido em 12/2026.)

### 3.2 Trocas (antigos pedidos de folga)
- Substituído em 03/12/2026 por um registro simples de pedidos de troca: ver a decisão "Trocas" na seção 0.

### 3.3 Avisos internos (MVP)
- Coordenador e staff autorizado publicam avisos com título e texto, direcionados a todos, a um ano (R1/R2/R3) ou a um perfil.
- Fixar aviso, expirar aviso, confirmação de leitura, contador de lidos.
- Notificações dentro do sistema (sino). E-mail e WhatsApp estão fora do plano por enquanto.

### 3.4 Científico (Passo 2)
Aba "Científico" no menu lateral (hoje aparece como "Em breve"; substitui o antigo "Pesquisa"), com três subitens: **Trabalhos**, **Biblioteca** (que inclui a pasta **Modelos**) e **Relatórios** (só coordenação), além do link externo **TCIsim** (simulador de anestesia alvo-controlada). **Implementado** (Passo 2). Esquema do banco em `prisma/schema.prisma` (modelos `Project`, `ProjectMember`, `ProjectStep`, `EthicsReview`, `ProjectProduction`, `ProjectUpdate`, `Folder` e `Document`) e regras de integridade na migração `cientifico`.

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
- **Avisos de atraso:** prazo vencido (do projeto ou de uma etapa) marca o item como atrasado. O aviso é **calculado ao abrir o sistema** e aparece no painel de Avisos do Início e na seção "Pendências" do sino de todos os participantes (responsável, orientador e colaboradores) e da coordenação; só a coordenação e o orientador definem prazos; **só some quando a pendência é resolvida** (etapa concluída ou dispensada, data ajustada, trabalho suspenso, cancelado ou encerrado). O aviso do **prazo do trabalho** também some quando alguma etapa é concluída depois do vencimento (o trabalho andou); ele só volta se o prazo for alterado para uma nova data que também vença. Não há agendador: nada é gravado como notificação.
- **Prazos próximos (só residentes):** no painel de Avisos do Início (não no sino), o residente que participa do trabalho (responsável ou colaborador) vê o prazo do trabalho e as datas previstas das etapas em aberto que vencem nos próximos 30 dias (`DIAS_AVISO_PRAZO_PROXIMO` em `src/lib/cientifico/regras.ts`), com quantos dias faltam.
- **Quem cria:** qualquer usuário. O residente é o autor e responsável, e o trabalho nasce sem orientador e sem colaboradores; o preceptor é o orientador e escolhe o residente responsável; a coordenação escolhe o responsável, o orientador e os colaboradores. **Depois de criado, só a coordenação muda o responsável, inclui o orientador e os demais participantes.**

**Biblioteca.** Pastas e subpastas (até 4 níveis) com materiais de apoio. Preceptores e coordenação enviam arquivos ou links; todos baixam. Só a coordenação cria e organiza pastas e edita ou substitui documentos; o preceptor que enviou um arquivo pode **apagar apenas os que ele mesmo enviou**.

**Modelos (pasta da Biblioteca).** Pasta na raiz da Biblioteca, com as mesmas regras, que já vem com as subpastas: Modelos de projetos científicos, TCLE, Documentos CEP/CONEP, Relatos de caso, Artigos científicos, Apresentações, Protocolos, Regulamentos, Documentos administrativos e Outros. A coordenação pode criar subpastas dentro delas.

**Documentos (em projetos e na Biblioteca).** Cada documento mostra título, **responsável** (quem enviou), **data da última atualização** e tem download aberto a todos. **Não há histórico de versões:** ao substituir o arquivo, só a versão mais nova é mantida. Quem edita o projeto (ou, na Biblioteca e nos Modelos, a coordenação) pode substituir; apagar segue a mesma regra, e o preceptor apaga na Biblioteca e nos Modelos só o que ele mesmo enviou. Pode ser um **arquivo** (.pdf, .docx, .xlsx, .pptx e imagens, até cerca de 20 MB, guardado em armazenamento de objetos compatível com S3, inicialmente Cloudflare R2) ou um **link externo** (por exemplo, Google Drive) para arquivos maiores ou edição colaborativa. A tela de envio avisa para **anonimizar dados de pacientes**. Arquivos com macros (.docm, .xlsm) são recusados.

**Relatórios da COREME** (coordenação): trabalhos ativos por ano e por orientador, pendências por residente e por orientador, produção do período (congressos e publicações), com exportação em PDF.

**Fora do primeiro corte:** checklists por etapa, busca de texto dentro dos arquivos e edição simultânea dentro do sistema.

### 3.5 Desempenho (Passo 3)
Aba **"Desempenho"** no menu lateral (substitui o antigo "Avaliações", que aparece como "Em breve"), com cinco subitens:

| Subitem | Quem vê | Quem preenche |
|---|---|---|
| **Histórico** | O residente (só as próprias notas) e a coordenação (todos) | Coordenação |
| **Avaliação** | Preceptores e coordenação | Preceptores e coordenadores avaliam os residentes |
| **Avaliação Prática** | Só a coordenação | Desativada ("Em breve") até a coordenação definir o formulário |
| **Feedback** | O residente responde; o preceptor vê só o próprio resultado; a coordenação vê tudo | Residentes, de forma anônima |
| **Ocorrências** | Quem enviou (só as próprias) e a coordenação (todas) | Residentes e preceptores enviam; a coordenação responde |
| **Faltas e Atrasos** | Coordenação e preceptores (o residente não vê nada) | Preceptores registram (a coordenação aprecia); a coordenação registra direto |

Preceptores **não veem nota de ninguém**.

Há ainda dois subitens só da coordenação: **Formulários** (`/desempenho/formularios`), onde ela edita e publica as versões da Avaliação e do Feedback, e **Quadrimestres** (`/desempenho/configuracoes`), com o cadastro dos quadrimestres e dos parâmetros (nota mínima e pesos). Enquanto um subitem não fica pronto, ele aparece como "Em breve".

**Andamento:** 3.1 Base **implementado** (menu por perfil, quadrimestres do ano atual e dos cinco seguintes, parâmetros, permissões; modelos `AcademicTerm` e `PerformanceSettings`; regras puras em `src/lib/desempenho/regras.ts`). 3.2 Histórico **implementado** (modelo `TermGrade`; regras em `src/lib/desempenho/notas.ts`; telas em `/desempenho/historico` e `/desempenho/historico/lancar`). 3.3 Formulários versionados **implementado** (modelos `FormVersion` e `FormQuestion`, versão 1 de cada formulário criada na migração; regras em `src/lib/desempenho/formularios.ts`; componente `FormularioLikert` reaproveitado na Avaliação e no Feedback). 3.4 Avaliação **implementado** (modelos `FormRound`, `FormResponse` e `FormAnswer`, genéricos para o Feedback; regras em `src/lib/desempenho/rodadas.ts`; telas em `/desempenho/avaliacao`). 3.5 Feedback **implementado** (telas em `/desempenho/feedback`; consultas anônimas em `src/lib/desempenho/rodadas-consultas.ts`, que nunca devolvem quem respondeu). 3.6 Pendências **implementado** (`src/lib/desempenho/pendencias.ts`: Avaliação/Feedback a responder viram os **avisos automáticos** do quadro de avisos do Início (ver §1); com prazo vencido, também no sino; para a coordenação, Avaliação finalizada aguardando publicação das notas). **Organização das telas de Avaliação e Feedback:** no topo, **Para você responder** (rodadas abertas de que a pessoa participa, com quanto falta, levando à lista de residentes ou do staff daquela rodada). Para a coordenação, abaixo do seletor de ano, **um cartão por período** (três quadrimestres na Avaliação, dois semestres no Feedback) com a situação (Não aberto, Aberto, Prazo vencido, Finalizado) e uma única ação principal (Abrir, Acompanhar, Acompanhar e julgar no Feedback, Ver resultado ou Conferir e publicar notas); Arquivar e **Excluir** ficam no menu "Mais ações" do cartão. Rodadas abertas de outros anos aparecem só como aviso com link, sem se misturar aos cartões. **Excluir** apaga a rodada, todas as respostas e, na Avaliação, a nota Ético-profissional que ela publicou no Histórico daquele quadrimestre; pede confirmação e vai para a auditoria (`rodada.excluida`).

**Resultados por ano e arquivamento:** nas telas de Avaliação e Feedback, a coordenação (e, no Feedback, cada preceptor) escolhe o ano da residência: **o atual e os cinco seguintes**, como na tela de Quadrimestres (sem anos anteriores). O ano escolhido filtra os resultados e define em que ano se abre uma nova rodada (dá para abrir rodadas de quadrimestres futuros). Rodadas ainda abertas aparecem sempre. A coordenação pode **arquivar** os resultados de uma rodada finalizada (e desarquivar): ela sai das listas ativas, inclusive do resultado de cada preceptor, e fica no filtro **Arquivados**; nada é apagado e a ação vai para a auditoria. Avaliação arquivada não gera lembrete de publicação. 3.7 Ocorrências **implementado** (modelos `Occurrence`, `OccurrenceAttachment` e `OccurrenceCounter`; regras em `src/lib/ocorrencias/regras.ts`; telas em `/desempenho/ocorrencias`; anexos no armazenamento privado com download em `/desempenho/ocorrencias/anexo/[id]`, conferindo o conteúdo do arquivo). Na tela Início, a coordenação tem o atalho "Ocorrências" com quantas aguardam resposta. O Passo 3 está completo, exceto a Avaliação Prática, que aguarda o formulário da coordenação.

**Ciclo quadrimestral (peça central).** O ano da residência vai de **março a fevereiro** e tem três quadrimestres: **1° Quadrimestre** (março a junho), **2° Quadrimestre** (julho a outubro) e **3° Quadrimestre** (novembro a fevereiro). As notas são computadas em junho, outubro e fevereiro. A coordenação cadastra os quadrimestres do ano da residência atual e dos cinco seguintes (anos anteriores não aparecem na tela de Quadrimestres; as notas antigas dos atuais R2 e R3 serão tratadas no lançamento do Histórico, passo 3.2), abre a Avaliação de cada um com um prazo e finaliza (o Feedback é semestral; ver abaixo). Notas e avaliações ficam ligadas ao quadrimestre, e cada nota guarda o ano do residente naquele momento (R1, R2 ou R3).

**Histórico.** Notas de **0 a 10** em três dimensões, conforme o MEC: **Teórica**, **Prática** e **Ético-profissional**. Mostrado em **três abas, uma por ano (R1, R2 e R3)**, cada uma com os três quadrimestres e a **média anual de cada dimensão** (não há nota final que junte as dimensões).
- **Teórica:** média da **Prova do Coordenador** e da **Prova da SBA**, ambas aplicadas em todo quadrimestre. O residente vê as duas provas e a média.
- **Prática:** digitada pela coordenação. No futuro virá da Avaliação Prática.
- **Lançamento:** a coordenação abre "Lançar notas", escolhe o quadrimestre e preenche uma tabela com todos os residentes (Prova do Coordenador, Prova da SBA, Prática e Ético-profissional; a Teórica aparece calculada). Campo vazio = não lançado. Quadrimestres futuros não aceitam notas.
- **Notas antigas:** o lançamento aceita os quadrimestres dos **dois anos da residência anteriores** (para os atuais R2 e R3). Aparecem os residentes de hoje com o ano que tinham naquele ano (quem hoje é R3 aparece como R2 no ano anterior), e o quadrimestre é criado na hora, só para guardar as notas. Quadrimestre com notas não pode ser excluído.
- **Média anual parcial:** enquanto o ano não tem os três quadrimestres lançados, a média usa os que existem e aparece marcada como "parcial: 2 de 3".
- **Ético-profissional:** calculada a partir da Avaliação. A coordenação confere e pode ajustar (com justificativa registrada na auditoria).
- **Nota mínima de aprovação: 7**, valendo para todas as dimensões, tanto no quadrimestre quanto na média anual. Notas abaixo de 7 aparecem destacadas em vermelho. A nota mínima fica em configuração.
- O residente vê as notas **assim que a coordenação as lança**.
- **Recuperação (30/12/2026):** em cada quadrimestre, só a coordenação marca, por residente e por dimensão (Teórica, Prática e Ético-profissional), se há recuperação, em "Lançar notas". Exige nota inicial (na Teórica, uma só recuperação vale para a média das duas provas). Sem nota, aparece "recuperação pendente" e vale a inicial; com nota, ela **substitui a inicial, mesmo que seja menor**, na média anual, nos gráficos e na coluna Atenção. O residente e a coordenação veem **as duas notas**. Desmarcar descarta a nota da recuperação. Colunas `*Recovery` e `*RecoveryGrade` em `term_grade`; regras em `src/lib/desempenho/notas.ts` (`lerRecuperacoes`, `notaComRecuperacao`).

**Avaliação (gera a nota Ético-profissional).** A cada quadrimestre, preceptores e coordenadores avaliam **todos os residentes**. Cada um pode optar por não avaliar um residente específico. É obrigatória dentro do prazo, e cada avaliador vê só as avaliações que ele mesmo fez.
- **Perguntas (versão 1, dezembro/2026)**, em duas seções, cada uma com o "o que observar" como texto de apoio logo abaixo do título:
  - **Avaliação psicomotora:** Avaliação, raciocínio e conduta; Preparo e habilidade técnica; Segurança e manejo de intercorrências; Organização e registro.
  - **Avaliação comportamental:** Assiduidade, pontualidade e compromisso; Ética e profissionalismo; Comunicação e relacionamento; Postura de aprendizado.
- Cada pergunta recebe nota de **1 a 10** (1 = Muito insatisfatório; 10 = Excelente; só as pontas têm rótulo). O formulário é **versionado e editável pela coordenação**. As duas seções formam juntas a nota Ético-profissional (a Avaliação Prática continua à parte).
- **Cálculo:** a nota de cada avaliador é a média das perguntas (de 1 a 10). A nota do residente é a média ponderada entre os avaliadores, com **peso 10 para coordenadores** e **peso 1 para preceptores** (pesos em configuração), **sem conversão**: nota = média (arredondada para duas casas). *Decisão revista em dezembro/2026: antes a escala ia de 1 a 5 e era normalizada para 0 a 10. O questionário antigo de seis pontos foi removido junto com as rodadas, que não tinham respostas.*

**Formulários versionados.** Editar cria um **rascunho** (com pré-visualização ao lado, como quem responde vê); **publicar** o rascunho gera a próxima versão, que passa a valer nos quadrimestres abertos dali em diante. Versão publicada nunca muda e pode ser consultada só para leitura; o rascunho pode ser descartado. Cada pergunta recebe nota de 1 a 10 na Avaliação e de 1 a 5 no Feedback; na descrição, a primeira linha aparece como texto e as seguintes, como itens. Cada pergunta pode ter uma **seção** (opcional): perguntas seguidas com a mesma seção aparecem juntas sob o título dela. O aviso de anonimato do Feedback (*"Este questionário é anônimo."*) é **fixo** (não editável).

**Agilidade na Avaliação (dezembro/2026).** Na lista de residentes, cada linha mostra a média da **avaliação anterior mais recente** que aquele avaliador deu ao residente (a última em que deu nota, mesmo de quadrimestre ou ano anterior). **Manter** grava, num clique, só essa média como resposta do quadrimestre (sem notas por pergunta, para não depender do formulário, que pode mudar; sem comentário); responder o formulário depois substitui a média mantida. A lista também tem **Não avaliar** (com confirmação). No fim do formulário, **Salvar e ir para o próximo** salva e abre o próximo residente pendente na ordem da lista (sem pendentes, volta à lista).

**Cópia pela coordenação (30/12/2026).** No resultado da Avaliação aberta, cartão Avaliadores, a coordenação copia a média anterior mais recente de cada **preceptor** (a mesma do Manter): de todos, de um preceptor ou de um preceptor para um residente. Só preenche o que está pendente, nunca sobrescreve; a cópia entra **aprovada**, fica marcada como copiada pela coordenação (`form_response.keptById`) e vai para a auditoria (`avaliacao.medias_copiadas`). Com a rodada aberta, o preceptor ainda pode responder o formulário, que substitui a cópia e volta a aguardar julgamento. O preceptor **não** é informado quando uma avaliação dele é invalidada (decisão mantida).

**Fluxo da Avaliação (implementado).** A coordenação abre a Avaliação de um quadrimestre (já iniciado) com prazo; a rodada guarda a versão do formulário em uso. Cada preceptor e coordenador vê a lista de residentes daquele quadrimestre com a situação (Pendente, Avaliado, Não avaliado), responde ou opta por não avaliar e pode alterar a resposta enquanto a rodada estiver aberta. Quando todos respondem, a rodada é finalizada sozinha; a coordenação também pode finalizá-la antes. Na tela de resultado, a coordenação acompanha quem falta, vê as avaliações recebidas por residente (com comentários), confere a nota calculada e a publica no Histórico; nota diferente da calculada exige justificativa, registrada na auditoria. A tela de Quadrimestres mostra a situação real (Aberto, Prazo vencido, Finalizado). O peso de cada avaliação usa o perfil de quem respondeu no momento da resposta.

**Julgamento da Avaliação (21/12/2026).** Como no Feedback, cada avaliação de **preceptor** enviada (ou alterada, inclusive pelo Manter) fica **Aguardando julgamento**; a da **coordenação** já entra aprovada. Só as **aprovadas** entram na nota Ético-profissional e no que o residente vê no Histórico (médias por pergunta e comentários); a invalidada fica guardada, marcada e visível só para a coordenação, e também não serve para o Manter. Na tela de resultado da rodada, a coordenação vê as etapas (Respostas, Julgamento, Finalizar, Publicar notas), filtra as avaliações por situação, residente, avaliador e texto (com ou sem comentário), abre cada uma e aprova ou invalida; **Aprovar N aguardando** aprova de uma vez as da lista filtrada (útil com "Só sem texto"). O julgamento segue aberto depois de finalizar (só para quando a rodada é arquivada), e as notas só são publicadas sem nada aguardando; mudança de julgamento depois da publicação só chega ao Histórico publicando de novo. A migração `20261221120000_avaliacao_julgamento` aplicou isso às avaliações já gravadas: na rodada em curso, as de preceptores passaram a aguardar e as da coordenação foram aprovadas; nas rodadas com notas já publicadas, tudo foi aprovado. Auditoria: `avaliacao.resposta_aprovada`, `avaliacao.resposta_invalidada` e `*.respostas_aprovadas_em_lote` (só contagens). Regras puras em `src/lib/desempenho/rodadas.ts` (`julgamentoAoSalvarAvaliacao`, `motivoParaNaoPublicarNotas`, `julgamentoAberto`) e `src/lib/desempenho/julgamento.ts` (filtros e etapas, comuns ao Feedback).

**Prática provisória (31/12/2026).** Até o checklist da Avaliação Prática, a Avaliação gera duas notas, com os mesmos pesos: a **Prática**, das perguntas de nota da seção cujo nome contém "psicomot", e a **Ético-profissional**, das demais. Liga e desliga em Quadrimestres (`performance_settings.practicalFromEvaluation`, ligada por padrão); desligada, volta a regra anterior (todas as perguntas na Ético-profissional e Prática digitada). Vale nas publicações seguintes; nada já publicado muda sozinho. Formulário sem as duas partes gera só a Ético-profissional. Média mantida ou copiada é separada pelas notas da avaliação original; sem ela, a média geral vale para as duas. Prática já digitada só é substituída com confirmação na publicação. O residente vê no Histórico que a Prática é provisória e, em "Suas avaliações", a nota de cada parte. `form_round.gradesSplit` e `term_grade.practicalFromEvaluation` guardam a origem; regras em `src/lib/desempenho/rodadas.ts` (`separarPorParte`, `formularioDivisivel`, `partesDaMantida`, `gravaPratica`). Quando o checklist existir: desligar e retirar.

**Avaliação Prática.** Subitem visível só à coordenação, desativado ("Em breve"). Quando o formulário de avaliação objetiva for definido, ele vai derivar a nota Prática do quadrimestre.

**Feedback (residentes avaliam o staff), semestral desde 06/12/2026.** Duas rodadas por ano da residência: **1º Semestre** (março a agosto) e **2º Semestre** (setembro a fevereiro). Só o Feedback é semestral: as notas e a Avaliação continuam por quadrimestre. A coordenação libera o formulário com um prazo. O residente avalia **cada preceptor e cada coordenador individualmente** e pode optar por **não avaliar** algum deles. O formulário é versionado e editável pela coordenação; cada rodada congela a versão usada.
- **Questionário em uso (versão publicada na migração `20261206120000_feedback_semestral`):** 5 perguntas de nota e 2 abertas. Escala de frequência: 1 Nunca, 2 Raramente, 3 Às vezes, 4 Frequentemente, 5 Sempre, e **N/A · Não observei** (fica fora da média).
  1. **Ensino e raciocínio clínico:** explica e fundamenta as condutas, e usa os casos para estimular o raciocínio em vez de só dar a resposta.
  2. **Supervisão e segurança:** está disponível quando preciso e presente nos momentos críticos (indução, via aérea, intercorrências).
  3. **Feedback:** comenta o desempenho de forma oportuna e respeitosa e mostra como melhorar.
  4. **Autonomia progressiva:** dá oportunidade de fazer procedimentos e tomar decisões de acordo com o nível, dentro de limites seguros.
  5. **Ambiente e profissionalismo:** trata com respeito, mantém postura ética e cria um ambiente em que o residente se sente à vontade para perguntar e admitir dúvidas.
  6. *O que este preceptor faz bem e deve continuar fazendo?* (aberta, opcional)
  7. *O que ele poderia começar a fazer ou fazer diferente para ensinar melhor?* (aberta, opcional)
- **Anonimato.** Aviso fixo no formulário: *"Este questionário é anônimo."* Quem respondeu fica gravado só para contar quem ainda falta; nenhuma tela nem consulta do resultado o mostra, e **não existe** ação de identificar o autor no Feedback (a permissão `desempenho.identificar_autor` foi retirada).
- **Julgamento pela coordenação.** Cada resposta enviada (ou alterada) fica **Aguardando julgamento**. Na tela de resultado da rodada, a coordenação vê cada resposta (sem o autor) e **aprova** ou **invalida**; invalidar descarta o formulário inteiro do resultado, mas ele continua guardado, marcado como invalidado e visível só para a coordenação. A decisão pode mudar enquanto a rodada está aberta. A lista filtra por situação, pessoa avaliada e texto (com ou sem), e **Aprovar N aguardando** aprova de uma vez as da lista filtrada. Auditoria: `feedback.resposta_aprovada` e `feedback.resposta_invalidada` (sem conteúdo nem autor).
- **Finalização.** Só a coordenação finaliza, e só quando nenhuma resposta aguarda julgamento (o Feedback não termina sozinho quando todos respondem).
- **Resultados.** Depois da finalização, o preceptor (e o coordenador, que também é avaliado) vê só o próprio resultado, com as **respostas aprovadas**: nota de cada uma das 5 perguntas e nota geral **de 0 a 10** (respostas de 1 a 5 normalizadas como na nota Ético-profissional, em vermelho abaixo da nota mínima; a geral é a média das perguntas com nota) e as respostas abertas com data, sem o autor. A coordenação vê o comparativo de todos e quem ainda não respondeu (nunca o que respondeu).
- **Editor.** No Feedback, cada pergunta é de nota ou aberta; o campo de comentário no fim não existe mais (o texto livre vem das perguntas abertas). A Avaliação segue só com perguntas de nota e o comentário opcional.

**Prazos e finalização (Avaliação e Feedback).** A Avaliação só termina quando **todos responderam** ou quando a **coordenação a finaliza** e publica os resultados; o Feedback, só quando a coordenação o finaliza, depois de julgar todas as respostas. Enquanto o formulário estiver aberto, o Início mostra a pendência a cada usuário que ainda precisa responder, com o prazo e o link. Depois do prazo, o usuário recebe aviso no sino com link para responder, e o formulário continua aberto até ser finalizado. As pendências são calculadas ao abrir o sistema, como no Científico.

**Faltas e Atrasos (implementado).** Registro de faltas e atrasos dos residentes, só para a coordenação e os preceptores; o residente não vê nada deste módulo. Modelo `AttendanceRecord`; regras puras em `src/lib/desempenho/faltas.ts`; telas em `/desempenho/faltas-atrasos`.
- **Registro:** residente ativo, data, Falta ou Atraso e comentário opcional. No atraso, quem registra informa o horário previsto e o de chegada; o sistema calcula os minutos (atalhos 07:00 e 19:00).
- **Apreciação:** o registro do preceptor fica pendente (ele pode editar ou cancelar até lá). A coordenação aceita como **injustificado** (conta no quadro) ou **justificado** (fica só como registro), ou recusa com motivo, que o preceptor vê. Só a coordenação decide a justificativa; o registro feito por ela já entra aceito. A coordenação é avisada no sino, no contador do menu e no Início.
- **Histórico (quadro):** todos os residentes ativos (egressos saem), com faltas, atrasos e o tempo total de atraso, só dos aceitos e injustificados. Filtro pelo ano da residência: cada registro guarda o ano que o residente tinha na data do ocorrido, então as faltas de quando era R1 continuam no filtro R1 depois da virada. O preceptor vê o quadro só para leitura.
- **Correções:** a coordenação edita ou exclui um registro aceito, com motivo obrigatório; tudo vai para a auditoria.

**Ocorrências.** Formulário enviado por residentes e preceptores à coordenação. A coordenação não cria ocorrências: só analisa e responde.
- **Campos:** envolvido, **opcional** (escolhido entre os usuários cadastrados: residentes, preceptores ou coordenadores; sem envolvido, a ocorrência é só o relato); outras pessoas relacionadas (texto livre, opcional); **data do ocorrido**; **local**; relato breve; **anexos** (PDF ou imagem, até 10 MB cada, no mesmo armazenamento privado do Científico).
- **Protocolo** em cada ocorrência (ex.: OC-2026-014).
- **Sigilo:** só quem enviou e a coordenação veem a ocorrência. O envolvido não é informado. Todos os coordenadores veem todas as ocorrências, inclusive as que citam um coordenador.
- **Anônima (04/12/2026):** quem envia pode marcar "Enviar de forma anônima". O sistema guarda quem enviou (`occurrence.anonymous`), mas o nome não aparece em nenhuma tela; a coordenação vê "Anônima" e só identifica o autor em situação excepcional, com justificativa registrada na auditoria (`ocorrencia.autor_identificado`). Quem enviou continua acompanhando, recebe a resposta e pode cancelar.
- **Fluxo:** Aberta → Respondida (fechada), ou Cancelada. Quem enviou pode cancelar enquanto não houver resposta. A coordenação responde **uma vez**; a resposta não pode ser editada e mostra o nome do coordenador que a escreveu. Não há réplica. A coordenação é avisada no sino quando chega uma ocorrência nova, e quem enviou é avisado quando ela é respondida.

**Auditoria:** lançamento e ajuste de notas, criação e finalização de quadrimestres e formulários, edição de formulários, julgamento das respostas do Feedback e da Avaliação, identificação de autor de ocorrência anônima, e resposta a ocorrência.

### 3.6 Dashboard (Passo 4)
**Implementado.** A tela Início é um painel que consolida as demais seções: "Hoje no serviço" (para todos os perfis; escala diária, noturno, folga e rotina: em dia útil, quem não está na escala diária, de folga ou em estágio, incluindo quem faz o noturno e quem está em estágio marcado "Rotina"; em sábado e feriado, quem foi escalado na rotina), "Estágios do mês" (quem está em cada estágio e as trocas dos próximos 15 dias), "Precisa da sua atenção" (pendências por perfil), "Sua escala" (para residentes: hoje, próxima escala, próxima folga e estágio atual), o painel de Avisos com prazos vencidos e próximos, e o acesso rápido.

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
- `LeaveRequest` (id, residentId, início, fim, tipo, justificativa, status, decididoPor, decididoEm, observaçãoDecisão): hoje guarda as folgas lançadas na Escala do mês
- `SwapRequest` (id, residentId, texto, status PENDENTE/ATENDIDO/NEGADO/CANCELADO, resposta, respondidoPor, respondidoEm, canceladoEm) e `SwapRequestAttachment`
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
- Auditoria de ações administrativas (criar/editar usuário, alterar escala, decidir folga).
- Minimização de dados; sem dados pessoais em logs; política de retenção definida antes de produção.
- Desempenho (Passo 3): notas visíveis só ao próprio residente e à coordenação; feedback anônimo (sem identificação do autor), com cada resposta aprovada ou invalidada pela coordenação antes de chegar ao preceptor; ocorrências sigilosas (só quem enviou e a coordenação).
- Antes de usar com pessoas reais: avisar a COREME e a TI da instituição e definir responsável pelos dados.

## 8. Identidade visual

Ver `brand/README.md`. Resumo: bússola em rosa dos ventos, azul-marinho #17324D, azul-petróleo #287C89, turquesa #48A6A6, dourado #C9A24A, fundos #FFFFFF e #F5F7FA, fonte Inter. Aplicar nos tokens do Tailwind, no favicon, no ícone do app e no menu lateral.

## 9. Roadmap

| Fase | Entrega | Pronto quando |
|---|---|---|
| **0. Fundação** | Repositório, Docker, Next.js, tokens da marca, login, perfis, seeds, CI (lint, tipos, testes). | Login por perfil funciona e as rotas respeitam permissões. |
| **1. MVP** | Escalas (estágios e plantões, calendário, feriados, alertas), pedidos de folga, avisos, notificações internas, menu lateral e telas com a marca. | Coordenação monta e publica uma escala de um mês; residente pede folga e é avisado da decisão; avisos chegam por perfil. |
| **2. Científico** | Aba Científico: Trabalhos (participantes, linha do tempo de 11 etapas, CEP, produções, arquivos e histórico), Biblioteca com a pasta Modelos (pastas, upload/link) e relatórios da COREME. Armazenamento de arquivos em S3 compatível, com link externo para arquivos grandes. | Cada residente acompanha seu trabalho; qualquer usuário encontra e baixa documentos; coordenação vê os trabalhos ativos, as pendências e exporta o relatório. |
| **3. Desempenho** | Aba Desempenho: ciclo quadrimestral, Histórico (R1 a R3), Avaliação (gera a nota Ético-profissional), Avaliação Prática ("Em breve"), Feedback anônimo e Ocorrências. | A coordenação lança as notas e o residente vê o próprio histórico; o staff avalia e a nota Ético-profissional é calculada; o residente dá feedback e o preceptor vê só o próprio resultado; as ocorrências são enviadas e respondidas. |
| **4. Dashboard** | Tela Início como painel de indicadores. | Coordenação e residentes enxergam o essencial da residência em uma tela. |

Escala inteligente e demais itens: veja 3.7 (fora do plano por enquanto).

## 10. Riscos e decisões em aberto

> **Nomes antigos no código (para quem for editar).** A rotina de sábado e feriado é gravada na tabela de plantões (`Shift`/`ShiftAssignment`), com `ShiftKind.DAY` = rotina 7h–19h e `ShiftKind.MORNING` = rotina 7h–13h; `NIGHT` é o único plantão de fato (noturno 19h–22h). Os códigos de alerta mantêm os nomes antigos: `DIURNO_EM_DIA_UTIL` = rotina escalada em dia útil e `PLANTAO_SOBREPOSTO` = mesmo residente duas vezes no mesmo horário. Nomes como `plantoes`, `diurnos` e `horasDiurno` no código também se referem à rotina. A página escondida `/escalas/regras-folga` ainda fala em "diurno de sábado/domingo". Ficou assim de propósito (renomear exigiria migração de dados); os textos da interface já dizem "Rotina" e "Noturno".

- **[decidir]** Serviços, locais e estágios reais da residência; número de residentes por ano; quem aprova folgas.
- **[decidir]** Hospedagem e responsável pelos dados (LGPD).
- **[decidir]** Canal de notificação preferido (e-mail, WhatsApp, ambos).
- **[decidir]** Regras de folga (Escalas › Regras de folga): desde 01/12/2026 o subitem está fora do menu, porque as folgas estão sendo lançadas à mão na Escala do mês. A página (`/escalas/regras-folga`) e a geração de folgas planejadas continuam no código. Decidir de vez: voltar com o subitem, ajustar as regras (ex.: folga de meio período) ou retirar a funcionalidade.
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
