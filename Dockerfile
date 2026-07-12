FROM node:20-alpine

# Cài thư viện native cần thiết cho better-sqlite3
RUN apk add --no-cache python3 make g++ sqlite

WORKDIR /app

# Copy package files trước để tận dụng Docker layer cache
COPY package*.json ./
RUN npm ci --production=false

# Copy toàn bộ source
COPY . .

# Build project
RUN npm run build

# Tạo thư mục data cho SQLite persistent storage
RUN mkdir -p /app/data

# Biến môi trường mặc định
ENV NODE_ENV=production
ENV PORT=5000
ENV DB_PATH=/app/data/sqlite.db

EXPOSE 5000

# Chạy app
CMD ["node", "dist/index.cjs"]
