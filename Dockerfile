FROM node:20-alpine

WORKDIR /app

# Cài thêm Python nhẹ để youtube-dl không bị lỗi
RUN apk add --no-cache python3

# Copy package files trước để tận dụng Docker layer cache
COPY package*.json ./
ENV YOUTUBE_DL_SKIP_PYTHON_CHECK=1
RUN npm install

# Copy toàn bộ source
COPY . .

# Build project (Giới hạn RAM Node ở 400MB. Đã tắt nén Esbuild nên phần RAM còn lại đủ cho OS)
ENV NODE_OPTIONS="--max-old-space-size=400"
ENV RENDER="true"
RUN npm run build

# Biến môi trường production
ENV NODE_ENV=production

# Expose port (Render sẽ tự inject PORT)
EXPOSE 10000

# Chạy db:push để tạo bảng rồi mới khởi động server
CMD ["sh", "-c", "npm run db:push && node dist/index.cjs"]
