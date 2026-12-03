import { motion, useScroll, useTransform } from 'motion/react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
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
      <Guide />
      <Closing />
      <footer className="lp-foot">
        <span className="lp-logo" aria-hidden="true" />
        <span>TaskCrafting</span>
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
        TaskCrafting
      </a>
      <nav>
        <a href="#features">Features</a>
        <a href="#guide">Guide</a>
        <a href={GITHUB}>GitHub</a>
      </nav>
      <a className="lp-btn sm" href={INSTALL}>
        Install
      </a>
    </header>
  )
}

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
        <small>Free and open source. Works offline. In English and Korean.</small>
      </motion.div>
    </section>
  )
}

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
        <p>This is the real plugin running with sample data. Drag a sticky, open one, or switch to Retro and Metrics.</p>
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
          <span className="dir">TaskCrafting</span>
          <span className="file">flow.json</span>
          <span className="dir">cards</span>
          <span className="dir">reviews</span>
          <span className="file">2026-W48.md</span>
          <span className="dir muted">Daily</span>
          <span className="dir muted">Projects</span>
        </aside>
        <div className="lp-ob-main">
          <div className="lp-ob-tab">TaskCrafting</div>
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
              <span>Limit 2, 1 over</span>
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
        <Cell title="Lane groups with their own limits" body="Keep work and study on one board without sharing a limit. Each group gets its own WIP limit, tab and review.">
          <div className="v-groups">
            {[
              ['Work', '3/4', ['#f7da4d', '#8ccbf5', '#ffae5c']],
              ['Learning', '2/2', ['#c4a8ff', '#c4a8ff']],
            ].map(([n, v, cs]) => (
              <div key={n as string}>
                <b>{n}</b>
                <span>
                  {(cs as string[]).map((c, i) => (
                    <i key={i} style={{ background: c }} />
                  ))}
                </span>
                <em>{v}</em>
              </div>
            ))}
          </div>
        </Cell>
        <Cell wide title="Daily and weekly retros that write themselves" body="See what you touched each day, what you finished, and why limits were broken. Leave one change for tomorrow or next week, and it comes back pinned. An optional reminder nudges you at the end of the day.">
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
        <Cell title="Stopped time, by reason" body="Moving a card to waiting asks what is holding it up. The review adds up how long each reason kept work stopped.">
          <div className="v-stops">
            {[
              ['Code review', '1d 4h', 100],
              ['QA', '6h', 45],
              ['Design sign-off', '3h', 24],
            ].map(([n, v, w]) => (
              <div key={n as string}>
                <span>{n}</span>
                <i style={{ width: `${w}%` }} />
                <b>{v}</b>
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
        <Cell title="Plain files in your vault" body="One JSON file holds the board. Card memos link to any note with [[ ]], and reviews are ordinary Markdown.">
          <div className="v-files">
            <span className="dir">TaskCrafting/</span>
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

type GuideStep = { t: string; d: string; keys?: string[] }
const GUIDE: { k: string; sub: string; steps: GuideStep[] }[] = [
  {
    k: 'Set up',
    sub: 'The first ten minutes',
    steps: [
      { t: 'Open the board', d: 'Run the command from the palette, or click the sticky-note icon in the ribbon.', keys: ['TaskCrafting: Open board'] },
      { t: 'Shape your columns', d: 'In My rules, keep To do, In progress, Waiting and Done, and say what each one counts as. Rename them to fit how you work.' },
      { t: 'Add lanes and groups', d: 'A lane is one stream of work, like a project. Put lanes in groups such as Work and Learning, and give each group its own WIP limit. Start with 3 or 4.' },
      { t: 'Pick colors and marks', d: 'Colors are kinds of work. Marks are what you want counted, like Unplanned or Blocked.' },
      { t: 'Set your work hours', d: 'Work and waiting time only count inside them. Nights and weekends stay out.' },
    ],
  },
  {
    k: 'Every day',
    sub: 'Write, pull, finish',
    steps: [
      { t: 'Write it down', d: 'One task per line becomes one sticky. Tab cycles the color.', keys: ['N', 'Tab', 'Enter', '⌘ Enter'] },
      { t: 'Pull, don’t push', d: 'Start new work only when a slot frees up. Going over the limit asks you to send a card back or leave a reason.' },
      { t: 'Read the time thieves', d: 'Too much WIP, unplanned work, dependencies, neglected work and conflicting priorities are counted at the top. Click one to light up its stickies.' },
      { t: 'Open a sticky for details', d: 'Link a parent task, what to do first and who is waiting on you. Add a due date and a memo that links notes with [[ ]].' },
    ],
  },
  {
    k: 'When work stops',
    sub: 'Make the waiting visible',
    steps: [
      { t: 'Move it to Waiting', d: 'Say what is holding it up. Each reason adds up to stopped time in your retro.' },
      { t: 'Pulled away? Hold +1', d: 'The hold timer runs until you press Resume or move the card. Fix the reason and the time whenever you like.', keys: ['Hold +1', 'Resume'] },
      { t: 'Get a nudge', d: 'Turn on notifications to hear about cards stuck too long, bundled into one message a day.' },
    ],
  },
  {
    k: 'Look back',
    sub: 'Daily and weekly retros',
    steps: [
      { t: 'End of day', d: 'Open Retro, Daily. See work and waiting time per card, stopped time and holds, then leave one thing for tomorrow. A reminder comes near the end of your work hours.' },
      { t: 'End of week', d: 'Switch to Weekly and Metrics. Leave one change for next week; it comes back pinned and is saved as a review note.', keys: ['reviews/2026-W48.md'] },
      { t: 'Zoom in or share', d: 'Look at one group or one lane, and capture any view as a PNG in your vault and on the clipboard.' },
    ],
  },
]

function Guide() {
  const [i, setI] = useState(0)
  const g = GUIDE[i]
  return (
    <section className="lp-sec" id="guide">
      <div className="lp-head">
        <h2>From first sticky to first retro</h2>
        <p>Everything a new board needs, in the order you will need it.</p>
      </div>
      <div className="lp-guide">
        <div className="lp-gtabs" role="tablist" aria-label="Guide">
          {GUIDE.map((x, n) => (
            <button key={x.k} type="button" role="tab" aria-selected={n === i} onClick={() => setI(n)}>
              <span className="n">{n + 1}</span>
              <span>
                <b>{x.k}</b>
                <small>{x.sub}</small>
              </span>
            </button>
          ))}
        </div>
        <motion.ol key={g.k} className="lp-gsteps" role="tabpanel" aria-label={g.k} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}>
          {g.steps.map((x) => (
            <li key={x.t}>
              <h3>{x.t}</h3>
              <p>{x.d}</p>
              {x.keys && (
                <span className="keys">
                  {x.keys.map((k) => (
                    <kbd key={k}>{k}</kbd>
                  ))}
                </span>
              )}
            </li>
          ))}
        </motion.ol>
      </div>
    </section>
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
