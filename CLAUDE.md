# graphify — grafo de conocimiento del proyecto

Este proyecto usa graphify para mantener un grafo de conocimiento queryable (código + docs). Los outputs viven en `graphify-out/`.

## Comandos útiles

| Comando | Qué hace |
|---------|----------|
| `graphify .` | Construye (o reconstruye) el grafo completo desde cero |
| `graphify . --update` | Re-extrae solo archivos nuevos o modificados (incremental, rápido) |
| `graphify query "<pregunta>"` | Recorre el grafo existente (BFS, sin reconstruir) |
| `graphify def <Nombre>` | Dónde está definido un símbolo (`file:line`) |
| `graphify callers <Nombre>` | Quién llama a un símbolo |
| `graphify chain <Desde> <Hasta>` | Ruta de llamadas entre dos símbolos |
| `graphify outline <archivo>` | Símbolos de un archivo con líneas |

## Flujo recomendado por chat nuevo

1. **Al empezar:** `graphify . --update` (mantiene el grafo al día).
2. **Para explorar:** `graphify query "<pregunta>"` o los comandos `def`/`callers`/`chain`.
3. **Tras editar código:** `graphify . --update` antes de terminar la sesión.

## Outputs en `graphify-out/`

- `graph.html` — grafo interactivo (abre en el navegador, sin servidor)
- `GRAPH_REPORT.md` — informe de auditoría (God Nodes, Surprising Connections, Preguntas sugeridas)
- `graph.json` — datos crudos del grafo (GraphRAG-ready)
- `cost.json` — historial de tokens

> `graphify-out/` se escribe en el working tree. Si no quieres que aparezca en `git status`, agrégalo a `.gitignore`.

## Notas

- No necesita API key para código (extracción estructural AST). Para semántica de docs/imágenes, opcional `GEMINI_API_KEY`.
- Si el grafo parece incompleto tras borrar archivos, usa `graphify . --force`.
- Algunos chunks semánticos pueden quedar pendientes tras una corrida; `graphify . --update` los recupera.
