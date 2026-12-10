window.__ModuleLoader__.load({
  id: '@local/dsh-autosci',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useRef, useState } = React

    const surface = {
      background: 'var(--dsw-alias-bg-base)',
      color: 'var(--dsw-alias-label-primary)',
      border: '1px solid var(--dsw-alias-border-l1)',
      borderRadius: 10,
    }
    const muted = { color: 'var(--dsw-alias-label-secondary)' }
    const accent = { color: 'var(--dsw-alias-brand-primary)' }
    const buttonStyle = {
      padding: '6px 10px', borderRadius: 8, fontSize: 12, cursor: 'pointer',
      border: '1px solid var(--dsw-alias-border-l1)', color: 'inherit',
      background: 'var(--dsw-alias-bg-layer-1)',
    }

    function getStoredProject() {
      try { return window.localStorage.getItem('autosci.project.v2') || '' } catch { return '' }
    }
    function storeProject(value) {
      try { window.localStorage.setItem('autosci.project.v2', value) } catch {}
    }

    function autosciBoot() {
      try {
        const boot = window.__AUTOSCI__
        return boot && typeof boot === 'object' ? boot : null
      } catch {
        return null
      }
    }

    function hostBase() {
      const boot = autosciBoot()
      if (boot && typeof boot.origin === 'string' && boot.origin) return boot.origin.replace(/\/+$/, '')
      try {
        const transport = window.__DSH_TRANSPORT__
        if (transport && transport.streamBaseUrl) {
          const url = new URL(String(transport.streamBaseUrl))
          return url.origin
        }
      } catch {}
      try {
        return String(window.location?.origin || '').replace(/\/+$/, '')
      } catch {
        return ''
      }
    }

    function requestFetch(input, init) {
      try {
        const transport = window.__DSH_TRANSPORT__
        if (transport && typeof transport.fetch === 'function') return transport.fetch(input, init)
      } catch {}
      return fetch(input, init)
    }

    function apiUrl(path, params = {}) {
      const base = hostBase()
      const url = new URL(base && path.startsWith('/') ? `${base}${path}` : path, base || undefined)
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
      }
      const boot = autosciBoot()
      if (boot && boot.token) url.searchParams.set('token', String(boot.token))
      return url.href
    }

    async function requestJson(url) {
      const response = await requestFetch(url, { cache: 'no-store', credentials: 'omit' })
      const text = await response.text()
      let data
      try { data = text ? JSON.parse(text) : {} } catch { data = { error: text } }
      if (!response.ok) throw new Error(`${data.error || 'request failed'} (${response.status}) ${url}`)
      return data
    }

    async function getJson(path) {
      return requestJson(apiUrl(path))
    }

    async function postJson(path, payload) {
      const params = new URLSearchParams()
      for (const [key, value] of Object.entries(payload || {})) {
        if (value === undefined || value === null) continue
        params.set(key, typeof value === 'object' ? JSON.stringify(value) : String(value))
      }
      return getJson(`${path}?${params.toString()}`)
    }

    function projectQuery(project) {
      return project ? `?project=${encodeURIComponent(project)}` : ''
    }

    class Boundary extends React.Component {
      constructor(props) { super(props); this.state = { error: null } }
      static getDerivedStateFromError(error) { return { error } }
      render() {
        if (this.state.error) {
          const detail = this.state.error?.stack || String(this.state.error)
          return h('div', { style: { padding: 12, ...surface } },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
              h('strong', null, 'AutoSci 视图加载失败'),
              h('button', { onClick: () => window.location.reload(), style: buttonStyle }, '重新加载')),
            h('pre', { style: { whiteSpace: 'pre-wrap', fontSize: 11, maxHeight: 260, overflow: 'auto', ...muted } }, detail))
        }
        return this.props.children
      }
    }

    function Markdown({ text }) {
      const lines = String(text || '').split(/\r?\n/)
      const out = []
      let buffer = []
      const flush = () => {
        if (buffer.length) {
          out.push(h('p', { key: `p-${out.length}`, style: { margin: '6px 0', lineHeight: 1.6 } }, renderInline(buffer.join(' '))))
          buffer = []
        }
      }
      const renderInline = (value) => {
        const parts = []
        const re = /\[\[([^\]]+)\]\]/g
        let last = 0
        let match
        while ((match = re.exec(value))) {
          if (match.index > last) parts.push(value.slice(last, match.index))
          parts.push(h('span', { key: `w-${match.index}`, style: { ...accent, borderBottom: '1px dashed currentColor' } }, match[1]))
          last = match.index + match[0].length
        }
        if (last < value.length) parts.push(value.slice(last))
        return parts
      }
      for (const line of lines) {
        if (/^###\s+/.test(line)) { flush(); out.push(h('h4', { key: out.length, style: { margin: '10px 0 4px' } }, line.replace(/^###\s+/, ''))) }
        else if (/^##\s+/.test(line)) { flush(); out.push(h('h3', { key: out.length, style: { margin: '12px 0 4px' } }, line.replace(/^##\s+/, ''))) }
        else if (/^#\s+/.test(line)) { flush(); out.push(h('h2', { key: out.length, style: { margin: '14px 0 6px' } }, line.replace(/^#\s+/, ''))) }
        else if (/^\s*[-*]\s+/.test(line)) { flush(); out.push(h('li', { key: out.length, style: { marginLeft: 18 } }, renderInline(line.replace(/^\s*[-*]\s+/, '')))) }
        else if (line.trim() === '') { flush() }
        else { buffer.push(line) }
      }
      flush()
      return h('div', null, out)
    }

    function Stat({ label, value }) {
      return h('div', { style: { ...surface, padding: 10, minWidth: 92 } },
        h('div', { style: { fontSize: 22, fontWeight: 700 } }, String(value ?? 0)),
        h('div', { style: { fontSize: 12, ...muted } }, label))
    }

    function DashboardCard({ title, children, extra }) {
      return h('div', { style: { ...surface, padding: 12, minWidth: 0 } },
        h('div', { style: { display: 'flex', alignItems: 'center', marginBottom: 8 } },
          h('strong', { style: { fontSize: 13 } }, title),
          h('span', { style: { flex: 1 } }),
          extra || null),
        children)
    }

    function DashboardView({ project }) {
      const [data, setData] = useState(null)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState('')
      const [checkpoint, setCheckpoint] = useState(null)
      const [lint, setLint] = useState(null)
      const [refresh, setRefresh] = useState(0)
      useEffect(() => {
        if (!project) return
        let alive = true
        setError('')
        getJson(`/autosci/api/dashboard?project=${encodeURIComponent(project)}`)
          .then((value) => { if (alive) setData(value) })
          .catch((err) => { if (alive) setError(String(err.message || err)) })
        return () => { alive = false }
      }, [project, refresh])
      useEffect(() => {
        if (!project) return
        let alive = true
        getJson(`/autosci/api/lint?project=${encodeURIComponent(project)}`)
          .then((value) => { if (alive) setLint(value) })
          .catch(() => { if (alive) setLint(null) })
        return () => { alive = false }
      }, [project, refresh])
      useEffect(() => {
        if (!project) return
        let source = null
        try {
          source = new EventSource(apiUrl('/autosci/api/events', { project }))
          source.onmessage = () => setRefresh((value) => value + 1)
        } catch { source = null }
        return () => { try { source?.close() } catch {} }
      }, [project])
      const copy = async (text) => {
        try { await navigator.clipboard.writeText(text); setNotice('已复制到剪贴板，粘贴到对话里执行') } catch { setNotice('复制失败，请手动复制') }
        setTimeout(() => setNotice(''), 2200)
      }
      const openCheckpoint = async (name) => {
        try {
          const value = await getJson(`/autosci/api/checkpoints?project=${encodeURIComponent(project)}&name=${encodeURIComponent(name)}`)
          setCheckpoint(value)
        } catch (err) { setError(String(err.message || err)) }
      }
      if (error) return h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 13 } }, error)
      if (!data) return h('div', { style: { ...muted, padding: 16 } }, '加载仪表盘…')
      const counts = data.counts || {}
      const experiments = data.experiments || []
      const ideas = data.ideas || []
      const methods = data.methods || []
      const log = data.log?.entries || []
      const methodTypes = {}
      for (const method of methods) methodTypes[method.type || 'other'] = (methodTypes[method.type || 'other'] || 0) + 1
      const statusOrder = ['planned', 'running', 'completed', 'abandoned']
      const ideaOrder = ['proposed', 'in_progress', 'tested', 'validated', 'failed']
      const quick = [
        ['体检', '请对当前科研工作区执行 autosci_lint（fix=false），按严重度汇报问题。'],
        ['上下文', '请生成 autosci_context purpose=ideation，并总结当前研究方向、开放问题与下一步。'],
        ['找论文', '请用 autosci_discover 检索当前方向最近的工作，给出 5 篇候选及入库建议。'],
        ['入库', '请把 raw/papers 里最相关的一篇论文用 autosci_ingest 入库，并连接概念。'],
        ['周报', '请生成本周科研周报，写入 outputs/weekly-<日期>.md。'],
      ]
      const cards = [
        h(DashboardCard, { title: 'Git', extra: h('button', { onClick: () => setRefresh((value) => value + 1), style: { ...buttonStyle, padding: '2px 7px' } }, '刷新') },
          h('div', { style: { fontSize: 12 } }, data.git?.isRepo ? `${data.git.branch || '?'} @ ${data.git.head || '?'}${data.git.dirty ? ' · 有未提交改动' : ' · clean'}` : '未初始化 Git'),
          h('div', { style: { fontSize: 11, ...muted, marginTop: 4 } }, data.git?.defaultBranch ? `默认分支 ${data.git.defaultBranch}` : '')),
        h(DashboardCard, { title: '方法 · 按类型' },
          Object.keys(methodTypes).length ? h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } },
            Object.entries(methodTypes).map(([type, count]) => h('span', { key: type, style: { fontSize: 11, padding: '3px 8px', borderRadius: 999, background: 'var(--dsw-alias-bg-layer-2)' } }, `${type} ${count}`))) : h('span', { style: muted }, '暂无方法页')),
        h(DashboardCard, { title: '想法流水线' },
          h('div', { style: { display: 'grid', gridTemplateColumns: `repeat(${ideaOrder.length}, minmax(0, 1fr))`, gap: 6 } },
            ideaOrder.map((status) => h('div', { key: status, style: { background: 'var(--dsw-alias-bg-layer-1)', borderRadius: 7, padding: 6, minHeight: 50 } },
              h('div', { style: { fontSize: 10, ...muted, marginBottom: 4 } }, `${status} (${ideas.filter((item) => item.status === status).length})`),
              ideas.filter((item) => item.status === status).slice(0, 4).map((item) => h('div', { key: item.slug, style: { fontSize: 10.5, padding: '2px 0' } }, item.title)))))),
        h(DashboardCard, { title: '实验' },
          experiments.length ? h('table', { style: { borderCollapse: 'collapse', width: '100%', fontSize: 11 } },
            h('thead', null, h('tr', null, ['实验', '状态', '指标'].map((head) => h('th', { key: head, style: { textAlign: 'left', borderBottom: '1px solid var(--dsw-alias-border-l1)', padding: '3px 4px', ...muted } }, head)))),
            h('tbody', null, experiments.slice(0, 12).map((item) => h('tr', { key: item.slug },
              h('td', { style: { padding: '3px 4px', borderBottom: '1px solid var(--dsw-alias-border-l1)' } }, item.title),
              h('td', { style: { padding: '3px 4px', borderBottom: '1px solid var(--dsw-alias-border-l1)' } }, item.status),
              h('td', { style: { padding: '3px 4px', borderBottom: '1px solid var(--dsw-alias-border-l1)', ...muted } }, (item.metrics || []).join(', '))))))
            : h('span', { style: muted }, '暂无实验')),
        h(DashboardCard, { title: '开放问题' },
          data.openQuestions ? h('div', { style: { maxHeight: 240, overflow: 'auto', fontSize: 12 } }, h(Markdown, { text: data.openQuestions })) : h('span', { style: muted }, '暂无 open_questions.md')),
        h(DashboardCard, { title: `Lint · ${lint ? `${lint.counts?.error || 0} error / ${lint.counts?.warning || 0} warn / ${lint.counts?.info || 0} info` : '加载中'}`,
          extra: h('button', { onClick: () => setRefresh((value) => value + 1), style: { ...buttonStyle, padding: '2px 7px' } }, '重新体检') },
          lint?.issues?.length ? h('div', { style: { maxHeight: 220, overflow: 'auto', fontSize: 11 } },
            lint.issues.slice(0, 12).map((issue, index) => h('div', { key: index, style: { padding: '3px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' } },
              `${issue.level} ${issue.category} · ${issue.file || ''} ${issue.message || ''}`))) : h('span', { style: muted }, '没有发现问题')),
        h(DashboardCard, { title: '重建派生数据' },
          h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } },
            [['index', '索引'], ['context-brief', '上下文简报'], ['open-questions', '开放问题']].map(([kind, label]) =>
              h('button', { key: kind, onClick: async () => {
                try { await postJson('/autosci/api/write', { project, op: 'regenerate', kind }); setNotice(`已重建 ${label}`); setRefresh((value) => value + 1) }
                catch (err) { setError(String(err.message || err)) }
                setTimeout(() => setNotice(''), 2000)
              }, style: { ...buttonStyle, padding: '3px 9px', fontSize: 11 } }, label))),
          h('div', { style: { ...muted, fontSize: 10.5, marginTop: 6 } }, '等价原版 /api/regenerate/{index,context-brief,open-questions}。')),
        h(DashboardCard, { title: '最近日志' },
          log.length ? h('div', { style: { maxHeight: 240, overflow: 'auto', fontSize: 11 } }, log.slice().reverse().map((entry, index) => h('div', { key: index, style: { padding: '2px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)', ...muted } }, `[${entry.date}] ${entry.text}`))) : h('span', { style: muted }, '暂无日志')),
        h(DashboardCard, { title: '快捷动作（复制到对话）' },
          h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } },
            quick.map(([label, prompt]) => h('button', { key: label, onClick: () => copy(prompt), style: { ...buttonStyle, padding: '3px 9px', fontSize: 11 } }, label))),
          h('div', { style: { ...muted, fontSize: 10.5, marginTop: 6 } }, '与原版 dashboard 的 quick actions 对齐：这里复制 skill 指令，粘贴到会话执行。')),
        h(DashboardCard, { title: `Checkpoints (${(data.checkpoints || []).length})` },
          (data.checkpoints || []).length ? h('div', { style: { maxHeight: 200, overflow: 'auto' } },
            data.checkpoints.map((item) => h('div', { key: item.name, onClick: () => openCheckpoint(item.name), style: { fontSize: 11, padding: '3px 0', cursor: 'pointer', borderBottom: '1px solid var(--dsw-alias-border-l1)' } }, item.name))) : h('span', { style: muted }, '暂无 discover checkpoint')),
      ]
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
        notice ? h('div', { style: { position: 'fixed', right: 24, bottom: 24, zIndex: 100, padding: '8px 12px', borderRadius: 8, background: 'var(--dsw-alias-bg-overlay)', border: '1px solid var(--dsw-alias-border-l1)', fontSize: 12 } }, notice) : null,
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 8 } },
          [['papers', '论文'], ['concepts', '概念'], ['topics', '主题'], ['ideas', '想法'], ['methods', '方法'], ['experiments', '实验'], ['people', '人物'], ['edges', '边']].map(([key, label]) =>
            h('div', { key, style: { ...surface, padding: 10 } },
              h('div', { style: { fontSize: 22, fontWeight: 700 } }, counts[key] || 0),
              h('div', { style: { fontSize: 11, ...muted } }, label)))),
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 10, alignItems: 'start' } }, cards),
        checkpoint ? h('div', { style: { ...surface, padding: 12 } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 } },
            h('strong', null, checkpoint.name),
            h('span', { style: { flex: 1 } }),
            h('button', { onClick: () => setCheckpoint(null), style: buttonStyle }, '关闭')),
          h('pre', { style: { maxHeight: 320, overflow: 'auto', fontSize: 11, whiteSpace: 'pre-wrap' } }, JSON.stringify(checkpoint.data, null, 2))) : null,
        h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', fontSize: 11, ...muted } },
          h('span', null, `项目：${project}`),
          h('span', null, '· SSE 实时刷新')))

    }

    function Overview({ state, log }) {
      if (!state) return null
      const counts = state.counts || {}
      return h('div', { style: { display: 'grid', gap: 12 } },
        h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8 } },
          h(Stat, { label: '论文', value: counts.papers }),
          h(Stat, { label: '概念', value: counts.concepts }),
          h(Stat, { label: '想法', value: counts.ideas }),
          h(Stat, { label: '方法', value: counts.methods }),
          h(Stat, { label: '实验', value: counts.experiments }),
          h(Stat, { label: '边', value: counts.edges })),
        h('div', { style: { ...surface, padding: 12, fontSize: 13 } },
          h('div', null, h('strong', null, 'Git：'), ' ', state.git?.isRepo
            ? `${state.git.branch || '?'} @ ${state.git.head || '?'}${state.git.dirty ? '（有未提交改动）' : ''}`
            : '未初始化 Git'),
          h('div', { style: muted }, `工作区：${state.workspace}`)),
        h('div', { style: { ...surface, padding: 12, maxHeight: 260, overflow: 'auto' } },
          h('div', { style: { fontWeight: 600, marginBottom: 6 } }, '最近日志'),
          (log?.entries || []).slice().reverse().map((entry, index) =>
            h('div', { key: index, style: { fontSize: 12, padding: '2px 0', ...muted } },
              `[${entry.date}] ${entry.text}`))))
    }

    function TagsView({ project, onOpen }) {
      const [data, setData] = useState(null)
      const [active, setActive] = useState('')
      const [error, setError] = useState('')
      useEffect(() => {
        let alive = true
        getJson(`/autosci/api/tags${projectQuery(project)}`)
          .then((value) => { if (alive) setData(value) })
          .catch((err) => { if (alive) setError(String(err.message || err)) })
        return () => { alive = false }
      }, [project])
      if (error) return h('div', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, error)
      if (!data) return h('div', { style: { ...muted, padding: 16 } }, '加载标签…')
      const tags = data.tags || []
      const max = Math.max(1, ...tags.map((item) => item.count))
      const entities = active ? (data.entities || []).filter((item) => (item.tags || []).includes(active)) : []
      return h('div', { style: { display: 'grid', gap: 12 } },
        h('div', { style: { ...surface, padding: 12 } },
          h('div', { style: { display: 'flex', alignItems: 'center', marginBottom: 8 } },
            h('strong', null, `标签云 (${tags.length})`),
            h('span', { style: { flex: 1 } }),
            active ? h('button', { onClick: () => setActive(''), style: buttonStyle }, '清除筛选') : null),
          h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'baseline' } },
            tags.map((item) => h('button', {
              key: item.tag, onClick: () => setActive(item.tag),
              style: { cursor: 'pointer', border: 'none', background: active === item.tag ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-bg-layer-2)',
                color: active === item.tag ? '#fff' : 'inherit', borderRadius: 999,
                padding: `${2 + Math.round((item.count / max) * 3)}px ${8 + Math.round((item.count / max) * 8)}px`,
                fontSize: 11 + Math.round((item.count / max) * 3) },
            }, `${item.tag} ${item.count}`)))),
        active ? h('div', { style: { ...surface, padding: 12 } },
          h('div', { style: { fontWeight: 600, marginBottom: 6 } }, `标签 #${active} · ${entities.length} 个实体`),
          entities.length ? entities.map((item) => h('div', {
            key: `${item.kind}/${item.slug}`, onClick: () => onOpen(`${item.kind}/${item.slug}`),
            style: { padding: '5px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)', cursor: 'pointer', fontSize: 12 },
          }, h('span', { style: { ...muted, fontSize: 10, marginRight: 6 } }, item.kind), item.title || item.slug))
            : h('span', { style: muted }, '无')) : h('div', { style: { ...muted, fontSize: 12 } }, '点击任意标签筛选实体。'))
    }

    function WriteDialog({ project, mode, page, onClose, onDone }) {
      const [text, setText] = useState(() => JSON.stringify(page.frontmatter || {}, null, 2))
      const [type, setType] = useState('supports')
      const [to, setTo] = useState('')
      const [evidence, setEvidence] = useState('')
      const [confidence, setConfidence] = useState('')
      const [message, setMessage] = useState('')
      const [transition, setTransition] = useState('')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const submit = async () => {
        setBusy(true); setError('')
        try {
          let payload
          if (mode === 'update') {
            let set = {}
            try { set = JSON.parse(text) } catch { throw new Error('JSON 格式错误') }
            payload = { project, op: 'update', ref: `${page.kind}/${page.slug}`, set, transition: transition || null }
          } else if (mode === 'link') {
            if (!to.trim()) throw new Error('填目标实体')
            payload = { project, op: 'link', from: `${page.kind}/${page.slug}`, to: to.trim(), type: type.trim(), evidence: evidence.trim(), confidence: confidence || '' }
          } else {
            if (!message.trim()) throw new Error('填日志内容')
            payload = { project, op: 'log', message: message.trim() }
          }
          await postJson('/autosci/api/write', payload)
          onDone()
        } catch (err) { setError(String(err.message || err)) } finally { setBusy(false) }
      }
      const title = mode === 'update' ? '编辑字段' : mode === 'link' ? '加一条边' : '记一条日志'
      return h('div', { style: { position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 } },
        h('div', { style: { width: 'min(620px, 100%)', maxHeight: '85vh', overflow: 'auto', background: 'var(--dsw-alias-bg-overlay)', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 12, padding: 16 } },
          h('div', { style: { display: 'flex', alignItems: 'center', marginBottom: 10 } },
            h('strong', null, `${title} · ${page.kind}/${page.slug}`),
            h('span', { style: { flex: 1 } }),
            h('button', { onClick: onClose, style: buttonStyle }, '关闭')),
          mode === 'update' ? h('div', null,
            h('div', { style: { ...muted, fontSize: 11, marginBottom: 4 } }, '编辑 frontmatter JSON（只写想改的字段；数组用 []）'),
            h('textarea', { value: text, onChange: (event) => setText(event.target.value), spellCheck: false,
              style: { width: '100%', height: 300, fontFamily: 'ui-monospace, monospace', fontSize: 12, boxSizing: 'border-box',
                background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 8, padding: 8 } }),
            h('div', { style: { marginTop: 8, fontSize: 12 } }, h('span', { style: muted }, '生命周期转移（可选）'),
              h('input', { value: transition, onChange: (event) => setTransition(event.target.value), placeholder: '如 failed / validated', style: { marginLeft: 8, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit' } })))
            : mode === 'link' ? h('div', { style: { display: 'grid', gap: 8, fontSize: 12 } },
              h('label', null, 'edge type', h('input', { value: type, onChange: (event) => setType(event.target.value), style: { width: '100%', padding: '5px 8px', boxSizing: 'border-box' } })),
              h('label', null, '目标实体（kind/slug 或 slug）', h('input', { value: to, onChange: (event) => setTo(event.target.value), placeholder: 'concepts/attention', style: { width: '100%', padding: '5px 8px', boxSizing: 'border-box' } })),
              h('label', null, 'evidence', h('textarea', { value: evidence, onChange: (event) => setEvidence(event.target.value), style: { width: '100%', height: 70, boxSizing: 'border-box' } })),
              h('label', null, 'confidence（high/medium/low，可选）', h('input', { value: confidence, onChange: (event) => setConfidence(event.target.value), style: { width: '100%', padding: '5px 8px', boxSizing: 'border-box' } })))
              : h('textarea', { value: message, onChange: (event) => setMessage(event.target.value), placeholder: '日志内容…', style: { width: '100%', height: 100, boxSizing: 'border-box' } }),
          error ? h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 12, marginTop: 8 } }, error) : null,
          h('div', { style: { display: 'flex', gap: 8, marginTop: 12 } },
            h('button', { onClick: submit, disabled: busy, style: buttonStyle }, busy ? '写入中…' : '写入'),
            h('button', { onClick: onClose, style: buttonStyle }, '取消'))))
    }

    function Reader({ project, focusRef }) {
      const [kind, setKind] = useState('papers')
      const [rows, setRows] = useState([])
      const [page, setPage] = useState(null)
      const [error, setError] = useState('')
      const [reload, setReload] = useState(0)
      const [writer, setWriter] = useState(null)
      const kinds = ['papers', 'concepts', 'ideas', 'methods', 'experiments']
      const loadRef = async (ref) => {
        try {
          const data = await getJson(`/autosci/api/page${projectQuery(project)}&ref=${encodeURIComponent(ref)}`)
          setPage(data)
        } catch (err) { setError(String(err.message || err)) }
      }
      useEffect(() => {
        let alive = true
        setPage(null); setError('')
        getJson(`/autosci/api/entities${projectQuery(project)}&kind=${kind}`)
          .then((data) => { if (alive) setRows(data.rows || []) })
          .catch((err) => { if (alive) { setRows([]); setError(String(err.message || err)) } })
        return () => { alive = false }
      }, [project, kind])
      useEffect(() => {
        if (!focusRef) return
        const focusKind = String(focusRef).split('/')[0]
        if (kinds.includes(focusKind)) setKind(focusKind)
        loadRef(focusRef)
      }, [focusRef, project])
      useEffect(() => {
        if (reload > 0 && page) loadRef(`${page.kind}/${page.slug}`)
      }, [reload])
      const open = async (row) => {
        try {
          const data = await getJson(`/autosci/api/page${projectQuery(project)}&ref=${encodeURIComponent(`${row.kind}/${row.slug}`)}`)
          setPage(data)
        } catch (err) { setError(String(err.message || err)) }
      }
      return h('div', { style: { display: 'grid', gridTemplateColumns: '260px 1fr', gap: 12, minHeight: 0 } },
        h('div', { style: { ...surface, padding: 8, overflow: 'auto' } },
          h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 } },
            kinds.map((item) => h('button', {
              key: item,
              onClick: () => setKind(item),
              style: { padding: '4px 8px', borderRadius: 6, border: '1px solid var(--dsw-alias-border-l1)',
                background: item === kind ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                color: 'inherit', cursor: 'pointer', fontSize: 12 },
            }, item))),
          error ? h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 12 } }, error) : null,
          rows.map((row) => h('div', {
            key: row.slug,
            onClick: () => open(row),
            style: { padding: '6px 8px', borderRadius: 6, cursor: 'pointer', fontSize: 12,
              borderBottom: '1px solid var(--dsw-alias-border-l1)' },
          },
            h('div', { style: { fontWeight: 600 } }, row.title || row.slug),
            h('div', { style: muted }, `${row.slug}${row.status ? ` · ${row.status}` : ''}`)))),
        h('div', { style: { ...surface, padding: 16, overflow: 'auto' } },
          page ? h('div', null,
            h('div', { style: { fontSize: 20, fontWeight: 700 } }, page.frontmatter?.title || page.frontmatter?.name || page.slug),
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, margin: '2px 0 8px' } },
              h('span', { style: { fontSize: 12, ...muted } }, `${page.kind}/${page.slug}`),
              h('span', { style: { flex: 1 } }),
              h('button', { onClick: () => setWriter('update'), style: { ...buttonStyle, padding: '2px 8px', fontSize: 11 } }, '编辑字段'),
              h('button', { onClick: () => setWriter('link'), style: { ...buttonStyle, padding: '2px 8px', fontSize: 11 } }, '加边'),
              h('button', { onClick: () => setWriter('log'), style: { ...buttonStyle, padding: '2px 8px', fontSize: 11 } }, '记日志')),
            h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 } },
              Object.entries(page.frontmatter || {}).slice(0, 12).map(([key, value]) =>
                (value === null || value === '' || (Array.isArray(value) && !value.length)) ? null :
                  h('span', { key, style: { fontSize: 11, padding: '2px 8px', borderRadius: 999,
                    border: '1px solid var(--dsw-alias-border-l1)', ...muted } },
                    `${key}: ${Array.isArray(value) ? value.join(', ') : String(value)}`))),
            h(Markdown, { text: page.body || '' }),
            page.outEdges?.length ? h('div', { style: { marginTop: 12, fontSize: 12 } },
              h('strong', null, '出边'), h('ul', null, page.outEdges.map((edge, index) =>
                h('li', { key: index }, `${edge.type} → ${edge.to}`)))) : null,
            page.backlinks?.length ? h('div', { style: { marginTop: 8, fontSize: 12 } },
              h('strong', null, '入边'), h('ul', null, page.backlinks.map((edge, index) =>
                h('li', { key: index }, `${edge.from} --${edge.type}-->`)))) : null)
          : h('div', { style: muted }, '从左侧选择一篇论文/概念/想法。')),
        writer && page ? h(WriteDialog, { project, mode: writer, page,
          onClose: () => setWriter(null),
          onDone: () => { setWriter(null); setReload((value) => value + 1) } }) : null)
    }

    const KIND_COLORS = {
      papers: '#4A90D9', concepts: '#EC4899', topics: '#E67E22', people: '#2ECC71',
      ideas: '#F39C12', experiments: '#E74C3C', methods: '#84CC16',
      Summary: '#1ABC9C', foundations: '#95A5A6',
    }

    const ENTITY_LABELS = {
      papers: 'Papers', concepts: 'Concepts', topics: 'Topics', people: 'People',
      ideas: 'Ideas', experiments: 'Experiments', methods: 'Methods',
      Summary: 'Summary', foundations: 'Foundations',
    }
    const sectionTitle = { margin: '12px 0 5px', fontSize: 12 }
    const rowStyle = { display: 'flex', alignItems: 'center', gap: 6, padding: '2px 0', cursor: 'pointer' }
    const ENTITY_TYPES = ['papers', 'concepts', 'topics', 'people', 'ideas', 'experiments', 'methods', 'Summary', 'foundations']
    const EDGE_WORKFLOW_COLORS = {
      ingest: '#5B8BD9', evidence: '#59C189', experiment: '#E6A23C', idea: '#F5A623',
      citation: '#7B8AB8', provenance: '#999999', frontmatter: '#B8B8C8',
    }
    const EDGE_CATEGORY_GROUPS = {
      'Citations': ['cites'],
      'Paper relations': ['same_problem_as', 'similar_method_to', 'builds_on', 'challenges'],
      'Paper ↔ Concept': ['introduces_concept', 'uses_concept', 'extends_concept', 'critiques_concept',
        'fm_concepts_key_papers', 'fm_concepts_related_concepts', 'fm_concepts_linked_ideas', 'fm_concepts_parent_topic'],
      'Method genealogy': ['fm_methods_source_papers', 'fm_methods_parent_methods', 'fm_methods_child_methods', 'fm_methods_realizes_concepts'],
      'Topics & People': ['fm_topics_key_papers', 'fm_topics_key_people', 'fm_topics_related_topics', 'fm_topics_linked_ideas', 'fm_Summary_key_topics'],
      'Workflow (ideas / experiments)': ['fm_experiments_linked_idea', 'fm_experiments_evaluates_methods', 'fm_ideas_origin_gaps',
        'fm_ideas_linked_experiments', 'supports', 'contradicts', 'tested_by', 'invalidates', 'addresses_gap', 'derived_from', 'inspired_by'],
    }
    const EDGE_PRESETS = {
      'Citations': ['Citations'],
      'Methods': ['Method genealogy', 'Paper ↔ Concept'],
      'Ideas': ['Workflow (ideas / experiments)'],
      'People': ['Topics & People'],
      'Concepts': ['Paper ↔ Concept'],
      'All': Object.keys(EDGE_CATEGORY_GROUPS),
    }
    const EDGE_TYPE_WORKFLOW = {
      same_problem_as: 'ingest', similar_method_to: 'ingest', builds_on: 'ingest', challenges: 'ingest',
      introduces_concept: 'ingest', uses_concept: 'ingest', extends_concept: 'ingest', critiques_concept: 'ingest',
      cites: 'citation', supports: 'evidence', contradicts: 'evidence', tested_by: 'experiment',
      invalidates: 'experiment', addresses_gap: 'idea', inspired_by: 'idea', derived_from: 'provenance',
    }
    const EDGE_SYMMETRIC = new Set(['same_problem_as', 'similar_method_to'])

    function edgeWorkflow(type) {
      if (EDGE_TYPE_WORKFLOW[type]) return EDGE_TYPE_WORKFLOW[type]
      if (String(type || '').startsWith('fm_')) return 'frontmatter'
      return 'provenance'
    }
    function edgeColor(type) {
      return EDGE_WORKFLOW_COLORS[edgeWorkflow(type)] || '#999999'
    }
    function shortRef(id) {
      const rest = String(id || '').split('/').slice(1).join('/')
      return rest.length > 28 ? `${rest.slice(0, 26)}…` : rest
    }
    function neighborsOf(id, edges) {
      const out = new Set()
      for (const edge of edges) {
        if (edge.from === id) out.add(edge.to)
        if (edge.to === id) out.add(edge.from)
      }
      return out
    }
    function bfsSet(start, depth, edges) {
      const nodes = new Set([start])
      let frontier = new Set([start])
      for (let step = 0; step < depth; step++) {
        const next = new Set()
        for (const id of frontier) {
          for (const neighbor of neighborsOf(id, edges)) {
            if (!nodes.has(neighbor)) { nodes.add(neighbor); next.add(neighbor) }
          }
        }
        frontier = next
        if (!frontier.size) break
      }
      const picked = new Set()
      for (const edge of edges) {
        if (nodes.has(edge.from) && nodes.has(edge.to)) picked.add(edge)
      }
      return { nodes, edges: picked }
    }
    function findPaths(start, end, edges, maxDepth = 4, maxPaths = 20) {
      const adjacency = new Map()
      for (const edge of edges) {
        if (!adjacency.has(edge.from)) adjacency.set(edge.from, new Set())
        if (!adjacency.has(edge.to)) adjacency.set(edge.to, new Set())
        adjacency.get(edge.from).add(edge.to)
        adjacency.get(edge.to).add(edge.from)
      }
      const paths = []
      const stack = [{ node: start, path: [start], visited: new Set([start]) }]
      while (stack.length && paths.length < maxPaths) {
        const current = stack.pop()
        if (current.path.length > maxDepth + 1) continue
        for (const next of adjacency.get(current.node) || []) {
          if (next === end) {
            paths.push([...current.path, next])
            if (paths.length >= maxPaths) break
            continue
          }
          if (current.visited.has(next)) continue
          const visited = new Set(current.visited)
          visited.add(next)
          stack.push({ node: next, path: [...current.path, next], visited })
        }
      }
      if (!paths.length) return null
      const nodes = new Set()
      const pickedEdges = new Set()
      for (const path of paths) {
        for (const id of path) nodes.add(id)
        for (let index = 0; index < path.length - 1; index++) {
          const a = path[index], b = path[index + 1]
          for (const edge of edges) {
            if ((edge.from === a && edge.to === b) || (edge.from === b && edge.to === a)) pickedEdges.add(edge)
          }
        }
      }
      return { paths, nodes, edges: pickedEdges }
    }

    function GraphView({ project, onOpen }) {
      const [graph, setGraph] = useState(null)
      const [error, setError] = useState('')
      const [search, setSearch] = useState('')
      const [hiddenEntities, setHiddenEntities] = useState(() => new Set())
      const [hiddenEdgeTypes, setHiddenEdgeTypes] = useState(() => new Set())
      const [hideLow, setHideLow] = useState(true)
      const [alwaysLabels, setAlwaysLabels] = useState(true)
      const [depth, setDepth] = useState(2)
      const [bfs, setBfs] = useState(null)
      const [path, setPath] = useState({ start: null, end: null, result: null, status: '右键两个节点设置路径起点/终点' })
      const [selected, setSelected] = useState(null)
      const [activePresets, setActivePresets] = useState(() => new Set())
      const [zoom, setZoom] = useState(1)
      const [pan, setPan] = useState({ x: 0, y: 0 })
      const [edgeTip, setEdgeTip] = useState(null)
      const svgRef = useRef(null)
      const dragRef = useRef(null)
      const movedRef = useRef(false)

      useEffect(() => {
        let alive = true
        setError('')
        getJson(`/autosci/api/graph${projectQuery(project)}&limit=2000`)
          .then((data) => { if (alive) setGraph(data) })
          .catch((err) => { if (alive) { setGraph(null); setError(String(err.message || err)) } })
        return () => { alive = false }
      }, [project])

      const layout = useMemo(() => {
        const nodes = (graph?.nodes || []).slice(0, 300)
        const width = 1500, height = 950
        const positions = new Map()
        const degree = new Map()
        const edges = (graph?.edges || []).filter((edge) => nodes.some((node) => node.id === edge.from) && nodes.some((node) => node.id === edge.to))
        for (const edge of edges) {
          degree.set(edge.from, (degree.get(edge.from) || 0) + 1)
          degree.set(edge.to, (degree.get(edge.to) || 0) + 1)
        }
        const entities = {}
        nodes.forEach((node, index) => {
          const angle = (index / Math.max(1, nodes.length)) * Math.PI * 2
          const radius = 220 + Math.random() * 120
          entities[node.id] = node.kind
          positions.set(node.id, {
            x: width / 2 + Math.cos(angle) * radius + (Math.random() - 0.5) * 90,
            y: height / 2 + Math.sin(angle) * radius + (Math.random() - 0.5) * 90,
            vx: 0, vy: 0, degree: 0,
          })
        })
        const list = nodes.map((node) => ({ id: node.id, ...positions.get(node.id) }))
        const byId = new Map(list.map((node) => [node.id, node]))
        const links = edges.map((edge) => ({ source: byId.get(edge.from), target: byId.get(edge.to) })).filter((edge) => edge.source && edge.target)
        for (const link of links) { link.source.degree++; link.target.degree++ }
        const N = list.length
        const densityScale = Math.min(2.2, 1 + Math.sqrt(Math.max(0, N - 20)) * 0.12)
        const REPULSION = 16000 * densityScale
        const LINK_STRENGTH = 0.003
        const LINK_DISTANCE = 320 * densityScale
        const GRAVITY = 0.010
        const DAMPING = 0.85
        const COLLISION_PAD = 28
        const MAX_SPEED = 40
        const ITERS = N > 160 ? 260 : 500
        const radiusOf = (node) => Math.min(4 + Math.sqrt(node.degree) * 4, 20)
        for (let iter = 0; iter < ITERS; iter++) {
          for (let i = 0; i < N; i++) {
            for (let j = i + 1; j < N; j++) {
              const a = list[i], b = list[j]
              let dx = b.x - a.x, dy = b.y - a.y
              let d2 = dx * dx + dy * dy
              if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1 }
              const d = Math.sqrt(d2)
              const force = REPULSION / d2
              const fx = (dx / d) * force, fy = (dy / d) * force
              a.vx -= fx; a.vy -= fy; b.vx += fx; b.vy += fy
            }
          }
          for (const link of links) {
            const dx = link.target.x - link.source.x
            const dy = link.target.y - link.source.y
            const distance = Math.sqrt(dx * dx + dy * dy) || 1
            const force = (distance - LINK_DISTANCE) * LINK_STRENGTH
            const fx = (dx / distance) * force, fy = (dy / distance) * force
            link.source.vx += fx; link.source.vy += fy
            link.target.vx -= fx; link.target.vy -= fy
          }
          for (const node of list) {
            node.vx += (width / 2 - node.x) * GRAVITY
            node.vy += (height / 2 - node.y) * GRAVITY
          }
          for (let i = 0; i < N; i++) {
            for (let j = i + 1; j < N; j++) {
              const a = list[i], b = list[j]
              const minDistance = radiusOf(a) + radiusOf(b) + COLLISION_PAD
              const dx = b.x - a.x, dy = b.y - a.y
              const distance = Math.sqrt(dx * dx + dy * dy) || 1
              if (distance < minDistance) {
                const overlap = (minDistance - distance) / 2
                const nx = dx / distance, ny = dy / distance
                a.x -= nx * overlap; a.y -= ny * overlap
                b.x += nx * overlap; b.y += ny * overlap
              }
            }
          }
          for (const node of list) {
            node.vx *= DAMPING; node.vy *= DAMPING
            const speed = Math.sqrt(node.vx * node.vx + node.vy * node.vy)
            if (speed > MAX_SPEED) { node.vx = (node.vx / speed) * MAX_SPEED; node.vy = (node.vy / speed) * MAX_SPEED }
            node.x += node.vx; node.y += node.vy
          }
        }
        const final = new Map(list.map((node) => [node.id, { x: node.x, y: node.y, radius: radiusOf(node) }]))
        return { nodes, edges, positions: final, width, height, degree }
      }, [graph])

      const visibleNodes = useMemo(() => {
        if (!layout) return []
        return layout.nodes.filter((node) => !hiddenEntities.has(node.kind))
      }, [layout, hiddenEntities])
      const visibleNodeIds = useMemo(() => new Set(visibleNodes.map((node) => node.id)), [visibleNodes])
      const visibleEdges = useMemo(() => {
        if (!layout) return []
        return layout.edges.filter((edge) => visibleNodeIds.has(edge.from) && visibleNodeIds.has(edge.to)
          && !hiddenEdgeTypes.has(edge.type || 'ref')
          && !(hideLow && String(edge.confidence || '').toLowerCase() === 'low'))
      }, [layout, visibleNodeIds, hiddenEdgeTypes, hideLow])
      const activeHighlight = path.result || bfs
      const entityCounts = useMemo(() => {
        const counts = {}
        for (const node of layout?.nodes || []) counts[node.kind] = (counts[node.kind] || 0) + 1
        return counts
      }, [layout])
      const edgeCounts = useMemo(() => {
        const counts = {}
        for (const edge of layout?.edges || []) counts[edge.type || 'ref'] = (counts[edge.type || 'ref'] || 0) + 1
        return counts
      }, [layout])
      const leftoverEdgeTypes = useMemo(() => {
        const listed = new Set(Object.values(EDGE_CATEGORY_GROUPS).flat())
        return Object.keys(edgeCounts).filter((type) => !listed.has(type)).sort()
      }, [edgeCounts])

      const startBfs = (id) => {
        setSelected(id)
        setPath((value) => ({ ...value, result: null }))
        setBfs(bfsSet(id, depth, visibleEdges))
      }
      const focusNode = (id) => {
        const node = layout?.positions.get(id)
        if (!node || !svgRef.current) return
        const rect = svgRef.current.getBoundingClientRect()
        const nextZoom = 2
        setZoom(nextZoom)
        setPan({ x: rect.width / 2 - node.x * nextZoom, y: rect.height / 2 - node.y * nextZoom })
        startBfs(id)
      }
      const onNodeClick = (event, id) => {
        event.stopPropagation()
        if (movedRef.current) { movedRef.current = false; return }
        startBfs(id)
      }
      const onNodeContext = (event, id) => {
        event.preventDefault(); event.stopPropagation()
        setBfs(null)
        setPath((current) => {
          if (!current.start || (current.start && current.end)) {
            return { start: id, end: null, result: null, status: `起点：${shortRef(id)}。右键另一个节点设终点。` }
          }
          if (id === current.start) return current
          const result = findPaths(current.start, id, visibleEdges)
          return result
            ? { start: current.start, end: id, result, status: `${result.paths.length} 条路径（≤4 跳）` }
            : { start: current.start, end: id, result: null, status: '4 跳内没有路径' }
        })
      }
      const resetView = () => { setZoom(1); setPan({ x: 0, y: 0 }) }
      const fitView = () => {
        if (!layout || !svgRef.current) return
        const rect = svgRef.current.getBoundingClientRect()
        const xs = visibleNodes.map((node) => layout.positions.get(node.id)?.x || 0)
        const ys = visibleNodes.map((node) => layout.positions.get(node.id)?.y || 0)
        const minX = Math.min(...xs) - 80, maxX = Math.max(...xs) + 80
        const minY = Math.min(...ys) - 60, maxY = Math.max(...ys) + 60
        const nextZoom = Math.max(0.25, Math.min(2, Math.min(rect.width / (maxX - minX || 1), rect.height / (maxY - minY || 1))))
        setZoom(nextZoom)
        setPan({ x: -minX * nextZoom + (rect.width - (maxX - minX) * nextZoom) / 2, y: -minY * nextZoom + (rect.height - (maxY - minY) * nextZoom) / 2 })
      }
      const onWheel = (event) => {
        event.preventDefault()
        if (!svgRef.current) return
        const rect = svgRef.current.getBoundingClientRect()
        const mx = event.clientX - rect.left, my = event.clientY - rect.top
        const worldX = (mx - pan.x) / zoom, worldY = (my - pan.y) / zoom
        const nextZoom = Math.max(0.15, Math.min(5, zoom * (event.deltaY < 0 ? 1.12 : 0.89)))
        setZoom(nextZoom)
        setPan({ x: mx - worldX * nextZoom, y: my - worldY * nextZoom })
      }
      const onBackgroundDown = (event) => {
        if (event.button !== 0) return
        dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y }
        movedRef.current = false
      }
      const onBackgroundMove = (event) => {
        if (!dragRef.current) return
        const dx = event.clientX - dragRef.current.x
        const dy = event.clientY - dragRef.current.y
        if (Math.abs(dx) + Math.abs(dy) > 3) movedRef.current = true
        setPan({ x: dragRef.current.panX + dx, y: dragRef.current.panY + dy })
      }
      const onBackgroundUp = () => { dragRef.current = null }
      const toggleEntity = (kind) => setHiddenEntities((current) => {
        const next = new Set(current)
        if (next.has(kind)) next.delete(kind); else next.add(kind)
        return next
      })
      const toggleEdgeType = (type) => setHiddenEdgeTypes((current) => {
        const next = new Set(current)
        if (next.has(type)) next.delete(type); else next.add(type)
        return next
      })
      const toggleGroup = (group, checked) => {
        const types = (EDGE_CATEGORY_GROUPS[group] || []).filter((type) => edgeCounts[type])
        setHiddenEdgeTypes((current) => {
          const next = new Set(current)
          for (const type of types) { if (checked) next.delete(type); else next.add(type) }
          return next
        })
      }
      const applyPreset = (key) => {
        if (key === 'All') {
          setHiddenEdgeTypes(new Set())
          setActivePresets(new Set())
          return
        }
        const nextActive = new Set(activePresets)
        if (nextActive.has(key)) nextActive.delete(key); else nextActive.add(key)
        setActivePresets(nextActive)
        if (!nextActive.size) { setHiddenEdgeTypes(new Set()); return }
        const categories = new Set()
        for (const preset of nextActive) for (const category of EDGE_PRESETS[preset] || []) categories.add(category)
        const visibleTypes = new Set()
        for (const category of categories) for (const type of EDGE_CATEGORY_GROUPS[category] || []) visibleTypes.add(type)
        setHiddenEdgeTypes(new Set(Object.keys(edgeCounts).filter((type) => !visibleTypes.has(type))))
      }
      const clearBfs = () => { setBfs(null); setSelected(null) }
      const clearPath = () => setPath({ start: null, end: null, result: null, status: '右键两个节点设置路径起点/终点' })
      const searchResults = search.trim()
        ? visibleNodes.filter((node) => `${node.label || ''} ${node.id}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 20)
        : []

      if (error) return h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 13, padding: 12 } }, error)
      if (!graph) return h('div', { style: { ...muted, padding: 16 } }, '加载图谱…')
      if (!layout.nodes.length) return h('div', { style: { ...muted, padding: 16 } }, '图谱为空；先入库论文并连概念。')
      const selectedNode = selected ? layout.nodes.find((node) => node.id === selected) : null
      const infoNeighbors = selectedNode ? [...neighborsOf(selectedNode.id, visibleEdges)] : []
      const labelVisible = alwaysLabels || zoom >= 0.9
      const isDimmed = (id) => activeHighlight && !activeHighlight.nodes.has(id)

      return h('div', { style: { display: 'grid', gridTemplateColumns: '270px minmax(0, 1fr) 240px', gap: 10, minHeight: 0, height: '100%' } },
        h('aside', { style: { ...surface, padding: 12, overflow: 'auto', fontSize: 12 } },
          h('h3', { style: { margin: '0 0 8px', fontSize: 15 } }, 'Graph'),
          h('input', { value: search, onChange: (event) => setSearch(event.target.value), placeholder: 'Search nodes…',
            style: { width: '100%', boxSizing: 'border-box', padding: '5px 8px', borderRadius: 7, border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit', fontSize: 12 } }),
          searchResults.length ? h('div', { style: { margin: '6px 0', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 7, overflow: 'hidden' } },
            searchResults.map((node) => h('div', { key: node.id, onClick: () => { focusNode(node.id); setSearch('') },
              style: { padding: '5px 8px', cursor: 'pointer', borderBottom: '1px solid var(--dsw-alias-border-l1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } },
              h('i', { style: { display: 'inline-block', width: 7, height: 7, borderRadius: 99, background: KIND_COLORS[node.kind] || '#999', marginRight: 6 } }), node.label || node.id))) : null,
          h('h4', { style: sectionTitle }, 'Preset views'),
          h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 4 } },
            ['Citations', 'Methods', 'Ideas', 'People', 'Concepts', 'All'].map((key) => h('button', {
              key, onClick: () => applyPreset(key), style: { ...buttonStyle, padding: '3px 7px', fontSize: 11,
                background: activePresets.has(key) ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-bg-layer-1)',
                color: activePresets.has(key) ? '#fff' : 'inherit' },
            }, `${key === 'Citations' ? '📚 ' : key === 'Methods' ? '🔬 ' : key === 'Ideas' ? '💡 ' : key === 'People' ? '👥 ' : key === 'Concepts' ? '🎯 ' : '🌐 '}${key}`)),
            h('button', { onClick: () => applyPreset('All'), style: { ...buttonStyle, padding: '3px 7px', fontSize: 11 } }, '↺ All on')),
          h('h4', { style: sectionTitle }, 'Entity types'),
          ENTITY_TYPES.filter((kind) => entityCounts[kind]).map((kind) => h('label', { key: kind, style: rowStyle },
            h('input', { type: 'checkbox', checked: !hiddenEntities.has(kind), onChange: () => toggleEntity(kind) }),
            h('i', { style: { display: 'inline-block', width: 8, height: 8, borderRadius: 99, background: KIND_COLORS[kind] || '#999' } }),
            `${ENTITY_LABELS[kind]} (${entityCounts[kind]})`)),
          h('h4', { style: sectionTitle }, 'Edge types'),
          Object.entries(EDGE_CATEGORY_GROUPS).map(([group, types]) => {
            const present = types.filter((type) => edgeCounts[type])
            if (!present.length) return null
            const allOn = present.every((type) => !hiddenEdgeTypes.has(type))
            return h('details', { key: group, open: true, style: { margin: '4px 0' } },
              h('summary', { style: { cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600 } },
                h('input', { type: 'checkbox', checked: allOn, onChange: (event) => toggleGroup(group, event.target.checked), onClick: (event) => event.stopPropagation() }),
                group, h('span', { style: { ...muted, fontWeight: 400 } }, ` (${present.reduce((sum, type) => sum + (edgeCounts[type] || 0), 0)})`)),
              present.sort().map((type) => h('label', { key: type, style: { ...rowStyle, paddingLeft: 18 } },
                h('input', { type: 'checkbox', checked: !hiddenEdgeTypes.has(type), onChange: () => toggleEdgeType(type) }),
                h('i', { style: { display: 'inline-block', width: 8, height: 3, background: edgeColor(type), opacity: 0.9 } }),
                h('span', { style: { fontSize: 11 } }, type, h('span', { style: muted }, ` · ${edgeCounts[type]}`)))))
          }),
          leftoverEdgeTypes.length ? h('details', { style: { margin: '4px 0' } },
            h('summary', { style: { cursor: 'pointer', fontWeight: 600 } }, 'Other'),
            leftoverEdgeTypes.map((type) => h('label', { key: type, style: { ...rowStyle, paddingLeft: 18 } },
              h('input', { type: 'checkbox', checked: !hiddenEdgeTypes.has(type), onChange: () => toggleEdgeType(type) }),
              h('span', { style: { fontSize: 11 } }, type, h('span', { style: muted }, ` · ${edgeCounts[type]}`))))) : null,
          h('h4', { style: sectionTitle }, 'Display options'),
          h('label', { style: rowStyle }, h('input', { type: 'checkbox', checked: hideLow, onChange: (event) => setHideLow(event.target.checked) }), 'Hide low-confidence edges'),
          h('label', { style: rowStyle }, h('input', { type: 'checkbox', checked: alwaysLabels, onChange: (event) => setAlwaysLabels(event.target.checked) }), 'Always show labels'),
          h('h4', { style: sectionTitle }, 'BFS depth'),
          h('div', { style: { display: 'flex', gap: 6, alignItems: 'center' } },
            h('input', { type: 'number', min: 1, max: 5, value: depth, onChange: (event) => setDepth(Math.max(1, Math.min(5, Number(event.target.value) || 2))),
              style: { width: 54, padding: '3px 6px', borderRadius: 6, border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit' } }),
            h('button', { onClick: () => selected && startBfs(selected), style: { ...buttonStyle, padding: '3px 7px', fontSize: 11 } }, '应用'),
            h('button', { onClick: clearBfs, style: { ...buttonStyle, padding: '3px 7px', fontSize: 11 } }, 'Clear')),
          h('h4', { style: sectionTitle }, 'Path query'),
          h('div', { style: { ...muted, fontSize: 11, marginBottom: 4 } }, path.status),
          h('button', { onClick: clearPath, style: { ...buttonStyle, padding: '3px 7px', fontSize: 11 } }, 'Reset path'),
          h('p', { style: { ...muted, fontSize: 11, marginTop: 10 } }, `${layout.nodes.length} nodes · ${layout.edges.length} edges`),
          h('p', { style: { ...muted, fontSize: 10.5, lineHeight: 1.5 } }, '左键：BFS 高亮邻居；右键：路径起点/终点；双击：在阅读器中打开；拖拽空白：平移；滚轮：缩放。')),
        h('div', { style: { position: 'relative', ...surface, overflow: 'hidden', minHeight: 600 } },
          h('div', { style: { position: 'absolute', top: 8, right: 8, zIndex: 2, display: 'flex', gap: 4 } },
            h('button', { onClick: () => setZoom((value) => Math.min(5, value * 1.2)), style: { ...buttonStyle, padding: '2px 7px' } }, '+'),
            h('button', { onClick: () => setZoom((value) => Math.max(0.15, value / 1.2)), style: { ...buttonStyle, padding: '2px 7px' } }, '−'),
            h('button', { onClick: fitView, style: { ...buttonStyle, padding: '2px 7px' } }, 'Fit'),
            h('button', { onClick: resetView, style: { ...buttonStyle, padding: '2px 7px' } }, '100%'),
            h('button', { onClick: () => { clearBfs(); clearPath() }, style: { ...buttonStyle, padding: '2px 7px' } }, 'Clear')),
          h('svg', {
            ref: svgRef,
            viewBox: `0 0 ${layout.width} ${layout.height}`,
            preserveAspectRatio: 'xMidYMid meet',
            style: { width: '100%', height: '100%', display: 'block', cursor: dragRef.current ? 'grabbing' : 'default' },
            onWheel,
            onMouseDown: onBackgroundDown,
            onMouseMove: onBackgroundMove,
            onMouseUp: onBackgroundUp,
            onMouseLeave: onBackgroundUp,
            onClick: () => { if (!movedRef.current) { setSelected(null); setBfs(null); setPath((value) => ({ ...value, result: null })) } },
          },
            h('defs', null,
              Object.entries(EDGE_WORKFLOW_COLORS).map(([workflow, color]) => h('marker', {
                key: workflow, id: `graph-arrow-${workflow}`, viewBox: '0 0 10 10', refX: 9, refY: 5,
                markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse',
              }, h('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: color })))),
            h('g', { transform: `translate(${pan.x} ${pan.y}) scale(${zoom})` },
              visibleEdges.map((edge, index) => {
                const a = layout.positions.get(edge.from), b = layout.positions.get(edge.to)
                if (!a || !b) return null
                const workflow = edgeWorkflow(edge.type)
                const highlighted = activeHighlight?.edges.has(edge)
                const dim = activeHighlight && !highlighted
                return h('line', {
                  key: `edge-${index}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y,
                  stroke: edgeColor(edge.type), strokeWidth: highlighted ? 2.6 : (edge.confidence === 'high' ? 2 : edge.confidence === 'low' ? 0.8 : 1.3),
                  opacity: dim ? 0.05 : highlighted ? 0.95 : 0.55,
                  strokeDasharray: String(edge.type || '').startsWith('fm_') ? '5 4' : undefined,
                  markerEnd: EDGE_SYMMETRIC.has(edge.type) ? undefined : `url(#graph-arrow-${workflow})`,
                  style: { cursor: 'pointer' },
                  onMouseMove: (event) => setEdgeTip({ x: event.clientX, y: event.clientY, edge }),
                  onMouseLeave: () => setEdgeTip(null),
                })
              }),
              visibleNodes.map((node) => {
                const position = layout.positions.get(node.id)
                if (!position) return null
                const dim = isDimmed(node.id)
                const highlighted = activeHighlight?.nodes.has(node.id)
                const isSelected = selected === node.id
                const radius = position.radius + (isSelected || highlighted ? 2 : 0)
                const label = String(node.label || shortRef(node.id))
                return h('g', {
                  key: node.id,
                  style: { cursor: 'pointer' },
                  onClick: (event) => onNodeClick(event, node.id),
                  onDoubleClick: (event) => { event.stopPropagation(); if (onOpen) onOpen(node.id) },
                  onContextMenu: (event) => onNodeContext(event, node.id),
                },
                  h('circle', { cx: position.x, cy: position.y, r: radius,
                    fill: KIND_COLORS[node.kind] || '#999', opacity: dim ? 0.12 : 1,
                    stroke: isSelected ? '#e94560' : highlighted ? '#e94560' : 'rgba(127,127,127,.18)', strokeWidth: isSelected || highlighted ? 2.5 : 1 }),
                  labelVisible && !dim ? h('text', {
                    x: position.x, y: position.y + radius + 12, textAnchor: 'middle', fontSize: isSelected ? 12 : 10.5,
                    fontWeight: isSelected ? 700 : 400, fill: 'var(--dsw-alias-label-primary)',
                    style: { pointerEvents: 'none', paintOrder: 'stroke', stroke: 'var(--dsw-alias-bg-base)', strokeWidth: 3, strokeLinejoin: 'round' },
                  }, label.length > 30 ? `${label.slice(0, 29)}…` : label) : null,
                  h('title', null, `${node.kind}/${shortRef(node.id)}\n${label}`))
              }))
          ),
          edgeTip ? h('div', { style: { position: 'fixed', left: edgeTip.x + 12, top: edgeTip.y + 12, zIndex: 50, maxWidth: 320,
            padding: '8px 10px', borderRadius: 8, background: 'var(--dsw-alias-bg-overlay)', border: '1px solid var(--dsw-alias-border-l1)',
            boxShadow: '0 8px 30px rgba(0,0,0,.25)', fontSize: 11, lineHeight: 1.5, pointerEvents: 'none' } },
            h('strong', null, edgeTip.edge.type),
            h('div', null, `${shortRef(edgeTip.edge.from)} → ${shortRef(edgeTip.edge.to)}`),
            edgeTip.edge.source ? h('div', { style: muted }, `source: ${edgeTip.edge.source}`) : null,
            edgeTip.edge.field ? h('div', { style: muted }, `field: ${edgeTip.edge.field}`) : null,
            edgeTip.edge.confidence ? h('div', { style: muted }, `confidence: ${edgeTip.edge.confidence}`) : null,
            edgeTip.edge.evidence ? h('div', { style: { marginTop: 4, ...muted } }, String(edgeTip.edge.evidence).slice(0, 220)) : null) : null),
        h('aside', { style: { ...surface, padding: 12, overflow: 'auto', fontSize: 12 } },
          selectedNode ? h('div', null,
            h('h4', { style: { margin: '0 0 6px', fontSize: 14, wordBreak: 'break-word' } }, selectedNode.label || selectedNode.id),
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 5, ...muted, marginBottom: 8 } },
              h('i', { style: { width: 8, height: 8, borderRadius: 99, background: KIND_COLORS[selectedNode.kind] || '#999' } }),
              `${selectedNode.kind} / ${shortRef(selectedNode.id)}`),
            h('div', { style: { ...muted, marginBottom: 8 } }, `度：${layout.degree.get(selectedNode.id) || 0}`),
            h('button', { onClick: () => onOpen && onOpen(selectedNode.id), style: { ...buttonStyle, width: '100%', marginBottom: 10 } }, '在阅读器中打开 →'),
            h('div', { style: { fontWeight: 600, marginBottom: 4 } }, `邻居 (${infoNeighbors.length})`),
            infoNeighbors.slice(0, 60).map((id) => h('div', { key: id, onClick: () => focusNode(id), style: { padding: '3px 0', cursor: 'pointer', ...muted, fontSize: 11, wordBreak: 'break-all' } }, shortRef(id))))
          : h('div', { style: muted }, '点击节点查看详情；右键两个节点计算路径；双击打开阅读器。')))
    }

    const CODE_EXT = new Set(['py', 'js', 'jsx', 'ts', 'tsx', 'c', 'h', 'cpp', 'hpp', 'java', 'go', 'rs', 'rb', 'php',
      'sql', 'css', 'scss', 'xml', 'json', 'jsonl', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'sh', 'ps1', 'bat', 'tex', 'bib', 'r', 'm', 'jl', 'lua', 'vue', 'svelte'])
    const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico'])
    const HTML_EXT = new Set(['html', 'htm'])
    const OFFICE_EXT = new Set(['docx', 'pptx', 'doc', 'xls', 'ppt'])
    const CODE_KEYWORDS = new Set(('def class return if elif else for while in import from as with try except finally raise ' +
      'function const let var interface type export default async await new this typeof instanceof extends implements ' +
      'public private protected static void int float double char bool string struct enum namespace using template typename ' +
      'include ifdef ifndef endif define import package func go defer chan select case switch break continue map range ' +
      'fn mut impl trait pub use mod match loop where self super true false null nil None True False').split(/\s+/))

    function extOf(name) {
      const index = String(name || '').lastIndexOf('.')
      return index < 0 ? '' : String(name).slice(index + 1).toLowerCase()
    }

    function columnName(index) {
      let value = index + 1
      let name = ''
      while (value > 0) {
        const remainder = (value - 1) % 26
        name = String.fromCharCode(65 + remainder) + name
        value = Math.floor((value - 1) / 26)
      }
      return name
    }

    function fileBadge(entry) {
      if (entry.kind === 'dir') return '📁'
      const ext = extOf(entry.name)
      if (IMAGE_EXT.has(ext)) return '🖼'
      if (ext === 'pdf') return 'PDF'
      if (ext === 'docx' || ext === 'doc') return 'W'
      if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') return 'X'
      if (ext === 'pptx' || ext === 'ppt') return 'P'
      if (ext === 'md' || ext === 'markdown') return '#'
      if (CODE_EXT.has(ext)) return '{}'
      return '📄'
    }

    function typeLabel(path) {
      const ext = extOf(path)
      return ext ? ext.toUpperCase() : 'FILE'
    }

    function highlightLine(line) {
      const out = []
      const pattern = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g
      let last = 0
      let match
      while ((match = pattern.exec(line))) {
        if (match.index > last) out.push(line.slice(last, match.index))
        const token = match[0]
        let color = null
        if (token.startsWith('//') || token.startsWith('#')) color = '#6b7d95'
        else if (token.startsWith('/*')) color = '#6b7d95'
        else if (/^["'`]/.test(token)) color = '#a5d6ff'
        else if (/^\d/.test(token)) color = '#fbbf24'
        else if (CODE_KEYWORDS.has(token)) color = '#c084fc'
        out.push(color ? h('span', { key: match.index, style: { color } }, token) : token)
        last = match.index + token.length
      }
      if (last < line.length) out.push(line.slice(last))
      return out
    }

    function CodePreview({ path, text }) {
      const [copied, setCopied] = useState(false)
      const [wrap, setWrap] = useState(false)
      const lines = String(text || '').split(/\r?\n/)
      const copy = async () => {
        try { await navigator.clipboard.writeText(text || ''); setCopied(true); setTimeout(() => setCopied(false), 1200) } catch {}
      }
      return h('div', { style: { display: 'flex', flexDirection: 'column', minHeight: 0 } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderBottom: '1px solid var(--dsw-alias-border-l1)' } },
          h('code', { style: { fontSize: 11, ...muted } }, typeLabel(path)),
          h('span', { style: { flex: 1, fontSize: 12, ...muted } }, `${lines.length} 行`),
          h('button', { onClick: () => setWrap((value) => !value), style: { ...buttonStyle, padding: '3px 8px' } }, wrap ? '不换行' : '自动换行'),
          h('button', { onClick: copy, style: { ...buttonStyle, padding: '3px 8px' } }, copied ? '已复制' : '复制')),
        h('div', { style: { overflow: 'auto', maxHeight: '72vh', background: '#0b1220', borderBottomLeftRadius: 8, borderBottomRightRadius: 8 } },
          h('div', { style: { display: 'table', minWidth: '100%', fontFamily: 'ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace', fontSize: 12.5, lineHeight: 1.7 } },
            lines.map((line, index) => h('div', { key: index, style: { display: 'table-row' } },
              h('span', { style: { display: 'table-cell', width: 48, textAlign: 'right', padding: '0 10px 0 12px', color: '#475569', userSelect: 'none', borderRight: '1px solid #1e293b' } }, index + 1),
              h('span', { style: { display: 'table-cell', padding: '0 14px', whiteSpace: wrap ? 'pre-wrap' : 'pre', color: '#dbeafe', wordBreak: wrap ? 'break-word' : 'normal' } }, highlightLine(line) || ' '))))))
    }

    function DocumentPreview({ path, html, kind }) {
      const paper = kind === 'sheet'
        ? { maxWidth: 980, padding: '28px 34px' }
        : kind === 'slides'
          ? { maxWidth: 860, padding: '40px 48px' }
          : { maxWidth: 820, padding: '56px 64px' }
      return h('div', { style: { display: 'flex', justifyContent: 'center', padding: '8px 0 24px' } },
        h('div', {
          className: 'autosci-paper',
          style: { width: '100%', ...paper, background: '#ffffff', color: '#1f2937', borderRadius: 4,
            boxShadow: '0 12px 40px rgba(15, 23, 42, .18)', fontFamily: 'Georgia, "Songti SC", "Source Han Serif SC", serif',
            fontSize: kind === 'sheet' ? 12 : 15, lineHeight: kind === 'sheet' ? 1.5 : 1.85, overflow: 'auto' },
          dangerouslySetInnerHTML: { __html: html || '' } }))
    }

    function PreviewToolbar({ selected, project, downloadUrl }) {
      return h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, padding: '6px 4px 10px', flexWrap: 'wrap' } },
        h('span', { style: { fontSize: 13, fontWeight: 600, wordBreak: 'break-all' } }, selected.path),
        h('span', { style: { fontSize: 10, padding: '2px 7px', borderRadius: 999, border: '1px solid var(--dsw-alias-border-l1)', ...muted } }, typeLabel(selected.path)),
        h('span', { style: { flex: 1 } }),
        h('a', { href: downloadUrl, target: '_blank', rel: 'noreferrer', style: { ...accent, fontSize: 12 } }, '下载原文件'))
    }

    function SpreadsheetPreview({ path, sheets }) {
      const list = Array.isArray(sheets) ? sheets : []
      const [active, setActive] = useState(0)
      const [selected, setSelected] = useState({ r: 0, c: 0 })
      const sheet = list[Math.min(active, Math.max(0, list.length - 1))]
      const meta = useMemo(() => {
        const merges = new Map()
        const covered = new Set()
        const widths = sheet?.widths || []
        for (const range of sheet?.merges || []) {
          const match = String(range).match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/)
          if (!match) continue
          const col = (letters) => letters.split('').reduce((sum, ch) => sum * 26 + (ch.charCodeAt(0) - 64), 0) - 1
          const r1 = Number(match[2]) - 1, c1 = col(match[1])
          const r2 = Number(match[4]) - 1, c2 = col(match[3])
          merges.set(`${r1}:${c1}`, { rows: r2 - r1 + 1, cols: c2 - c1 + 1 })
          for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (r !== r1 || c !== c1) covered.add(`${r}:${c}`)
        }
        return { merges, covered, widths }
      }, [sheet])
      const rows = sheet?.rows || []
      const cols = Math.min(40, Math.max(1, ...rows.map((row) => row.length), sheet?.colsTotal || 1))
      const cellAt = (r, c) => rows[r]?.[c] || { v: '' }
      const selectedCell = cellAt(selected.r, selected.c)
      const selectedValue = String(selectedCell.v ?? '')
      const selectedRef = `${columnName(selected.c)}${selected.r + 1}`
      const cellStyle = (cell) => {
        const style = cell.s || {}
        return {
          background: style.bg || 'transparent',
          color: style.color || 'inherit',
          fontWeight: style.bold ? 700 : 400,
          fontStyle: style.italic ? 'italic' : 'normal',
          textAlign: style.align || 'left',
          whiteSpace: style.wrap ? 'pre-wrap' : 'pre',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          padding: '2px 7px',
          fontSize: 12,
          lineHeight: '18px',
        }
      }
      if (!sheet) return h('div', { style: { ...muted, padding: 16 } }, '空工作簿')
      return h('div', { style: { display: 'flex', flexDirection: 'column', minHeight: 0 } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, padding: '4px 2px 8px', flexWrap: 'wrap' } },
          h('span', { style: { fontSize: 12, fontWeight: 600 } }, '表格预览'),
          h('span', { style: { fontSize: 11, ...muted } }, `${sheet.rowsTotal || rows.length} 行 × ${sheet.colsTotal || cols} 列`),
          sheet.truncated ? h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-state-warn-primary)' } }, '仅显示前 200 行 / 40 列') : null,
          h('span', { style: { flex: 1 } }),
          h('span', { style: { fontSize: 11, ...muted } }, '原文件未修改，预览为只读')),
        list.length > 1 ? h('div', { style: { display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 6 } },
          list.map((item, index) => h('button', {
            key: item.name, onClick: () => { setActive(index); setSelected({ r: 0, c: 0 }) },
            style: { ...buttonStyle, padding: '3px 10px', fontSize: 11, whiteSpace: 'nowrap',
              background: index === active ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-bg-layer-1)',
              color: index === active ? '#fff' : 'inherit' },
          }, item.name))) : null,
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, padding: '5px 8px', marginBottom: 6,
          border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 7, background: 'var(--dsw-alias-bg-layer-1)', fontSize: 12 } },
          h('span', { style: { width: 42, textAlign: 'center', fontWeight: 600, ...muted } }, selectedRef),
          h('span', { style: { width: 1, height: 16, background: 'var(--dsw-alias-border-l1)' } }),
          h('span', { style: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, selectedValue || ' ')),
        h('div', { style: { overflow: 'auto', maxHeight: '66vh', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff' } },
          h('table', { style: { borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: 12, color: '#111827', background: '#fff' } },
            h('colgroup', null,
              h('col', { style: { width: 46 } }),
              Array.from({ length: cols }, (_, index) => h('col', { key: index, style: { width: meta.widths[index] || 120 } }))),
            h('thead', null,
              h('tr', null,
                h('th', { style: { position: 'sticky', left: 0, top: 0, zIndex: 4, background: '#e2e8f0', border: '1px solid #cbd5e1', width: 46 } }, ''),
                Array.from({ length: cols }, (_, c) => h('th', {
                  key: c,
                  style: { position: 'sticky', top: 0, zIndex: 3, background: '#e2e8f0', border: '1px solid #cbd5e1',
                    fontWeight: 600, fontSize: 11, color: '#475569', padding: '3px 0', userSelect: 'none' },
                }, columnName(c)))))),
            h('tbody', null,
              rows.map((row, r) => h('tr', { key: r },
                h('th', { style: { position: 'sticky', left: 0, zIndex: 2, background: selected.r === r ? '#dbeafe' : '#f1f5f9',
                  border: '1px solid #cbd5e1', fontWeight: 500, fontSize: 11, color: '#64748b', textAlign: 'center', width: 46, userSelect: 'none' } }, r + 1),
                Array.from({ length: cols }, (_, c) => {
                  const key = `${r}:${c}`
                  if (meta.covered.has(key)) return null
                  const merge = meta.merges.get(key)
                  const cell = cellAt(r, c)
                  const isSelected = selected.r === r && selected.c === c
                  return h('td', {
                    key: c,
                    colSpan: merge?.cols || 1,
                    rowSpan: merge?.rows || 1,
                    title: String(cell.v ?? ''),
                    onClick: () => setSelected({ r, c }),
                    style: { ...cellStyle(cell), border: '1px solid #e5e7eb', cursor: 'cell',
                      outline: isSelected ? '2px solid #2563eb' : 'none', outlineOffset: -2,
                      background: isSelected ? '#eff6ff' : (cell.s?.bg || '#fff') },
                  }, String(cell.v ?? ''))
                }))))))
    }

    function WordHtmlPreview({ html }) {
      const page = String(html || '').replace('</head>', `<style>html,body{background:#fff;color:#111827;}body{max-width:820px;margin:0 auto;padding:32px 48px;font-family:"Calibri","Microsoft YaHei",sans-serif;font-size:14px;line-height:1.7;}</style></head>`)
      return h('div', { style: { padding: '4px 0 16px' } },
        h('iframe', {
          title: 'Word 文档预览', sandbox: '', srcDoc: page,
          style: { width: '100%', height: '74vh', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 8, background: '#fff' },
        }))
    }

    function SlidesPreview({ slides }) {
      const list = Array.isArray(slides) ? slides : []
      const [index, setIndex] = useState(0)
      const current = list[Math.min(index, Math.max(0, list.length - 1))]
      if (!current) return h('div', { style: { ...muted, padding: 16 } }, '空演示文稿')
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 } },
          h('span', { style: { fontWeight: 600 } }, '幻灯片'),
          h('span', { style: muted }, `${index + 1} / ${list.length}`),
          h('span', { style: { flex: 1 } }),
          h('button', { onClick: () => setIndex(Math.max(0, index - 1)), disabled: index === 0, style: buttonStyle }, '← 上一页'),
          h('button', { onClick: () => setIndex(Math.min(list.length - 1, index + 1)), disabled: index >= list.length - 1, style: buttonStyle }, '下一页 →'),
          h('button', { onClick: () => setIndex(0), style: buttonStyle }, '回到首页')),
        h('div', { style: { background: '#0b1220', borderRadius: 10, padding: 14, display: 'flex', justifyContent: 'center', alignItems: 'center' } },
          h('img', { src: current.image, alt: `slide ${index + 1}`, style: { maxWidth: '100%', maxHeight: '66vh', borderRadius: 4, boxShadow: '0 10px 30px rgba(0,0,0,.35)', background: '#fff' } })),
        list.length > 1 ? h('div', { style: { display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 } },
          list.map((slide, slideIndex) => h('button', {
            key: slide.index, onClick: () => setIndex(slideIndex),
            style: { padding: 2, borderRadius: 6, flex: '0 0 auto', cursor: 'pointer',
              border: slideIndex === index ? '2px solid var(--dsw-alias-brand-primary)' : '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)' },
          }, h('img', { src: slide.image, alt: `thumb ${slide.index}`, style: { width: 118, height: 66, objectFit: 'contain', display: 'block', borderRadius: 3, background: '#fff' } })))) : null,
        h('div', { style: { ...muted, fontSize: 11 } }, '由 PowerPoint 导出为逐页 PNG，原文件未修改。'))
    }

    function FilesView({ project }) {
      const [dir, setDir] = useState('')
      const [entries, setEntries] = useState([])
      const [selected, setSelected] = useState(null)
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState('')
      const blobRef = useRef('')

      useEffect(() => {
        if (!project) return
        let alive = true
        setError(''); setLoading(true)
        getJson(`/autosci/api/files?project=${encodeURIComponent(project)}&path=${encodeURIComponent(dir)}`)
          .then((data) => { if (alive) setEntries(data.entries || []) })
          .catch((err) => { if (alive) { setEntries([]); setError(String(err.message || err)) } })
          .finally(() => { if (alive) setLoading(false) })
        return () => { alive = false }
      }, [project, dir])

      useEffect(() => () => {
        if (blobRef.current) URL.revokeObjectURL(blobRef.current)
      }, [])

      const open = async (entry) => {
        if (entry.kind === 'dir') { setDir(entry.path); setSelected(null); return }
        const ext = extOf(entry.name)
        setSelected({ path: entry.path, entry, loading: true })
        try {
          if (IMAGE_EXT.has(ext) || ext === 'pdf' || HTML_EXT.has(ext)) {
            const kind = IMAGE_EXT.has(ext) ? 'image' : ext === 'pdf' ? 'pdf' : 'html-raw'
            const response = await requestFetch(apiUrl('/autosci/api/file', { project, path: entry.path }), { cache: 'no-store', credentials: 'omit' })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            const blob = await response.blob()
            const url = URL.createObjectURL(blob)
            if (blobRef.current) URL.revokeObjectURL(blobRef.current)
            blobRef.current = url
            setSelected({ path: entry.path, entry, preview: { kind, url } })
            return
          }
          if (OFFICE_EXT.has(ext)) {
            const response = await requestFetch(apiUrl('/autosci/api/file', { project, path: entry.path }), { cache: 'no-store', credentials: 'omit' })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            const type = (response.headers.get('content-type') || '').toLowerCase()
            if (type.includes('application/pdf')) {
              const blob = await response.blob()
              const url = URL.createObjectURL(blob)
              if (blobRef.current) URL.revokeObjectURL(blobRef.current)
              blobRef.current = url
              setSelected({ path: entry.path, entry, preview: { kind: 'pdf', url, converted: true } })
              return
            }
            if (type.includes('application/json')) {
              const preview = await response.json()
              setSelected({ path: entry.path, entry, preview })
              return
            }
            throw new Error(`Office 预览返回了未知类型：${type || 'unknown'}`)
          }
          const preview = await requestJson(apiUrl('/autosci/api/file', { project, path: entry.path }))
          setSelected({ path: entry.path, entry, preview })
        } catch (err) {
          setSelected({ path: entry.path, entry, error: String(err.message || err) })
        }
      }

      const crumbs = dir ? dir.split('/') : []
      const breadcrumb = h('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap', fontSize: 12, alignItems: 'center' } },
        h('button', { onClick: () => { setDir(''); setSelected(null) }, style: buttonStyle }, '项目根目录'),
        crumbs.map((part, index) => h('span', { key: index, style: { display: 'contents' } },
          h('span', { style: muted }, '/'),
          h('button', {
            onClick: () => { setDir(crumbs.slice(0, index + 1).join('/')); setSelected(null) },
            style: buttonStyle,
          }, part))))

      const previewBody = () => {
        if (!selected) return h('div', { style: { ...muted, padding: 16 } }, '从左侧选择文件；代码、Markdown、PDF、图片、HTML、DOCX、XLSX、PPTX、CSV、Notebook 可直接预览。')
        if (selected.loading) return h('div', { style: { ...muted, padding: 16 } }, '加载预览…')
        if (selected.error) return h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 13, padding: 16 } }, selected.error)
        const preview = selected.preview || {}
        const ext = extOf(selected.path)
        if (preview.kind === 'image') return h('div', { style: { padding: '8px 0 24px', textAlign: 'center' } },
          h('img', { src: preview.url, alt: selected.path, style: { maxWidth: '100%', maxHeight: '76vh', borderRadius: 6, boxShadow: '0 8px 30px rgba(15,23,42,.16)' } }))
        if (preview.kind === 'pdf') return h('div', null,
          h('iframe', { src: preview.url, title: selected.path, style: { width: '100%', height: '76vh', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 8, background: '#fff' } }),
          h('div', { style: { ...muted, fontSize: 12, marginTop: 6 } }, '若内嵌 PDF 被浏览器拦截，可点右上角「下载原文件」或在新窗口打开。'))
        if (preview.kind === 'html-raw') return h('iframe', { src: preview.url, title: selected.path, sandbox: '', style: { width: '100%', height: '76vh', border: 0, borderRadius: 8, background: '#fff' } })
        if (preview.kind === 'word-html') return h(WordHtmlPreview, { html: preview.html })
        if (preview.kind === 'slides') return h(SlidesPreview, { slides: preview.slides })
        if (preview.kind === 'sheet') return h(SpreadsheetPreview, { path: selected.path, sheets: preview.sheets })
        if (preview.kind === 'text') {
          if (ext === 'md' || ext === 'markdown') {
            return h('div', { style: { display: 'flex', justifyContent: 'center', padding: '8px 0 24px' } },
              h('div', { className: 'autosci-paper', style: { width: '100%', maxWidth: 860, padding: '48px 56px', background: '#fff', color: '#1f2937', borderRadius: 4, boxShadow: '0 12px 40px rgba(15,23,42,.16)', fontFamily: 'Georgia, "Songti SC", serif', fontSize: 15, lineHeight: 1.85 } },
                h(Markdown, { text: preview.text })))
          }
          return h(CodePreview, { path: selected.path, text: preview.text })
        }
        if (preview.kind === 'html') {
          if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') return h(DocumentPreview, { path: selected.path, html: preview.html, kind: 'sheet' })
          if (ext === 'pptx') return h(DocumentPreview, { path: selected.path, html: preview.html, kind: 'slides' })
          if (ext === 'ipynb') return h(DocumentPreview, { path: selected.path, html: preview.html, kind: 'slides' })
          return h(DocumentPreview, { path: selected.path, html: preview.html, kind: 'doc' })
        }
        if (preview.kind === 'binary') return h('div', { style: { padding: 16 } },
          h('div', { style: muted }, '该格式暂不支持内嵌预览，可下载或在本机打开。'))
        return h('div', { style: { ...muted, padding: 16 } }, '未知预览类型')
      }

      const downloadUrl = selected ? apiUrl('/autosci/api/file', { project, path: selected.path, download: '1' }) : '#'

      return h('div', { style: { display: 'grid', gridTemplateColumns: '300px 1fr', gap: 12, minHeight: 0 } },
        h('style', null, `.autosci-paper h1,.autosci-paper h2,.autosci-paper h3,.autosci-paper h4{font-family:ui-sans-serif,system-ui,"Microsoft YaHei",sans-serif;color:#0f172a;line-height:1.3;margin:1.2em 0 .5em} .autosci-paper h1{font-size:1.7em;border-bottom:1px solid #e5e7eb;padding-bottom:.3em} .autosci-paper h2{font-size:1.35em} .autosci-paper h3{font-size:1.12em} .autosci-paper p{margin:.7em 0} .autosci-paper table{border-collapse:collapse;width:100%;margin:12px 0;font-size:.86em;font-family:ui-sans-serif,system-ui,sans-serif} .autosci-paper th,.autosci-paper td{border:1px solid #d1d5db;padding:6px 9px;text-align:left;vertical-align:top} .autosci-paper th{background:#f3f4f6;font-weight:600} .autosci-paper tr:nth-child(even) td{background:#fafafa} .autosci-paper pre{background:#f8fafc;border:1px solid #e5e7eb;border-radius:6px;padding:10px 12px;overflow:auto;font-family:ui-monospace,Consolas,monospace;font-size:12px;line-height:1.6;white-space:pre-wrap} .autosci-paper .muted{color:#6b7280} .autosci-paper ul,.autosci-paper ol{padding-left:1.6em}`),
        h('div', { style: { ...surface, padding: 8, overflow: 'auto' } },
          breadcrumb,
          h('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 } },
            [['samples', '样例'], ['raw/papers', 'raw/papers'], ['outputs', 'outputs'], ['wiki', 'wiki']].map(([target, label]) =>
              h('button', { key: target, onClick: () => { setDir(target); setSelected(null) }, style: buttonStyle }, label))),
          error ? h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 12, marginTop: 8 } }, error) : null,
          loading ? h('div', { style: { ...muted, fontSize: 12, marginTop: 8 } }, '加载中…') : null,
          h('div', { style: { marginTop: 8 } },
            entries.map((entry) => h('div', {
              key: entry.path,
              onClick: () => open(entry),
              style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '7px 8px', borderRadius: 6,
                cursor: 'pointer', fontSize: 12, background: selected?.path === entry.path ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                borderBottom: '1px solid var(--dsw-alias-border-l1)' },
            },
              h('span', { style: { display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 } },
                h('span', { style: { width: 20, textAlign: 'center', fontSize: 11, ...muted } }, fileBadge(entry)),
                h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, entry.name)),
              entry.kind === 'file' ? h('span', { style: { ...muted, fontSize: 11 } }, entry.size > 1024 ? `${Math.round(entry.size / 1024)} KB` : `${entry.size} B`) : null)))),
        h('div', { style: { ...surface, padding: 16, overflow: 'auto', minHeight: 0 } },
          selected && !selected.loading && !selected.error ? h(PreviewToolbar, { selected, project, downloadUrl }) : null,
          previewBody()))
    }

    function ProjectManager({ projects, current, defaultProject, onClose, onSwitch, onRemove, onDefault, refresh }) {
      const [busy, setBusy] = useState('')
      const [error, setError] = useState('')
      const total = projects.reduce((acc, item) => {
        const counts = item.state?.counts || {}
        for (const key of ['papers', 'concepts', 'ideas', 'methods', 'experiments', 'edges']) acc[key] = (acc[key] || 0) + (counts[key] || 0)
        return acc
      }, {})
      const run = async (action, path, label) => {
        setBusy(path); setError('')
        try {
          await getJson(`/autosci/api/projects?action=${action}&path=${encodeURIComponent(path)}`)
          await refresh()
        } catch (err) { setError(String(err.message || err)) } finally { setBusy('') }
      }
      return h('div', { style: { position: 'fixed', inset: 0, zIndex: 220, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 } },
        h('div', { style: { width: 'min(860px, 100%)', maxHeight: '86vh', overflow: 'auto', background: 'var(--dsw-alias-bg-overlay)', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 12, padding: 16 } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 } },
            h('strong', { style: { fontSize: 15 } }, '全部科研项目'),
            h('span', { style: { ...muted, fontSize: 11 } }, `${projects.length} 个项目`),
            h('span', { style: { flex: 1 } }),
            h('button', { onClick: onClose, style: buttonStyle }, '关闭')),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: 6, marginBottom: 10 } },
            [['papers', '论文'], ['concepts', '概念'], ['ideas', '想法'], ['methods', '方法'], ['experiments', '实验'], ['edges', '边']].map(([key, label]) =>
              h('div', { key, style: { ...surface, padding: 7, textAlign: 'center' } },
                h('div', { style: { fontSize: 16, fontWeight: 700 } }, total[key] || 0),
                h('div', { style: { ...muted, fontSize: 10 } }, label)))),
          error ? h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 12, marginBottom: 8 } }, error) : null,
          h('div', { style: { display: 'grid', gap: 6 } },
            projects.map((item) => {
              const counts = item.state?.counts || {}
              const git = item.state?.git
              const isCurrent = item.path === current
              return h('div', { key: item.path, style: { ...surface, padding: 9, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
                h('div', { style: { flex: 1, minWidth: 220 } },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                    h('strong', { style: { fontSize: 12 } }, item.name || item.path),
                    isCurrent ? h('span', { style: { fontSize: 9, padding: '1px 6px', borderRadius: 999, background: 'var(--dsw-alias-brand-primary)', color: '#fff' } }, '当前') : null,
                    item.path === defaultProject ? h('span', { style: { ...muted, fontSize: 9 } }, '默认') : null,
                    !item.exists ? h('span', { style: { fontSize: 9, color: 'var(--dsw-alias-state-error-primary)' } }, '路径不存在') : null),
                  h('div', { style: { ...muted, fontSize: 10, wordBreak: 'break-all' } }, item.path),
                  h('div', { style: { ...muted, fontSize: 10, marginTop: 2 } },
                    item.state?.initialized ? `papers ${counts.papers || 0} · concepts ${counts.concepts || 0} · ideas ${counts.ideas || 0} · edges ${counts.edges || 0}` : '未初始化',
                    git?.isRepo ? ` · ${git.branch || '?'}${git.dirty ? ' (dirty)' : ''}` : '')),
                h('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } },
                  h('button', { onClick: () => onSwitch(item.path), disabled: isCurrent || !item.exists, style: { ...buttonStyle, padding: '3px 8px', fontSize: 11 } }, isCurrent ? '已打开' : '切换'),
                  h('button', { onClick: () => run('default', item.path), disabled: busy === item.path, style: { ...buttonStyle, padding: '3px 8px', fontSize: 11 } }, '设为默认'),
                  h('button', { onClick: () => run('remove', item.path), disabled: busy === item.path || projects.length <= 1, style: { ...buttonStyle, padding: '3px 8px', fontSize: 11 } }, '移除')))
            }))))
    }

    function ResearchView() {
      const [project, setProject] = useState(getStoredProject)
      const [draft, setDraft] = useState(getStoredProject)
      const [projects, setProjects] = useState([])
      const [defaultProject, setDefaultProject] = useState('')
      const [managerOpen, setManagerOpen] = useState(false)
      const [state, setState] = useState(null)
      const [log, setLog] = useState(null)
      const [error, setError] = useState('')
      const [tab, setTab] = useState('overview')
      const [focusRef, setFocusRef] = useState('')
      const [refresh, setRefresh] = useState(0)
      const [query, setQuery] = useState('')
      const [searchRows, setSearchRows] = useState([])
      const [showSearch, setShowSearch] = useState(false)

      const loadProjects = async () => {
        const value = await getJson('/autosci/api/projects')
        setProjects(value.projects || [])
        setDefaultProject(value.default || '')
        return value
      }

      useEffect(() => {
        let alive = true
        getJson('/autosci/api/projects')
          .then((value) => {
            if (!alive) return
            setProjects(value.projects || [])
            setDefaultProject(value.default || '')
            if (!project) {
              const preferred = value.default || value.projects?.[0]?.path || ''
              if (preferred) { setProject(preferred); setDraft(preferred); storeProject(preferred) }
            }
          })
          .catch(() => {})
        return () => { alive = false }
      }, [refresh])

      useEffect(() => {
        let alive = true
        if (!project) return () => { alive = false }
        setError('')
        Promise.all([
          getJson(`/autosci/api/state${projectQuery(project)}`),
          getJson(`/autosci/api/log${projectQuery(project)}&tail=30`),
        ]).then(([nextState, nextLog]) => {
          if (alive) { setState(nextState); setLog(nextLog) }
        }).catch((err) => { if (alive) { setState(null); setError(String(err.message || err)) } })
        return () => { alive = false }
      }, [project, refresh])

      useEffect(() => {
        if (!project || query.trim().length < 2) { setSearchRows([]); return }
        let alive = true
        const timer = setTimeout(() => {
          getJson(`/autosci/api/search?project=${encodeURIComponent(project)}&q=${encodeURIComponent(query.trim())}`)
            .then((value) => { if (alive) setSearchRows(value.rows || []) })
            .catch(() => { if (alive) setSearchRows([]) })
        }, 180)
        return () => { alive = false; clearTimeout(timer) }
      }, [query, project])

      const switchProject = (value) => {
        const path = String(value || '').trim()
        if (!path) return
        storeProject(path)
        setDraft(path)
        setProject(path)
        setTab('overview')
        setFocusRef('')
        setRefresh((n) => n + 1)
      }
      const save = () => switchProject(draft)
      const addCurrent = async () => {
        const value = draft.trim()
        if (!value) return
        try {
          await getJson(`/autosci/api/projects?action=add&path=${encodeURIComponent(value)}`)
          switchProject(value)
        } catch (err) { setError(String(err.message || err)) }
      }
      const initialize = async () => {
        if (!project) return
        try {
          await getJson(`/autosci/api/write?project=${encodeURIComponent(project)}&op=init`)
          setRefresh((n) => n + 1)
        } catch (err) { setError(String(err.message || err)) }
      }

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 12, padding: 16, height: '100%', boxSizing: 'border-box', background: 'var(--dsw-alias-bg-base)' } },
        h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
          h('div', { style: { fontSize: 18, fontWeight: 700 } }, 'AutoSci 科研工作站'),
          h('span', { style: { ...muted, fontSize: 11 } }, '项目'),
          h('select', {
            value: project || '',
            onChange: (event) => switchProject(event.target.value),
            title: '切换项目',
            style: { maxWidth: 260, padding: '6px 8px', borderRadius: 8, fontSize: 12,
              border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit' },
          },
            !projects.some((item) => item.path === project) && project ? h('option', { value: project }, project) : null,
            projects.map((item) => h('option', { key: item.path, value: item.path }, `${item.name || item.path}${item.exists === false ? ' (缺失)' : ''}`))),
          h('input', {
            value: draft, onChange: (event) => setDraft(event.target.value),
            placeholder: '科研项目绝对路径', spellCheck: false,
            style: { flex: 1, minWidth: 220, padding: '6px 10px', borderRadius: 8,
              border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit' },
          }),
          h('button', { onClick: save, style: buttonStyle }, '打开'),
          h('button', { onClick: addCurrent, style: buttonStyle }, '加入项目'),
          h('button', { onClick: () => setManagerOpen(true), style: buttonStyle }, `项目管理${projects.length ? ` (${projects.length})` : ''}`),
          state && state.initialized === false ? h('button', { onClick: initialize, style: buttonStyle }, '初始化此目录') : null,
          h('button', { onClick: () => setRefresh((n) => n + 1), style: buttonStyle }, '刷新')),
        managerOpen ? h(ProjectManager, {
          projects, current: project, defaultProject,
          onClose: () => setManagerOpen(false),
          onSwitch: (path) => { switchProject(path); setManagerOpen(false) },
          refresh: async () => { await loadProjects(); setRefresh((n) => n + 1) },
        }) : null,
        h('div', { style: { display: 'flex', gap: 6 } },
          [['overview', '概览'], ['reader', '阅读'], ['tags', '标签'], ['files', '文件'], ['graph', '图谱']].map(([item, label]) => h('button', {
            key: item, onClick: () => setTab(item),
            style: { ...buttonStyle, background: tab === item ? 'var(--dsw-alias-bg-layer-2)' : 'transparent' },
          }, label))),
        h('div', { style: { position: 'relative' } },
          h('input', {
            value: query,
            onChange: (event) => { setQuery(event.target.value); setShowSearch(true) },
            onFocus: () => setShowSearch(true),
            onKeyDown: (event) => { if (event.key === 'Escape') { setShowSearch(false); setQuery('') } },
            placeholder: '搜索实体 / 跳转（论文、概念、想法、方法…）',
            spellCheck: false,
            style: { width: '100%', boxSizing: 'border-box', padding: '5px 10px', borderRadius: 8, fontSize: 12,
              border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit' },
          }),
          showSearch && query.trim().length >= 2 ? h('div', { style: { position: 'absolute', zIndex: 20, top: '100%', left: 0, right: 0, marginTop: 4,
            maxHeight: 260, overflow: 'auto', background: 'var(--dsw-alias-bg-overlay)', border: '1px solid var(--dsw-alias-border-l1)',
            borderRadius: 8, boxShadow: '0 12px 30px rgba(0,0,0,.25)' } },
            searchRows.length ? searchRows.map((row) => h('div', {
              key: `${row.kind}/${row.slug}`,
              onClick: () => { setFocusRef(`${row.kind}/${row.slug}`); setTab('reader'); setShowSearch(false); setQuery('') },
              style: { padding: '6px 10px', fontSize: 12, cursor: 'pointer', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
            },
              h('span', { style: { ...muted, fontSize: 10, marginRight: 6 } }, row.kind),
              h('span', { style: { fontWeight: 600 } }, row.title || row.slug),
              row.status ? h('span', { style: { ...muted, fontSize: 10, marginLeft: 6 } }, ` · ${row.status}`) : null)) : h('div', { style: { ...muted, padding: 10, fontSize: 12 } }, '没有匹配的实体')) : null),
        error ? h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 13 } }, error) : null,
        h('div', { style: { flex: 1, minHeight: 0, overflow: 'auto' } },
          h(Boundary, null,
            tab === 'overview' ? h(DashboardView, { project })
              : tab === 'reader' ? h(Reader, { project, focusRef })
                : tab === 'tags' ? h(TagsView, { project, onOpen: (ref) => { setFocusRef(ref); setTab('reader') } })
                  : tab === 'files' ? h(FilesView, { project })
                    : h(GraphView, { project, onOpen: (ref) => { setFocusRef(ref); setTab('reader') } }))))
    }

    function Settings() {
      const [config, setConfig] = useState(null)
      const [draft, setDraft] = useState(getStoredProject)
      useEffect(() => { getJson('/autosci/api/config').then(setConfig).catch(() => {}) }, [])
      return h('div', { style: { display: 'grid', gap: 12, padding: 16 } },
        h('div', { style: { fontSize: 18, fontWeight: 700 } }, 'AutoSci'),
        h('div', { style: { ...surface, padding: 12, fontSize: 13 } },
          h('div', null, h('strong', null, '默认科研项目：')),
          h('input', {
            value: draft, onChange: (event) => setDraft(event.target.value),
            placeholder: '绝对路径', style: { width: '100%', marginTop: 6, padding: '6px 10px',
              borderRadius: 8, border: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit' },
          }),
          h('button', { onClick: () => storeProject(draft.trim()), style: { ...buttonStyle, marginTop: 8 } }, '保存到本机'),
          h('div', { style: { ...muted, marginTop: 6 } }, '该值只保存在浏览器 localStorage；Host 的 defaultProject 可在 cordis.patch.yml 中配置。')),
        h('div', { style: { ...surface, padding: 12, fontSize: 13 } },
          h('div', null, h('strong', null, '引擎：')),
          h('div', { style: muted }, `Python: ${config?.python || '未探测'}`),
          h('div', { style: muted }, `仓库: ${config?.repoRoot || '未探测'}`),
          h('div', { style: muted }, `默认项目: ${config?.defaultProject || '未设置'}`)))
    }

    function ToolCard(props) {
      const [open, setOpen] = useState(false)
      const block = props.block || {}
      const summary = props.phase === 'result'
        ? (block.isError ? '执行失败' : '已完成')
        : (props.phase === 'preparing' ? '准备中' : '执行中')
      let detail = ''
      try { detail = JSON.stringify(block, null, 2).slice(0, 4000) } catch { detail = String(block) }
      return h('div', { style: { ...surface, padding: 8, margin: '4px 0', fontSize: 12 } },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', cursor: 'pointer' }, onClick: () => setOpen(!open) },
          h('span', null, h('strong', null, 'AutoSci'), ` · ${props.toolName || ''}`),
          h('span', { style: muted }, summary)),
        open ? h('pre', { style: { whiteSpace: 'pre-wrap', maxHeight: 320, overflow: 'auto', marginTop: 8 } }, detail) : null)
    }

    function AutoSciIcon() {
      return h('svg', { viewBox: '0 0 24 24', width: 16, height: 16, 'aria-hidden': true, style: { display: 'block' } },
        h('circle', { cx: 12, cy: 12, r: 3, fill: 'currentColor' }),
        h('circle', { cx: 5, cy: 6, r: 2, fill: 'currentColor', opacity: 0.8 }),
        h('circle', { cx: 19, cy: 6, r: 2, fill: 'currentColor', opacity: 0.8 }),
        h('circle', { cx: 5, cy: 18, r: 2, fill: 'currentColor', opacity: 0.8 }),
        h('circle', { cx: 19, cy: 18, r: 2, fill: 'currentColor', opacity: 0.8 }),
        h('path', { d: 'M12 9V6M9 12H6M15 12h3M12 15v3', stroke: 'currentColor', strokeWidth: 1.4, fill: 'none' }))
    }

    function AutoSciPanel() {
      return h(Boundary, null, h(ResearchView))
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.view', () => ctx.slots.register({
          name: 'conversation.view', id: 'autosci-research', order: 20, label: '科研',
        }, () => h(Boundary, null, h(ResearchView))))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: 'autosci-panel', order: 5, label: 'AutoSci',
        }, AutoSciIcon))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: 'autosci-panel',
        }, AutoSciPanel))
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: 'autosci', order: 90, label: 'AutoSci',
        }, () => h(Boundary, null, h(Settings))))
        for (const key of ['autosci_status', 'autosci_search', 'autosci_get', 'autosci_lint',
          'autosci_worktree', 'autosci_merge', 'autosci_publish', 'autosci_archive']) {
          ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
            name: 'tool.call.toolview', key,
          }, ToolCard))
        }
      },
    }
  },
})
