-- Inicializacao apenas na primeira criacao do volume do PostgreSQL.
-- As credenciais sao exclusivamente para teste local / trabalho academico.
-- Cada microsservico possui seu proprio usuario, banco e tabelas.

CREATE ROLE cardapio LOGIN PASSWORD 'cantina_cardapio_123';
CREATE ROLE pedidos LOGIN PASSWORD 'cantina_pedidos_123';
CREATE ROLE producao LOGIN PASSWORD 'cantina_producao_123';

CREATE DATABASE cardapio OWNER cardapio;
CREATE DATABASE pedidos OWNER pedidos;
CREATE DATABASE producao OWNER producao;

REVOKE ALL ON DATABASE cardapio FROM PUBLIC;
REVOKE ALL ON DATABASE pedidos FROM PUBLIC;
REVOKE ALL ON DATABASE producao FROM PUBLIC;

\connect cardapio cardapio
\set ON_ERROR_STOP on
\i /schemas/cardapio.sql
\i /schemas/cardapio_reservas.sql

\connect pedidos pedidos
\i /schemas/pedidos.sql
\i /schemas/pedidos_eventos.sql

\connect producao producao
\i /schemas/producao.sql
