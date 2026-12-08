-- Migração idempotente: o serviço Pedidos é proprietário dos seus eventos.
CREATE TABLE IF NOT EXISTS outbox_pedidos (
  id uuid PRIMARY KEY,
  pedido_id uuid NOT NULL REFERENCES pedidos(id),
  tipo text NOT NULL CHECK (tipo IN ('PedidoConfirmado', 'PedidoCancelado')),
  payload jsonb NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  entregue_em timestamptz,
  UNIQUE (pedido_id, tipo)
);
CREATE INDEX IF NOT EXISTS outbox_pedidos_pendentes_idx
  ON outbox_pedidos (criado_em) WHERE entregue_em IS NULL;
