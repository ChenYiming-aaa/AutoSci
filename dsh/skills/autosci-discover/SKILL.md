---
name: autosci-discover
description: 按主题或关键词在 arXiv 上发现候选论文，返回带摘要与链接的短名单，不写入 wiki。Use when 用户说找论文、推荐、这个方向有什么新工作、帮我扫一下文献。
---

# autosci-discover — 文献发现

> 只推荐，不落库；入库交给 `autosci-ingest`。

## 步骤

1. `autosci_status` 确认工作区与主题上下文。
2. 如果用户给了方向/关键词：调用 `autosci_discover { query, limit }`。
3. 如果用户说「跟我库里相关的」：先用 `autosci_search` / `autosci_context` 提炼 2–4 个关键词，再分别 discover。
4. 对候选做简短筛选：
   - 与用户方向的相关性（为什么值得读）；
   - 与已有论文是否重复（`autosci_search` 查标题/slug）；
   - 建议优先级 1–3 篇。
5. 输出表格：标题、arXiv ID、年份、一句话贡献、建议动作（入库/跳过）。
6. 用户确认入库时，加载 `autosci-ingest` 技能。

## 约束

- 不把候选直接写成论文页。
- 摘要只转述 arXiv 返回内容，不编造结果。
- 网络失败时明确说明，不要伪造候选。

## 依赖

- 工具：`autosci_discover`、`autosci_search`、`autosci_status`
