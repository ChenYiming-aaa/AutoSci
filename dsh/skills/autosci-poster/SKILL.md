---
name: autosci-poster
description: 从论文/大纲生成学术海报的 HTML 版式，可打印为 PDF。Use when 用户说海报、poster、学术海报、组会海报。
---

# autosci-poster — 学术海报

## 步骤

1. 读来源：`outputs/paper-outline.md` 或论文页；确定标题、作者、核心图/表、3–5 个要点。
2. 用 `write` 生成 `<workspace>/outputs/poster.html`：
   - 单页 A0/A1 比例（如 84.1×118.9cm 竖版），CSS Grid 三栏；
   - 标题/作者/单位、Motivation、Method、Results（占位图用 `[figure: ...]`）、Conclusion、QR/链接；
   - 字体大、对比强、少字；打印样式 `@media print`。
3. 用 `pwsh`/`bash` 打开或截图预览；若本机有 Chromium/Edge，用 headless 打印 PDF：
   `msedge --headless --print-to-pdf=outputs/poster.pdf outputs/poster.html`。
4. 报告路径与待补图片；`autosci_log`.

## 约束

- 不编造结果图；没有图就留占位并标注。
- 不覆盖用户已有 poster.html，除非确认。
- 海报是 outputs/ 文件，不进 wiki。

## 依赖

- 工具：`autosci_get`、`read`、`write`、`pwsh`/`bash`、`autosci_log`
