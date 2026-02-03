FROM texlive/texlive:latest

WORKDIR /work

# Copy compilation script
COPY compile.sh /compile.sh
RUN chmod +x /compile.sh

# Run the compilation script which handles bibtex
CMD ["/compile.sh"]

