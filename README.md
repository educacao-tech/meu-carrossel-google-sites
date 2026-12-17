# Carrossel de Notícias — SME Batatais

Carrossel responsivo de notícias, avisos e comunicados da **Secretaria Municipal de Educação de Batatais**, projetado para incorporação no Google Sites via GitHub Pages.

## Recursos principais
- Sincronização automática de notícias com o portal (`educacao-tech.github.io/noticias_2025/news.json`) via GitHub Actions (duas vezes ao dia).
- Filtros por categoria, priorização de notícias em destaque (`featured`), modal de prévia rápida com galeria de fotos e navegação por teclado/setas.
- Compartilhamento rápido (WhatsApp, copiar link e Web Share API em dispositivos móveis).
- Cache inteligente (`localStorage` + Service Worker) e ajuste automático de altura para iframes do Google Sites.

## Comandos locais

```powershell
# Iniciar servidor local para visualizar o carrossel
npm start

# Sincronizar manualmente as notícias, extrair imagens Base64 e atualizar og:image
npm run sync
```

## Parâmetros de personalização pela URL

Você pode personalizar o carrossel diretamente na URL incorporada no Google Sites:

| Parâmetro | Valores | Descrição |
| --- | --- | --- |
| `theme` | `light`, `dark` | Força tema claro ou escuro (sem o parâmetro, segue o sistema do visitante). |
| `category` | Nome da categoria (ex: `Matrículas`, `Pedagógico`) | Abre o carrossel já filtrado na categoria informada (ignora acentos e maiúsculas). |
| `limit` | Número (ex: `10`) ou `all` | Define o limite máximo de slides exibidos (padrão: `6`). |
| `filters` | `0` ou `false` | Oculta a barra de filtros por categoria. |
| `autoplay` | `0` ou `false` | Inicia o carrossel pausado. |
| `news` | `ID` da notícia no `news.json` | Abre o carrossel diretamente posicionado na notícia e exibe o modal de leitura. |

### Atalhos de teclado
- `←` / `→` — Navega entre os slides (e entre notícias dentro do modal).
- `Espaço` — Pausa ou retoma o autoplay quando o carrossel está em foco.
- `/` — Abre e foca instantaneamente o campo de busca rápida.
- `ESC` — Fecha a busca, o lightbox ou o modal de leitura.

### Exemplos de incorporação

```text
https://educacao-tech.github.io/meu-carrossel-google-sites/?theme=light
https://educacao-tech.github.io/meu-carrossel-google-sites/?theme=light&category=Matriculas&limit=10
https://educacao-tech.github.io/meu-carrossel-google-sites/?theme=light&filters=0&autoplay=0
```
