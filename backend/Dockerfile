FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY index.js ./
COPY src ./src
COPY scripts/instalar.js scripts/catalogos.js ./scripts/
ENV NODE_ENV=production
USER node
EXPOSE 3001
CMD ["node", "index.js"]
