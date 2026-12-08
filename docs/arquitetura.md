# Arquitetura da Cantina 04

```mermaid
flowchart TD
  U["Interface React"] --> G["Gateway"]
  G --> C["Cardápio"]
  G --> P["Pedidos"]
  G --> F["Produção"]
  P -->|"REST · reserva e liberação"| C
  P -->|"Outbox · publicação"| R["RabbitMQ"]
  R -->|"Entrega assíncrona"| F
  C --> BC[("Banco cardapio")]
  P --> BP[("Banco pedidos")]
  F --> BF[("Banco producao")]
```

O PostgreSQL é uma instância com três bancos lógicos e três usuários. Cardápio mantém produtos e reservas. Pedidos grava pedidos e outbox. Produção guarda fichas e IDs de eventos processados. As chamadas entre serviços são por rede e cada processo altera somente as tabelas de seu banco.

## Confirmação, falha e concorrência

1. A interface envia um pedido ao Gateway. O serviço Pedidos chama Cardápio por REST para reservar estoque e obter os preços.
2. A reserva usa transação, bloqueio do recurso e atualização condicionada à quantidade disponível. Pedidos concorrentes pela última unidade recebem uma confirmação e um conflito.
3. Pedidos grava a confirmação e o evento `PedidoConfirmado` na mesma transação. O checkout retorna sem aguardar a Produção.
4. O publicador envia o evento ao RabbitMQ e só marca a outbox após a confirmação do broker. Produção grava a ficha e o identificador do evento na mesma transação. O ACK é enviado depois da gravação.
5. Produção atualiza a própria ficha. A interface combina o resultado de Pedidos e da ficha para acompanhar o preparo.

A fila durável e a outbox permitem retentar a entrega quando algum componente volta. O modo sem Docker usa a mesma outbox e o mesmo consumidor lógico, com envio para uma rota interna HTTP em vez do broker. O token dessa rota é gerado pelo iniciador local e o Gateway não expõe o endpoint.

A chamada de reserva tem timeout. Se o resultado for incerto, o mesmo pedido pode ser reenviado com a mesma chave e o mesmo corpo. O cancelamento é exposto por API para a demonstração técnica e emite `PedidoCancelado`. O status de preparo é mantido em Produção.
