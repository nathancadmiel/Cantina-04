# Microsserviço de Pedidos — implementação validada

## Responsabilidades e integração

Pedidos é um microsserviço de negócio executado separadamente de Cardápio e Produção. Ele mantém suas solicitações e eventos no banco PostgreSQL `pedidos`. Cardápio é o único responsável pelo catálogo, preços e reservas de estoque no banco `cardapio`.

O cliente acessa o **Gateway** (`http://127.0.0.1:8080`), que encaminha as operações ao serviço Pedidos. A consulta e a reserva de itens acontecem por **HTTP síncrono** entre Pedidos e Cardápio. O andamento do preparo pertence à Produção e utiliza seu próprio banco.

## Confirmação de pedido

1. O cliente faz `POST /api/pedidos`, enviando os itens e um cabeçalho `Idempotency-Key` com UUID.
2. Pedidos registra a solicitação como `pendente` em seu banco.
3. Pedidos chama Cardápio por HTTP (`POST /estoque/reservas`).
4. Cardápio tenta reservar os itens em uma transação PostgreSQL. Os descontos são condicionados a haver estoque suficiente (`estoque >= quantidade`), com itens processados em ordem de ID.
5. Se qualquer item falhar, a transação de reserva é desfeita: não há desconto parcial. Se houver sucesso, Cardápio devolve itens e preços oficiais, em centavos.
6. Pedidos registra `confirmado` e o evento `PedidoConfirmado` na **mesma transação de seu banco**, usando a tabela `outbox_pedidos`. A publicação para o RabbitMQ ocorre separadamente.

## Idempotência e concorrência

- A mesma chave com o mesmo conteúdo não cria nova reserva nem duplica o desconto de estoque. Reutilizar a chave para itens diferentes é conflito (`HTTP 409`).
- Dois pedidos disputando a última unidade não podem vendê-la duas vezes: uma confirmação é aceita e a outra recebe conflito por estoque insuficiente.
- Não existe uma transação ACID única envolvendo os bancos de Pedidos e Cardápio. A integração é feita por operação HTTP recuperável com idempotência, e a emissão de eventos é protegida pela outbox.

## Cancelamento e erros

- `POST /api/pedidos/:id/cancelar`: Pedidos passa por `cancelando`, solicita a liberação da reserva ao Cardápio e conclui `cancelado`, registrando `PedidoCancelado` na outbox.
- Um novo envio de cancelamento não devolve estoque duas vezes.
- Estoque insuficiente gera `HTTP 409`; produto inexistente gera `HTTP 404` na integração de reserva, com pedido rejeitado.
- Se Cardápio estiver indisponível, Pedidos pode manter a solicitação `pendente`. O cliente pode reenviar o mesmo pedido com a **mesma** chave para recuperar a operação. Isso é diferente da recuperação automática dos eventos da outbox.
- Uma queda durante cancelamento pode deixar o pedido `cancelando`; o mesmo endpoint pode ser chamado novamente para concluir.

## Endpoints utilizados

| Requisição no Gateway | Finalidade |
|---|---|
| `POST /api/pedidos` | Criar/confirmar pedido, com `Idempotency-Key` |
| `GET /api/pedidos` | Consultar os últimos 50 pedidos |
| `GET /api/pedidos/:id` | Consultar um pedido |
| `POST /api/pedidos/:id/cancelar` | Cancelar pedido e liberar estoque |

## Testes executados

Com a aplicação já ativa (`npm run local` ou `docker compose up -d --build`), executar **em outro terminal**:

```bash
npm run test:pedidos
```

Resultados observados em 03/12/2026:

- **Concorrência:** uma confirmação, um conflito e estoque final zero.
- **Idempotência:** repetição da chave não descontou estoque novamente.
- **Cancelamento e reenvio:** estoque devolvido uma única vez.
- **Transação:** tentativa de reserva composta foi revertida quando faltou um item.

Todos os testes automatizados de Pedidos foram aprovados na execução local e, posteriormente, na implantação Docker. Os testes criam dados fictícios no ambiente de desenvolvimento.

Para comunicação assíncrona, consultar [`mensageria.md`](mensageria.md). Para cenários e evidências da apresentação, consultar [`testes.md`](testes.md).
