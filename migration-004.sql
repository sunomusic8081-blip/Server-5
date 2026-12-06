-- Compatibilidade com bancos Neon que já possuem mf_users de versões anteriores.
-- A coluna é adicionada sem remover ou modificar registros existentes.
ALTER TABLE IF EXISTS mf_users
  ADD COLUMN IF NOT EXISTS miraculous_slug TEXT;
