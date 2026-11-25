-- Pastas padrão do Científico: as 10 categorias institucionais de Modelos (fixas) e a pasta "Geral" da Biblioteca.
INSERT INTO "folder" ("id", "area", "name", "locked", "sortOrder") VALUES
  ('pasta-modelos-01', 'TEMPLATES', 'Modelos de projetos científicos', true, 1),
  ('pasta-modelos-02', 'TEMPLATES', 'TCLE', true, 2),
  ('pasta-modelos-03', 'TEMPLATES', 'Documentos CEP/CONEP', true, 3),
  ('pasta-modelos-04', 'TEMPLATES', 'Relatos de caso', true, 4),
  ('pasta-modelos-05', 'TEMPLATES', 'Artigos científicos', true, 5),
  ('pasta-modelos-06', 'TEMPLATES', 'Apresentações', true, 6),
  ('pasta-modelos-07', 'TEMPLATES', 'Protocolos', true, 7),
  ('pasta-modelos-08', 'TEMPLATES', 'Regulamentos', true, 8),
  ('pasta-modelos-09', 'TEMPLATES', 'Documentos administrativos', true, 9),
  ('pasta-modelos-10', 'TEMPLATES', 'Outros', true, 10),
  ('pasta-biblioteca-geral', 'LIBRARY', 'Geral', false, 1);
