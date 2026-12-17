// The featured bout on the Upcoming dashboard, set like the fight preview page's cover:
// both corners full height on their flags at the edges, fading into the ink, and between
// them the names (with each corner's price), the tale of the tape and the model's verdict.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import FighterImage from './FighterImage'
import WavingFlag from './WavingFlag'
import MatchupCard from '../fight/MatchupCard'
import { CORNERS as CORNER_CSS, cornerRank } from '../fight/corners'
import { HeroChip } from '../hero/parts'
import BeltIcon from '../ui/belt-icon'
import { fetchFightContext, peekCached } from '../../lib/api'
import { cn, fitName, formatOdds } from '../../lib/utils'
import { formatEdge, fullName, recordOf, summarizeFight, weightLabel } from '../../lib/upcomingSummary'

// Light components set on the ink: their tokens re-pointed at white-on-dark. The corners
// are lifted (the light-surface red is dim on ink) and so is Submission, whose colour is ink.
const DARK = 'text-white [--color-foreground:#fff] [--color-muted-foreground:rgba(255,255,255,.6)] [--color-border:rgba(255,255,255,.12)] [--color-card:transparent] [--color-background:transparent] [--color-muted:rgba(255,255,255,.12)] [--color-corner-red:#f0525f] [--color-corner-blue:#5b9bff] [--color-method-sub:#f5f5f5] [--color-method-dec:#8b8b94]'


const METHODS = [
  { key: 'ko_prob', label: 'KO/TKO', match: 'KO/TKO', stroke: 'var(--color-method-ko)', text: 'text-method-ko' },
  { key: 'sub_prob', label: 'Submission', match: 'Submission', stroke: 'var(--color-method-sub)', text: 'text-method-sub' },
  { key: 'dec_prob', label: 'Decision', match: 'Decision', stroke: 'var(--color-method-dec)', text: 'text-muted-foreground' },
]

/**
 * Method model as a donut.
 *
 * Drawn as three arcs of one circle via stroke-dasharray, so the three probabilities read
 * as parts of a whole — which they are, summing to 1 — rather than as three independent
 * bars. The predicted method is named in the hole.
 */
function MethodDonut({ methodPrediction, size = 76, stroke = 11 }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  // Arc lengths and their running start, resolved before the render rather than
  // accumulated inside the map — a counter mutated mid-render is exactly what breaks
  // under re-entrant rendering.
  const rows = METHODS.reduce((acc, m) => {
    const prob = methodPrediction[m.key] || 0
    const start = acc.length ? acc[acc.length - 1].start + acc[acc.length - 1].len : 0
    acc.push({ ...m, prob, len: prob * c, start })
    return acc
  }, [])
  const predicted = rows.find((m) => m.match === methodPrediction.predicted_method) || rows[0]

  return (
    <div className="flex items-center gap-2.5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          {rows.map((m) => (
            <circle
              key={m.key}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={m.stroke}
              strokeWidth={stroke}
              strokeDasharray={`${m.len} ${c - m.len}`}
              strokeDashoffset={-m.start}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={'font-display text-[19px] font-extrabold italic leading-none tabular-nums text-white'}>
            {Math.round(predicted.prob * 100)}%
          </span>
          <span className="mt-0.5 text-[7.5px] font-bold uppercase tracking-wide text-white/60">
            {predicted.label === 'Submission' ? 'Sub' : predicted.label}
          </span>
        </div>
      </div>
      <div className="flex w-[86px] shrink-0 flex-col gap-1">
        {rows.map((m) => (
          <span key={m.key} className="flex items-center gap-1 text-[10px] leading-none">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: m.stroke }} />
            <span className={cn('truncate', m.match === methodPrediction.predicted_method ? cn(m.text, 'font-bold') : 'text-muted-foreground')}>
              {m.label === 'Submission' ? 'Sub' : m.label}
            </span>
            <span className="ml-auto tabular-nums font-semibold">{Math.round(m.prob * 100)}%</span>
          </span>
        ))}
      </div>
    </div>
  )
}


// One corner's name, turned toward the middle: first name, last name, then record,
// rank and the price.
function CornerName({ fighter, side, ctx, weightClass, odds }) {
  const right = side === 'blue'
  const { rank, division } = cornerRank({ ctx, weightClass })
  return (
    <div className={cn('@container min-w-0', right ? 'text-left' : 'text-right')}>
      <Link to={`/ufc/fighters/${fighter?.id}`} className="block hover:opacity-90">
        <span className="block text-[15px] font-semibold leading-tight text-white/80">{fighter?.first_name}</span>
        <span className="block font-display font-extrabold italic uppercase leading-[0.9] tracking-tight"
          style={{ fontSize: fitName(fighter?.last_name, 50) }}>
          <span className="pr-[0.12em]">{fighter?.last_name || 'TBA'}</span>
        </span>
      </Link>
      <div className={cn('mt-1.5 flex items-center gap-1.5 whitespace-nowrap', right ? 'justify-start' : 'justify-end')}>
        {right && odds != null && <span className="font-display text-[22px] font-extrabold italic leading-none tabular-nums">{formatOdds(odds)}</span>}
        <span className="text-[12px] font-semibold tabular-nums text-white/65">
          {recordOf(fighter)}
          {rank != null && <> · <span className="font-bold" style={{ color: CORNER_CSS[right ? 1 : 0].css }}>#{rank}{division ? ` ${division}` : ''}</span></>}
        </span>
        {!right && odds != null && <span className="font-display text-[22px] font-extrabold italic leading-none tabular-nums">{formatOdds(odds)}</span>}
      </div>
    </div>
  )
}

// The tape's rows here: the cover's essentials plus layoff and finish rate.
const TAPE_ROWS = new Set(['Age', 'Height', 'Reach', 'Leg', 'Style', 'Layoff', 'Finish', 'From'])

/** Last five results, most recent first; the blue corner reads right-to-left so each
 *  fighter's latest bout sits nearest the label. */
function FormChips({ results, right }) {
  if (!results?.length) return <span className="text-[11px] text-white/50">No UFC bouts</span>
  const chips = right ? results : [...results].reverse()
  return (
    <span className={cn('flex min-w-0 flex-1 gap-1', right ? 'justify-start' : 'justify-end')}>
      {chips.map((r) => (
        <span key={r.id} title={`${r.draw ? 'Draw' : r.win ? 'Win' : 'Loss'}${r.method ? ` · ${r.method}` : ''}`}
          className={cn('flex h-[18px] w-[18px] items-center justify-center rounded text-[10px] font-extrabold text-white',
            r.draw ? 'bg-white/30' : r.win ? 'bg-emerald-600' : 'bg-rose-600')}>
          {r.draw ? 'D' : r.win ? 'W' : 'L'}
        </span>
      ))}
    </span>
  )
}

// A corner on its flag at the panel's edge, as on the fight preview cover. The figure is
// contained in its own column (whole, standing on the bottom edge) and the centre column
// starts where it ends — PORTRAIT_W is both — so it never runs under the text.
const PORTRAIT_W = 'w-[26%]'
const CENTRE_X = 'mx-[26%]'

function Portrait({ fighter, right }) {
  return (
    <div className={cn('absolute inset-y-0', PORTRAIT_W, right ? 'right-0' : 'left-0')}>
      <div className="absolute inset-0 opacity-70"><WavingFlag countryCode={fighter.country_code} /></div>
      <div className={cn('absolute inset-0 from-ink via-ink/40 to-transparent', right ? 'bg-gradient-to-r' : 'bg-gradient-to-l')} />
      <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
      {/* The standard portrait on both corners (the right-facing pose is head to feet
          and ran up into the names). 1.3x the column's width, standing on the bottom edge
          and pinned to the column's inner edge: the extra width comes off the outer side
          at the panel's edge, never the side facing the text. Capped at the panel's
          height (contain keeps the ratio), so a tall window never crops the head. */}
      <FighterImage fighter={fighter} fit="contain" alt={fullName(fighter)}
        className={cn('absolute inset-x-0 bottom-0 top-3 z-10 flex items-end', right ? 'justify-start' : 'justify-end')}
        imgClassName={cn('h-auto max-h-full w-[130%] max-w-none', right ? '!object-[left_bottom]' : '!object-[right_bottom]')} />
    </div>
  )
}

export default function FeaturedFight({ fight }) {
  const red = fight.red_fighter
  const blue = fight.blue_fighter
  const s = summarizeFight(fight)

  // Age, division rank: the fight context, warmed in the background by the page.
  const [data, setData] = useState({ for: null, ctx: null })
  useEffect(() => {
    let cancelled = false
    fetchFightContext(fight.id)
      .catch(() => null)
      .then((ctx) => { if (!cancelled) setData({ for: fight.id, ctx }) })
    return () => { cancelled = true }
  }, [fight.id])

  // Read on every render rather than memoised: the cache is mutable by design, and a
  // prefetch that lands mid-render should be picked up on the next paint.
  const ctx = (data.for === fight.id ? data.ctx : null) ?? peekCached(`/ufc/fights/${fight.id}/context`)

  const redPct = s.redProb != null ? Math.round(s.redProb * 100) : null
  const pickName = s.pickedRed == null ? null : (s.pickedRed ? red : blue)?.last_name

  return (
    <div className={cn('relative h-full min-h-0 overflow-hidden rounded-xl bg-ink', DARK)}>
      {red && <Portrait fighter={red} />}
      {blue && <Portrait fighter={blue} right />}

      <div className="relative z-20 flex h-full min-h-0 flex-col">
      {/* The names run the full width, over the flags: the figures stand on the bottom
          edge, so the top of each portrait column is free. */}
      <div className="flex shrink-0 flex-col items-center px-[5%] pt-3">
        <span className="flex gap-1.5 text-[10px] font-extrabold uppercase tracking-wider">
          <HeroChip>{weightLabel(fight.weight_class)}</HeroChip>
          {s.title && <HeroChip className="bg-gold text-ink"><BeltIcon className="h-3 w-3" />Title fight</HeroChip>}
        </span>

        <div className="mt-1.5 grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-5">
          <CornerName fighter={red} side="red" ctx={ctx?.red} weightClass={fight.weight_class} odds={s.picked?.red_odds} />
          <span className="font-display text-[30px] font-extrabold italic uppercase leading-none text-white/35">vs</span>
          <CornerName fighter={blue} side="blue" ctx={ctx?.blue} weightClass={fight.weight_class} odds={s.picked?.blue_odds} />
        </div>
      </div>

      <div className={cn('flex min-h-0 flex-1 flex-col items-center px-1 pb-3', CENTRE_X)}>

        <div className="flex min-h-0 w-full max-w-[540px] flex-1 flex-col justify-center overflow-hidden py-2 [&>div>div>div]:py-[4px]">
          {red && blue && <MatchupCard red={red} blue={blue} ctx={ctx} weightClass={fight.weight_class} tapeOnly bare keep={TAPE_ROWS} />}
          <div className="flex items-center gap-3 py-[4px]">
            <FormChips results={red?.recent_form} />
            <span className="w-[72px] shrink-0 text-center text-[10px] font-bold uppercase tracking-wide text-white/60">Form</span>
            <FormChips results={blue?.recent_form} right />
          </div>
        </div>

        {/* The model's verdict: what it picks, and how it expects the fight to end. */}
        <div className="w-full max-w-[560px] shrink-0 rounded-lg border border-white/12 bg-white/[0.05] p-2.5">
          {redPct != null ? (
            <div className="flex items-center gap-3">
              <div className="@container flex min-w-0 flex-1 flex-col">
                <span className="text-[9px] font-bold uppercase tracking-wider text-white/55">Model pick</span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className={cn('min-w-0 whitespace-nowrap pr-[0.12em] font-display font-extrabold italic uppercase leading-none tracking-tight', s.pickedRed ? 'text-corner-red' : 'text-corner-blue')} title={pickName}
                    style={{ fontSize: `min(28px, calc((100cqw - 56px) / ${Math.max(3, (pickName || '').length * 0.56).toFixed(2)}))` }}>
                    {pickName}
                  </span>
                  <span className="ml-auto shrink-0 font-display text-[22px] font-extrabold italic leading-none tabular-nums">{Math.round(s.pickProb * 100)}%</span>
                </div>
                <span className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-white/12">
                  <span className="block bg-corner-red" style={{ width: `${redPct}%` }} />
                  <span className="block flex-1 bg-corner-blue" />
                </span>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[10px] tabular-nums text-white/60">
                  <span>{redPct}/{100 - redPct}</span>
                  {s.marketProb != null && (
                    <>
                      <span>·</span>
                      <span>market {Math.round(s.marketProb * 100)}%</span>
                      <span className={cn('font-bold', s.edge >= 3 ? 'text-emerald-400' : s.edge <= -3 ? 'text-rose-400' : 'text-white/60')}>
                        {formatEdge(s.edge)} pts
                      </span>
                    </>
                  )}
                </div>
              </div>
              {fight.method_prediction && (
                <div className="shrink-0 border-l border-white/12 pl-3">
                  <MethodDonut methodPrediction={fight.method_prediction} size={70} stroke={7} />
                </div>
              )}
            </div>
          ) : (
            <div className="py-2 text-center text-[11px] text-white/60">No prediction yet</div>
          )}
        </div>

        <Link
          to={`/ufc/fights/${fight.id}`}
          className="mt-2 w-full max-w-[560px] shrink-0 rounded-md bg-primary px-4 py-2.5 text-center font-display text-[18px] font-extrabold italic uppercase leading-none tracking-tight text-white transition-colors hover:bg-primary/85"
        >
          Read the full breakdown
        </Link>
      </div>
      </div>
    </div>
  )
}
