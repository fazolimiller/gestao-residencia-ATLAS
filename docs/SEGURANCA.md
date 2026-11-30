# Atlas — Revisão de segurança do MVP

Revisão feita ao fim da etapa 7, seguindo a lista das regras de ouro do `CLAUDE.md`. Estado: **pronto para piloto com dados fictícios**; os itens marcados como **antes de produção** precisam ser resolvidos antes de usar com pessoas reais.

## O que está implementado

| Item | Situação |
|---|---|
| Controle de acesso por perfil em toda rota e consulta | Toda página e ação do servidor chama `exigirUsuario` ou `exigirPermissao` (`src/lib/auth/sessao.ts`). A matriz está em `src/lib/rbac/permissoes.ts` e é testada. A interface só esconde itens; o servidor decide. Testes e2e confirmam que residente é barrado em `/admin/usuarios` e `/escalas/regras-folga`. |
| Senha forte | Hash scrypt do Better Auth (memória-dura, resistente a GPU), mínimo de 10 caracteres, senha temporária aleatória (14 caracteres) exibida uma única vez. O `CLAUDE.md` cita argon2 ou bcrypt: scrypt oferece proteção equivalente. |
| Cookies | `httpOnly`, `sameSite=lax`, `secure` em produção. Sessão de 7 dias; sessões são encerradas ao desativar a conta ou redefinir a senha. |
| CSRF | O Better Auth confere a origem das chamadas; as ações do servidor do Next.js só aceitam requisições da mesma origem; cookies `sameSite=lax`. |
| Limite de tentativas de login | 5 por minuto por IP + e-mail e 20 por minuto por IP, com contadores no banco (`src/lib/limite-tentativas.ts`). **Correção feita nesta revisão:** o limitador embutido do Better Auth não valia para as chamadas feitas pela ação de login; agora a própria ação aplica o limite. Mensagem de erro única, sem revelar se o e-mail existe. |
| Cabeçalhos HTTP | `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`; em produção também HSTS e Content-Security-Policy (`next.config.ts`). Os testes e2e rodam contra a versão de produção, ou seja, já com a CSP. |
| Auditoria | Ações administrativas (contas, serviços, feriados, escala, folgas, avisos, regras) em `AuditLog`, com ator e identificadores. Sem nomes, e-mails ou senhas. |
| Sem dados pessoais em logs | Auditoria só guarda identificadores e valores técnicos; o console só registra o código do erro. |
| Sem cadastro público | Contas só pela coordenação; primeiro acesso exige troca de senha e aceite do termo (LGPD). |
| Segredos | `.env` fora do Git; `.env.example` só com valores de exemplo. `BETTER_AUTH_SECRET` precisa ser único em produção. |
| Dados fictícios | Seeds usam só pessoas `@atlas.test`. O seed recusa rodar com `NODE_ENV=production`. |
| Validação de entrada | Todas as ações do servidor validam com zod (tamanhos máximos, enums, datas). |

## Antes de produção (pendente)

1. **Revisão do termo de uso e privacidade** pela COREME e pela TI/encarregado de dados (`src/lib/termo.ts` é um rascunho).
2. **Contas de teste:** o banco de produção nunca recebe o seed (ele recusa rodar em produção), então `admin@atlas.test` e as contas fictícias não existem lá. O primeiro coordenador é criado com `npm run criar-coordenador` (veja `docs/IMPLANTACAO.md`).
3. **HTTPS e proxy reverso.** O IP do cliente vem de `x-forwarded-for`, contado a partir do fim (`src/lib/ip-cliente.ts`; `PROXIES_CONFIAVEIS`, padrão 1 para o Cloud Run), porque o começo da lista pode ser inventado. Com outro proxy na frente, ajuste o número; sem proxy confiável, o limite por IP pode ser contornado.
4. **Hospedagem no Brasil (Cloud Run e Neon em São Paulo; arquivos no R2, fora do Brasil, a constar no termo), backup semanal criptografado e restauração testada**, acesso restrito ao servidor e ao banco, senha de banco própria (a do `docker-compose.yml` é só de desenvolvimento).
5. **Retenção (definida):** cada registro (escalas, folgas, avisos, notificações, notas, avaliações, ocorrências com anexos, faltas, auditoria) fica 10 anos a partir da data em que foi feito. A exclusão roda uma vez por dia, no primeiro acesso (`src/lib/retencao-servidor.ts`, prazo em `src/lib/retencao.ts`), e vai para a auditoria. Cadastros das pessoas, trabalhos científicos com arquivos e Biblioteca não têm prazo: só saem quando alguém os exclui. Backup só do banco, semanal, cada cópia por 180 dias (regra de ciclo de vida no R2); os arquivos não têm backup. Responsável pelos dados: o coordenador da residência.
6. **`LOGIN_RATE_MAX`** não deve ser definida em produção (existe só para os testes automatizados).
7. **Dependências:** `npm audit` sem vulnerabilidades em 27/11/2026. O `effect` usado pela CLI do Prisma é forçado para a versão corrigida 3.22.5 (`overrides` no `package.json`); quando o Prisma passar a depender de uma versão corrigida, essa linha pode sair. Repetir `npm audit` antes de cada implantação.
8. **2FA:** decidido não implementar por enquanto. Coordenadores que usam "Só Google" podem ativar a verificação em duas etapas na própria conta Google.

## Limites conhecidos

- O limite de login é por IP e por IP + e-mail; um atacante distribuído em muitos IPs não é barrado por ele. 2FA e senhas fortes reduzem esse risco.
- Notificações guardam o texto da mensagem (que pode conter nome do residente) no banco; só o próprio usuário as lê.
- O texto das avaliações e pesquisas (Passo 3, Avaliações) exigirá anonimato por desenho; não faz parte do MVP.
