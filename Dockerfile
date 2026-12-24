# Stage 1: Build frontend
FROM node:20-alpine AS frontend-build
WORKDIR /app
COPY frontend/package*.json ./
RUN npm install --no-audit --no-fund
COPY frontend/ .
RUN npm run build && mv dist static

# Stage 2: Build backend + serve
FROM python:3.11-slim
WORKDIR /app

# Copy frontend build
COPY --from=frontend-build /app/static /app/static

# Install backend dependencies
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -i https://pypi.tuna.tsinghua.edu.cn/simple -r requirements.txt

# Copy backend code
COPY backend/ .

# Environment
ENV STATIC_DIR=/app/static

# Mount points for persistent data
VOLUME ["/app/data", "/app/uploads"]

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
