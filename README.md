# DreamOffer

DreamOffer 是一个**本地化 AI 求职作战台**：在用户自己的电脑上登录 BOSS 直聘、搜索岗位、抓取典型 JD、分析岗位关键词，并用用户自配 AI 模型针对目标岗位润色简历，最后用中文简历模板导出 PDF。

> 说明：本项目没有复制 `JOYCEQL/magic-resume` 的源码、素材或界面实现。它只借鉴了“在线简历编辑器”的产品方向，并基于本地已有简历模板的版式风格重新实现。原始本地模板中的真实姓名、电话、邮箱、照片和 PDF 未上传，已替换为示例占位内容。

## 核心能力

- macOS / Windows 桌面应用骨架：Tauri + React + TypeScript
- 本地 BOSS 直聘登录：启动专用 Chrome Profile，用户自行登录
- 本地岗位搜索：复用本机 Chrome CDP 登录态抓取岗位列表和 JD 详情
- 岗位市场分析：薪资、经验、学历、地区、技能词频、JD 高频词
- AI 简历润色：
  - OpenAI-compatible API，如 DeepSeek、OpenAI、通义等兼容服务
  - Ollama 本地模型
  - 硬性提示词约束：不允许虚构公司、项目、学历、证书、年限和结果
- 中文简历工作台：简历资料编辑、模板预览、主题色切换
- 本地保存：简历和 AI 配置保存在本机 `localStorage`
- PDF 导出：通过系统浏览器打印能力保存 PDF

## 合规和隐私边界

DreamOffer 的定位是个人本地求职辅助工具，不是批量采集平台。

- 不上传 BOSS Cookie
- 不保存 BOSS 密码
- 不绕过验证码
- 不自动批量打招呼
- 不采集求职者/招聘者隐私
- 默认最多抓取少量页面，用户应遵守 BOSS 直聘用户协议和当地法律法规

AI 润色会把用户选择的简历内容和目标 JD 发送到用户配置的模型服务；如果不想上传简历，可以使用 Ollama 本地模型。

## 开发运行

### 1. 安装依赖

需要：

- Node.js 20+
- Rust / Cargo
- Python 3.10+
- Google Chrome

```bash
cd DreamOffer
npm install
python3 -m pip install -r requirements.txt
```

### 2. 启动桌面应用

```bash
npm run dev
```

App 内按流程操作：

1. 点击「安装依赖」或手动安装 `requirements.txt`
2. 点击「检查环境」
3. 点击「启动 Chrome」
4. 在弹出的 BOSS 专用 Chrome 里登录 zhipin.com
5. 回到 DreamOffer 点击「检查登录」
6. 搜索岗位并抓取 JD
7. 配置 AI 模型
8. 选择岗位后点击「根据所选 JD AI 润色」
9. 选择模板并导出 PDF

## AI 配置示例

### DeepSeek / OpenAI-compatible

```text
Provider: OpenAI Compatible
Base URL: https://api.deepseek.com
Model: deepseek-chat
API Key: 你的 Key
```

### Ollama 本地模型

```text
Provider: Ollama
Base URL: http://127.0.0.1:11434
Model: qwen2.5:7b
API Key: 留空
```

## 打包

```bash
npm run build
```

Tauri 配置了：

- macOS: `dmg`
- Windows: `msi`

跨平台打包通常需要在对应平台执行，例如 Windows 安装包建议在 Windows 机器或 CI 上构建。

## 项目结构

```text
DreamOffer/
├── src/                  # React 前端工作台
├── src-tauri/            # Tauri 桌面壳和 Rust bridge
├── scripts/
│   ├── boss_cdp_raw.py   # BOSS CDP 抓取核心
│   ├── desktop_api.py    # Tauri 调 Python 的 JSON bridge
│   ├── job_summary.py    # 岗位市场摘要
│   └── ai_resume.py      # AI 简历优化
├── data/
│   └── city_codes.json   # BOSS 城市码表
├── requirements.txt
└── styles.css
```

## 第三方代码说明

BOSS/CDP 抓取能力基于 `/Users/polo2/myrepo/boss-zhipin-scraper` 中的 MIT 许可代码整合，保留原作者版权声明，详见 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)。

## License

MIT
