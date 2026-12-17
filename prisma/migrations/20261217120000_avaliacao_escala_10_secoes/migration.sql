-- Avaliação (preceptor e coordenação avaliam o residente): escala de 1 a 10, perguntas em seções e
-- questionário novo. A coordenação confirmou que não há avaliações respondidas a preservar: as rodadas
-- e as versões antigas da Avaliação são removidas e o questionário novo entra como versão 1.
-- O Feedback (escala de 1 a 5) e as notas já lançadas no Histórico (term_grade) não mudam.

-- Seção da pergunta (perguntas seguidas com a mesma seção aparecem juntas sob esse título).
ALTER TABLE "form_question" ADD COLUMN "section" TEXT;

-- Nota de 1 a 10 (a Avaliação vai até 10; o Feedback continua limitado a 5 pelo servidor).
ALTER TABLE "form_answer" DROP CONSTRAINT "form_answer_score_check";
ALTER TABLE "form_answer" ADD CONSTRAINT "form_answer_score_check" CHECK ("score" BETWEEN 1 AND 10);

-- Remove as rodadas da Avaliação (respostas e notas por pergunta vão junto, em cascata) e as versões.
DELETE FROM "form_round" WHERE "kind" = 'EVALUATION';
DELETE FROM "form_version" WHERE "kind" = 'EVALUATION';

INSERT INTO "form_version" ("id", "kind", "version", "title", "instructions", "allowComment", "publishedAt", "updatedAt")
VALUES ('form-avaliacao-v1', 'EVALUATION', 1, 'Avaliação do residente',
  'Avalie o residente no quadrimestre em cada item abaixo, de 1 (Muito insatisfatório) a 10 (Excelente). Leia o que observar em cada item. Se não trabalhou com este residente, você pode optar por não avaliá-lo.',
  true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "form_question" ("id", "versionId", "position", "kind", "section", "title", "description") VALUES
  ('form-avaliacao-v1-1', 'form-avaliacao-v1', 1, 'SCALE', 'Avaliação psicomotora', 'Avaliação, raciocínio e conduta',
   'Avaliação pré-procedimento completa e dirigida; identifica riscos; interpreta exames; faz um plano baseado em protocolos e evidência e sabe justificar as escolhas com base na teoria.'),
  ('form-avaliacao-v1-2', 'form-avaliacao-v1', 2, 'SCALE', 'Avaliação psicomotora', 'Preparo e habilidade técnica',
   'Separa e confere o material e os equipamentos e posiciona o paciente antes de começar; executa os procedimentos previstos para o ano com técnica correta, sem que o preceptor precise assumir.'),
  ('form-avaliacao-v1-3', 'form-avaliacao-v1', 3, 'SCALE', 'Avaliação psicomotora', 'Segurança e manejo de intercorrências',
   'Segue checklists e protocolos; reconhece os próprios limites; percebe piora ou complicação, inicia o manejo e pede ajuda no tempo certo.'),
  ('form-avaliacao-v1-4', 'form-avaliacao-v1', 4, 'SCALE', 'Avaliação psicomotora', 'Organização e registro',
   'Prioriza bem e cumpre as tarefas da escala sem deixar pendências; os registros (evolução, ficha, prescrição) saem completos, legíveis, no tempo certo e fiéis ao que aconteceu.'),
  ('form-avaliacao-v1-5', 'form-avaliacao-v1', 5, 'SCALE', 'Avaliação comportamental', 'Assiduidade, pontualidade e compromisso',
   'Comparece a todas as atividades e cumpre horários e prazos; avisa antes das ausências; faz as tarefas sem ser cobrado; faz passagem de plantão completa e acompanha seus pacientes.'),
  ('form-avaliacao-v1-6', 'form-avaliacao-v1', 6, 'SCALE', 'Avaliação comportamental', 'Ética e profissionalismo',
   'Respeita o Código de Ética, o sigilo e o consentimento; é honesto sobre erros e limitações; usa vestimenta e identificação adequadas; segue as normas institucionais e de biossegurança.'),
  ('form-avaliacao-v1-7', 'form-avaliacao-v1', 7, 'SCALE', 'Avaliação comportamental', 'Comunicação e relacionamento',
   'Fala com clareza e empatia com pacientes e familiares; trata com respeito a equipe multiprofissional, os preceptores e os colegas e colabora com eles; mantém a calma e o respeito em urgências, conflitos e sobrecarga.'),
  ('form-avaliacao-v1-8', 'form-avaliacao-v1', 8, 'SCALE', 'Avaliação comportamental', 'Postura de aprendizado',
   'Participa ativamente e tem iniciativa; está presente e envolvido em aulas, seminários, clube de revista e discussões de caso; recebe feedback sem se defender e muda o comportamento.');
