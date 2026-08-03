# DreamOffer

DreamOffer 是一个原创的轻量中文简历编辑器，面向中文求职场景，支持模板选择、实时预览、浏览器本地保存和打印导出 PDF。

> 说明：本项目没有复制 `JOYCEQL/magic-resume` 的源码、素材或界面实现。它只借鉴了“在线简历编辑器”的产品方向，并基于本地已有简历模板的版式风格重新实现。原始本地模板中的真实姓名、电话、邮箱和照片未上传，已替换为示例占位内容。

## 功能

- 多个中文简历模板：
  - 外贸业务员 - 左右分栏
  - 程序员 - 上下结构双页
  - 人事行政 - 左右分栏
  - 外贸业务员 - 上下结构
- 右侧简历预览区可直接编辑
- 表单快速修改姓名、岗位、电话、邮箱、个人简介
- 主题色切换
- 自动保存到浏览器 `localStorage`
- 浏览器打印导出 PDF
- 无后端、无构建依赖，适合 GitHub Pages 部署

## 本地运行

由于浏览器对本地模块加载有限制，建议用任意静态服务器运行：

```bash
cd DreamOffer
python3 -m http.server 5173
```

然后打开：

```text
http://localhost:5173
```

## 导出 PDF

点击页面右上角「导出 PDF」，在浏览器打印界面选择：

- 纸张：A4
- 边距：无或默认
- 背景图形：开启
- 目标打印机：保存为 PDF

## 部署到 GitHub Pages

创建仓库后，将本项目推送到 GitHub，然后在仓库设置中启用 Pages：

1. Settings
2. Pages
3. Source 选择 `Deploy from a branch`
4. Branch 选择 `main` / `/root`

## 隐私说明

DreamOffer 默认不上传任何简历内容。所有编辑内容保存在当前浏览器的 `localStorage` 中。

## License

MIT
