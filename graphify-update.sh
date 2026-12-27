#!/usr/bin/env bash
# Auto-actualiza el grafo graphify de este proyecto.
# Ejecutar al inicio de cada chat/sesión para mantener graphify-out/ al día.
# Reutilizable: copiar a cualquier proyecto.
#
# Comportamiento:
#   1. Intenta `graphify . --update` (código + semántica de docs/imágenes).
#   2. Si falta API key para la semántica, hace fallback a `--code-only`
#      (mantiene el grafo de código al día; los nodos semánticos previos se
#      conservan porque --update preserva nodos fuera del scope del run).
#
# Requisitos: graphify instalado (uv tool install graphifyy).
# Opcional: GEMINI_API_KEY / GOOGLE_API_KEY / ANTHROPIC_API_KEY / OPENAI_API_KEY
#           para extracción semántica de documentos e imágenes.

set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v graphify >/dev/null 2>&1; then
    echo "ERROR: graphify no está instalado. Instala con: uv tool install graphifyy"
    exit 1
fi

echo "=== graphify auto-update: $(date) ==="
echo "Proyecto: $SCRIPT_DIR"

# Intento 1: completo (código + semántica). Requiere API key para docs/imágenes.
if graphify . --update 2>/tmp/graphify-update.err; then
    echo "=== graphify auto-update completo OK ==="
else
    rc=$?
    err=$(cat /tmp/graphify-update.err)
    if echo "$err" | grep -qi "no LLM API key\|API key"; then
        echo "AVISO: falta API key para semántica de docs/imágenes. Usando --code-only..."
        echo "       (Para semántica completa, exporta GEMINI_API_KEY/GOOGLE_API_KEY/ANTHROPIC_API_KEY/OPENAI_API_KEY)"
        if graphify . --update --code-only 2>/tmp/graphify-update-code.err; then
            echo "=== graphify auto-update (código solamente) OK ==="
        else
            echo "ERROR: --code-only también falló:"
            cat /tmp/graphify-update-code.err
            exit 1
        fi
    else
        echo "ERROR: graphify . --update falló:"
        cat /tmp/graphify-update.err
        exit $rc
    fi
fi

echo "Outputs en: $SCRIPT_DIR/graphify-out/"
echo "  graph.html       - grafo interactivo (abre en el navegador)"
echo "  GRAPH_REPORT.md  - informe de auditoría"
echo "  graph.json       - datos del grafo (GraphRAG-ready)"
