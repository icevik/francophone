FROM node:20-bookworm-slim
WORKDIR /app

COPY package*.json ./
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install

COPY prisma ./prisma
RUN npx prisma generate || true

COPY src ./src
EXPOSE 4000
CMD ["npm", "start"]
