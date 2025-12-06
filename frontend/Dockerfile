## Frontend - Production build with Nginx

# 1) Build stage
FROM node:18-alpine AS build
WORKDIR /app

# Build args for Vite environment variables
ARG VITE_BACKEND_HTTP_URL=http://localhost:7777
ARG VITE_BACKEND_WS_URL=ws://localhost:7777

# Set as environment variables for build
ENV VITE_BACKEND_HTTP_URL=$VITE_BACKEND_HTTP_URL
ENV VITE_BACKEND_WS_URL=$VITE_BACKEND_WS_URL

COPY package*.json ./
RUN npm ci

COPY . .
# Build static assets
RUN npm run build

# 2) Runtime stage (Nginx)
FROM nginx:alpine

# Copy built assets to nginx html directory
COPY --from=build /app/dist /usr/share/nginx/html

# Default Nginx config already serves static files from /usr/share/nginx/html
EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
