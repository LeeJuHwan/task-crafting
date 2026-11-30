// Task Crafting 소개 페이지. Aceternity 랜딩 구성(스포트라이트 히어로, 컨테이너 스크롤, 벤토 그리드)을 따른다.
// 가운데 창 안에서는 예시 기록을 넣은 진짜 앱이 메모리 저장소로 돌아간다.
import { motion, useScroll, useTransform, type MotionValue } from 'motion/react'
import { useMemo, useRef, type ReactNode } from 'react'
import App from '../App'
import { SAMPLE_CONFIG, sampleEvents } from '../domain/sample'
import { memoryPrefs, type Host } from '../host'
import { BoardStore } from '../store/boardStore'
import { createMemoryRepo } from '../store/memoryRepo'

const GITHUB = 'https://github.com/LeeJuHwan/task-crafting'
const INSTALL = 'obsidian://show-plugin?id=task-crafting'

export function Landing() {
  return (
    <div className="lp">
      <Nav />
      <Hero />
      <Showcase />
      <Features />
      <Steps />
      <Closing />
      <footer className="lp-foot">
        <span className="lp-logo" aria-hidden="true" />
        <span>Task Crafting</span>
        <span className="lp-sp" />
        <a href={GITHUB}>GitHub</a>
        <span>MIT License</span>
      </footer>
    </div>
  )
}

function Nav() {
  return (
    <header className="lp-nav">
      <a className="lp-brand" href="#top">
        <span className="lp-logo" aria-hidden="true" />
        Task Crafting
      </a>
      <nav>
        <a href="#features">Features</a>
        <a href="#how">How it works</a>
        <a href={GITHUB}>GitHub</a>
      </nav>
      <a className="lp-btn sm" href={INSTALL}>
        Install
      </a>
    </header>
  )
}

/** Aceternity Spotlight: 위에서 비스듬히 내려오는 빛 두 줄기가 천천히 흔들린다 */
function Spotlight() {
  return (
    <div className="lp-spot" aria-hidden="true">
      <motion.div className="beam left" animate={{ x: [0, 90, 0] }} transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.div className="beam right" animate={{ x: [0, -90, 0] }} transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }} />
    </div>
  )
}

const FLOATERS = [
  { t: 'Refund policy API', c: '#f7da4d', x: '7%', y: '58%', r: -7, d: 0 },
  { t: 'Review PR #482', c: '#8ccbf5', x: '84%', y: '30%', r: 6, d: 0.6 },
  { t: 'Renew SSL cert', c: '#ffae5c', x: '80%', y: '70%', r: -4, d: 1.2 },
  { t: 'Partner inquiry', c: '#f78cbb', x: '12%', y: '24%', r: 5, d: 1.8 },
]

function Hero() {
  return (
    <section className="lp-hero" id="top">
      <Spotlight />
      <div className="lp-grid" aria-hidden="true" />
      {FLOATERS.map((f) => (
        <motion.div
          key={f.t}
          className="lp-float"
          aria-hidden="true"
          style={{ left: f.x, top: f.y, backgroundColor: f.c, rotate: f.r }}
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: [0, -10, 0] }}
          transition={{ opacity: { duration: 0.6, delay: 0.3 + f.d * 0.3 }, y: { duration: 6, repeat: Infinity, ease: 'easeInOut', delay: f.d } }}
        >
          {f.t}
        </motion.div>
      ))}
      <motion.div className="lp-hero-in" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.2, 0, 0, 1] }}>
        <span className="lp-badge">
          <i aria-hidden="true" />
          Obsidian plugin
        </span>
        <h1>
          Bring hidden work
          <br />
          <span>to the surface.</span>
        </h1>
        <p>A sticky-note kanban inside your vault. Keep work in progress under a limit, see what is stuck, and review each week from your own history.</p>
        <div className="lp-cta">
          <a className="lp-btn" href={INSTALL}>
            Install in Obsidian
          </a>
          <a className="lp-btn ghost" href={GITHUB}>
            View on GitHub
          </a>
        </div>
        <small>Free and open source · Works offline · Interface in Korean</small>
      </motion.div>
    </section>
  )
}

/** Aceternity Container Scroll Animation: 기울어진 창이 스크롤에 따라 바로 선다 */
function Showcase() {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'start 0.25'] })
  const rotate = useTransform(scrollYProgress, [0, 1], [24, 0])
  const scale = useTransform(scrollYProgress, [0, 1], [0.9, 1])
  const lift = useTransform(scrollYProgress, [0, 1], [60, 0])
  return (
    <section className="lp-show" ref={ref}>
      <div className="lp-head">
        <h2>Your whole week, on one board</h2>
        <p>This is the real plugin running with sample data. Drag a sticky, open one, or switch to 회고 and 지표.</p>
      </div>
      <div className="lp-stage">
        <motion.div className="lp-window" style={{ rotateX: rotate, scale, y: lift }}>
          <Demo />
        </motion.div>
      </div>
    </section>
  )
}

function Demo() {
  const { store, host } = useMemo(() => {
    const store = new BoardStore(createMemoryRepo(sampleEvents(Date.now()), SAMPLE_CONFIG))
    const host: Host = { kind: 'obsidian', useHash: false, events: new EventTarget(), prefs: memoryPrefs() }
    return { store, host }
  }, [])
  return (
    <div className="lp-ob">
      <div className="lp-ob-bar">
        <i />
        <i />
        <i />
        <span>MyVault</span>
      </div>
      <div className="lp-ob-body">
        <aside className="lp-ob-side" aria-hidden="true">
          <b>MyVault</b>
          <span className="dir">task-crafting</span>
          <span className="file">flow.json</span>
          <span className="dir">cards</span>
          <span className="dir">reviews</span>
          <span className="file">2026-W48.md</span>
          <span className="dir muted">Daily</span>
          <span className="dir muted">Projects</span>
        </aside>
        <div className="lp-ob-main">
          <div className="lp-ob-tab">Task Crafting</div>
          <div className="workspace-leaf-content" data-type="task-crafting-board">
            <div className="view-content flow-view-content">
              <App store={store} host={host} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Aceternity Bento Grid */
function Features() {
  return (
    <section className="lp-sec" id="features">
      <div className="lp-head">
        <h2>Built around what slows work down</h2>
        <p>Every feature answers one question: what is taking your time this week?</p>
      </div>
      <div className="lp-bento">
        <Cell wide title="WIP limits that push back" body="Set a limit for work in progress. Anything past it drops below a limit line, and moving a card over the limit asks you why.">
          <div className="v-wip">
            <div className="col">
              <Sticky c="#f7da4d">Refund API</Sticky>
              <Sticky c="#8ccbf5">Review PR</Sticky>
            </div>
            <div className="limit">
              <span>Limit 2 · 1 over</span>
            </div>
            <Sticky c="#f78cbb" spill>
              Partner inquiry
            </Sticky>
          </div>
        </Cell>
        <Cell title="Time thieves, counted live" body="Too much WIP, unplanned work, dependencies and neglected cards show at the top of the board.">
          <div className="v-thieves">
            {[
              ['Too much WIP', '3/2', true],
              ['Unplanned', '2', false],
              ['Dependencies', '4', true],
              ['Neglected', '1', true],
            ].map(([n, v, bad]) => (
              <span key={n as string} className={bad ? 'bad' : ''}>
                <i />
                {n}
                <b>{v}</b>
              </span>
            ))}
          </div>
        </Cell>
        <Cell title="Your own priority levels" body="P1 to P3, or Urgent, High and Normal. Each sticky gets a stamp, separate from the order you pull work in.">
          <div className="v-prio">
            <span className="l0">▮▮▮ Urgent</span>
            <span className="l1">▮▮ High</span>
            <span className="l2">▮ Normal</span>
          </div>
        </Cell>
        <Cell wide title="A weekly review that writes itself" body="See what you touched each day, what you finished, and why limits were broken. Leave one change for next week, and it comes back pinned.">
          <div className="v-week">
            {[
              ['Mon', ['#f7da4d', '#8ccbf5']],
              ['Tue', ['#ffae5c', '#f7da4d', '#b6e36a']],
              ['Wed', ['#f78cbb']],
              ['Thu', ['#f7da4d', '#ffae5c']],
              ['Fri', ['#8ccbf5', '#f7da4d', '#ffae5c', '#b6e36a']],
            ].map(([d, cs]) => (
              <div key={d as string}>
                <b>{d}</b>
                <span>
                  {(cs as string[]).map((c, i) => (
                    <i key={i} style={{ background: c }} />
                  ))}
                </span>
              </div>
            ))}
          </div>
        </Cell>
        <Cell title="Flow metrics" body="Throughput, flow time, flow efficiency and load, with four-week trends.">
          <div className="v-metric">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="46" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="14" />
              <motion.circle cx="60" cy="60" r="46" fill="none" stroke="#7aa7ff" strokeWidth="14" strokeLinecap="butt" transform="rotate(-90 60 60)" strokeDasharray="289" initial={{ strokeDashoffset: 289 }} whileInView={{ strokeDashoffset: 289 * 0.23 }} viewport={{ once: true }} transition={{ duration: 1.1, ease: [0.2, 0, 0, 1] }} />
            </svg>
            <div>
              <b>77%</b>
              <span>flow efficiency</span>
            </div>
          </div>
        </Cell>
        <Cell title="Plain files in your vault" body="One JSON file holds the board. Card notes and weekly reviews are ordinary Markdown.">
          <div className="v-files">
            <span className="dir">task-crafting/</span>
            <span>flow.json</span>
            <span className="dir">cards/</span>
            <span>Refund policy API.md</span>
            <span className="dir">reviews/</span>
            <span>2026-W48.md</span>
          </div>
        </Cell>
      </div>
    </section>
  )
}

function Cell({ title, body, children, wide }: { title: string; body: string; children: ReactNode; wide?: boolean }) {
  return (
    <motion.article className={`lp-cell ${wide ? 'wide' : ''}`} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.5, ease: [0.2, 0, 0, 1] }}>
      <div className="vis">{children}</div>
      <h3>{title}</h3>
      <p>{body}</p>
    </motion.article>
  )
}

function Sticky({ c, children, spill }: { c: string; children: ReactNode; spill?: boolean }) {
  return (
    <span className={`v-st ${spill ? 'spill' : ''}`} style={{ backgroundColor: c }}>
      {children}
    </span>
  )
}

const STEPS = [
  { k: 'Install', t: 'Find Task Crafting in Community plugins and enable it.', code: 'Settings → Community plugins → Browse' },
  { k: 'Capture', t: 'Open the board and write one task per line. Each line becomes a sticky.', code: 'Task Crafting: Add work' },
  { k: 'Review', t: 'At the end of the week, check 회고 and 지표, then leave one change for next week.', code: 'reviews/2026-W48.md' },
]

function Steps() {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.8', 'end 0.6'] })
  return (
    <section className="lp-sec" id="how">
      <div className="lp-head">
        <h2>Three steps, every week</h2>
      </div>
      <div className="lp-steps" ref={ref}>
        <Beam progress={scrollYProgress} />
        {STEPS.map((s, i) => (
          <motion.div key={s.k} className="lp-step" initial={{ opacity: 0, x: -16 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.5, delay: i * 0.08 }}>
            <span className="n">{i + 1}</span>
            <div>
              <h3>{s.k}</h3>
              <p>{s.t}</p>
              <code>{s.code}</code>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  )
}

/** Aceternity Tracing Beam: 스크롤을 따라 세로 빛이 내려온다 */
function Beam({ progress }: { progress: MotionValue<number> }) {
  const h = useTransform(progress, [0, 1], ['0%', '100%'])
  return (
    <div className="lp-beam" aria-hidden="true">
      <motion.i style={{ height: h }} />
    </div>
  )
}

function Closing() {
  return (
    <section className="lp-close">
      <div className="lp-pile" aria-hidden="true">
        {['#f7da4d', '#8ccbf5', '#f78cbb', '#ffae5c', '#b6e36a'].map((c, i) => (
          <motion.span key={c} style={{ background: c }} initial={{ y: -40, opacity: 0, rotate: 0 }} whileInView={{ y: 0, opacity: 1, rotate: (i - 2) * 7 }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 180, damping: 14, delay: i * 0.08 }} />
        ))}
      </div>
      <h2>Make your work visible.</h2>
      <p>Free, open source, and stored entirely in your vault.</p>
      <div className="lp-cta">
        <a className="lp-btn" href={INSTALL}>
          Install in Obsidian
        </a>
        <a className="lp-btn ghost" href={GITHUB}>
          View on GitHub
        </a>
      </div>
    </section>
  )
}
