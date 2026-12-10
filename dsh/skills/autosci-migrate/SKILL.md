---
name: autosci-migrate
description: 把已有资料迁入科研工作区：PDF/笔记/旧 wiki 批量入库、补链接、体检。Use when 用户说迁移、导入旧资料、把文件夹里的论文都加进来。
---

# autosci-migrate — 资料迁移

## 步骤

1. `autosci_status` 确认已初始化；`autosci_lint` 记录基线。
2. 盘点来源：目录、文件类型、数量；先列清单让用户确认范围（不要一上来全量）。
3. 分批（每批 ≤ 10 篇）`autosci_ingest`；arXiv 优先元数据，本地 PDF 抽取文本。
4. 每批后 `autosci_lint { fix: false }`；断链/缺字段按提示修。
5. 为明显相关的论文补 `uses_concept` / `related_to` 边（有证据才连）。
6. 最后生成迁移报告：成功/跳过/失败、重复、待人工处理；`autosci_log`.

## 约束

- 不覆盖已有同名页面；重复先合并。
- 不移动/删除用户原始文件。
- 大批量前先 dry-run 或小批试跑。

## 依赖

- 工具：`autosci_status`、`autosci_ingest`、`autosci_search`、`autosci_lint`、`autosci_link`、`autosci_log`
