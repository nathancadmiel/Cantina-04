# Publicar no GitHub

Crie um repositório vazio chamado `cantina-04`. Abra a pasta desta versão no terminal e execute:

```bash
git init -b main
git add .
git status --short
git commit -m "Implementa etapa inicial do cardápio da Cantina 04"
git remote add origin https://github.com/SEU-USUARIO/cantina-04.git
git push -u origin main
```

O `.gitignore` exclui dependências, arquivos locais e credenciais. Para alterações futuras, crie uma branch a partir de `main`, faça commits com as mudanças realizadas e abra um pull request para revisão da equipe. Se o remoto já tiver commits, preserve o histórico existente e trabalhe numa branch.
