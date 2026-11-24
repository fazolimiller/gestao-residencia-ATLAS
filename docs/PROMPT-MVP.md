# Prompt para o Claude Code — MVP do Atlas

> **Nota (MVP concluído):** este é o prompt original. As decisões tomadas durante a construção (perfil admin fundido na coordenação, tipos de plantão, Escala do mês, folgas e avisos) estão em `docs/PLANO.md`, seção 0, e prevalecem sobre o texto abaixo.

Como usar: abra o Claude Code na raiz desta pasta (onde está o `CLAUDE.md`), ative o modo de planejamento e cole o texto da seção "Prompt". Ele lê os documentos do projeto, propõe um plano e só avança depois da sua aprovação em cada ponto de checagem.

---

## Prompt

Você vai construir o MVP do **Atlas — Plataforma Integrada de Formação Médica**, um sistema web interno para uma residência de anestesiologia. Antes de escrever qualquer código, leia `CLAUDE.md`, `docs/PLANO.md` e `brand/README.md`, e siga o que está lá (stack, regras de ouro, identidade visual, definição de pronto).

**Comece em modo de planejamento:** me devolva um plano de implementação curto (estrutura de pastas, esquema do banco, rotas, ordem dos passos) e as perguntas que ainda bloqueiam o trabalho. Não crie código até eu aprovar.

### Objetivo do MVP
Substituir planilhas e grupos de mensagem por um sistema de calendário com login individual que cubra três módulos:
1. **Escalas:** estágios (rodízio, internos e externos), plantões, feriados e alertas de conflito.
2. **Pedidos de folga** com aprovação.
3. **Avisos internos** com confirmação de leitura e notificações dentro do sistema - aqui aviso de provas, obrigações da residencia 

Fora do escopo do MVP (não implementar): trabalhos científicos, avaliações e pesquisas, escala automática com otimização, trocas de plantão, e-mail/WhatsApp, 2FA.

### Perfis
`COORDENADOR`, `PRECEPTOR`, `RESIDENTE`. Sem cadastro público: o administrador cria as contas e o primeiro acesso exige troca de senha. Toda permissão é verificada no servidor. OBS - NESTA LINHA TINHA ADMIN COMO PERFIL, JUNTAR AS FUNÇÕES DO ADMIN COM COORDENADOR, NO SISTEMA TODO COORDENADOR VAI TER ESSA FUNÇÃO

| Ação | Admin | Coordenador | Staff | Residente |
|---|---|---|---|---|
| Gerenciar usuários e configurações | sim | não | não | não |
| Criar/editar serviços, feriados, estágios, plantões | sim | sim | não | não |
| Atribuir residentes a plantões e publicar escala | sim | sim | não | não |
| Ver escala publicada | sim | sim | sim | sim |
| Ver escala em rascunho | sim | sim | não | não |
| Pedir folga | não | não | não | sim (própria) |
| Aprovar ou recusar folga | sim | sim | não | não |
| Publicar aviso | sim | sim | opcional por configuração | não |
| Ler avisos e confirmar leitura | sim | sim | sim | sim |
| Ver log de auditoria | sim | não | não | não |

### Modelo de dados
Use o rascunho da seção 5 de `docs/PLANO.md` (User, ResidentProfile, StaffProfile, Site, Rotation, Holiday, Shift, ShiftAssignment, LeaveRequest, Announcement, AnnouncementRead, Notification, AuditLog). Ajuste o que precisar e explique no plano.

### Telas e histórias de usuário
**Geral**
- Login, troca de senha obrigatória no primeiro acesso, sair.
- Menu lateral com a marca (usar `brand/assets/menu-lateral`: versão clara; recolhível). Itens: Início, Escalas, Folgas, Avisos, e para admin: Usuários, Serviços e feriados, Auditoria.
- Início: próximos plantões e estágio atual do usuário, folgas pendentes (para quem aprova), avisos não lidos.

**Escalas**
- Quadro de rodízio do ano: linhas = residentes, colunas = meses ou semanas, com o serviço de cada período e distinção visual interno/externo.
- Calendário mensal de plantões com filtros (local, residente, tipo). Visão "minha escala" para o residente.
- Coordenador cria plantões, atribui residentes (busca por nome, respeitando vagas) e publica a escala. Escalas em rascunho só aparecem para quem gerencia.
- **Alertas de conflito** (visíveis, não bloqueantes): plantões sobrepostos do mesmo residente; plantão em período de folga aprovada; estágios sobrepostos; residente em estágio externo escalado em plantão interno. Implementar como funções puras e testadas, em um módulo separado (`lib/escala/regras`), com limites lidos de configuração (valores de exemplo marcados como exemplo).

**Folgas**
- Residente cria pedido (período, tipo, justificativa), vê o status e pode cancelar enquanto pendente.
- Coordenador vê a fila de pendentes, decide com observação. O residente recebe notificação. A folga aprovada aparece no calendário e dispara alerta se houver plantão no período.

**Avisos**
- Criar aviso (título, texto, público: todos / ano R1-R3 / perfil, fixar, data de expiração).
- Lista de avisos com não lidos em destaque; abrir marca como lido; o autor vê quantos leram e quem ainda não leu.
- Sino de notificações com contagem e lista (novo aviso, decisão de folga, escala publicada).

**Administração**
- CRUD de usuários (criar, desativar, redefinir senha), de serviços/locais e de feriados.
- Log de auditoria com filtro por ator e ação.

### Identidade visual
Aplique `brand/tokens.css` e `brand/tokens.json` na configuração do Tailwind. Fonte Inter. Fundo claro (#F5F7FA e branco), azul-marinho como cor principal, petróleo para links e estados ativos, turquesa e dourado apenas como destaque gráfico (nunca para texto sobre fundo claro). Logotipo no cabeçalho de login e no menu; favicon, apple-touch-icon e manifest conforme `brand/assets` e o `brand/README.md`. Cartões brancos com borda fina, cantos arredondados, bastante espaço em branco, aparência institucional e limpa.

### Qualidade
- TypeScript estrito, validação de entrada (zod ou equivalente) em toda ação do servidor, controle de acesso centralizado.
- Testes unitários das regras de escala e das permissões; Playwright para: login, criar escala e publicar, pedir e aprovar folga, publicar e ler aviso.
- Acessibilidade conforme `CLAUDE.md`. Interface responsiva (celular é uso real dos residentes).
- Seeds com dados fictícios: 1 admin, 1 coordenador, 3 staff, 9 residentes (3 por ano), 5 serviços (3 internos, 2 externos), feriados do ano, alguns plantões, estágios e pedidos.
- `README.md` com instalação, variáveis de ambiente (`.env.example`), comandos, usuários de teste dos seeds e como rodar os testes.

### Ordem de trabalho (pare e me mostre o resultado ao fim de cada etapa)
1. **Fundação:** repositório, Docker Compose com PostgreSQL, Next.js + TypeScript, Tailwind com tokens, layout com menu lateral e marca, CI local (lint, tipos, testes). Checagem: app abre com a identidade correta.
2. **Autenticação e perfis:** login, troca de senha, RBAC, administração de usuários, auditoria. Checagem: cada perfil vê só o que deve (testes).
3. **Cadastros:** serviços/locais e feriados.
4. **Escalas:** estágios, plantões, calendário, atribuição, publicação, alertas. Checagem: monto uma escala de um mês de ponta a ponta.
5. **Folgas** com notificações.
6. **Avisos** com leitura e notificações.
7. **Acabamento:** responsividade, estados vazios e de erro, acessibilidade, seeds, README, revisão de segurança (lista do `CLAUDE.md`).

### Regras para você
- Em dúvida sobre regra de negócio (carga horária, descanso, quem aprova), pergunte e não invente números. Use configuração com valores de exemplo.
- Nada de dados reais, segredos no repositório ou dados pessoais em logs.
- Commits pequenos em português, um por mudança coerente.
- Ao terminar cada etapa, liste o que foi feito, o que ficou pendente e como testar.

---

## Versão curta (para colar com o projeto já aberto)

> Leia `CLAUDE.md`, `docs/PLANO.md`, `brand/README.md` e `docs/PROMPT-MVP.md`. Entre em modo de planejamento e me apresente o plano de implementação do MVP (Fase 0 e 1) e as perguntas em aberto. Só comece a codar depois da minha aprovação, e pare ao fim de cada etapa listada no prompt.
