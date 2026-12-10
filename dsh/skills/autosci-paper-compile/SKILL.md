---
name: autosci-paper-compile
description: 用本地 LaTeX 工具链编译 outputs/ 下的论文并报告错误。Use when 用户说编译 PDF、latexmk、生成论文、build paper。
---

# autosci-paper-compile — 论文编译

## 步骤

1. 找入口：`<workspace>/outputs/main.tex` 或 `<workspace>/paper/main.tex`；没有就询问。
2. 检查工具链：`pwsh`/`bash` 执行 `latexmk -v`、`pdflatex -v`；缺失时告诉用户安装 TeX Live/MiKTeX，不要静默失败。
3. 在入口目录执行 `latexmk -pdf -interaction=nonstopmode -halt-on-error main.tex`（或 `pdflatex` 两遍）。
4. 失败时读 `.log` 尾部，提炼首个根因（缺包/未定义引用/语法），给出修复建议。
5. 成功后报告 PDF 路径与页数；`autosci_log "compile: <pdf>"`。

## 约束

- 不修改用户 `.tex`，除非用户要求修错。
- 不把编译产物提交进 wiki。
- 缺工具链时明确说明，不伪造成功。

## 依赖

- 工具：`pwsh` / `bash`、`read`、`autosci_log`
