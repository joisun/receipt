<p align="center">
  <img src="public/favicon.svg" width="64" height="64" alt="轻记 Logo" />
</p>

<h1 align="center">轻记 · Bills</h1>

<p align="center">
  极速语音记账 PWA · 纯前端 · 本地 <code>IndexedDB</code> 存储 · 多模型自定义接入 · 月度账单分析
</p>

<p align="center">
  在线体验：<a href="https://bills.sunzy.site">https://bills.sunzy.site</a>
</p>

---

## 核心特性

- **一句话极速记账**：输入或说出消费/收入（例如「今天吃饭花费 25 元」「打车去高铁站 48 块，买了杯咖啡 22」），由大模型自动拆解金额、分类、日期与备注并写入本地记录。
- **双模式语音录入**：
  - 使用 **Google Gemini** 时，自动通过浏览器原生 `MediaRecorder` 录制短音频并直传解析，绕开 iOS Safari 与 PWA 模式下 `webkitSpeechRecognition` 不可用的限制。
  - 使用其他纯文本模型时，支持浏览器实时语音识别与手机输入法自带听写输入。
- **月度收支分析**：支持历史月份横向切换、支出/收入切换、环比变化、分类占比环形图与点击下钻明细、每日趋势柱状图（含日均参考线）、本月大额排行及近 6 个月趋势对比。
- **完全自定义模型 Provider**：
  - 支持自由新增、编辑、移除任意 OpenAI 兼容模型接口，显式配置 `Base URL`、`API Key` 与 `Model ID`。
  - 支持点击「拉取模型」自动调用 `GET /models` 获取并筛选模型列表，也可直接手动输入自定义模型 ID。
  - 支持「关闭思考模式（提速）」与一键连接测速。
- **本地优先与备份**：无登录、无后端数据库，所有账单数据仅存于当前设备 `IndexedDB`（基于 Dexie.js），支持单条编辑/删除、导出 JSON 备份、导出 CSV（含 UTF-8 BOM 兼容 Excel）、合并/覆盖导入 JSON 以及二次确认清空。
- **PWA 支持**：提供极简黑白自适应图标（`192/512/maskable/apple-touch-icon`）与 `NetworkFirst` 导航缓存策略，发版后首屏即时生效最新界面。

---

## 技术栈

- **前端框架**：React 19 + TypeScript + Vite 6
- **样式体系**：Tailwind CSS v4 + Lucide Icons
- **本地存储**：Dexie.js（IndexedDB）
- **PWA**：`vite-plugin-pwa`（Workbox）
- **持续部署**：GitHub Actions + `rsync` over SSH + Nginx

---

## 本地开发

环境要求：Node.js 20+、pnpm 10+。

```bash
pnpm install
pnpm dev
```

默认运行在 `http://localhost:5188/`（同时监听局域网地址，方便同一 Wi-Fi 下的手机预览）。

如需在本地开发时自动预填测试密钥，可复制 `.env.example` 为 `.env.local`（已被 `.gitignore` 忽略，不会进入仓库或线上产物）：

```bash
cp .env.example .env.local
```

构建生产包：

```bash
pnpm run build
```

---

## 模型接入与跨域说明

默认内置 3 个常用配置模板，同时可在「设置 → 新增」中添加任意 OpenAI 兼容服务（如 DeepSeek、OpenRouter、Groq 等）：

| 渠道 | 默认 Base URL | 推荐快模型 | 说明 |
| :--- | :--- | :--- | :--- |
| 讯飞星辰 MaaS | `/proxy/xfyun/v2` | `spark-x2.6-1.7b` | 上游拒绝浏览器 `OPTIONS` 预检，需走同源无状态反代；勾选「关闭思考模式」约 0.5s～1s |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash-lite` | 支持浏览器直连 CORS，且麦克风自动启用原生音频直传 |
| 阿里云百炼 | `https://dashscope.aliyuncs.com/compatible-mode/v1`（或专属业务空间地址） | `qwen-flash` / `qwen-turbo` | 支持浏览器直连 CORS，需使用对应空间的 `sk-...` 密钥 |

所有 `API Key` 仅保存在浏览器本地 `localStorage`，不会上传至本项目服务器或打包进代码。

---

## 部署与 GitHub Actions

仓库通过 [.github/workflows/deploy.yml](.github/workflows/deploy.yml) 在推送 `main` 分支或手动触发时自动构建 `dist/` 并通过 SSH `rsync` 同步至目标服务器。

### 1. 配置仓库 Secrets

在 GitHub 仓库的 `Settings → Secrets and variables → Actions` 中添加：

| Secret | 说明 |
| :--- | :--- |
| `SSH_PRIVATE_KEY` | 用于部署的 SSH 私钥 |
| `REMOTE_HOST` | 服务器 IP 或域名 |
| `REMOTE_USER` | SSH 登录用户 |
| `REMOTE_PORT` | SSH 端口 |
| `REMOTE_TARGET` | 静态站点部署目录（如 `/var/www/bills_sunzy_site`） |

### 2. Nginx 参考配置

```nginx
server {
    listen 443 ssl http2;
    server_name bills.sunzy.site;

    root /var/www/bills_sunzy_site;
    index index.html;

    # 无状态反代讯飞星辰 MaaS（透传浏览器 Authorization，不存储密钥）
    location /proxy/xfyun/ {
        if ($request_method = OPTIONS) {
            add_header Access-Control-Allow-Origin $http_origin always;
            add_header Access-Control-Allow-Methods "GET, POST, OPTIONS" always;
            add_header Access-Control-Allow-Headers "Authorization, Content-Type" always;
            add_header Access-Control-Max-Age 86400 always;
            return 204;
        }
        proxy_pass https://maas-api.cn-huabei-1.xf-yun.com/;
        proxy_ssl_server_name on;
        proxy_set_header Host maas-api.cn-huabei-1.xf-yun.com;
        proxy_set_header Origin "";
        proxy_set_header Referer "";
        proxy_read_timeout 60s;
    }

    location ~* ^/(index\.html|sw\.js|registerSW\.js|manifest\.webmanifest)$ {
        add_header Cache-Control "no-cache";
        try_files $uri =404;
    }

    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

---

## 项目结构

```text
├── .github/workflows/deploy.yml   # GitHub Actions 自动构建与部署
├── public/                        # 极简 Logo 与 PWA 图标资源
└── src/
    ├── types.ts                   # 核心数据结构与类型定义
    ├── constants.ts               # 分类定义、图表色板与初始模型模板
    ├── db.ts                      # Dexie IndexedDB 存储与 JSON/CSV 导入导出
    ├── services/
    │   ├── llm.ts                 # OpenAI 兼容解析、模型拉取、Gemini 音频直传
    │   ├── recorder.ts            # MediaRecorder 浏览器原生录音封装
    │   ├── speech.ts              # Web Speech API 语音识别封装
    │   └── storage.ts             # 模型配置本地持久化与持久化存储申请
    ├── utils/
    │   ├── format.ts              # 金额格式化与日期分组
    │   └── analytics.ts           # 月度收支汇总、环比、每日与 6 月趋势计算
    └── components/                # 记账流、语音输入、编辑弹窗、月度图表与设置页
```

---

## 移动端使用建议

- **防止 iOS Safari 清理本地数据**：建议在 iPhone Safari 中点击底部分享按钮选择 **「添加到主屏幕」** 以独立 PWA 形态使用，避免 Safari 普通标签页超过 7 天未访问自动清理 `IndexedDB`，并定期在设置页导出 JSON 备份。
- **iOS 语音输入**：选择 Gemini 时点击底部麦克风直接录音解析；使用讯飞/百炼等纯文本模型时，若系统网页听写受限，可直接点击输入框使用 iOS 键盘右下角自带语音听写。
