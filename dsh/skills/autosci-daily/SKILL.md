---
name: autosci-daily
description: 创建每日 arXiv 简报：按主题检索、去重、摘要，默认只生成简报不自动入库。Use when 用户说每天帮我盯 arXiv、日报、定时检索、daily arxiv。
---

# autosci-daily — 每日 arXiv 简报

## 步骤

1. 问清（或从上下文推断）2–4 个关键词与推送时间；没有关键词不要创建。
2. 用 `schedule_create`：
   - `title`: `AutoSci 每日 arXiv：<关键词>`
   - `target`: `this_session`
   - `rrule`: `DTSTART;TZID=Asia/Shanghai:20261211T090000\nRRULE:FREQ=DAILY`
   - `prompt`: 一段自包含指令，要求每次：
     1. 对每个关键词 `autosci_discover { query, limit: 8 }`；
     2. 与库中已有论文按标题去重（`autosci_search`）；
     3. 输出 5 条以内：标题、arXiv、为什么相关、建议读/入库；
     4. 默认不写入 wiki；用户明确说入库才走 `autosci-ingest`。
3. 告知用户任务 id 与下一次时间；可用 `schedule_list` 查看，`schedule_edit` 暂停/修改。

## 约束

- 不自动入库、不自动下载 PDF。
- 不创建多个重复任务；先 `schedule_list` 查重。
- 简报只转述 arXiv 摘要，不编造。

## 依赖

- 工具：`autosci_discover`、`autosci_search`、`schedule_create`、`schedule_list`
