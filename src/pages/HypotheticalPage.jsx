// src/pages/HypotheticalPage.jsx
//
// "What if they fought": any two fighters, scored by the same models as a booked bout.
//
// Laid out like a fight preview page squeezed beside a fighter rail. The rail lists every
// fighter by pound-for-pound rank, with a search over everyone; picks fill red, then blue.
// Until both corners are filled the main column is the dark cover with a silhouette in
// each empty corner. With both, it is the fight preview page itself (UpcomingFightPage,
// `hypothetical`): the cover, then the slim bar once it scrolls away.
//
// The selection lives in the URL (?red=&blue=&div=&title=&rounds=), so a matchup can be
// shared and the back button walks the picks.
//
// Weight class: the bout defaults to the heavier fighter's division (the lighter one
// moving up is the usual superfight) and can be set to any division on the same ladder,
// plus catchweight. Men's and women's fighters are never matched.
import { AlertTriangle, LoaderCircle, RotateCcw, Search, Shuffle, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import PageLoader from '../components/PageLoader'
import { Portrait } from '../components/hero/FightHero'
import FighterImage from '../components/sports/FighterImage'
import { SlideTabs } from '../components/ui/slide-tabs'
import { useP4P } from '../hooks/useP4P'
import { fetchHypotheticalFighters } from '../lib/api'
import {
  DIVISION_BY_KEY, readSelection, sameLadder, selectionQuery, useHypothetical,
} from '../lib/hypothetical'
import { loadHypotheticalMatchup } from '../lib/matchup'
import { cn, fitName } from '../lib/utils'
import UpcomingFightPage from './UpcomingFightPage'

const RAIL_PAGE = 80
const EMPTY_SEL = { red: null, blue: null, division: null, title: false, rounds: null }
// The empty corner: Portrait draws FighterImage's silhouette for a fighter with no id.
const BLANK = { first_name: '', last_name: '' }
const record = (f) => `${f.wins}-${f.losses}${f.draws ? `-${f.draws}` : ''}`

function matches(f, q) {
  if (!q) return true
  const hay = `${f.first_name} ${f.last_name} ${f.nickname || ''}`.toLowerCase()
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))
}

function SearchBox({ value, onChange, placeholder, className }) {
  return (
    <label className={cn('flex h-9 items-center gap-2 rounded-lg border bg-card px-2.5', className)}>
      <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Clear search">
          <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
        </button>
      )}
    </label>
  )
}

function Title() {
  return (
    <h1 className="page-title flex shrink-0 items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
        <Shuffle className="h-5 w-5 text-white" />
      </span>
      Pound-for-pound hypothetical
    </h1>
  )
}

// ---------------------------------------------------------------------------
// Picking: the cover with a silhouette in each empty corner
// ---------------------------------------------------------------------------

// One corner's name on the cover, as on the preview page, or the empty slot's prompt.
function CornerSlot({ fighter, right, onClear }) {
  if (!fighter) {
    return (
      <div className={cn('min-w-0', right && 'text-right')} data-reveal-key={right ? 'name-blue' : 'name-red'}>
        <span className="block text-[15px] font-semibold leading-tight text-white/45">{right ? 'Blue corner' : 'Red corner'}</span>
        <span className="block font-display text-[44px] font-extrabold uppercase italic leading-[0.9] tracking-tight text-white/25">Pick a fighter</span>
      </div>
    )
  }
  return (
    <div className={cn('min-w-0', right && 'text-right')}>
      {/* The same markup as the cover's name on the fight page, so the reveal can carry
          one onto the other. */}
      <div data-reveal-key={right ? 'name-blue' : 'name-red'}>
        <span className="block text-[19px] font-semibold leading-tight text-white/80">{fighter.first_name}</span>
        <span className="@container block w-full">
          <span className="block font-display font-extrabold uppercase italic leading-[0.9] tracking-tight"
            style={{ fontSize: fitName(fighter.last_name, 68) }}>
            <span className="pr-[0.12em]">{fighter.last_name}</span>
          </span>
        </span>
      </div>
      <div className={cn('mt-2 flex items-center gap-2', right && 'justify-end')}>
        <span className="text-[12px] font-semibold tabular-nums text-white/65">
          {record(fighter)} · {DIVISION_BY_KEY[fighter.division]?.short ?? '—'}
        </span>
        <button type="button" onClick={onClear} aria-label={`Clear ${right ? 'blue' : 'red'} corner`}
          className="rounded-full p-0.5 text-white/50 hover:bg-white/10 hover:text-white">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

// `status`: what sits under the title — the prompt while picking, then the scoring's
// progress once both corners are filled (the cover stays up until the page is ready).
function PickCover({ red, blue, onClear, status }) {
  return (
    <div className="relative h-full min-h-0 overflow-hidden rounded-xl bg-ink text-white">
      {/* Keyed so a cleared corner remounts its flag canvas rather than keeping the last one. */}
      <Portrait key={`r${red?.id ?? ''}`} fighter={red || BLANK} />
      <Portrait key={`b${blue?.id ?? ''}`} fighter={blue || BLANK} right />
      <div className="relative z-20 flex h-full flex-col items-center justify-center px-4 md:mx-[21%]">
        <span className="font-display text-[19px] font-extrabold uppercase italic leading-none tracking-tight" data-reveal-key="title">Pound-for-pound bout</span>
        <span className="mt-1.5 flex min-h-[18px] items-center gap-1.5 text-[12px] text-white/60">{status ?? 'Pick two fighters'}</span>
        <div className="mt-6 grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4">
          <CornerSlot fighter={red} onClear={() => onClear('red')} />
          <span className="font-display text-[34px] font-extrabold uppercase italic leading-none text-white/35" data-reveal-key="vs">vs</span>
          <CornerSlot fighter={blue} right onClear={() => onClear('blue')} />
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// The fighter rail: everyone on the ladder, by pound-for-pound rank
// ---------------------------------------------------------------------------

// `allowed`: { red, blue } — whether this fighter may go in each corner against whoever
// holds the other one (same ladder: men's and women's fighters are never matched).
function RailRow({ f, p4p, sel, allowed, onPick }) {
  const inRed = sel.red === f.id
  const inBlue = sel.blue === f.id
  const inBout = inRed || inBlue
  const next = !sel.red ? 'red' : !sel.blue ? 'blue' : null
  const canNext = next && !inBout && allowed[next]
  // A fighter already in the bout stays in their corner: the rail brings new fighters in,
  // it does not move the ones there.
  const btn = (corner, active) => (
    <button
      type="button"
      disabled={inBout || !allowed[corner]}
      onClick={(e) => { e.stopPropagation(); onPick(corner, f.id) }}
      title={active ? `In the ${corner} corner` : inBout ? 'Already in this bout'
        : !allowed[corner] ? "Men's and women's fighters aren't matched" : `Put in the ${corner} corner`}
      className={cn(
        'h-6 w-6 rounded-md text-[10px] font-extrabold text-white transition-opacity',
        corner === 'red' ? 'bg-corner-red' : 'bg-corner-blue',
        active ? 'opacity-100 ring-2 ring-foreground/30' : 'opacity-35 hover:opacity-100',
      )}
    >
      {corner === 'red' ? 'R' : 'B'}
    </button>
  )
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => { if (canNext) onPick(next, f.id) }}
      onKeyDown={(e) => { if (e.key === 'Enter' && canNext) onPick(next, f.id) }}
      className={cn(
        'flex items-center gap-2 border-b border-border px-3 py-1.5 transition-colors',
        inBout ? 'bg-primary/5 shadow-[inset_3px_0_0_var(--color-primary)]' : 'hover:bg-accent/60',
      )}
    >
      <span className="w-7 shrink-0 text-right font-display text-[15px] font-extrabold italic leading-none tabular-nums text-muted-foreground">
        {p4p ?? ''}
      </span>
      <FighterImage fighter={f} className="h-9 w-9 shrink-0 rounded-md bg-muted" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12.5px] font-bold">{f.first_name} {f.last_name}</div>
        <div className="truncate text-[10px] tabular-nums text-muted-foreground">
          {record(f)} · {DIVISION_BY_KEY[f.division]?.short ?? '—'}
          {f.rank != null ? ` #${f.rank}` : ''}
        </div>
      </div>
      <div className="flex shrink-0 gap-1">
        {btn('red', inRed)}
        {btn('blue', inBlue)}
      </div>
    </div>
  )
}

function FighterRail({ fighters, sel, onPick }) {
  const p4p = useP4P()
  const [q, setQ] = useState('')
  const [ladderChoice, setLadderChoice] = useState('M')
  const [shown, setShown] = useState(RAIL_PAGE)

  const redF = fighters.find((f) => f.id === sel.red)
  const blueF = fighters.find((f) => f.id === sel.blue)
  const anchor = redF || blueF
  // Once a fighter is picked the other ladder is out of reach, so the switch follows them.
  const ladder = anchor ? anchor.sex : ladderChoice
  // Each corner is matched against whoever holds the other one.
  const allowedFor = (f) => ({ red: sameLadder(f, blueF), blue: sameLadder(f, redF) })
  // With a corner open, the list is who can fill it; with both filled, who can be swapped
  // into either.
  const next = !sel.red ? 'red' : !sel.blue ? 'blue' : null
  const eligible = (f) => {
    if (f.id === sel.red || f.id === sel.blue) return true
    const a = allowedFor(f)
    return next ? a[next] : a.red || a.blue
  }

  // Search reaches everyone, so a retired name is findable; browsing is the active roster.
  // P4P first (the site's own ranking covers every active fighter), then division rank.
  const list = useMemo(() => fighters
    .filter((f) => f.sex === ladder && (q ? matches(f, q) : f.status === 'Active') && eligible(f))
    .sort((a, b) => ((p4p[a.id]?.rank ?? Infinity) - (p4p[b.id]?.rank ?? Infinity))
      || ((a.rank ?? Infinity) - (b.rank ?? Infinity))
      || (b.wins - a.wins)),
  // eslint-disable-next-line react-hooks/exhaustive-deps -- eligible reads redF/blueF/next, keyed by sel
  [fighters, ladder, q, p4p, sel.red, sel.blue])

  const listKey = `${q}|${ladder}`
  const [pagedFor, setPagedFor] = useState(listKey)
  if (pagedFor !== listKey) { setPagedFor(listKey); setShown(RAIL_PAGE) }

  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="shrink-0 space-y-2 border-b border-border bg-muted px-3 py-2">
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[15px] font-extrabold uppercase italic leading-none tracking-tight">
            {sel.red && sel.blue ? 'Swap a fighter in' : 'Pick a fighter'}
          </span>
          <span className="ml-auto text-[10px] text-muted-foreground">{list.length}</span>
        </div>
        <SearchBox value={q} onChange={setQ} placeholder="Search every fighter…" />
        {/* Only a choice until someone is picked: then the ladder is theirs. */}
        {!anchor && (
          <SlideTabs
            size="sm"
            value={ladder}
            onChange={setLadderChoice}
            tabs={[{ key: 'M', label: 'Men' }, { key: 'F', label: 'Women' }]}
          />
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" onScroll={(e) => {
        const el = e.currentTarget
        if (el.scrollTop + el.clientHeight > el.scrollHeight - 300) setShown((n) => Math.min(n + RAIL_PAGE, list.length))
      }}>
        {list.slice(0, shown).map((f) => (
          <RailRow key={f.id} f={f} p4p={p4p[f.id]?.rank} sel={sel} allowed={allowedFor(f)} onPick={onPick} />
        ))}
        {!list.length && <p className="p-4 text-center text-[12px] text-muted-foreground">No fighters match.</p>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// The matchup: the fight preview page for the bout
// ---------------------------------------------------------------------------

// The weight class is not the reader's to set: the bout is scored pound for pound, both
// fighters at the same weight. Only the round count is.
function Controls({ sel, setSel, fight }) {
  const rounds = fight?.time_format === '5-5-5-5-5' ? 5 : sel.rounds ?? 3
  return (
    <SlideTabs
      size="sm"
      value={String(rounds)}
      onChange={(v) => setSel({ ...sel, rounds: Number(v) })}
      tabs={[{ key: '3', label: '3 rounds' }, { key: '5', label: '5 rounds' }]}
    />
  )
}

// The hand-off from the pick cover to the fight page, played once per matchup (keyed by
// fight id by its caller). The page mounts under a copy of the pick cover; before the
// first paint both are measured and the copy is hidden, then:
//   - the cover's portrait band starts at the pick cover's full height and shrinks to its
//     own, so the flags and fighters scale down where they stand and everything below
//     the cover (the model row, then the sections) rides up behind it;
//   - the names, the vs and the event line travel from where they sat on the pick cover
//     to their places in the cover (FLIP: drawn at the old spot, eased to the new);
//   - what the pick cover didn't have (tale of the tape, chips, model row) fades in.
const REVEAL_MS = 800
const EASE = 'cubic-bezier(.65,0,.35,1)'

function Reveal({ cover, children }) {
  const ref = useRef(null)
  const ghostRef = useRef(null)
  useLayoutEffect(() => {
    const ghost = ghostRef.current
    const header = ref.current?.querySelector('header')
    const inner = header?.querySelector('[data-reveal="inner"]')
    if (!ghost) return undefined
    if (!header || !inner) { ghost.style.visibility = 'hidden'; return undefined }

    const anims = []
    // Every rect is read before any animation starts: an animation's first frame applies
    // at once and would move what is measured after it.
    // The band starts as tall as the whole pick cover, as the portraits were there, which
    // starts the model row just out of view below it.
    const band = inner.offsetHeight
    const from = Math.max(band, ghost.offsetHeight)
    const moves = [...header.querySelectorAll('[data-reveal-key]')].map((el) => {
      const twin = ghost.querySelector(`[data-reveal-key="${el.dataset.revealKey}"]`)
      if (!twin) return null
      const a = twin.getBoundingClientRect()
      const b = el.getBoundingClientRect()
      // Left/right edges for the names (each is aligned toward its own portrait), centres
      // for the vs and the event line.
      const key = el.dataset.revealKey
      const dx = key === 'name-red' ? a.left - b.left : key === 'name-blue' ? a.right - b.right
        : (a.left + a.width / 2) - (b.left + b.width / 2)
      return { el, dx, dy: a.top - b.top }
    }).filter(Boolean)

    anims.push(inner.animate([{ minHeight: `${from}px` }, { minHeight: `${band}px` }], { duration: REVEAL_MS, easing: EASE }))
    for (const { el, dx, dy } of moves) {
      anims.push(el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: REVEAL_MS, easing: EASE }))
    }
    for (const el of header.querySelectorAll('[data-reveal-fade]')) {
      anims.push(el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: REVEAL_MS + 150, easing: 'ease-out' }))
    }
    ghost.style.visibility = 'hidden'
    return () => anims.forEach((x) => x.cancel())
  }, [])
  return (
    <div ref={ref} className="relative h-full min-h-0">
      {children}
      <div ref={ghostRef} aria-hidden className="pointer-events-none absolute inset-0 z-40">{cover}</div>
    </div>
  )
}

function Bout({ result, red, blue, onClear }) {
  const fight = result.data?.fight

  // Both fighters' logs and the event names, loaded before the page mounts so it opens
  // complete (as FightDetailPage does for a booked bout). Keyed by the fight id the
  // payload carries, so a swap reads as loading at once.
  const [matchup, setMatchup] = useState({ for: null, value: null })
  const context = result.data?.context
  useEffect(() => {
    if (!fight) return undefined
    let cancelled = false
    loadHypotheticalMatchup(fight, context)
      .then((value) => { if (!cancelled) setMatchup({ for: fight.id, value }) })
    return () => { cancelled = true }
  }, [fight, context])

  // Until the page is ready the pick cover stays up, both corners filled, saying where
  // the scoring has got to.
  const status = result.status === 'warming' ? (
    <><LoaderCircle className="h-3.5 w-3.5 animate-spin" /> Building today&apos;s fighter features, up to fifteen minutes</>
  ) : result.status === 'error' ? (
    <><AlertTriangle className="h-3.5 w-3.5 text-amber-400" /> Couldn&apos;t score this matchup: {result.error}</>
  ) : (
    <><LoaderCircle className="h-3.5 w-3.5 animate-spin" /> Generating matchup…</>
  )

  if (result.status === 'ready' && matchup.for === fight?.id) {
    return (
      <Reveal key={fight.id} cover={<PickCover red={red} blue={blue} status=" " />}>
        <UpcomingFightPage
          key={fight.id}
          fight={{ ...fight, event: { name: 'Pound-for-pound bout', date: fight.as_of } }}
          matchup={matchup.value}
          hypothetical
        />
      </Reveal>
    )
  }
  return <PickCover red={red} blue={blue} status={status} onClear={onClear} />
}

export default function HypotheticalPage() {
  const [params, setParams] = useSearchParams()
  const sel = useMemo(() => readSelection(params), [params])
  const setSel = (next) => setParams(selectionQuery(next))
  const [fighters, setFighters] = useState(null)

  useEffect(() => {
    fetchHypotheticalFighters().then(setFighters).catch(() => setFighters([]))
  }, [])

  const byId = useMemo(() => Object.fromEntries((fighters || []).map((f) => [f.id, f])), [fighters])
  // A men's fighter against a women's one (only reachable by URL; the rail won't offer
  // it) is not scored: the cover stays up and says why.
  const reachable = sameLadder(byId[sel.red], byId[sel.blue])
  // Scored here (it waits for both corners) so the toolbar's weight class can show the
  // division the bout was given.
  const result = useHypothetical(reachable ? sel : { ...sel, blue: null })
  if (!fighters) return <PageLoader />

  const both = Boolean(sel.red && sel.blue) && reachable
  // Putting a fighter in a corner re-derives the weight class (heavier fighter's) unless
  // the reader set one; title and round count stay as chosen.
  const pick = (corner, id) => {
    if (id === sel.red || id === sel.blue) return
    setSel({ ...sel, [corner]: id, division: null })
  }

  const clear = (corner) => setSel({ ...sel, [corner]: null, division: null })

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex h-9 shrink-0 flex-wrap items-center gap-3">
        <Title />
        {both && <Controls sel={sel} setSel={setSel} fight={result.data?.fight} />}
        {(sel.red || sel.blue) && (
          <button
            type="button"
            onClick={() => setSel(EMPTY_SEL)}
            className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border bg-card px-2.5 text-[12px] font-semibold text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" /> New matchup
          </button>
        )}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,1fr)_clamp(290px,20%,400px)]">
        <div className="min-h-0 min-w-0">
          {both
            ? <Bout result={result} red={byId[sel.red]} blue={byId[sel.blue]} onClear={clear} />
            : <PickCover red={byId[sel.red]} blue={byId[sel.blue]} onClear={clear}
                status={reachable ? undefined : (
                  <><AlertTriangle className="h-3.5 w-3.5 text-amber-400" /> Men&apos;s and women&apos;s fighters aren&apos;t matched</>
                )} />}
        </div>
        <FighterRail fighters={fighters} sel={sel} onPick={pick} />
      </div>
    </div>
  )
}
