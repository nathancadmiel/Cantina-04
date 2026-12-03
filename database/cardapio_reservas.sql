-- Reservas de estoque pertencem somente ao Cardápio. O ID do pedido serve
-- para tornar a reserva e a liberação idempotentes em chamadas repetidas.
CREATE TABLE IF NOT EXISTS reservas_estoque (
  pedido_id uuid PRIMARY KEY,
  assinatura text NOT NULL,
  estado text NOT NULL DEFAULT 'reservada'
    CHECK (estado IN ('reservada', 'liberada')),
  itens jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_centavos integer NOT NULL DEFAULT 0 CHECK (total_centavos >= 0),
  criado_em timestamptz NOT NULL DEFAULT now()
);
