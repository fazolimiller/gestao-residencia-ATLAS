# Atlas — Identidade visual

Fonte de verdade para telas, ícones e documentos. O desenho completo (pranchas do logotipo, variações e aplicações) foi feito em um canvas no Claude; este pacote traz o que o código precisa.

## Marca
- **Nome:** ATLAS. **Subtítulo:** Plataforma Integrada de Formação Médica.
- **Símbolo:** bússola em rosa dos ventos (ponta Norte dourada, estrela em azul-petróleo e turquesa, anel azul-marinho). É uma imagem PNG com fundo transparente.
- **Logotipo:** símbolo + "ATLAS" em Inter Bold, caixa alta, espaçamento de letras aberto (cerca de 0,16em), filete dourado e subtítulo em Inter SemiBold, caixa alta, cor petróleo. Montar em HTML/CSS (texto real), não como imagem.

## Cores
| Papel | Nome | Hex |
|---|---|---|
| Principal | Azul-marinho | `#17324D` |
| Secundária | Azul-petróleo | `#287C89` |
| Destaque | Turquesa | `#48A6A6` |
| Refinamento | Dourado | `#C9A24A` |
| Fundo | Cinza suave | `#F5F7FA` |
| Fundo | Branco | `#FFFFFF` |
| Texto secundário | | `#3C4F63` |
| Texto auxiliar | | `#5B6B7B` |
| Borda | | `#E1E7EE` |
| Fundo de item ativo | | `#E6F2F3` |

Cores de estado (provisórias, ajuste se precisar): perigo `#B3261E`, alerta `#955A00` e sucesso `#276F50` (alerta e sucesso foram escurecidos em relação ao rascunho original para atingir contraste 4,5:1).

Para **texto pequeno** em petróleo (links, itens ativos do menu, rótulos) use `--atlas-petrol-text` (`#226E7A`): o petróleo `#287C89` fica abaixo de 4,5:1 sobre o fundo de item ativo (`#E6F2F3`).

Uso:
- Fundos claros (branco e cinza suave) na maior parte da interface; azul-marinho para títulos, botões primários e menu escuro.
- Links e estados ativos em petróleo.
- **Turquesa e dourado são elementos gráficos** (filetes, ícones, destaques). Não usar para texto sobre fundo claro (contraste insuficiente).

## Tipografia
Inter (Google Fonts; no Next.js, `next/font/google`). Pesos 400, 500, 600 e 700. Texto de interface em Regular/Medium; títulos em SemiBold; logotipo em Bold.

## Componentes (diretrizes)
- Cartões brancos com borda de 1px `#E1E7EE`, cantos de 12 a 16px, sobre fundo `#F5F7FA`.
- Botão primário: fundo azul-marinho, texto branco. Secundário: contorno azul-marinho. Foco visível em turquesa.
- Menu lateral: claro (fundo branco, item ativo com fundo `#E6F2F3` e ícone petróleo) ou escuro (fundo azul-marinho, item ativo translúcido). Itens: Início, Escalas, Folgas, Avisos (e, depois, Trabalhos e Avaliações). Ícones de traço fino.
- Aparência institucional, limpa, com bastante espaço em branco.

## Interface (refinamento visual)
Mantém o aspecto minimalista, com mais fluidez:
- **Cantos e elevação:** cartões em `rounded-2xl` com sombra suave tingida de azul-marinho (`shadow-card`); realce ao passar o mouse (`shadow-realce`); painéis e janelas flutuantes com `shadow-flutuante`. Botões e campos em `rounded-lg`/`rounded-xl`.
- **Movimento:** uma curva (`--ease-suave`) e durações curtas (160 ms nos estados, 220 a 380 ms nas entradas). Páginas entram com fade e leve subida; janelas com escala e fundo desfocado; o menu abre com transição de altura. Tudo respeita `prefers-reduced-motion`.
- **Foco e campos:** foco turquesa visível em tudo; campos ganham borda petróleo e halo turquesa ao receber foco.
- **Fundo:** cinza suave com um brilho turquesa quase imperceptível no topo.
- **Login e primeiro acesso:** tela dividida (painel de marca em azul-marinho com o símbolo negativo como marca d agua e formulário limpo à direita); no celular, só o formulário. Campo de senha com botão para mostrar ou ocultar.
- **Avisos:** painel flutuante no Início, com cabeçalho em gradiente azul-marinho para petróleo e sino com contador; o sino toca uma vez quando há aviso não lido.

## Ativos (`brand/assets`)
- `simbolo/`: símbolo em PNG transparente, versões colorida (fundos claros), negativa (fundo azul-marinho) e monocromática, 512 a 2048 px.
- `favicon/`: `favicon.ico` e PNGs 16, 32, 48, 64, 256. Azulejo branco com o anel e a estrela.
- `app/`: `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, versões `maskable` e ícone de 1024 px.
- `menu-lateral/`: marca em 24 a 128 px. `menu-claro-*` para menu claro, `menu-escuro-*` para menu azul-marinho, `menu-azulejo-*` para os dois.

Limite: o símbolo é raster. Para impressão grande ou bordado será preciso vetorizar.

## Como ligar no projeto
Copie `favicon.ico`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` e `icon-512-maskable.png` para `public/`. No `<head>` (ou nos metadados do Next.js):

```html
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#17324D">
```

`site.webmanifest`:

```json
{"name":"Atlas","short_name":"Atlas","icons":[
 {"src":"/icon-192.png","sizes":"192x192","type":"image/png"},
 {"src":"/icon-512.png","sizes":"512x512","type":"image/png"},
 {"src":"/icon-512-maskable.png","sizes":"512x512","type":"image/png","purpose":"maskable"}],
 "theme_color":"#17324D","background_color":"#F5F7FA","display":"standalone"}
```

## Regras de uso do logotipo
- Logotipo completo a partir de 240 px de largura; abaixo disso, sem subtítulo ou só o símbolo.
- Versão colorida em fundos claros; negativa sobre azul-marinho. Não distorcer, não recolorir, não colocar sobre fundos com ruído.
- Mantenha uma margem livre ao redor do símbolo de pelo menos a largura da ponta Norte.
