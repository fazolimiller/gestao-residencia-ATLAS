/**
 * Termo de uso e privacidade, com o texto definido pelo responsável pelos dados e levado à COREME
 * (30/11/2026). Aparece no primeiro acesso e na página pública /privacidade.
 * Ao alterar o texto, mude TERMO_VERSAO para exigir novo aceite.
 * O prazo de guarda descrito aqui é aplicado por `src/lib/retencao-servidor.ts`.
 */
export const TERMO_VERSAO = "2026-12-04-1";

export const TERMO_TITULO = "Termo de uso e privacidade do Atlas";

export const TERMO_PARAGRAFOS: string[] = [
  "O Atlas é um sistema interno da residência médica para gerenciar escalas, folgas, avisos, trabalhos científicos e o desempenho dos residentes. O acesso é pessoal e intransferível: não compartilhe sua senha nem a sua sessão.",
  "Acesso: você entra com e-mail e senha ou com a sua conta Google, conforme definido pela coordenação. No acesso pelo Google, a senha é digitada no próprio Google; o Atlas recebe apenas a confirmação do seu e-mail e não guarda a sua senha do Google.",
  "Dados tratados: nome, e-mail, foto da conta Google (para quem entra pelo Google), telefone, contato de emergência, endereço, data de nascimento, CRM, CPF e RG (informados no seu perfil e vistos só por você e pela coordenação), perfil de acesso (coordenação, preceptor, residente ou egresso), ano de residência, escalas, estágios, plantões e pedidos de folga, trabalhos científicos e seus arquivos, notas, avaliações, feedbacks, ocorrências, registros de faltas e atrasos e confirmações de leitura de avisos. Eles são usados apenas para a gestão da residência.",
  "Onde ficam os dados: o sistema e o banco de dados ficam em servidores no Brasil (Google Cloud e Neon, em São Paulo). Os arquivos enviados ao Científico e as cópias de segurança, criptografadas, ficam no Cloudflare R2, que pode armazená-los fora do Brasil, com as garantias exigidas pela LGPD. Esses fornecedores apenas hospedam os dados e não os usam para outros fins.",
  "Quem vê o quê: cada pessoa acessa somente o que o seu perfil permite. Notas e avaliações de um residente são vistas por ele e pela coordenação. O feedback é anônimo: nenhuma tela mostra quem respondeu, e cada preceptor vê só o próprio resultado, com as respostas aprovadas pela coordenação. As ocorrências são vistas por quem as enviou e pela coordenação. As faltas e os atrasos são registrados por preceptores e pela coordenação e vistos só por eles; o residente não é avisado de cada registro, mas pode pedir à coordenação acesso ao próprio quadro de faltas e atrasos. As ações administrativas ficam registradas em um histórico de auditoria.",
  "Responsável pelos dados: Miller Fazoli Lambert, coordenador da residência, responde pelo tratamento dos dados no Atlas. Pedidos e dúvidas sobre os seus dados são feitos à coordenação.",
  "Por quanto tempo: cada registro (escalas, folgas, notas, avaliações, feedbacks, ocorrências e seus anexos, faltas e atrasos, avisos, notificações e registros de auditoria) fica guardado por até 10 anos a partir da data em que foi feito e depois é excluído. Os dados de cadastro e do perfil, os trabalhos científicos com seus arquivos e os materiais da Biblioteca ficam guardados sem prazo, até que sejam excluídos; você pode pedir à coordenação a exclusão do seu cadastro. As cópias de segurança do banco de dados são feitas toda semana e apagadas automaticamente após 180 dias.",
  "Seus direitos (LGPD): você pode pedir à coordenação a confirmação do tratamento, o acesso, a correção e a exclusão dos seus dados, quando a lei permitir, e informações sobre o compartilhamento.",
  "Ao continuar, você declara que leu este termo e concorda com o uso do sistema nas condições descritas. O aceite fica registrado com a data e a versão do termo.",
];
