# Relatório técnico

**Cantina 04 · IFBA – Campus Eunápolis · ADS · Sistemas Distribuídos**

## Decisões e dificuldades

A equipe partiu da consulta de produtos e separou o fluxo em Cardápio, Pedidos e Produção. A reserva transacional resolve a disputa pelo estoque e centraliza o preço no serviço responsável. A outbox foi adotada para desacoplar o checkout da fila. Foi necessário tratar reenvio de requisições e eventos para evitar reservas e fichas duplicadas. A interface passou a usar as APIs de compra e preparo já desenvolvidas.

A execução local foi preparada para computadores em que Docker ou WSL estejam indisponíveis. Ela usa PostgreSQL embutido e entrega assíncrona a partir da outbox. A instalação oficial da atividade segue pelo Compose com RabbitMQ.

## Requisitos do enunciado

| Requisito | Onde demonstrar |
|---|---|
| R1 · execução independente | Três processos em `services/`, cenário 5 |
| R2 · REST entre serviços | Pedidos solicita reserva ao Cardápio, cenário 1 |
| R3 · responsabilidade pelos dados | Bancos separados e esquemas em `database/` |
| R4 · eventos assíncronos | Outbox, RabbitMQ e consumidor de Produção, cenário 3 |
| R5 · falhas | Checkout com Produção parada, cenário 2 |
| R6 · concorrência | Disputa pela última unidade, cenário 4 |
| R7 · interface web | Cardápio, carrinho, acompanhamento e fila de preparo |
| R8 · implantação | `compose.yml`, `.env.example` e README |
| R9 · observabilidade | `/health`, logs JSON e saídas dos testes |
| R10 · documentação | README, diagramas, eventos, relatório e roteiro |

## Limites e apresentação

A instalação é acadêmica e roda em loopback. O painel de preparo é aberto nesse ambiente e utiliza dados fictícios. A infraestrutura tem uma instância de PostgreSQL e um broker. Em caso de falha incerta de reserva, o chamador precisa repetir a chave original. A fila persistente do modo local permite ensaiar o comportamento, enquanto publicação e consumo no RabbitMQ e reinício de contêineres são demonstrados com o Compose.

O enunciado pede a demonstração ao vivo dos seis cenários e suas evidências. A equipe deve manter o link do repositório e seu histórico real. A composição de equipe permanece aquela registrada no projeto. O enunciado menciona três integrantes, então a autorização para o grupo de quatro depende do professor.
