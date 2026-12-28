# Cartão de aniversário

Site estático: a pessoa envia uma foto, digita o nome, ajusta o enquadramento e baixa o cartão em PDF (1080 × 1920 px) ou PNG. Tudo roda no navegador; nada é enviado nem salvo em servidor.

## Estrutura

```
index.html        página e controles
css/style.css     estilos
js/app.js         montagem do cartão no canvas, zoom/arrastar, download PDF/PNG
assets/           camadas do modelo (PNG com transparência)
  bg_strips.png   faixas de papel rasgado (topo e base)
  ring.png        moldura de papel rasgado, com o interior vazado
  hole_mask.png   máscara do círculo onde entra a foto
  tape.png        faixa branca onde fica o nome
  title.png       "Feliz Aniversário!"
  ref.png         versículo e referência (Números 6:24-26)
```

O fundo tan (`#cec2b4`) é uma cor sólida desenhada pelo código, porque ela não estava nas camadas exportadas.

## Testar localmente

Abra `index.html` com um servidor simples (abrir direto do disco pode bloquear o carregamento dos PNGs em alguns navegadores):

```bash
cd aniversario
python3 -m http.server 8000
```

Depois acesse `http://localhost:8000`.

## Publicar na Vercel

1. Crie um repositório no GitHub e envie esta pasta.
2. Na Vercel, clique em **Add New → Project** e importe o repositório.
3. Em **Framework Preset**, escolha **Other**. Deixe build command e output directory vazios.
4. Clique em **Deploy**.

Cada `git push` na branch principal gera uma nova versão do site.

Observação: o plano Hobby da Vercel é para uso pessoal e não comercial.

## Ajustes comuns

- **Posição ou tamanho do nome:** em `js/app.js`, altere `NAME_CX`, `NAME_CY`, `NAME_MAX_W`, `NAME_MAX_H` e `NAME_COLOR`.
- **Área da foto:** `HOLE` (x, y, largura e altura) corresponde ao círculo em `ring.png`.
- **Fonte do nome:** `NAME_FONT`. Está como "Bagel Fat One" (Google Fonts). Para trocar, altere também o link `fonts.googleapis.com` no `index.html`.
- **Zoom máximo:** `MAX_ZOOM`.
