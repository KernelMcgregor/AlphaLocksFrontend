// A grid of flip cards (FighterFlipCard), one per fighter, for picking two corners:
// search, Men/Women, Active only, division pills, a slot per corner, infinite scroll.
// Picks fill red, then blue; a picked card's own button clears it.
//
// This was the Hypothetical page's picking state until that page moved to the fight
// cover with a fighter rail (2026-11-24). Kept, unused, for a page of its own.
//
// `sel` is { red, blue, ... } fighter ids; `setSel(next)` replaces it.
import { Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import FighterFlipCard, { CARD_W } from './FighterFlipCard'
import FighterImage from '../sports/FighterImage'
import { SlideTabs } from '../ui/slide-tabs'
import { DIVISIONS, divisionLabel, isWomens, sameLadder } from '../../lib/hypothetical'
import { cn } from '../../lib/utils'

const PAGE = 48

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

// One line of division pills for the side the switch shows.
function DivisionPills({ value, onChange, counts, ladder }) {
  const pill = (key, label) => (
    <button
      key={key}
      type="button"
      onClick={() => onChange(key)}
      className={cn(
        'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
        value === key ? 'border-primary bg-primary text-white' : 'bg-card text-muted-foreground hover:text-foreground',
      )}
    >
      {label}
      {counts[key] != null && <span className={cn('ml-1', value === key ? 'text-white/70' : 'text-muted-foreground/60')}>{counts[key]}</span>}
    </button>
  )
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {pill('all', 'All')}
      {DIVISIONS
        .filter((d) => d.key !== 'catchweight' && isWomens(d.key) === (ladder === 'F') && counts[d.key])
        .map((d) => pill(d.key, d.label.replace("Women's ", '')))}
    </div>
  )
}

function CornerSlot({ corner, fighter, onClear }) {
  const css = corner === 'red' ? 'border-corner-red' : 'border-corner-blue'
  return (
    <div className={cn('flex h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border-2 border-dashed px-2', fighter ? css : 'border-border')}>
      {fighter ? (
        <>
          <FighterImage fighter={fighter} className="h-8 w-8 shrink-0 rounded-md bg-muted" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12.5px] font-extrabold">{fighter.first_name} {fighter.last_name}</div>
            <div className="text-[10px] text-muted-foreground">{divisionLabel(fighter.division)}</div>
          </div>
          <button type="button" onClick={onClear} aria-label={`Clear ${corner} corner`}>
            <X className="h-4 w-4 text-muted-foreground hover:text-foreground" />
          </button>
        </>
      ) : (
        <span className="text-[12px] text-muted-foreground">Pick the {corner} corner</span>
      )}
    </div>
  )
}

export default function FighterCardPicker({ fighters, sel, setSel }) {
  const [q, setQ] = useState('')
  const [division, setDivision] = useState('all')
  const [ladderChoice, setLadderChoice] = useState('M')
  const [activeOnly, setActiveOnly] = useState(true)
  const [shown, setShown] = useState(PAGE)
  const sentinel = useRef(null)

  const byId = useMemo(() => Object.fromEntries(fighters.map((f) => [f.id, f])), [fighters])
  const red = sel.red ? byId[sel.red] : null
  const blue = sel.blue ? byId[sel.blue] : null
  const anchor = red || blue
  // Once a fighter is picked the other side of the ladder is out of reach, so the switch
  // follows them rather than offering cards that cannot be picked.
  const ladder = anchor ? anchor.sex : ladderChoice
  const divisionShown = division === 'all' || isWomens(division) === (ladder === 'F')
    ? division : 'all'

  // Search reaches everyone, so a retired name is findable; browsing defaults to the
  // active roster, which is what most matchups are made of.
  const pool = useMemo(
    () => fighters.filter((f) => f.sex === ladder
      && (q || !activeOnly || f.status === 'Active') && matches(f, q)),
    [fighters, q, activeOnly, ladder],
  )
  const counts = useMemo(() => {
    const c = {}
    for (const f of pool) c[f.division] = (c[f.division] || 0) + 1
    c.all = pool.length
    return c
  }, [pool])
  const list = useMemo(
    () => (divisionShown === 'all' ? pool : pool.filter((f) => f.division === divisionShown)),
    [pool, divisionShown],
  )

  // Reset paging whenever the list changes underneath it. Keyed on the inputs rather
  // than `list` itself, which is a new array each time.
  const listKey = `${q}|${divisionShown}|${activeOnly}|${ladder}`
  const [pagedFor, setPagedFor] = useState(listKey)
  if (pagedFor !== listKey) { setPagedFor(listKey); setShown(PAGE) }

  useEffect(() => {
    const el = sentinel.current
    if (!el) return undefined
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setShown((n) => n + PAGE)
    }, { rootMargin: '600px' })
    io.observe(el)
    return () => io.disconnect()
    // Re-observed after each page: an observer only reports a CHANGE in intersection, so
    // a sentinel still in range after the grid grew would never fire again.
  }, [list.length, shown])

  const pick = (f) => {
    if (sel.red === f.id) return setSel({ ...sel, red: null })
    if (sel.blue === f.id) return setSel({ ...sel, blue: null })
    if (!sel.red) return setSel({ ...sel, red: f.id })
    if (!sel.blue) return setSel({ ...sel, blue: f.id })
    return setSel({ ...sel, blue: f.id })
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 flex-col gap-2.5 rounded-xl border bg-muted/30 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={q} onChange={setQ} placeholder="Search every fighter…" className="w-full sm:w-72" />
          <SlideTabs
            size="sm"
            value={ladder}
            onChange={(v) => { if (!anchor) setLadderChoice(v) }}
            tabs={anchor
              ? [{ key: anchor.sex, label: anchor.sex === 'F' ? 'Women' : 'Men' }]
              : [{ key: 'M', label: 'Men' }, { key: 'F', label: 'Women' }]}
          />
          <label className="flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground">
            <input type="checkbox" checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} disabled={Boolean(q)} />
            Active only
          </label>
          <div className="ml-auto flex w-full gap-2 sm:w-[min(560px,100%)]">
            <CornerSlot corner="red" fighter={red} onClear={() => setSel({ ...sel, red: null })} />
            <CornerSlot corner="blue" fighter={blue} onClear={() => setSel({ ...sel, blue: null })} />
          </div>
        </div>
        <DivisionPills value={divisionShown} onChange={setDivision} counts={counts} ladder={ladder} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-4 pt-3">
        {list.length ? (
          <div className="grid gap-x-4 gap-y-6" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${CARD_W - 20}px, 1fr))` }}>
            {list.slice(0, shown).map((f) => (
              <FighterFlipCard
                key={f.id}
                fighter={f}
                corner={sel.red === f.id ? 'red' : sel.blue === f.id ? 'blue' : null}
                disabled={!sameLadder(anchor, f)}
                onPick={() => pick(f)}
              />
            ))}
          </div>
        ) : (
          <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">No fighters match.</div>
        )}
        {shown < list.length && <div ref={sentinel} className="h-10" />}
      </div>
    </div>
  )
}
