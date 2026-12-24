from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import os

from app.database import init_db, migrate_db
from app.auth.routers import router as auth_router
from app.modules.crm.routers import router as crm_router
from app.core.seed import seed_demo_data

app = FastAPI(title="牛爸文化OA系统", version="1.0.0")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# GZip 压缩（静态文件+API 响应，减少穿透带宽）
app.add_middleware(GZipMiddleware, minimum_size=1000)

# ═══ API 路由（必须在 catch-all 之前注册）═══
app.include_router(auth_router)
app.include_router(crm_router)


@app.get("/api/health")
def health():
    return {"status": "ok", "version": "1.0.0"}


# ═══ 静态文件 ═══
# Uploads
upload_dir = os.getenv("UPLOAD_DIR", "/app/uploads")
os.makedirs(upload_dir, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=upload_dir), name="uploads")

# Serve frontend static files in production (when STATIC_DIR exists)
static_dir = os.getenv("STATIC_DIR")
if static_dir and os.path.isdir(static_dir):
    # Mount asset files
    assets_dir = os.path.join(static_dir, "assets")
    if os.path.isdir(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    # Catch-all: serve index.html for SPA routing
    @app.get("/{full_path:path}")
    async def serve_frontend(full_path: str):
        file_path = os.path.join(static_dir, full_path)
        if os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(static_dir, "index.html"))


@app.on_event("startup")
def startup():
    init_db()
    migrate_db()
    seed_demo_data()
