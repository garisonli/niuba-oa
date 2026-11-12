# 牛爸文化 OA 系统 (niuba-oa)

牛爸文化 CRM/OA 一体化系统：客户管理 + 订单管理 + 财务记账。

FastAPI 后端 + React (Vite) 前端，Docker 单容器部署。

## 功能模块

- 客户管理 (CustomerList / 客户跟进)
- 订单管理 (OrderList / 订单详情)
- 财务记账 (CompanyLedger / 个人记账 / LedgerPage)
- 系统设置 (SettingsPage)

## 目录结构

```
├── backend/            FastAPI 后端 (Python)
│   └── app/
│       ├── main.py            入口 (uvicorn)
│       ├── database.py        SQLite 连接
│       ├── config.py        配置 (SECRET_KEY 等)
│       ├── core/              security (JWT) + seed (初始账号)
│       ├── auth/              登录/注册/用户模型
│       └── modules/           各业务模块路由
├── frontend/           React 前端 (Vite)
│   └── src/
│       ├── pages/             各页面
│       └── components/        通用组件
├── docs/               开发文档
├── Dockerfile          多阶段构建 (前端 build + 后端 serve)
├── docker-compose.yml  编排 (8001:8000, 挂载 data/ + uploads/)
└── .gitignore
```

## 技术栈

| 层 | 技术 |
|----|------|
| 后端 | FastAPI + SQLAlchemy + SQLite + JWT (OAuth2) |
| 前端 | React 18 + Vite + Ant Design (移动端优先) |
| 部署 | Docker (node:20-alpine build → python:3.11-slim serve) |

## 本地运行

### 1. 构建并启动

```bash
docker compose up -d --build
# 容器名 crm-app, 端口 8001 (容器内 8000)
```

### 2. 访问

- Web: `http://<你的IP>:8001/`
- 默认账号: `admin / admin123` (管理员)
- 数据持久化: `./data/crm.db` (SQLite) + `./uploads/` (上传文件)

## 环境变量 (docker-compose.yml)

| 变量 | 默认值 | 说明 |
|------|--------|------|
| DATABASE_URL | sqlite:////app/data/crm.db | 数据库路径 |
| SECRET_KEY | niuba-crm-secret-key-2024 | JWT 密钥 (生产务必改) |
| ACCESS_TOKEN_EXPIRE_MINUTES | 480 | token 有效期 |
| UPLOAD_DIR | /app/uploads | 上传目录 |

## 重要提示

- **SECRET_KEY 是硬编码默认值**，生产环境部署时务必用环境变量覆盖，否则 JWT 可被伪造
- 默认管理员账号 `admin/admin123` 首次启动会 seed 进数据库，登录后应立即改密码
- `data/` 和 `uploads/` 目录通过 volume 挂载持久化，不要提交到 git

## 文档

- `docs/牛爸文化OA系统开发说明书.md` — 系统架构 + 部署 + API 说明
- `docs/财务记账模块开发指南.md` — 记账模块详细设计

## 镜像

构建镜像: 由 `Dockerfile` 多阶段构建生成 (前端 node:20-alpine → 后端 python:3.11-slim)
本地构建: `docker compose build`
