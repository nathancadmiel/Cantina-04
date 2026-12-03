# Imagem unica reutilizada pelos quatro processos Node da Cantina 04.
FROM node:24-alpine AS compilacao
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY gateway ./gateway
COPY services ./services
COPY shared ./shared
COPY database ./database
COPY --from=compilacao /app/dist ./dist
EXPOSE 8080 8081 8082 8083
CMD ["node", "gateway/index.js"]
