-- Tudo o que o app grava. `versao` impede que duas pessoas passem uma por cima da outra.
CREATE TABLE registros (
  loja   TEXT NOT NULL,             -- 'racha' (grupos) ou 'contas' (acesso)
  chave  TEXT NOT NULL,             -- grupo/tipo/id, ou acc/id, sess/id...
  valor  TEXT NOT NULL CHECK (json_valid(valor)),
  versao INTEGER NOT NULL DEFAULT 1,
  em     INTEGER NOT NULL,
  PRIMARY KEY (loja, chave)
) WITHOUT ROWID;

-- Uma cópia por alteração. `base` é o registro de onde ela veio (contas/... para acesso).
CREATE TABLE copias (base TEXT NOT NULL, em TEXT NOT NULL, valor TEXT NOT NULL, PRIMARY KEY (base, em)) WITHOUT ROWID;

-- Número que muda a cada alteração do grupo: o celular pergunta "mudou?" lendo uma linha só.
CREATE TABLE versoes (grupo TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID;

-- Quais fotos existem; a imagem em si fica no KV.
CREATE TABLE fotos (chave TEXT PRIMARY KEY, tamanho INTEGER NOT NULL, em INTEGER NOT NULL) WITHOUT ROWID;

-- O próprio banco faz a cópia, na mesma gravação: ou entram as duas, ou nenhuma.
-- Convite, pedido para entrar, sessão e link de senha não são copiados.
CREATE TRIGGER copia_novo AFTER INSERT ON registros
WHEN (NEW.loja = 'racha' AND NEW.chave NOT LIKE '%/a/%' AND NEW.chave NOT LIKE '%/p/%') OR (NEW.loja = 'contas' AND (NEW.chave = 'cfg' OR NEW.chave LIKE 'acc/%' OR NEW.chave LIKE 'mem/%'))
BEGIN
  INSERT OR REPLACE INTO copias VALUES (iif(NEW.loja = 'contas', 'contas/', '') || NEW.chave, printf('%014d-%09d', CAST(unixepoch('subsec') * 1000 AS INTEGER), NEW.versao), NEW.valor);
END;
CREATE TRIGGER copia_mudou AFTER UPDATE ON registros
WHEN (NEW.loja = 'racha' AND NEW.chave NOT LIKE '%/a/%' AND NEW.chave NOT LIKE '%/p/%') OR (NEW.loja = 'contas' AND (NEW.chave = 'cfg' OR NEW.chave LIKE 'acc/%' OR NEW.chave LIKE 'mem/%'))
BEGIN
  INSERT OR REPLACE INTO copias VALUES (iif(NEW.loja = 'contas', 'contas/', '') || NEW.chave, printf('%014d-%09d', CAST(unixepoch('subsec') * 1000 AS INTEGER), NEW.versao), NEW.valor);
END;

CREATE TRIGGER versao_novo AFTER INSERT ON registros WHEN NEW.loja = 'racha'
BEGIN
  INSERT INTO versoes VALUES (substr(NEW.chave, 1, instr(NEW.chave, '/') - 1), CAST(unixepoch('subsec') * 1000 AS INTEGER)) ON CONFLICT DO UPDATE SET n = max(n + 1, excluded.n);
END;
CREATE TRIGGER versao_mudou AFTER UPDATE ON registros WHEN NEW.loja = 'racha'
BEGIN
  INSERT INTO versoes VALUES (substr(NEW.chave, 1, instr(NEW.chave, '/') - 1), CAST(unixepoch('subsec') * 1000 AS INTEGER)) ON CONFLICT DO UPDATE SET n = max(n + 1, excluded.n);
END;
CREATE TRIGGER versao_saiu AFTER DELETE ON registros WHEN OLD.loja = 'racha'
BEGIN
  INSERT INTO versoes VALUES (substr(OLD.chave, 1, instr(OLD.chave, '/') - 1), CAST(unixepoch('subsec') * 1000 AS INTEGER)) ON CONFLICT DO UPDATE SET n = max(n + 1, excluded.n);
END;

-- Para consultar no painel da Cloudflare sem abrir JSON.
CREATE VIEW grupos AS SELECT substr(chave, 1, 16) id, valor->>'name' nome, valor->>'admin' admin, valor->>'at' criado FROM registros WHERE loja = 'racha' AND chave LIKE '%/meta';
CREATE VIEW lancamentos AS SELECT substr(chave, 1, 16) grupo, valor->>'id' id, valor->>'kind' tipo, valor->>'desc' descricao, valor->>'total' centavos, valor->>'date' data, valor->>'by' quem_lancou, valor->>'pend' esperando, valor->>'del' apagado FROM registros WHERE loja = 'racha' AND chave LIKE '%/e/%';
CREATE VIEW pessoas AS SELECT substr(chave, 1, 16) grupo, valor->>'id' id, valor->>'name' nome, valor->>'uid' conta FROM registros WHERE loja = 'racha' AND chave LIKE '%/m/%';
