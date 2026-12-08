-- Produção/Notificações mantém dados próprios: não acessa tabelas de Pedidos.
CREATE TABLE IF NOT EXISTS producao_pedidos (
  pedido_id uuid PRIMARY KEY,
  estado text NOT NULL CHECK (estado IN ('recebido', 'em_preparo', 'pronto', 'retirado', 'cancelado')),
  itens jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_centavos integer NOT NULL DEFAULT 0 CHECK (total_centavos >= 0),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS eventos_processados (
  id uuid PRIMARY KEY,
  recebido_em timestamptz NOT NULL DEFAULT now()
);
