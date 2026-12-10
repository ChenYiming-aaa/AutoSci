window.__ModuleLoader__.load({
  id: '@local/dsh-autosci',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useState } = React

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
      try { return window.localStorage.getItem('autosci.project') || '' } catch { return '' }
    }
    function storeProject(value) {
      try { window.localStorage.setItem('autosci.project', value) } catch {}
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

    function Reader({ project }) {
      const [kind, setKind] = useState('papers')
      const [rows, setRows] = useState([])
      const [page, setPage] = useState(null)
      const [error, setError] = useState('')
      const kinds = ['papers', 'concepts', 'ideas', 'methods', 'experiments']
      useEffect(() => {
        let alive = true
        setPage(null); setError('')
        getJson(`/autosci/api/entities${projectQuery(project)}&kind=${kind}`)
          .then((data) => { if (alive) setRows(data.rows || []) })
          .catch((err) => { if (alive) { setRows([]); setError(String(err.message || err)) } })
        return () => { alive = false }
      }, [project, kind])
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
            h('div', { style: { fontSize: 12, ...muted, marginBottom: 8 } }, `${page.kind}/${page.slug}`),
            h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 } },
              Object.entries(page.frontmatter || {}).slice(0, 12).map(([key, value]) =>
                (value === null || value === '' || (Array.isArray(value) && !value.length)) ? null :
                  h('span', { key, style: { fontSize: 11, padding: '2px 8px', borderRadius: 999,
                    border: '1px solid var(--dsw-alias-border-l1)', ...muted } },
                    `${key}: ${Array.isArray(value) ? value.join(', ') : String(value)}`))),
            h(Markdown, { text: page.body || '' }),
            page.outEdges?.length ? h('div', { style: { marginTop: 12, fontSize: 12 } },
              h('strong', null, '出边'), h('ul', null, page.outEdges.map((edge, index) =>
                h('li', { key: index }, `${edge.type} → ${edge.to}`)))) : null)
          : h('div', { style: muted }, '从左侧选择一篇论文/概念/想法。')))
    }

    const KIND_COLORS = {
      papers: '#38bdf8', concepts: '#a78bfa', topics: '#34d399', people: '#fbbf24',
      ideas: '#f472b6', methods: '#fb923c', experiments: '#22d3ee',
      Summary: '#e2e8f0', foundations: '#94a3b8',
    }

    const EDGE_COLORS = {
      uses_concept: '#38bdf8', addresses_gap: '#f472b6', tested_by: '#22d3ee',
      supports: '#34d399', contradicts: '#f87171', related_to: '#a78bfa',
    }

    function GraphView({ project }) {
      const [graph, setGraph] = useState(null)
      const [error, setError] = useState('')
      const [zoom, setZoom] = useState(1)
      useEffect(() => {
        let alive = true
        setError('')
        getJson(`/autosci/api/graph${projectQuery(project)}&limit=500`)
          .then((data) => { if (alive) setGraph(data) })
          .catch((err) => { if (alive) { setGraph(null); setError(String(err.message || err)) } })
        return () => { alive = false }
      }, [project])

      const layout = useMemo(() => {
        const nodes = (graph?.nodes || []).slice(0, 240)
        const width = 900, height = 560
        const anchors = {
          papers: [width * 0.2, height * 0.38], concepts: [width * 0.5, height * 0.5],
          ideas: [width * 0.8, height * 0.38], methods: [width * 0.3, height * 0.76],
          experiments: [width * 0.68, height * 0.76], topics: [width * 0.5, height * 0.16],
          Summary: [width * 0.86, height * 0.64], foundations: [width * 0.12, height * 0.64],
        }
        const positions = new Map()
        const degree = new Map()
        for (const edge of graph?.edges || []) {
          degree.set(edge.from, (degree.get(edge.from) || 0) + 1)
          degree.set(edge.to, (degree.get(edge.to) || 0) + 1)
        }
        nodes.forEach((node, index) => {
          const [ax, ay] = anchors[node.kind] || [width / 2, height / 2]
          const angle = index * 2.399963
          const radius = 24 + (index % 5) * 16
          positions.set(node.id, { x: ax + Math.cos(angle) * radius, y: ay + Math.sin(angle) * radius })
        })
        const edges = (graph?.edges || []).filter((edge) => positions.has(edge.from) && positions.has(edge.to))
        for (let step = 0; step < 180; step++) {
          const alpha = 1 - step / 180
          nodes.forEach((a, i) => {
            const pa = positions.get(a.id)
            nodes.forEach((b, j) => {
              if (i >= j) return
              const pb = positions.get(b.id)
              let dx = pa.x - pb.x, dy = pa.y - pb.y
              let dist = Math.hypot(dx, dy)
              if (dist < 0.5) { dx = (i - j) * 0.7 + 0.3; dy = (j - i) * 0.5 + 0.2; dist = 0.8 }
              const push = Math.min(24, 2600 / (dist * dist)) * alpha
              pa.x += (dx / dist) * push; pa.y += (dy / dist) * push
              pb.x -= (dx / dist) * push; pb.y -= (dy / dist) * push
            })
            const [ax, ay] = anchors[a.kind] || [width / 2, height / 2]
            pa.x += (ax - pa.x) * 0.012
            pa.y += (ay - pa.y) * 0.012
            pa.x = Math.max(40, Math.min(width - 120, pa.x))
            pa.y = Math.max(30, Math.min(height - 24, pa.y))
          })
          edges.forEach((edge) => {
            const pa = positions.get(edge.from), pb = positions.get(edge.to)
            const dx = pb.x - pa.x, dy = pb.y - pa.y
            const dist = Math.max(1, Math.hypot(dx, dy))
            const pull = Math.min(6, (dist - 110) * 0.012) * alpha
            pa.x += (dx / dist) * pull; pa.y += (dy / dist) * pull
            pb.x -= (dx / dist) * pull; pb.y -= (dy / dist) * pull
          })
        }
        return { nodes, edges, positions, width, height, degree }
      }, [graph])

      if (error) return h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 13 } }, error)
      if (!graph) return h('div', { style: muted }, '加载图谱…')
      if (!layout.nodes.length) return h('div', { style: muted }, '图谱为空；先入库论文并连概念。')
      const kinds = [...new Set(layout.nodes.map((node) => node.kind))]
      return h('div', { style: { ...surface, padding: 12 } },
        h('div', { style: { display: 'flex', gap: 12, marginBottom: 8, fontSize: 12, alignItems: 'center', flexWrap: 'wrap' } },
          h('span', { style: muted }, `节点 ${graph.totalNodes} · 边 ${graph.totalEdges}`),
          h('button', { onClick: () => setZoom((value) => Math.min(2.2, value + 0.2)), style: buttonStyle }, '+'),
          h('button', { onClick: () => setZoom((value) => Math.max(0.5, value - 0.2)), style: buttonStyle }, '−'),
          h('button', { onClick: () => setZoom(1), style: buttonStyle }, '重置'),
          h('span', { style: { display: 'flex', gap: 10, flexWrap: 'wrap' } },
            kinds.map((kind) => h('span', { key: kind, style: { display: 'inline-flex', alignItems: 'center', gap: 4, ...muted } },
              h('i', { style: { width: 8, height: 8, borderRadius: 99, background: KIND_COLORS[kind] || '#94a3b8', display: 'inline-block' } }), kind)))),
        h('svg', { viewBox: `0 0 ${layout.width} ${layout.height}`, style: { width: '100%', height: 560, display: 'block' } },
          h('defs', null,
            Object.entries(EDGE_COLORS).map(([type, color]) => h('marker', {
              key: type, id: `arrow-${type}`, viewBox: '0 0 10 10', refX: 9, refY: 5,
              markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse',
            }, h('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: color })))),
          h('g', { transform: `translate(${layout.width / 2 * (1 - zoom)} ${layout.height / 2 * (1 - zoom)}) scale(${zoom})` },
            layout.edges.map((edge, index) => {
              const a = layout.positions.get(edge.from), b = layout.positions.get(edge.to)
              if (!a || !b) return null
              const color = EDGE_COLORS[edge.type] || '#64748b'
              return h('line', { key: `e-${index}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y,
                stroke: color, strokeWidth: 1.4, opacity: 0.65,
                strokeDasharray: edge.type === 'addresses_gap' ? '5 4' : undefined,
                markerEnd: `url(#arrow-${edge.type})` })
            }),
            layout.nodes.map((node) => {
              const p = layout.positions.get(node.id)
              const radius = 6 + Math.min(8, (layout.degree.get(node.id) || 0) * 2)
              const label = String(node.label || node.id.split('/').slice(1).join('/'))
              return h('g', { key: node.id },
                h('circle', { cx: p.x, cy: p.y, r: radius, fill: KIND_COLORS[node.kind] || '#94a3b8', opacity: 0.95 }),
                h('text', { x: p.x + radius + 5, y: p.y + 4, fontSize: 11,
                  fill: 'var(--dsw-alias-label-secondary)', style: { pointerEvents: 'none' } },
                  label.length > 24 ? `${label.slice(0, 23)}…` : label),
                h('title', null, `${node.kind}/${node.id.split('/').slice(1).join('/')}\n${node.label || ''}`))
            }))))
    }

    const RAW_PREVIEW = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico', 'pdf', 'html', 'htm'])

    function FilesView({ project }) {
      const [dir, setDir] = useState('')
      const [entries, setEntries] = useState([])
      const [selected, setSelected] = useState(null)
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState('')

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

      const open = async (entry) => {
        if (entry.kind === 'dir') { setDir(entry.path); setSelected(null); return }
        const ext = (entry.name.split('.').pop() || '').toLowerCase()
        if (RAW_PREVIEW.has(ext)) {
          const kind = ext === 'pdf' ? 'pdf' : (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico'].includes(ext) ? 'image' : 'html-raw')
          setSelected({ path: entry.path, preview: { kind, url: apiUrl('/autosci/api/file', { project, path: entry.path }) } })
          return
        }
        setSelected({ path: entry.path, loading: true })
        try {
          const preview = await requestJson(apiUrl('/autosci/api/file', { project, path: entry.path }))
          setSelected({ path: entry.path, preview })
        } catch (err) {
          setSelected({ path: entry.path, error: String(err.message || err) })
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
        if (!selected) return h('div', { style: muted }, '从左侧选择文件；代码、Markdown、PDF、图片、HTML、DOCX、XLSX、PPTX、CSV、Notebook 可直接预览。')
        if (selected.loading) return h('div', { style: muted }, '加载预览…')
        if (selected.error) return h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 13 } }, selected.error)
        const preview = selected.preview || {}
        const fileUrl = apiUrl('/autosci/api/file', { project, path: selected.path })
        if (preview.kind === 'image') return h('img', { src: fileUrl, alt: selected.path, style: { maxWidth: '100%', maxHeight: '75vh', display: 'block', margin: 'auto' } })
        if (preview.kind === 'pdf') return h('iframe', { src: fileUrl, title: selected.path, style: { width: '100%', height: '75vh', border: 0 } })
        if (preview.kind === 'html-raw') return h('iframe', { src: fileUrl, title: selected.path, sandbox: '', style: { width: '100%', height: '75vh', border: 0, background: '#fff' } })
        if (preview.kind === 'text') return h('pre', { style: { whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 12, lineHeight: 1.55, margin: 0 } }, preview.text)
        if (preview.kind === 'html') return h('div', { className: 'autosci-preview', dangerouslySetInnerHTML: { __html: preview.html || '' } })
        if (preview.kind === 'binary') return h('div', null,
          h('div', { style: muted }, '该格式暂不支持内嵌预览，可下载或在本机打开。'),
          h('a', { href: fileUrl, target: '_blank', rel: 'noreferrer', style: { ...accent } }, '下载 / 打开文件'))
        return h('div', { style: muted }, '未知预览类型')
      }

      return h('div', { style: { display: 'grid', gridTemplateColumns: '300px 1fr', gap: 12, minHeight: 0 } },
        h('style', null, `.autosci-preview table{border-collapse:collapse;font-size:12px;margin:8px 0;width:100%} .autosci-preview th,.autosci-preview td{border:1px solid var(--dsw-alias-border-l1);padding:4px 6px;text-align:left;vertical-align:top} .autosci-preview h3{margin:12px 0 4px} .autosci-preview p{margin:4px 0} .autosci-preview .muted{color:var(--dsw-alias-label-secondary)}`),
        h('div', { style: { ...surface, padding: 8, overflow: 'auto' } },
          breadcrumb,
          h('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 } },
            [['samples', '样例'], ['raw/papers', 'raw/papers'], ['outputs', 'outputs'], ['wiki', 'wiki']].map(([target, label]) =>
              h('button', { key: target, onClick: () => { setDir(target); setSelected(null) }, style: buttonStyle }, label))),
          error ? h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 12, marginTop: 8 } }, error) : null,
          loading ? h('div', { style: { ...muted, fontSize: 12, marginTop: 8 } }, '加载中…') : null,
          entries.map((entry) => h('div', {
            key: entry.path,
            onClick: () => open(entry),
            style: { display: 'flex', justifyContent: 'space-between', gap: 8, padding: '6px 8px', borderRadius: 6,
              cursor: 'pointer', fontSize: 12, borderBottom: '1px solid var(--dsw-alias-border-l1)' },
          },
            h('span', null, `${entry.kind === 'dir' ? '📁' : '📄'} ${entry.name}`),
            entry.kind === 'file' ? h('span', { style: muted }, entry.size > 1024 ? `${Math.round(entry.size / 1024)} KB` : `${entry.size} B`) : null))),
        h('div', { style: { ...surface, padding: 16, overflow: 'auto', minHeight: 0 } },
          selected ? h('div', { style: { fontSize: 12, ...muted, marginBottom: 8 } }, selected.path) : null,
          previewBody()))
    }

    function ResearchView() {
      const [project, setProject] = useState(getStoredProject)
      const [draft, setDraft] = useState(getStoredProject)
      const [state, setState] = useState(null)
      const [log, setLog] = useState(null)
      const [error, setError] = useState('')
      const [tab, setTab] = useState('overview')
      const [refresh, setRefresh] = useState(0)

      useEffect(() => {
        let alive = true
        if (!project) {
          getJson('/autosci/api/config').then((config) => {
            if (alive && config.defaultProject) { setProject(config.defaultProject); setDraft(config.defaultProject) }
          }).catch(() => {})
          return () => { alive = false }
        }
        setError('')
        Promise.all([
          getJson(`/autosci/api/state${projectQuery(project)}`),
          getJson(`/autosci/api/log${projectQuery(project)}&tail=30`),
        ]).then(([nextState, nextLog]) => {
          if (alive) { setState(nextState); setLog(nextLog) }
        }).catch((err) => { if (alive) { setState(null); setError(String(err.message || err)) } })
        return () => { alive = false }
      }, [project, refresh])

      const save = () => {
        const value = draft.trim()
        storeProject(value)
        setProject(value)
        setRefresh((n) => n + 1)
      }

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 12, padding: 16, height: '100%', boxSizing: 'border-box', background: 'var(--dsw-alias-bg-base)' } },
        h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
          h('div', { style: { fontSize: 18, fontWeight: 700 } }, 'AutoSci 科研工作站'),
          h('input', {
            value: draft, onChange: (event) => setDraft(event.target.value),
            placeholder: '科研项目绝对路径', spellCheck: false,
            style: { flex: 1, minWidth: 260, padding: '6px 10px', borderRadius: 8,
              border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit' },
          }),
          h('button', { onClick: save, style: buttonStyle }, '打开'),
          h('button', { onClick: () => setRefresh((n) => n + 1), style: buttonStyle }, '刷新')),
        h('div', { style: { display: 'flex', gap: 6 } },
          [['overview', '概览'], ['reader', '阅读'], ['files', '文件'], ['graph', '图谱']].map(([item, label]) => h('button', {
            key: item, onClick: () => setTab(item),
            style: { ...buttonStyle, background: tab === item ? 'var(--dsw-alias-bg-layer-2)' : 'transparent' },
          }, label))),
        error ? h('div', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 13 } }, error) : null,
        h('div', { style: { flex: 1, minHeight: 0, overflow: 'auto' } },
          h(Boundary, null,
            tab === 'overview' ? h(Overview, { state, log })
              : tab === 'reader' ? h(Reader, { project })
                : tab === 'files' ? h(FilesView, { project })
                  : h(GraphView, { project }))))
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
