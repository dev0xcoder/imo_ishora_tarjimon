# ==================== 1-BOSQICH: FRONTEND BUILD (React + Vite) ====================
FROM node:20-alpine AS frontend-build

WORKDIR /app/frontend

# postinstall skripti MediaPipe WASM fayllarini nusxalaydi, shuning uchun scripts/ oldindan kerak
COPY frontend/package.json frontend/package-lock.json ./
COPY frontend/scripts ./scripts
RUN npm ci

COPY frontend/ ./
RUN node scripts/setup-mediapipe.mjs --wasm-only && npm run build


# ==================== 2-BOSQICH: BACKEND + STATIK SPA (FastAPI) ====================
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    IMO_STATIC_DIR=/app/frontend_dist

WORKDIR /app

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r backend/requirements.txt

COPY backend ./backend
COPY --from=frontend-build /app/frontend/dist ./frontend_dist

WORKDIR /app/backend

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
