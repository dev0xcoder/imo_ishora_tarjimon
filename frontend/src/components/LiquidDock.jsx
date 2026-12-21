import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'

const GAP_PX = 4

/**
 * Mobil pastki Liquid Glass dock — 4 ustunli aniq foizli (analytic CSS) sirpanuvchi linza.
 *
 * Skroll paytida dock kichrayganda/kattalashganda linza ResizeObserver orqali quvlamasdan,
 * CSS `calc(...)` orqali dock qobig'i bilan har kadrda 0px farq bilan birga qisqaradi va kengayadi:
 * - Linza hech qachon dock chetidan chiqib ketmaydi;
 * - Matn/ikonka kesilmaydi va noto'g'ri ikonka chiqmaydi;
 * - Barmoq/sichqoncha bilan sudraganda lupa + kamalak prizma effekti to'liq ishlaydi.
 */
export default function LiquidDock({
  items,
  activeKey,
  compact = false,
  onSelect,
  className = '',
}) {
  const railRef = useRef(null)
  const prevIdxRef = useRef(null)
  const moveTimerRef = useRef(null)
  const suppressClickRef = useRef(false)
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, hoverKey: null })

  const [ready, setReady] = useState(false)
  const [moving, setMoving] = useState(false)
  const [stretch, setStretch] = useState({ sx: 1, sy: 1 })
  const [dragging, setDragging] = useState(false)
  const [dragIdx, setDragIdx] = useState(null)

  const count = items.length
  const activeIdx = items.findIndex((it) => it.to === activeKey)
  const hasActive = activeIdx >= 0

  useEffect(() => {
    let id2 = 0
    const id1 = requestAnimationFrame(() => {
      id2 = requestAnimationFrame(() => setReady(true))
    })
    return () => {
      cancelAnimationFrame(id1)
      cancelAnimationFrame(id2)
      if (moveTimerRef.current) clearTimeout(moveTimerRef.current)
    }
  }, [])

  const triggerGlide = useCallback((distSteps = 1) => {
    const ratio = Math.min(1, Math.abs(distSteps) / 2.2)
    setMoving(true)
    setStretch({
      sx: Number((1.07 + ratio * 0.04).toFixed(3)),
      sy: Number((1.12 + ratio * 0.05).toFixed(3)),
    })
    if (moveTimerRef.current) clearTimeout(moveTimerRef.current)
    moveTimerRef.current = setTimeout(() => {
      setMoving(false)
      setStretch({ sx: 1, sy: 1 })
    }, 330)
  }, [])

  useEffect(() => {
    if (prevIdxRef.current === null) {
      prevIdxRef.current = activeIdx
      return
    }
    if (ready && hasActive && prevIdxRef.current >= 0 && prevIdxRef.current !== activeIdx) {
      triggerGlide(activeIdx - prevIdxRef.current)
    }
    prevIdxRef.current = activeIdx
  }, [activeIdx, hasActive, ready, triggerGlide])

  const pointerToIdx = (clientX) => {
    const rail = railRef.current
    if (!rail || count <= 0) return null
    const rect = rail.getBoundingClientRect()
    const slotW = (rect.width - (count - 1) * GAP_PX) / count
    const stride = slotW + GAP_PX
    if (stride <= 0) return 0
    const raw = (clientX - rect.left - slotW / 2) / stride
    return Math.max(0, Math.min(count - 1, raw))
  }

  const handlePointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      hoverKey: null,
    }
  }

  const handlePointerMove = (e) => {
    const d = dragRef.current
    if (!d.active) return
    const dx = Math.abs(e.clientX - d.startX)
    const dy = Math.abs(e.clientY - d.startY)
    if (!d.moved) {
      if (dy > 14 && dy > dx) {
        d.active = false
        return
      }
      if (dx < 8) return
      d.moved = true
      setDragging(true)
      e.currentTarget.setPointerCapture?.(e.pointerId)
    }
    const idx = pointerToIdx(e.clientX)
    if (idx === null) return
    setDragIdx(idx)
    const nearest = Math.round(idx)
    d.hoverKey = items[nearest]?.to || null
  }

  const finishDrag = (e) => {
    const d = dragRef.current
    if (!d.active) return
    const wasMoved = d.moved
    const targetKey = d.hoverKey
    d.active = false
    d.moved = false
    d.hoverKey = null
    if (wasMoved) {
      try {
        e.currentTarget.releasePointerCapture?.(e.pointerId)
      } catch {
        // ignore
      }
      suppressClickRef.current = true
      setTimeout(() => {
        suppressClickRef.current = false
      }, 160)
      setDragging(false)
      requestAnimationFrame(() => {
        setDragIdx(null)
        if (targetKey && targetKey !== activeKey) {
          onSelect?.(targetKey)
        } else {
          triggerGlide(0.6)
        }
      })
    }
  }

  const handleClickCapture = (e) => {
    if (suppressClickRef.current) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  const curIdx = dragIdx != null ? dragIdx : hasActive ? activeIdx : 0
  const isGliding = moving || dragging
  const shouldTransition = ready && !dragging
  const curSx = dragging ? 1.09 : stretch.sx
  const curSy = dragging ? 1.15 : stretch.sy

  const lensStyle = {
    width: `calc((100% - ${(count - 1) * GAP_PX}px) / ${count})`,
    height: '100%',
    transform: `translate3d(calc(${(curIdx * 100).toFixed(3)}% + ${(curIdx * GAP_PX).toFixed(3)}px), 0, 0) scale(${curSx}, ${curSy})`,
  }

  const stageStyle = {
    width: `calc(${count * 100}% + ${(count - 1) * GAP_PX}px)`,
    gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
    gap: `${GAP_PX}px`,
    transform: `translate3d(calc(${(-(curIdx * 100) / count).toFixed(4)}% - ${((curIdx * GAP_PX) / count).toFixed(4)}px), 0, 0)`,
  }

  const renderMirrorItems = (prefix) =>
    items.map(({ to, shortLabel, icon: Icon }) => {
      const active = activeKey === to
      return (
        <span
          key={`${prefix}-${to}`}
          data-liquid-active={active ? 'true' : undefined}
          className={`mobile-dock-item flex select-none flex-col items-center justify-center rounded-full px-1 font-bold ${
            active ? 'text-brand-700' : 'text-ink-muted'
          }`}
        >
          <Icon className="mobile-dock-icon shrink-0" aria-hidden="true" />
          <span className="mobile-dock-label max-w-full truncate">{shortLabel}</span>
        </span>
      )
    })

  return (
    <div
      data-compact={compact ? 'true' : 'false'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onClickCapture={handleClickCapture}
      className={`liquid-track glass-dock mobile-dock pointer-events-auto grid w-full grid-cols-4 gap-1 rounded-full ${className}`}
    >
      {/* 1-qatlam: Tinch holatdagi shisha yostiqcha (dock bilan 100% birga qisqarib-kengayadi) */}
      <div ref={railRef} aria-hidden="true" className="liquid-dock-rail liquid-dock-rail-under">
        {hasActive && (
          <span
            data-variant="surface"
            data-moving={isGliding ? 'true' : 'false'}
            data-animate={shouldTransition ? 'true' : 'false'}
            className="liquid-lens-underlay"
            style={lensStyle}
          />
        )}
      </div>

      {/* Haqiqiy interaktiv navigatsiya tugmalari */}
      {items.map(({ to, shortLabel, icon: Icon }) => {
        const active = activeKey === to
        return (
          <NavLink
            key={to}
            to={to}
            draggable={false}
            data-liquid-key={to}
            data-liquid-active={active ? 'true' : undefined}
            aria-label={shortLabel}
            onClick={(e) => onSelect?.(to, e)}
            className={`mobile-dock-item flex select-none flex-col items-center justify-center rounded-full px-1 font-bold transition-colors duration-200 ${
              active ? 'text-brand-700' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Icon className="mobile-dock-icon shrink-0" aria-hidden="true" />
            <span className="mobile-dock-label max-w-full truncate">{shortLabel}</span>
          </NavLink>
        )
      })}

      {/* 2-qatlam: Optik kattalashtiruvchi lupa + RGB xromatik prizma (klonlashsiz, aniq matematik qatlam) */}
      <div aria-hidden="true" className="liquid-dock-rail liquid-dock-rail-over">
        {hasActive && (
          <span
            data-variant="surface"
            data-moving={isGliding ? 'true' : 'false'}
            data-animate={shouldTransition ? 'true' : 'false'}
            className="liquid-lens-glass"
            style={lensStyle}
          >
            <span
              className="liquid-lens-optic"
              data-variant="surface"
              data-moving={isGliding ? 'true' : 'false'}
            >
              <span className="liquid-lens-dome" />

              <span
                data-animate={shouldTransition ? 'true' : 'false'}
                className="liquid-lens-stage liquid-lens-stage-main liquid-dock-mirror-grid"
                style={stageStyle}
              >
                {renderMirrorItems('m')}
              </span>

              <span className="liquid-lens-prism-mask">
                <span className="liquid-lens-prism-offset liquid-lens-prism-cyan">
                  <span
                    data-animate={shouldTransition ? 'true' : 'false'}
                    className="liquid-lens-stage liquid-dock-mirror-grid"
                    style={stageStyle}
                  >
                    {renderMirrorItems('c')}
                  </span>
                </span>
              </span>

              <span className="liquid-lens-prism-mask">
                <span className="liquid-lens-prism-offset liquid-lens-prism-warm">
                  <span
                    data-animate={shouldTransition ? 'true' : 'false'}
                    className="liquid-lens-stage liquid-dock-mirror-grid"
                    style={stageStyle}
                  >
                    {renderMirrorItems('w')}
                  </span>
                </span>
              </span>

              <span className="liquid-lens-glint" />
            </span>
          </span>
        )}
      </div>
    </div>
  )
}
