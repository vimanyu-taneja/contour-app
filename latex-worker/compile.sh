#!/bin/bash
set -e

# Run pdflatex first pass
pdflatex -interaction=nonstopmode main.tex

# Run bibtex if .bib files exist
if ls *.bib &> /dev/null; then
    bibtex main || true
    # Run pdflatex twice more for proper citation resolution
    pdflatex -interaction=nonstopmode main.tex
    pdflatex -interaction=nonstopmode main.tex
fi
