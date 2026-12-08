# Plano e evidências dos testes — Cantina 04

**Data de execução:** 03/12/2026. **Ambientes:** modo local Node.js + PostgreSQL embutido + RabbitMQ Docker e, posteriormente, Docker Compose completo com seis contêineres.

Este documento registra resultados observados nos terminais e consultas HTTP durante o desenvolvimento. O enunciado pede evidências dos testes e demonstração ao vivo. As anotações a seguir são da versão anterior.

## Cenários exigidos

| Cenário | Procedimento executado | Evidência observada | Resultado |
|---|---|---|---|
| 1. Integração | `npm run test:pedidos` e `npm run test:mensageria` | Pedidos confirma após reservar estoque por HTTP; `PedidoConfirmado` e `PedidoCancelado` recebidos por Produção | Aprovado |
| 2. Falha isolada | Interrupção do processo Produção no modo local, com demais serviços mantidos | Pedido confirmado enquanto Produção estava inacessível na porta 8083 | Aprovado |
| 3. Recuperação | Reinício da Produção com as variáveis locais; também parada e retorno do RabbitMQ | `consumidor_conectado` e `evento_processado`; consulta posterior do pedido pela API retornou HTTP 200 | Aprovado |
| 4. Concorrência | `npm run test:pedidos` com duas compras simultâneas da última unidade | Uma confirmação, um conflito, estoque zero; sem venda duplicada | Aprovado |
| 5. Reinício independente | `docker compose restart producao` | Produção voltou `healthy`; outros cinco serviços permaneceram `healthy`; reconectou à fila | Aprovado |
| 6. Persistência | Pedido criado, `docker compose down` e `docker compose up -d` | Mesmo pedido consultado com HTTP 200 depois de recriar os seis contêineres | Aprovado |

## Evidências técnicas específicas

### Comunicação e tratamento de eventos

```bash
npm run test:mensageria
```

Saída observada:

```text
OK: pedido confirmado normalmente.
OK: evento PedidoConfirmado entregue ao microsserviço Produção.
OK: Produção alterou o próprio estado sem acessar o banco Pedidos.
OK: evento PedidoCancelado processado.
Teste básico de mensageria aprovado.
```

### Concorrência, idempotência e reserva transacional

```bash
npm run test:pedidos
```

Saída observada:

```text
OK: concorrência - uma confirmação, um conflito e estoque zero.
OK: idempotência - mesma chave não descontou estoque novamente.
OK: cancelamento e reenvio - estoque recuperado uma única vez.
OK: transação - reserva parcial foi desfeita quando um produto faltou.
Todos os testes de Pedidos foram aprovados.
```

### Broker parado e recuperado

O RabbitMQ foi parado com `docker compose -f compose.rabbitmq.yml stop rabbitmq` no modo local. Pedidos continuou recebendo `POST /api/pedidos` com status **201**, enquanto os logs registravam `publicador_indisponivel` e `consumidor_indisponivel`.

Após religar o broker, Produção registrou `consumidor_conectado` e `evento_processado` para o pedido `939143bf-9808-4eb5-a2a3-9126ddf7b18b`. A API retornou HTTP 200 e estado `recebido`.

### Produção parada e recuperada

A Produção foi encerrada isoladamente no modo local, e a tentativa de acessar `127.0.0.1:8083/health` falhou, como previsto. Um novo pedido foi confirmado pelo restante da aplicação.

Com Produção reiniciada com configuração correta, os logs mostraram `servidor_iniciado` na porta 8083, `consumidor_conectado` e `evento_processado` para `e21ef0b7-8be5-4a4f-a9eb-11b1bd05769e`.

Consulta observada:

```text
GET /api/producao/pedidos/e21ef0b7-8be5-4a4f-a9eb-11b1bd05769e
HTTP 200 OK
estado: recebido
produto: Coxinha de frango
quantidade: 1
totalCentavos: 650
```

### Dados persistentes e reinício Docker

Pedido de persistência: `a27096d1-6829-4220-849a-bd05aa48baf3`, com **Pastel de queijo**, quantidade 1, valor total **R$ 7,50**, estado `recebido`.

Depois de `docker compose down` e `docker compose up -d`, a consulta abaixo retornou **HTTP 200**, preservando os mesmos dados:

```bash
curl.exe -i http://127.0.0.1:8080/api/producao/pedidos/a27096d1-6829-4220-849a-bd05aa48baf3
```

Em seguida, `docker compose restart producao` reiniciou apenas o microsserviço Produção. Os logs mostraram `servidor_iniciado` na porta 8083 e `consumidor_conectado`; uma nova consulta ao mesmo pedido retornou **HTTP 200**.

## Executar os seis cenários na apresentação

Na raiz do projeto, suba o Compose com `docker compose up -d --build --wait`. Mostre `docker compose ps` e a interface. Em outro terminal execute:

```bash
npm run test:demonstracao:compose
```

O script interrompe Produção, confirma um pedido, religa o consumidor e espera a ficha. Depois faz a disputa pela última unidade, reinicia só Cardápio verificando os horários de início dos demais, e reinicia os contêineres para consultar os mesmos registros. Guarde a saída e os logs de `docker compose logs --tail 100 cardapio pedidos producao`. Demonstre também uma compra no navegador e avance a ficha até retirada.

## Evidências da revisão atual

- [Saída dos seis cenários locais](evidencias/demonstracao-local.txt). A execução usou quatro processos Node.js e PostgreSQL local. A entrega de eventos foi feita por HTTP em segundo plano a partir da outbox, e o cenário 6 reiniciou os processos e o PostgreSQL.
- Para reproduzir esse ensaio em outro computador, use `npm ci` e `npm run test:demonstracao:local`. O teste usa um banco temporário em uma porta separada.
- As seções anteriores registram as evidências informadas pela equipe na versão de 03/12. Repita a demonstração do Compose e anexe a saída da sua execução para a entrega atual.

- [Teste de navegação no Chromium](evidencias/fluxo-navegador.txt) e [captura do pedido pronto para retirada](evidencias/acompanhar-pedido.png).
