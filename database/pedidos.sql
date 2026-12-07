-- Banco próprio do microsserviço Pedidos. Não acessa tabelas de Cardápio.
CREATE TABLE pedidos (
  id uuid PRIMARY KEY,
  itens jsonb NOT NULL,
  estado text NOT NULL DEFAULT 'pendente'
    CHECK (estado IN ('pendente', 'confirmado', 'rejeitado', 'cancelando', 'cancelado')),
  itens_confirmados jsonb,
  total_centavos integer CHECK (total_centavos >= 0),
  erro text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pedidos_criado_em_idx ON pedidos(criado_em DESC);
