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
- **按住说话，轻点打字**。按住输入区说话，直接松手记账。上滑到「松开编辑」再松手，核对或改好文字后按发送键。左滑到「松开取消」再松手可放弃这笔。轻点输入区可打字，点空白处返回语音模式，草稿会保留。
- **金额动画**。今日收支、月度汇总和分类图中心的金额按位滚动。系统开启「减少动态效果」时直接显示结果。
- **月度收支分析**：支持历史月份横向切换、支出/收入切换、环比变化、分类占比环形图与点击下钻明细、每日趋势柱状图（含日均参考线）、本月大额排行及近 6 个月趋势对比。
- **完全自定义模型 Provider**：
  - 支持自由新增、编辑、移除任意 OpenAI 兼容模型接口，显式配置 `Base URL`、`API Key` 与 `Model ID`。
  - 支持点击「拉取模型」自动调用 `GET /models` 获取并筛选模型列表，也可直接手动输入自定义模型 ID。
  - 支持「关闭思考模式（提速）」与一键连接测速。
- **本地优先与备份**：无登录、无后端数据库，所有账单数据仅存于当前设备 `IndexedDB`（基于 Dexie.js），支持单条编辑/删除、导出 JSON 备份、导出 CSV（含 UTF-8 BOM 兼容 Excel）、合并/覆盖导入 JSON 以及二次确认清空。
- **PWA 支持**：首次联网加载并完成缓存后，首页和静态资源从本机读取，可以离线查看已有账单。新版在后台下载，安装完成后下次打开或刷新生效。首次访问或缓存被系统清理后需要联网加载。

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

本地开发可复制 `.env.example` 为 `.env.local`。Vite 会将 `VITE_*` 的值写入客户端构建产物，发布时请使用不含个人密钥的环境。

```bash
cp .env.example .env.local
```

构建生产包：

```bash
pnpm run build
```

---

## 模型接入与跨域说明

默认内置 2 个通用模板，同时可在「设置 → 新增」中自由添加阿里云百炼、DeepSeek、OpenRouter 等任意 OpenAI 兼容服务：

| 渠道 | 默认 Base URL | 推荐快模型 | 说明 |
| :--- | :--- | :--- | :--- |
| 讯飞星辰 MaaS | `/proxy/xfyun/v2` | `spark-x2.6-1.7b` | 上游拒绝浏览器 `OPTIONS` 预检，需走同源无状态反代；勾选「关闭思考模式」约 0.5s～1s |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash-lite` | 支持浏览器直连，语音输入需单独配置 |

### 如何选择语音输入

「设置 → 语音输入」提供两种选择。切换识别方式会保留已填写的配置。

- **浏览器识别**使用浏览器听写，当前记账模型解析文字。部分浏览器会联网识别，详见 [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)。
- **语音模型**与记账模型使用同样的配置方式。填好 Base URL 和 API Key，手填 Model ID 或点击「拉取模型」选择。除 Gemini 直传外，转写后的文字会交给当前记账模型，两个接口可能分别计费。

| 服务 | Base URL 示例 | Model ID 示例 |
| --- | --- | --- |
| [百炼实时转写](https://help.aliyun.com/zh/model-studio/qwen-asr-realtime-interaction-process) | `https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1` | `qwen3-asr-flash-realtime` |
| [千问流式](https://help.aliyun.com/zh/model-studio/qwen-audio-asr-streaming-client-events)和[语音消息](https://help.aliyun.com/zh/model-studio/qwen-asr-message-client-events) | 同上 | `qwen-audio-3.0-asr-flash-streaming`、`qwen-audio-3.1-asr-flash-message` |
| [Fun-ASR 实时转写](https://help.aliyun.com/zh/model-studio/fun-asr-realtime-websocket-api) | 同上 | `fun-asr-realtime` |
| [百炼千问语音识别](https://help.aliyun.com/zh/model-studio/qwen-audio-asr-http-api)和 [Fun-ASR](https://help.aliyun.com/zh/model-studio/fun-asr-flash-recorded-speech-recognition-http-api) | `https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1` | `qwen-audio-3.0-asr-flash`、`fun-asr-flash-2026-06-15` |
| [千问3-ASR-Flash](https://help.aliyun.com/zh/model-studio/qwen-asr-api-reference) | 同上 | `qwen3-asr-flash` |
| [Gemini 直接识别并记账](https://ai.google.dev/gemini-api/docs/audio) | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash-lite` |
| [OpenAI 兼容录音转写](https://platform.openai.com/docs/guides/speech-to-text) | `https://api.openai.com/v1` | `whisper-1` |

百炼请将 `{WorkspaceId}` 替换为实际工作空间 ID，地域需与密钥一致。千问音频和 Fun-ASR 的同步模型会自动使用同一工作空间的 DashScope 接口。其他 OpenAI 兼容转写服务使用 `/audio/transcriptions`，需支持浏览器跨域访问。异步文件转写模型不适用于此入口。

模型是否可用以工作空间权限为准。百炼的模型清单没有列出实时能力，应用按已接入的语音识别系列和工作空间地址判断协议，保留实际选择的模型 ID 和版本。对话、翻译和语音合成模型不能用作此处的实时听写。

如需使用自定义模型别名，请先确认服务使用的协议。百炼北京和新加坡工作空间可直接把 Base URL 填成 `wss://{工作空间域名}/api-ws/v1/realtime` 或 `wss://{工作空间域名}/api-ws/v1/inference`，然后填写对应的 Model ID。前者在连接时指定模型，后者在开始转写的请求中指定模型。

使用实时模型时，浏览器边录边传，预览会随[识别结果](https://help.aliyun.com/zh/model-studio/qwen-asr-realtime-server-events)更新，松手后等待最终文字再记账。左滑可取消记账，已经传出的音频仍可能计费。普通录音模型在松手后才上传。浏览器听写能否展示中间结果由浏览器决定。

密钥保存在当前浏览器的 `localStorage`。使用讯飞星辰默认代理或百炼实时转写时，站点服务器会转发鉴权信息。请使用可信的 HTTPS 地址。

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

本地 `pnpm dev` 已提供百炼北京和新加坡工作空间的实时转发。线上使用实时模型时还需配置 [WebSocket 代理](https://nginx.org/en/docs/http/websocket.html)。仅上传 `dist/` 无法建立实时连接。按服务器环境替换站点域名、DNS 和受信任的 CA 证书文件路径。不要记录 `Sec-WebSocket-Protocol` 或 `Authorization` 请求头。

```nginx
# 放在 http 块内，与 server 同级
map $http_sec_websocket_protocol $asr_authorization {
    default "";
    "~^asr, *auth[.](?<asr_token>[a-zA-Z0-9_.-]+)$" "Bearer $asr_token";
}

server {
    listen 443 ssl http2;
    server_name bills.sunzy.site;

    root /var/www/bills_sunzy_site;
    index index.html;

    location ^~ /proxy/asr/ {
        if ($request_uri !~ "^/proxy/asr/(?<asr_host>ws-[a-z0-9]+[.](?:cn-beijing|ap-southeast-1)[.]maas[.]aliyuncs[.]com)/(?<asr_path>inference|realtime[?]model=[a-zA-Z0-9_.-]+)$") { return 400; }
        if ($http_origin != "https://bills.sunzy.site") { return 403; }
        if ($http_upgrade != "websocket") { return 400; }
        if ($asr_authorization = "") { return 403; }
        resolver 127.0.0.53 valid=60s;
        proxy_ssl_server_name on;
        proxy_ssl_verify on;
        proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;
        proxy_http_version 1.1;
        proxy_pass_request_headers off;
        proxy_set_header Host $asr_host;
        proxy_set_header Upgrade websocket;
        proxy_set_header Connection upgrade;
        proxy_set_header Sec-WebSocket-Version 13;
        proxy_set_header Sec-WebSocket-Key $http_sec_websocket_key;
        proxy_set_header Authorization $asr_authorization;
        add_header Sec-WebSocket-Protocol asr always;
        proxy_pass https://$asr_host/api-ws/v1/$asr_path;
    }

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

    location ~* ^/(index\.html|sw\.js|manifest\.webmanifest)$ {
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
├── public/                        # PWA 图标和实时录音处理脚本
└── src/
    ├── types.ts                   # 核心数据结构与类型定义
    ├── constants.ts               # 分类定义、图表色板与初始模型模板
    ├── db.ts                      # Dexie IndexedDB 存储与 JSON/CSV 导入导出
    ├── services/
    │   ├── llm.ts                 # 记账解析、模型拉取、百炼转写和 Gemini 音频直传
    │   ├── recorder.ts            # MediaRecorder 浏览器原生录音封装
    │   ├── speech.ts              # 浏览器听写和百炼实时转写
    │   └── storage.ts             # 模型配置本地持久化与持久化存储申请
    ├── utils/
    │   ├── format.ts              # 金额格式化与日期分组
    │   └── analytics.ts           # 月度收支汇总、环比、每日与 6 月趋势计算
    └── components/                # 记账流、语音输入、编辑弹窗、月度图表与设置页
        └── ui/                    # affectUI 官方组件和 MIT 许可证
```

---

## 界面组件

金额动画使用 [Number Ticker](https://www.affectui.com/motion/number-ticker)。模型配置使用 affectUI 的 [Select](https://www.affectui.com/components/select)、[Text Field](https://www.affectui.com/components/text-field)、[Button](https://www.affectui.com/components/button) 和 [Checkbox](https://www.affectui.com/components/checkbox) 的 Clean 版本。源码来自 [affectUI 组件库](https://www.affectui.com/r/registry.json)，保留 [MIT 许可证](src/components/ui/LICENSE)。

## 移动端使用建议

- 在 Safari 中选择「分享 → 添加到主屏幕」，可直接从桌面打开。请定期在设置页导出 JSON 备份，清除站点数据会同时删除账单和模型配置。
- 录音需要 HTTPS 或 localhost，并需要麦克风权限。首次授权时若已松开，授权后请重新按住。网页听写不可用时，可以选择语音模型，也可轻点输入区使用键盘听写。
