# ConceptForge —— 智能学术论文交互式实验生成平台

> **一句话定位**：上传一篇论文，自动解析章节、提取知识概念、生成可交互实验（UES 规范驱动），并通过四级验证中心评定实验真实性——把「读论文」变成「做实验」。

**解决的痛点**：科研论文方法难理解、实验难复现、讲解成本高。ConceptForge 打通「论文 → 知识图谱 → 交互式实验 → 学习评测 → 组会讲解」的完整闭环，所有 AI 生成内容强制原文溯源（逐字校验 + 页码标注），实验计算在安全沙箱中执行。

## 八大核心功能

1. **项目管理**：科研项目 CRUD，组织论文、实验与测验的统一工作区
2. **论文上传解析**：PDF 拖拽上传、PyPDF2 文本提取、按标题层级自动拆分章节（摘要/引言/方法/实验/结论）、章节目录阅读器
3. **知识理解中心**：DeepSeek 提取核心问题/关键概念/公式/算法步骤/参数/输入输出，ECharts 关系图谱（拖拽/缩放/搜索），失败自动降级规则提取
4. **实验可行性分析**：AI 识别实验类型（UES 五选一）、0-100 可行性评分、缺失参数与需补充信息、条件不足时建议「简化原理实验」并标注
5. **UES 实验引擎**：通用实验描述规范（JSON Schema + Pydantic 校验）、Prompt 链自动生成实验、四区域交互渲染（参数控制/可视化/AI 讲解/结果区）
6. **安全计算引擎 + 验证中心**：受限 Python 沙箱（AST 白名单、步数预算、10 秒超时、禁文件/网络）、单步/连续/暂停/重置/参数实时重算；自动执行测试用例并评定 **L1 原理可视化 / L2 可执行模拟 / L3 方法实现验证 / L4 论文结果复现**
7. **实验管理**：运行记录保存（参数+结果+备注）、双实验对比（差异高亮）、历史配置一键回放
8. **学习评测 + 组会讲解**：五题型自动出题（单选/多选/判断/填空/参数预测）、错因诊断与掌握度热力图；八段式讲解脚本、投屏演示模式（内嵌可操作实验）、Markdown 一键导出

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 19 · TypeScript · Vite 6 · Tailwind CSS v4 · shadcn 风格组件 · ECharts · React Router 7 |
| 后端 | Python 3.12 · FastAPI · Pydantic v2 · SQLAlchemy 2 · SQLite |
| AI 服务 | DeepSeek API（chat/completions，JSON 输出模式） |
| 关键库 | PyPDF2（PDF 解析）· python-multipart（文件上传）· pydantic-settings（配置） |

## 环境要求

| 项目 | 要求 | 说明 |
| --- | --- | --- |
| Python | **3.10+**（开发用 3.12） | 后端运行环境 |
| Node.js | **18+**（开发用 20） | 前端构建环境，建议使用 npm 10 |
| DeepSeek API Key | 可选（强烈建议） | 不配置时概念提取/实验生成/出题/讲解脚本自动**降级为规则版本**，全流程仍可跑通 |
| 操作系统 | Windows / macOS / Linux | 本项目在 Windows 11 上开发验证 |

## 🚀 极速复现步骤（10 分钟跑通）

### 第 1 步：克隆仓库

```bash
git clone <你的仓库地址> conceptforge
cd conceptforge
```

### 第 2 步：启动后端

```bash
cd backend

# 2.1 创建虚拟环境并安装依赖
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt

# 2.2 配置环境变量（可选，不配置也能跑；AI 功能降级）
# Windows:
copy .env.example .env
# macOS / Linux:
# cp .env.example .env

# 编辑 .env，填入 DeepSeek API Key（申请地址 https://platform.deepseek.com）
# DEEPSEEK_API_KEY=sk-xxxxxxxxxxxxxxxx

# 2.3 启动后端（保持此窗口开启）
uvicorn app.main:app --reload --port 8000
```

看到 `Application startup complete` 即成功。首次启动自动建表并播种 demo 用户。

### 第 3 步：启动前端（另开一个终端）

```bash
cd frontend

# 3.1 安装依赖
npm install

# 3.2 配置环境变量（可选，默认值即可用）
# Windows: copy .env.example .env

# 3.3 启动开发服务器（保持此窗口开启）
npm run dev
```

### 第 4 步：访问与首次使用

- 前端：**http://localhost:5173**
- 后端 API 文档（Swagger）：**http://127.0.0.1:8000/docs**
- 健康检查：http://127.0.0.1:8000/health

**首次使用流程**（5 分钟体验核心闭环）：

1. 首页 →「新建项目」→ 填写名称创建项目
2. 进入项目 →「论文文档」→ 拖拽上传一篇**文本版 PDF 论文**（扫描件请先 OCR）→ 等待「解析成功」
3. 「知识图谱」→ 点「提取概念」→ 查看概念关系图（未配 Key 时显示黄色降级提示，属正常）
4. 「实验」→ 选择文档 →「先做可行性分析」→「生成实验」→ 确认参数后「确认创建」（自动进入验证中心评级）
5. 打开实验 → 拖动参数滑块实时重算 → 单步/连续运行 → 保存两条不同参数的记录 → 勾选对比
6. 「测验」→「生成测验」→ 答题 → 查看得分、错因诊断与学习进度热力图
7. 「讲解」→「生成讲解脚本」→ 演示模式逐节讲解（内嵌实验可直接操作）→ 一键导出 Markdown

## 项目目录结构

```
conceptforge/
├── backend/                       # FastAPI 后端
│   ├── app/
│   │   ├── api/v1/                # 路由：projects / documents / concepts / analyses
│   │   │                          #      experiments / quizzes / presentations
│   │   ├── models/                # SQLAlchemy 模型（14 张表）
│   │   ├── schemas/               # Pydantic：API 契约 + UES 规范校验器（ues.py）
│   │   ├── services/
│   │   │   ├── document_parser.py # PDF 提取与章节启发式拆分
│   │   │   ├── concept_extractor.py # 概念提取 + 逐字溯源校验 + 降级
│   │   │   ├── experiment_generator.py # Prompt 链生成 UES（Schema 校验重试）
│   │   │   ├── experiment_engine/ # 沙箱计算引擎（sandbox/worker/engine）
│   │   │   ├── experiment_verifier.py # 验证中心（L1-L4 评级）
│   │   │   ├── quiz_generator.py  # 五题型出题 + 降级
│   │   │   ├── presentation_generator.py # 八段式讲解脚本 + 模板降级
│   │   │   └── deepseek.py        # DeepSeek 客户端（标准库 urllib，零依赖）
│   │   └── main.py                # 应用入口：建表/播种/统一响应/全局异常
│   ├── examples/ues_gradient_descent.json # 梯度下降 UES 示例（引擎可执行）
│   ├── ues.schema.json            # UES JSON Schema（由 Pydantic 自动生成）
│   ├── scripts/                   # 工具：生成 Schema / 校验 UES 文件
│   ├── uploads/                   # 上传的 PDF（自动创建，已 gitignore）
│   ├── requirements.txt
│   └── .env.example
├── frontend/                      # React 前端
│   ├── src/
│   │   ├── api/                   # fetch 封装 + 各模块 API
│   │   ├── components/
│   │   │   ├── layout/            # 侧边栏 / 顶栏 / 整体布局（移动端抽屉）
│   │   │   ├── experiments/       # 运行器四区域组件 / 记录对比 / 生成面板
│   │   │   ├── knowledge/  documents/  presentation/
│   │   │   ├── common/            # 空状态 / 错误状态 / 项目卡片 / 弹窗
│   │   │   └── ui/                # shadcn 风格基础组件 + Toast
│   │   ├── pages/                 # 12 个页面（路由见 App.tsx）
│   │   ├── hooks/                 # 数据与主题 Hooks（含轮询）
│   │   └── types/                 # 全量 TypeScript 类型
│   ├── vite.config.ts             # @ 别名 + /api 代理到后端
│   └── .env.example
└── README.md
```

## 核心功能演示流程（评审建议顺序）

1. **首页**：产品介绍、核心价值、八大能力卡片、最近项目
2. **新建项目 → 上传论文**：演示章节自动拆分（章节目录 + 页码定位）
3. **知识图谱**：演示概念提取、关系图拖拽缩放、点击节点看**原文依据与页码**
4. **可行性分析 → 生成实验**：演示评分、简化标注、参数范围修改、UES Schema 校验
5. **运行实验**：演示四区域布局、滑块实时重算、单步/连续/暂停/重置、验证等级徽章
6. **保存与对比**：保存两条不同学习率的记录 → 对比差异高亮
7. **学习评测**：自动出题 → 答题 → 错因诊断（跳转实验）→ 掌握度热力图
8. **组会讲解**：演示模式大字体、逐节切换、内嵌实验操作、导出 Markdown

## 常见问题排查

| 问题 | 原因与解决 |
| --- | --- |
| 前端页面加载但接口报错 | 后端未启动：确认 8000 端口有服务（`curl http://127.0.0.1:8000/health` 应返回 `{"status":"ok"}`） |
| 端口被占用 | Windows：`netstat -ano \| findstr :8000` 找到 PID 后 `taskkill /F /PID <PID>`；或改用 `uvicorn app.main:app --port 8001`（需同步改前端 vite.config.ts 代理目标） |
| 上传 PDF 后解析失败「没有可提取的文本层」 | PDF 是扫描件/图片型，请使用文本版 PDF 或先 OCR |
| 新建项目提示「用户不存在」 | 后端首次启动会自动播种 demo 用户（id=1）；若被删除，删除 backend/conceptforge.db 后重启后端即可重建 |
| 概念/实验/题目生成很慢或显示降级 | 未配置 `DEEPSEEK_API_KEY`：编辑 backend/.env 填入 Key 后**重启后端**；降级模式为规则版本，功能完整可用 |
| 实验运行报「逻辑未通过沙箱校验」 | UES 的 logic 字段必须用受限 Python：幂用 `**`、列表追加用 `append(seq, item)`、禁止属性访问/import/def/try |
| 前端修改后没生效 | Vite 热更新偶尔失效：浏览器强刷（Ctrl+Shift+R）；或重启 `npm run dev` |
| pip install 慢/失败 | 使用国内镜像：`pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple` |
| npm install 慢/失败 | `npm install --registry=https://registry.npmmirror.com` |

## 环境变量说明

| 文件 | 变量 | 默认值 | 说明 |
| --- | --- | --- | --- |
| backend/.env | `DEEPSEEK_API_KEY` | `""` | **建议配置**：DeepSeek API Key，不配置自动降级 |
| backend/.env | `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | DeepSeek API 地址 |
| backend/.env | `DEEPSEEK_MODEL` | `deepseek-chat` | 模型名称 |
| backend/.env | `DATABASE_URL` | `sqlite:///./conceptforge.db` | 数据库地址 |
| backend/.env | `UPLOAD_DIR` | `uploads` | PDF 存储目录（相对 backend） |
| backend/.env | `MAX_UPLOAD_SIZE` | `52428800` | 上传大小上限（字节，50MB） |
| backend/.env | `CORS_ORIGINS` | 本地 5173 | 跨域来源（JSON 数组） |
| frontend/.env | `VITE_API_BASE_URL` | `/api` | 前端 API 基础路径（开发环境走 Vite 代理） |

## 许可证与致谢

比赛演示项目。UES（Universal Experiment Specification）规范见 `backend/ues.schema.json` 与 `backend/examples/ues_gradient_descent.json`。
