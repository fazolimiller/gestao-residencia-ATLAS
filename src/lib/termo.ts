/**
 * RASCUNHO do termo de uso e privacidade. Deve ser revisado pela COREME e pela
 * TI/encarregado de dados da instituição antes do uso com pessoas reais.
 * Ao alterar o texto, mude TERMO_VERSAO para exigir novo aceite.
 */
export const TERMO_VERSAO = "2026-11-rascunho-5";

export const TERMO_TITULO = "Termo de uso e privacidade do Atlas";

export const TERMO_PARAGRAFOS: string[] = [
  "O Atlas é um sistema interno da residência médica para gerenciar escalas, folgas, avisos, trabalhos científicos e o desempenho dos residentes. O acesso é pessoal e intransferível: não compartilhe sua senha nem a sua sessão.",
  "Acesso: você entra com e-mail e senha ou com a sua conta Google, conforme definido pela coordenação. No acesso pelo Google, a senha é digitada no próprio Google; o Atlas recebe apenas a confirmação do seu e-mail e não guarda a sua senha do Google.",
  "Dados tratados: nome, e-mail, foto da conta Google (para quem entra pelo Google), telefone, contato de emergência, endereço, data de nascimento, CRM, CPF e RG (informados no seu perfil e vistos só por você e pela coordenação), perfil de acesso (coordenação, preceptor ou residente), ano de residência, escalas, estágios, plantões e pedidos de folga, trabalhos científicos e seus arquivos, notas, avaliações, feedbacks, ocorrências e confirmações de leitura de avisos. Eles são usados apenas para a gestão da residência.",
  "Onde ficam os dados: o sistema e o banco de dados ficam em servidores no Brasil (Google Cloud e Neon, em São Paulo). Os arquivos enviados ao Científico e as cópias de segurança, criptografadas, ficam no Cloudflare R2, que pode armazená-los fora do Brasil, com as garantias exigidas pela LGPD. Esses fornecedores apenas hospedam os dados e não os usam para outros fins.",
  "Quem vê o quê: cada pessoa acessa somente o que o seu perfil permite. Notas e avaliações de um residente são vistas por ele e pela coordenação. O feedback é anônimo na tela; a identificação do autor só pode ser feita pela coordenação, com justificativa registrada. As ocorrências são vistas por quem as enviou e pela coordenação. As ações administrativas ficam registradas em um histórico de auditoria.",
  "Seus direitos (LGPD): você pode pedir à coordenação a confirmação do tratamento, o acesso e a correção dos seus dados e informações sobre o compartilhamento. Os dados são mantidos pelo tempo necessário à residência, conforme a política de retenção da instituição.",
  "Ao continuar, você declara que leu este termo e concorda com o uso do sistema nas condições descritas. O aceite fica registrado com a data e a versão do termo.",
];
