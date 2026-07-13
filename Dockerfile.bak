FROM node:20-alpine

WORKDIR /app

# Copy package files trước để tận dụng Docker layer cache
COPY package*.json ./
ENV YOUTUBE_DL_SKIP_PYTHON_CHECK=1
RUN npm install

# Copy toàn bộ source
COPY . .

# Build project
RUN npm run build

# Biến môi trường mặc định cho Google Cloud Run
ENV NODE_ENV=production
# Cloud Run sẽ tự động cung cấp biến PORT (mặc định 8080)
ENV PORT=8080

EXPOSE 8080

# Chạy app
CMD ["node", "dist/index.cjs"]
