# ConceptForge — 智能学术论文交互式实验生成平台

前后端分离架构的学术论文交互式实验生成平台。

## 技术栈

| 层   | 技术                                                         |
| ---- | ------------------------------------------------------------ |
| 前端 | React 19 · TypeScript · Vite · Tailwind CSS v4 · shadcn/ui · ECharts   |
| 后端 | Python · FastAPI · Pydantic v2 · SQLAlchemy 2 · SQLite       |

## 目录结构

```
ConceptForge/
├── frontend/                      # 前端（React + Vite）
│   ├── src/
│   │   ├── api/                   # 后端 API 调用封装（fetch + 统一响应解析）
│   │   ├── pages/                 # 页面组件（与路由一一对应）
│   │   ├── components/
│   │   │   ├── ui/                # 基础 UI 组件（shadcn 风格，可用 CLI 继续添加）
│   │   │   ├── layout/            # 整体布局（侧边栏 / 顶栏）
│   │   │   └── common/            # 通用组件（空状态 / 项目卡片 / 新建弹窗等）
│   │   ├── hooks/                 # 自定义 React Hooks（useTheme / useProjects 等）
│   │   ├── lib/                   # shadcn/ui 工具函数（cn）
│   │   ├── utils/                 # 前端通用工具函数
│   │   ├── types/                 # TypeScript 类型定义
│   │   ├── assets/                # 图片等静态资源
│   │   ├── App.tsx                # 路由配置
│   │   ├── main.tsx               # 应用入口
│   │   └── index.css              # Tailwind 入口 + shadcn 主题变量
│   ├── vite.config.ts             # Vite 配置（含 /api → 后端代理）
│   ├── components.json            # shadcn/ui CLI 配置
│   └── .env.example
├── backend/                       # 后端（FastAPI）
│   ├── app/
│   │   ├── api/v1/                # API 路由（按模块拆分，注册到 router.py）
│   │   ├── models/                # SQLAlchemy ORM 模型与数据库连接
│   │   ├── schemas/               # Pydantic 请求/响应模型
│   │   ├── services/              # 业务逻辑层
│   │   ├── config/                # 应用配置（pydantic-settings）
│   │   ├── utils/                 # 后端通用工具
│   │   └── main.py                # FastAPI 入口（生命周期、CORS、路由挂载）
│   ├── ues.schema.json            # UES 规范 JSON Schema（由 Pydantic 模型生成）
│   ├── examples/                  # UES 示例文件
│   ├── scripts/                   # 工具脚本（生成 Schema / 校验 UES 文件）
│   ├── requirements.txt
│   └── .env.example
├── .gitignore
└── README.md
```

## 快速开始

### 1. 启动后端（端口 8000）

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux / macOS:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env    # 可选；Windows 用 copy .env.example .env
uvicorn app.main:app --reload
```

- 交互式 API 文档（Swagger）：<http://127.0.0.1:8000/docs>
- 健康检查：<http://127.0.0.1:8000/health>
- 首次启动自动创建 SQLite 数据库：`backend/conceptforge.db`

### 2. 启动前端（端口 5173）

```bash
cd frontend
npm install
npm run dev
```

访问 <http://localhost:5173>。开发模式下 `/api` 请求由 Vite 代理转发到后端 `http://127.0.0.1:8000`，无需处理跨域。

### 3. 添加 shadcn/ui 组件

```bash
cd frontend
npx shadcn@latest add button card dialog ...
```

组件会生成到 `src/components/ui/`，并自动更新依赖与主题变量。

## 环境变量

| 文件           | 变量                | 默认值                                       | 说明                         |
| -------------- | ------------------- | -------------------------------------------- | ---------------------------- |
| backend/.env   | `APP_NAME`          | `ConceptForge API`                           | 应用名称                     |
| backend/.env   | `API_V1_PREFIX`     | `/api/v1`                                    | API 版本前缀                 |
| backend/.env   | `DATABASE_URL`      | `sqlite:///./conceptforge.db`                | 数据库连接地址               |
| backend/.env   | `CORS_ORIGINS`      | `["http://localhost:5173", "http://127.0.0.1:5173"]` | 允许跨域来源（JSON 数组） |
| backend/.env   | `DEEPSEEK_API_KEY`  | `""` | DeepSeek API Key（不配置则自动降级为规则提取） |
| backend/.env   | `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | DeepSeek API 地址 |
| backend/.env   | `DEEPSEEK_MODEL`    | `deepseek-chat` | DeepSeek 模型名称 |
| frontend/.env  | `VITE_API_BASE_URL` | `/api`                                       | 前端请求 API 的基础路径      |

所有后端配置项均有默认值，复制 `.env.example` 为 `.env` 后可自行覆盖。

## 已实现接口（API v1）

统一响应格式：`{"code": 200, "message": "success", "data": ...}`；发生错误时 `code` 与 HTTP 状态码一致（如 404 / 422），`data` 为 `null`。

| 方法   | 路径                          | 说明                                             |
| ------ | ----------------------------- | ------------------------------------------------ |
| POST   | `/api/v1/projects`            | 创建项目（自动校验所属用户存在）                 |
| GET    | `/api/v1/projects`            | 项目分页列表，支持 `user_id` / `page` / `page_size` 参数 |
| GET    | `/api/v1/projects/{project_id}` | 项目详情                                       |
| PUT    | `/api/v1/projects/{project_id}` | 更新项目（`name` / `type`，至少提供一个）      |
| DELETE | `/api/v1/projects/{project_id}` | 删除项目                                       |
| POST   | `/api/v1/projects/{project_id}/documents` | 上传 PDF 论文（后台自动解析章节）       |
| GET    | `/api/v1/projects/{project_id}/documents` | 项目文档列表（含解析状态）              |
| GET    | `/api/v1/documents/{document_id}`         | 文档详情（解析状态轮询）                |
| GET    | `/api/v1/documents/{document_id}/sections` | 章节列表（按标题层级拆分的结果）       |
| POST   | `/api/v1/projects/{project_id}/concepts/extract` | 触发概念提取（后台，DeepSeek 失败自动降级） |
| GET    | `/api/v1/projects/{project_id}/concepts/extraction` | 最新提取任务状态（轮询）           |
| GET    | `/api/v1/projects/{project_id}/concepts` | 概念列表（含原文依据与页码）              |
| GET    | `/api/v1/projects/{project_id}/concepts/relations` | 概念关系列表（含两端名称）          |
| POST   | `/api/v1/documents/{document_id}/analysis` | 触发实验类型识别与可生成性分析（后台，DeepSeek 失败自动降级） |
| GET    | `/api/v1/documents/{document_id}/analysis` | 最新分析报告（评分、缺失参数、简化标注） |
| POST   | `/api/v1/documents/{document_id}/experiments/generate` | 触发实验自动生成（方案设计 → UES → Schema 校验） |
| GET    | `/api/v1/documents/{document_id}/experiments/generation` | 最新生成任务（设计稿 + UES 草稿） |
| POST   | `/api/v1/documents/{document_id}/experiments/confirm` | 确认创建实验（UES 校验，自动触发验证） |
| GET    | `/api/v1/projects/{project_id}/experiments` | 项目实验列表 |
| GET    | `/api/v1/experiments/{experiment_id}` | 实验详情（UES 配置 + 验证等级） |
| POST   | `/api/v1/experiments/{experiment_id}/run` | 执行引擎指令（step/run/pause/reset/update_params） |
| GET    | `/api/v1/experiments/{experiment_id}/state` | 当前执行状态 |
| POST   | `/api/v1/experiments/{experiment_id}/save` | 保存当前参数为新配置版本 |
| GET    | `/api/v1/experiments/{experiment_id}/verification` | 验证报告（L1-L4 真实性等级、问题点、建议） |
| POST   | `/api/v1/experiments/{experiment_id}/runs` | 保存运行记录（备注 + 参数配置 + 结果） |
| GET    | `/api/v1/experiments/{experiment_id}/runs` | 历史运行记录列表 |
| GET    | `/api/v1/experiments/runs/{run_id}` | 运行记录详情（加载历史配置） |
| DELETE | `/api/v1/experiments/runs/{run_id}` | 删除运行记录 |
| POST   | `/api/v1/experiments/compare` | 双实验对比（参数差异 + 结果差异 + 指标差异） |
| POST   | `/api/v1/projects/{project_id}/quizzes/generate` | 生成测验（五题型，后台） |
| GET    | `/api/v1/projects/{project_id}/quizzes` | 测验列表 |
| GET    | `/api/v1/projects/{project_id}/quizzes/{quiz_id}` | 测验详情（含题目） |
| POST   | `/api/v1/projects/{project_id}/quizzes/{quiz_id}/submit` | 提交答案并评分（错因诊断） |
| GET    | `/api/v1/projects/{project_id}/quizzes/progress` | 学习进度统计（掌握度/易错点/待复习） |
| POST   | `/api/v1/projects/{project_id}/presentations/generate` | 生成组会讲解脚本（八段式 + 讨论问题） |
| GET    | `/api/v1/projects/{project_id}/presentations` | 最新讲解脚本（轮询） |
| GET    | `/api/v1/projects/{project_id}/presentations/export` | 导出讲解脚本为 Markdown |

数据库共 10 张表（users、projects、documents、document_sections、concepts、concept_relations、experiments、experiment_specs、quizzes、questions），应用启动时自动建表；完整接口文档见 <http://127.0.0.1:8000/docs>。

## 前端页面（路由）

| 路由                     | 页面     | 说明                                       |
| ------------------------ | -------- | ------------------------------------------ |
| `/`                      | 首页     | 统计卡片 + 最近项目                        |
| `/projects`              | 项目列表 | 项目卡片网格，支持新建项目                 |
| `/projects/:id`          | 项目详情 | 项目信息 + 概览/文档/实验/测验页签         |
| `/projects/:id/documents` | 论文文档 | PDF 拖拽上传、解析状态轮询、章节目录阅读   |
| `/projects/:id/knowledge` | 知识图谱 | ECharts 关系图：拖拽缩放、搜索节点、概念详情与原文依据 |
| `/projects/:id/experiments` | 实验列表 | 交互式实验（功能开发中，占位空状态）       |
| `/projects/:id/quizzes`  | 学习测验 | 概念测验（功能开发中，占位空状态）         |

- 整体布局：左侧边栏 + 顶部导航栏（面包屑、深浅色切换）+ 内容区
- 所有数据页面均包含：加载骨架屏、空状态、错误重试状态
- 论文解析基于 PyPDF2 的启发式章节拆分（摘要/引言/方法/实验/结论等），仅支持含文本层的 PDF（扫描件请先 OCR）
- 概念提取优先调用 DeepSeek（需配置 `DEEPSEEK_API_KEY`），失败时自动降级为规则提取并在页面提示；所有概念均带原文依据（逐字校验，无法溯源的 AI 结果会被丢弃）与页码
- 实验分析：AI 识别实验类型（UES 五选一）并评估可生成性（评分 0-100、可计算公式、缺失参数、需用户补充的信息）；条件不完整或评分过低时自动建议「简化原理实验」并标注；分析证据同样逐字溯源校验，失败时降级为规则分析
- 深浅色模式：顶栏太阳/月亮按钮切换，持久化到 localStorage，跟随系统初始值
- 新建项目依赖后端 `users` 表存在 `id=1` 的用户（用户体系接入前的临时约定，见 `src/api/projects.ts`）

## UES 通用实验描述规范

UES（Universal Experiment Specification）是 ConceptForge 的核心标准，用于完整描述一个交互式实验。

- **JSON Schema**：`backend/ues.schema.json`（由 Pydantic 模型自动生成，单一事实来源）
- **Pydantic 校验器**：`backend/app/schemas/ues.py`（`UESDocument` / `validate_ues()`）
- **示例**：`backend/examples/ues_gradient_descent.json`（梯度下降算法实验）
- **CLI 校验**：

```bash
cd backend
.venv\Scripts\python scripts\validate_ues.py examples\ues_gradient_descent.json
# 修改 Pydantic 模型后重新生成 Schema：
.venv\Scripts\python scripts\generate_ues_schema.py
```

支持 5 种实验类型（`algorithm_model` 算法模型 / `math_simulation` 数学模拟 / `data_analysis` 数据分析 / `process_mechanism` 流程机制 / `experiment_plan` 实验方案）。

12 个必需字段：`metadata`（名称/领域/来源论文）、`objective`（目标）、`evidence`（原文引用：内容+页码，至少 1 条）、`inputs`（输入定义）、`parameters`（名称/类型/默认值/范围/说明）、`computation`（计算步骤：输入/输出/逻辑）、`state`（状态变量）、`visualization`（图表类型/数据绑定）、`interactions`（滑块/单步/拖拽/选择/开关/按钮）、`outputs`（输出定义）、`assumptions`（简化假设）、`tests`（验证用例）。

校验规则：多余字段拒绝；各分节 ID 唯一；enum 参数必须带 options；min ≤ max；交互 target 必须引用已定义的参数/状态/输入。

**计算执行引擎**：`computation.logic` 使用受限 Python 语法（AST 白名单沙箱：算术（幂用 `**`）、比较、赋值、if/while；白名单函数 abs/min/max/round/pow/sqrt/exp/log/sin/cos/tan/floor/ceil/len/range/sum/mean/linspace/append/random/uniform/pi/e；列表追加用 `append(seq, item)`；禁止属性访问/import/def/lambda/try/文件/网络）。执行在子进程中进行，10 秒超时 + 步数预算防死循环。迭代约定：state 放 `iteration=0`、`converged=False`，每轮顺序执行全部步骤，`converged=True` 表示收敛，参数 `max_iterations` 控制最大轮数；引擎额外提供派生指标 `loss_exploded`。

**验证中心**（实验创建后自动运行）：配置校验（绑定引用/沙箱语法）、计算验证（实际执行 tests 用例，支持 `变量_lt/_gt/_lte/_gte/_eq/_approx` 断言）、交互验证（单步/重置/参数更新）、原文一致性（计算逻辑溯源、AI 假设标记），按实际执行结果评定真实性等级：L1 原理可视化 / L2 可执行模拟 / L3 方法实现验证 / L4 论文结果复现。

## 开发约定

- **后端路由**：在 `backend/app/api/v1/` 下按业务模块创建路由文件（如 `papers.py`），注册到 `router.py`；请求/响应模型定义在 `app/schemas/`，业务逻辑写在 `app/services/`。
- **数据库模型**：在 `app/models/` 中继承 `Base` 定义模型，应用启动时自动建表（开发环境；生产环境建议引入 Alembic 迁移）。
- **前端路由**：页面组件放在 `src/pages/`，在 `App.tsx` 中注册路由。
- **前端类型**：跨组件共享的类型统一从 `src/types/index.ts` 导出。
