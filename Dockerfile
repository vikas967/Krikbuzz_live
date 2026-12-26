FROM node:24-bookworm-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build
RUN npm prune --omit=dev

ENV HOST=0.0.0.0
ENV PORT=3000
ENV DATABASE_PATH=/app/data/krikbuzz.sqlite

EXPOSE 3000

CMD ["npm", "start"]