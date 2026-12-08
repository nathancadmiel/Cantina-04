CREATE TABLE produtos (
  id serial PRIMARY KEY,
  nome text NOT NULL,
  categoria text NOT NULL,
  descricao text NOT NULL,
  preco integer NOT NULL CHECK (preco BETWEEN 1 AND 1000000),
  estoque integer NOT NULL CHECK (estoque >= 0),
  imagem text NOT NULL,
  ativo boolean NOT NULL DEFAULT true
);
INSERT INTO produtos(nome,categoria,descricao,preco,estoque,imagem) VALUES
('Coxinha de frango','Salgados','Massa dourada com recheio de frango temperado.',650,35,'coxinha'),
('Pastel de queijo','Salgados','Pastel crocante, recheado com muçarela.',750,30,'pastel'),
('Hambúrguer da casa','Lanches','Pão macio, carne, queijo, alface e tomate.',1390,25,'hamburguer'),
('Misto-quente','Lanches','Presunto e queijo no pão de forma tostado.',800,24,'misto'),
('Pão de queijo','Salgados','Quentinho, com casquinha firme e miolo macio.',450,35,'pao'),
('Bolo de cenoura','Doces','Fatia de bolo com cobertura de chocolate.',700,18,'bolo'),
('Suco de laranja','Bebidas','Suco de laranja, copo de 300 ml.',650,25,'suco'),
('Refrigerante','Bebidas','Refrigerante de cola, lata de 350 ml.',600,25,'refri'),
('Café coado','Bebidas','Café passado na hora, servido em copo de 150 ml.',350,40,'cafe');
