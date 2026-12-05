FROM node:24-alpine

WORKDIR /app
ENV LETTERRONDE_HOST=0.0.0.0 \
    LETTERRONDE_PORT=8101

COPY server.mjs game.mjs puzzle.mjs index.html style.css manifest.webmanifest Licenties.md ./
COPY files/Speelwoorden.txt files/Woordenlijst.txt ./files/
COPY icons/ ./icons/

USER node
EXPOSE 8101
CMD ["node", "server.mjs"]
