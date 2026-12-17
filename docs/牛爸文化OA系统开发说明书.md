# 牛爸文化OA系统 — 开发说明书

> 版本：v1.0.0  
> 最后更新：2026-06-02  
> 项目路径：`/vol1/1000/crm-system/`

---

## 一、系统概述

牛爸文化OA系统是一套面向幼儿园/教育机构的客户管理与订单管理系统，部署在 NAS 上，通过 Docker Compose 运行。

### 核心功能模块

| 模块 | 状态 | 说明 |
|------|:----:|------|
| 客户管理 | ✅ 已上线 | 客户信息 CRUD、财务信息、版本说明、联系人 |
| 订单管理 | ✅ 已上线 | 订单创建/编辑/删除、明细行、到货验收、状态流转 |
| 系统设置 | ✅ 已上线 | 下拉选项管理、用户管理、密码修改 |
| 财务记账 | ✅ 已上线 | 公司/个人账本、收支记录 CRUD、年度统计图表、分类占比饼图 |
| 生产外包对接 | 📅 预留 | 待后续开发 |
| 库存管理 | 📅 预留 | 待后续开发 |
| 快递发货 | 📅 预留 | 待后续开发 |

---

## 二、技术架构

### 2.1 整体架构

```
┌─────────────────────────────────────────────────┐
│                  用户浏览器                        │
│   (Chrome/Edge 等，通过 frp 内网穿透访问)           │
└────────────────────┬────────────────────────────┘
                     │ HTTP (端口 8001)
                     ▼
┌──────────────────────────────────────────────────┐
│           Docker Container (crm-app)               │
│  ┌──────────────────────────────────────────────┐ │
│  │        FastAPI (Python 3.11)                  │ │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────────┐ │ │
│  │  │ Auth     │ │ CRM      │ │ Static Files │ │ │
│  │  │ 认证/权限 │ │ 客户/订单 │ │ 前端资源     │ │ │
│  │  └──────────┘ └──────────┘ └──────────────┘ │ │
│  │         │              │                      │ │
│  │         ▼              ▼                      │ │
│  │  ┌──────────────────────────────────────────┐ │ │
│  │  │         SQLite 数据库                      │ │ │
│  │  │         /app/data/crm.db                   │ │ │
│  │  └──────────────────────────────────────────┘ │ │
│  └──────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────┘
```

### 2.2 技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| 前端框架 | React | 19.x |
| 前端构建 | Vite | 8.x |
| UI 组件库 | Ant Design | 5.x |
| 路由 | React Router | 6.x |
| HTTP 客户端 | Axios | 1.x |
| 后端框架 | FastAPI | 0.115 |
| ORM | SQLAlchemy | 2.0 |
| 数据库 | SQLite | 3.x |
| 认证 | JWT (python-jose) | |
| 密码加密 | passlib + bcrypt | |
| 容器化 | Docker / Docker Compose | |
| 基础镜像 | Python 3.11-slim | |

---

## 三、项目结构

```
/vol1/1000/crm-system/
├── docker-compose.yml          # Docker 编排文件
├── Dockerfile                   # 多阶段构建（前端+后端）
├── .gitignore
│
├── backend/                     # 后端代码
│   ├── Dockerfile               # 后端单独构建
│   ├── requirements.txt         # Python 依赖
│   └── app/
│       ├── main.py              # FastAPI 入口
│       ├── config.py            # 配置（数据库、密钥等）
│       ├── database.py          # 数据库连接
│       │
│       ├── auth/                # 认证模块
│       │   ├── models.py        # User 模型
│       │   ├── schemas.py       # Pydantic 请求/响应模型
│       │   └── routers.py       # 认证 API 路由
│       │
│       ├── core/                # 公共工具
│       │   ├── security.py      # JWT、密码哈希、权限校验
│       │   └── seed.py          # 种子数据初始化
│       │
│       └── modules/
│           ├── __init__.py
│           └── crm/             # CRM 模块
│               ├── models.py    # Customer/Order/OrderItem 模型
│               ├── schemas.py   # Pydantic 模型
│               └── routers.py   # CRUD API 路由
│
├── frontend/                    # 前端代码
│   ├── Dockerfile               # 前端单独构建
│   ├── nginx.conf               # Nginx 配置（备用）
│   ├── vite.config.js           # Vite 配置
│   ├── package.json
│   ├── index.html
│   └── src/
│       ├── main.jsx             # 入口
│       ├── App.jsx              # 路由配置
│       ├── services/
│       │   └── api.js           # API 调用封装
│       ├── layouts/
│       │   └── MainLayout.jsx   # 主布局（侧边栏+顶栏）
│       └── pages/
│           ├── LoginPage.jsx    # 登录页
│           ├── CustomerList.jsx # 客户列表
│           ├── CustomerDetail.jsx # 客户详情/编辑
│           ├── OrderList.jsx    # 订单列表
│           ├── OrderDetail.jsx  # 订单详情/编辑
│           └── SettingsPage.jsx # 系统设置
│
├── frontend-dist/               # 前端构建产物（挂载到容器）
├── uploads/                     # 上传文件存储
└── data/                        # SQLite 数据库文件存储
```

---

## 四、数据库设计

### 4.1 表结构

#### customers（客户表）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PK | 主键 |
| code | VARCHAR(50) | 客户编号（自动生成：YYYYMMDD + 5位序号） |
| name | VARCHAR(200) | 客户名称 |
| category | VARCHAR(50) | 客户类别（幼儿园/家长/合作伙伴） |
| source | VARCHAR(50) | 客户来源（线上/线下） |
| phone | VARCHAR(50) | 办公电话 |
| address | TEXT | 客户地址 |
| tax_id | VARCHAR(100) | 纳税人识别号 |
| invoice_title | VARCHAR(200) | 开票抬头 |
| invoice_amount | FLOAT | 实际开票金额 |
| finance_notes | TEXT | 财务其他说明 |
| cover_type | VARCHAR(50) | 封面类型（铁圈封面/精装A4封面等） |
| cover_name | VARCHAR(100) | 封面名称（慢慢长大/我这样长大等） |
| font_type | VARCHAR(50) | 套字类型（黑色文字/库存封面等） |
| custom_notes | TEXT | 定制说明 |
| attachments | TEXT | 附件（JSON数组，含URL和文件名） |
| created_at | DATETIME | 创建时间 |
| updated_at | DATETIME | 更新时间 |

#### customer_contacts（客户联系人表）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PK | 主键 |
| customer_id | INTEGER FK | 关联客户 |
| name | VARCHAR(100) | 联系人姓名 |
| wangwang | VARCHAR(100) | 旺旺号 |
| wechat | VARCHAR(100) | 微信号 |
| phone | VARCHAR(50) | 手机 |
| address | TEXT | 收件地址 |

#### orders（订单表）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PK | 主键 |
| order_date | DATE | 下单日期 |
| customer_id | INTEGER FK | 关联客户（可空） |
| wangwang | VARCHAR(100) | 客户旺旺号 |
| cover_type | VARCHAR(50) | 封面类型 |
| cover_name | VARCHAR(100) | 封面名称 |
| font_type | VARCHAR(50) | 套字类型 |
| font_position_special | VARCHAR(50) | 套字位置是否特殊（正常/特殊/不套字） |
| total_quantity | INTEGER | 封面张数（明细行数量自动汇总） |
| extra_notes | TEXT | 其他补充说明（联动客户定制说明） |
| cover_design_file | VARCHAR(500) | 封面效果图路径 |
| expected_delivery_date | DATE | 预计交货日期 |
| delivery_notes | TEXT | 到货验收 |
| status | VARCHAR(20) | 状态（pending/production/shipped/done） |
| created_at | DATETIME | 创建时间 |
| updated_at | DATETIME | 更新时间 |

#### order_items（订单明细表）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PK | 主键 |
| order_id | INTEGER FK | 关联订单 |
| term_type | VARCHAR(50) | 学制规格（一学期/一年/三年一本等） |
| class_name | VARCHAR(50) | 班级（小班上/中班下/大班等） |
| cover_color | VARCHAR(50) | 封面颜色 |
| quantity | INTEGER | 数量 |

#### option_configs（下拉选项配置表）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PK | 主键 |
| category | VARCHAR(50) | 选项分类 |
| label | VARCHAR(100) | 显示名称 |
| parent_category | VARCHAR(50) | 父级分类 |
| parent_label | VARCHAR(100) | 父级选项名称 |
| sort_order | INTEGER | 排序 |
| is_active | INTEGER | 是否启用 |

#### users（用户表）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PK | 主键 |
| username | VARCHAR(50) | 用户名 |
| hashed_password | VARCHAR(255) | 密码哈希 |
| display_name | VARCHAR(50) | 显示名称 |
| role | VARCHAR(20) | 角色（admin/employee） |
| is_active | BOOLEAN | 是否启用 |

### 4.2 下拉选项分类

| 分类(category) | 说明 | 选项示例 |
|----------------|------|---------|
| customer_category | 客户类别 | 幼儿园 / 家长 / 合作伙伴 |
| customer_source | 客户来源 | 线上 / 线下 |
| cover_type | 封面类型 | 铁圈封面 / 精装A4封面 / 精装大本封面 / 精装大A4封面 / 文件夹封面 |
| cover_name | 封面名称 | 慢慢长大 / 我这样长大 / 成长足迹 / 快乐成长 / 定制款封面 / 我在长大 / 幼儿成长档案 / 成长记录册 |
| font_type | 套字类型 | 黑色文字 / 库存封面 / 印刷定制库存 / 印刷定制 / 彩色LOGO加文字 |
| font_position | 套字位置 | 正常 / 特殊 / 不套字 |
| term_type | 学制规格 | 一学期 / 一年 / 三年一本 / 两年一本 / 定制设计 / 毕业纪念册 / 自选内页 / 通用无班级 |
| class_name | 班级 | 按学制规格分组（详见学制-班级对照表） |
| cover_color | 封面颜色 | 绿色 / 蓝色 / 粉色/红色 / 黄色/橘色 / 按设计 / 紫色 / 太阳花 / 通用无班级 |
| order_status | 订单状态 | 待备货 / 生产中 / 已发货 / 已完成 |

### 4.3 学制规格 → 班级 对照关系

| 学制规格 | 可选班级 |
|---------|----------|
| 一学期 | 小班上 / 小班下 / 中班上 / 中班下 / 大班上 / 大班下 / 托班上 / 托班下 / 学前班上 / 学前班下 |
| 一年 | 小班 / 中班 / 大班 / 托班 / 学前班 |
| 三年一本 | 小中大班 |
| 两年一本 | 中大班 |
| 定制设计 | 不分年龄 |
| 毕业纪念册 | 11张纸 / 铁圈8张纸 |
| 自选内页 | 按备注 |
| 通用无班级 | 无班级 / 20张无主题 / 20张有主题 / 亲子班 / 教师成长档案 |

---

## 五、API 接口文档

### 5.1 认证

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/auth/login` | 登录 | 公开 |
| GET | `/api/auth/me` | 获取当前用户 | 登录用户 |
| POST | `/api/auth/users` | 创建用户 | 管理员 |
| GET | `/api/auth/users` | 用户列表 | 管理员 |
| PUT | `/api/auth/password` | 修改密码 | 登录用户 |
| DELETE | `/api/auth/users/{id}` | 删除用户 | 管理员 |
| PUT | `/api/auth/users/{id}/password` | 管理员重置密码 | 管理员 |

### 5.2 客户

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/crm/customers` | 客户列表（分页） | 管理员 |
| GET | `/api/crm/customers/brief` | 客户简要列表（下拉用） | 登录用户 |
| GET | `/api/crm/customers/{id}` | 客户详情 | 管理员 |
| POST | `/api/crm/customers` | 新增客户 | 管理员 |
| PUT | `/api/crm/customers/{id}` | 更新客户 | 管理员 |
| DELETE | `/api/crm/customers/{id}` | 删除客户（订单解除关联） | 管理员 |
| POST | `/api/crm/customers/batch-delete` | 批量删除客户 | 管理员 |
| GET | `/api/crm/export/customers` | 导出客户数据 | 管理员 |

### 5.3 订单

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/crm/orders` | 订单列表（分页+筛选） | 登录用户 |
| GET | `/api/crm/orders/{id}` | 订单详情 | 登录用户 |
| POST | `/api/crm/orders` | 新增订单 | 管理员 |
| PUT | `/api/crm/orders/{id}` | 更新订单 | 管理员 |
| DELETE | `/api/crm/orders/{id}` | 删除订单 | 管理员 |
| POST | `/api/crm/orders/batch-delete` | 批量删除订单 | 管理员 |
| PATCH | `/api/crm/orders/{id}/status` | 更新订单状态 | 登录用户 |
| PATCH | `/api/crm/orders/{id}/delivery-notes` | 更新到货验收 | 登录用户 |
| GET | `/api/crm/export/orders` | 导出订单数据 | 管理员 |

**订单列表筛选参数：**
- `search` — 搜索客户名/旺旺号
- `customer_id` — 按客户筛选
- `status` — 按状态筛选
- `cover_type` — 按封面类型筛选
- `font_type` — 按套字类型筛选
- `date_from` / `date_to` — 按日期范围筛选
- `skip` / `limit` — 分页

### 5.4 选项配置

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/crm/options/{category}` | 获取选项列表 | 登录用户 |
| POST | `/api/crm/options` | 添加选项 | 管理员 |
| DELETE | `/api/crm/options/{id}` | 删除选项 | 管理员 |

### 5.5 文件上传

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/crm/upload` | 上传附件（图片/PDF） | 管理员 |

### 5.6 通用

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/health` | 健康检查 |

### 5.7 分页响应格式

```json
{
  "items": [...],
  "total": 1899
}
```

---

### 5.7 财务记账

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/crm/ledger/options/{ledger_type}` | 获取分类选项树 |
| GET | `/api/crm/ledger/records` | 记账记录列表（分页+筛选） |
| POST | `/api/crm/ledger/records` | 新增记录 |
| PUT | `/api/crm/ledger/records/{id}` | 更新记录 |
| DELETE | `/api/crm/ledger/records/{id}` | 删除单条 |
| POST | `/api/crm/ledger/records/batch-delete` | 批量删除 |
| GET | `/api/crm/ledger/stats/{ledger_type}/yearly` | 年度月度收支走势 |
| GET | `/api/crm/ledger/stats/{ledger_type}/category` | 分类统计（含占比） |

**分类选项筛选参数：** `?year=2026`, `?record_type=expense`

详细信息参见 `知识库03/财务记账模块开发指南.md`。

---

## 六、权限体系

### 角色

| 角色 | 说明 |
|------|------|
| admin | 管理员，拥有所有权限 |
| employee | 普通员工，仅可查看订单列表、修改订单状态和到货验收 |

### 权限矩阵

| 功能 | 管理员 | 普通员工 |
|------|:------:|:--------:|
| 客户管理（增删改查导出） | ✅ | ❌ |
| 订单列表查看 | ✅ | ✅ |
| 订单状态修改 | ✅ | ✅ |
| 到货验收填写 | ✅ | ✅ |
| 新增/编辑/删除订单 | ✅ | ❌ |
| 导出订单 | ✅ | ❌ |
| 系统设置（选项/用户管理） | ✅ | ❌ |

---

## 七、部署指南

### 7.1 前置条件

- 已安装 Docker 和 Docker Compose
- 已配置 frp 内网穿透（可选，需外网访问时）

### 7.2 首次部署

```bash
cd /vol1/1000/crm-system
docker compose up -d
```

服务启动后访问：`http://NAS_IP:8001`

### 7.3 默认账号

| 用户名 | 密码 | 角色 |
|--------|------|------|
| admin | admin123 | 管理员 |
| admin2 | admin123 | 管理员 |

### 7.4 更新部署

#### 仅更新前端代码

```bash
cd /vol1/1000/crm-system/frontend
npm run build
rm -rf /vol1/1000/crm-system/frontend-dist/*
cp -r dist/. /vol1/1000/crm-system/frontend-dist/
docker restart crm-app
```

#### 更新后端代码

```bash
# 同步到运行中的容器
docker cp backend/app/auth/routers.py crm-app:/app/app/auth/routers.py
docker cp backend/app/auth/schemas.py crm-app:/app/app/auth/schemas.py
docker cp backend/app/modules/crm/routers.py crm-app:/app/app/modules/crm/routers.py
docker cp backend/app/modules/crm/schemas.py crm-app:/app/app/modules/crm/schemas.py
docker cp backend/app/main.py crm-app:/app/app/main.py
docker restart crm-app
```

#### 完整重建（包含前端+后端）

```bash
cd /vol1/1000/crm-system
docker compose build && docker compose up -d
```

### 7.5 数据持久化

| 宿主机路径 | 容器内路径 | 说明 |
|-----------|-----------|------|
| `./data/` | `/app/data/` | SQLite 数据库文件 |
| `./uploads/` | `/app/uploads/` | 上传的封面效果图/附件 |
| `./frontend-dist/` | `/app/static/` | 前端构建产物 |

### 7.6 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| DATABASE_URL | `sqlite:////app/data/crm.db` | 数据库连接串 |
| SECRET_KEY | (需自行修改) | JWT 签名密钥 |
| ACCESS_TOKEN_EXPIRE_MINUTES | 480 | Token 过期时间（分钟） |
| UPLOAD_DIR | `/app/uploads` | 上传文件存储路径 |
| STATIC_DIR | `/app/static` | 前端静态文件路径 |

---

## 八、数据导入

### 8.1 客户数据导入

从 Excel 导入客户数据（去重，保留首次出现的记录），映射关系：

| Excel 列名 | 数据库字段 | 说明 |
|-----------|-----------|------|
| 客户名称 | name | 必填 |
| 客户类别 | category | |
| 客户来源 | source | |
| 办公电话 | phone | |
| 幼儿园地址 | address | |
| 纳税人识别号 | tax_id | |
| 开票抬头 | invoice_title | |
| 实际开票金额 | invoice_amount | |
| 其他说明 | finance_notes | |
| 所购产品列表.产品名称 | cover_name | |
| 所购产品列表.版本 | cover_type | |
| 所购产品列表.学制 | font_type | |
| 定制说明 | custom_notes | |
| 上传附件 | attachments | OSS 链接，存为 JSON 数组 |
| 姓名/旺旺号/微信号/手机/收件地址 | customer_contacts | 联系人 |

### 8.2 订单数据导入

订单表中同一客户可能出现多次（多笔历史订单）。订单通过客户名关联客户表，匹配不到的自动创建客户记录（「通货/现货/通用」类名称除外）。

---

## 九、常见问题

### 9.1 前端白屏

常见原因：`Space` / `Modal` 等组件忘记 import。检查控制台报错，补全 import 即可。

### 9.2 改密 API 返回 405

原因：容器内的后端代码未同步。使用 `docker cp` 同步最新的 `auth/routers.py` 和 `auth/schemas.py`。

### 9.3 `docker compose up -d` 后文件丢失

`docker compose up -d` 会从镜像重建容器，之前 `docker cp` 进去的文件会被覆盖。务必重新同步后端文件或重新 build 镜像。

### 9.4 页面无法打开

- 检查容器是否运行：`docker ps | grep crm`
- 检查端口是否监听：`ss -tlnp | grep 8001`
- 检查防火墙是否放行端口 8001
- 尝试从 NAS 本机访问：`curl http://127.0.0.1:8001/`

---

## 十、后续开发计划

### 模块规划（已预留代码位置）

```
backend/app/modules/
├── crm/           # ✅ 已完成（客户+订单）
├── accounting/    # ✅ 已上线（路由集成在 crm/routers.py 内）
├── production/    # 📅 生产外包对接
├── inventory/     # 📅 库存管理
└── shipping/      # 📅 快递发货记录
```

### 架构说明

所有模块共用：
- 统一登录认证（JWT）
- 统一权限体系（admin / employee）
- 同一 Docker Compose 启动
- 前端侧边栏导航统一集成

---

## 十一、维护备注

- 数据库文件：`/vol1/1000/crm-system/data/crm.db`（SQLite）
- 上传文件目录：`/vol1/1000/crm-system/uploads/`
- 日志：通过 `docker logs crm-app` 查看
- 前端构建产物目录：`/vol1/1000/crm-system/frontend-dist/`（挂载到容器内 `/app/static/`）
- 首次启动自动初始化种子数据（账号、下拉选项）
- 头像/附件上传到 `uploads/` 目录，通过 `/uploads/` 路径访问
