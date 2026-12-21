import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/**
 * Optik kattalashtiruvchi va xromatik prizmali Liquid Glass sirpanuvchi linza.
 *
 * - Tinch holatda faol tugma atrofida yumshoq tutunli shisha kapsula turadi.
 * - Boshqa tugmani bosganda yoki barmoq/sichqoncha bilan sudraganda linza
 *   suv tomchisi (lupa) kabi shishib ko'tariladi: ichidagi yozuv va ikonkalar
 *   kattalashib, egri qirralarida kamalak (RGB) optik sinish nuri bilan
 *   prujinali (spring) fizika bo'yicha silliq sirpanib o'tadi.
 */
export default function LiquidTrack({
  as: Tag = 'div',
  activeKey,
  className = '',
  variant = 'surface', // 'surface' | 'dark'
  scrubbable = false,
  onSelectKey,
  children,
  ...rest
}) {
  const trackRef = useRef(null)
  const mainStageRef = useRef(null)
  const cyanStageRef = useRef(null)
  const warmStageRef = useRef(null)
  const mirrorSigRef = useRef('')
  const prevBoxRef = useRef(null)
  const moveTimerRef = useRef(null)
  const settleTimerRef = useRef(null)
  const movingRef = useRef(false)
  const readyRef = useRef(false)
  const pendingSyncRef = useRef(false)
  const measureActiveRef = useRef(null)
  const suppressClickRef = useRef(false)
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, hoverKey: null })

  const [box, setBox] = useState(null)
  const [trackSize, setTrackSize] = useState({ width: 0, height: 0 })
  const [ready, setReady] = useState(false)
  const [moving, setMoving] = useState(false)
  const [glidePulse, setGlidePulse] = useState(0)
  const [stretch, setStretch] = useState({ sx: 1, sy: 1 })
  const [dragging, setDragging] = useState(false)
  const [dragCenterX, setDragCenterX] = useState(null)

  const clearGlideTimers = useCallback(() => {
    if (moveTimerRef.current) clearTimeout(moveTimerRef.current)
    if (settleTimerRef.current) clearTimeout(settleTimerRef.current)
  }, [])

  const triggerGlide = useCallback((dist = 140) => {
    const ratio = Math.min(1, dist / 260)
    movingRef.current = true
    setMoving(true)
    setGlidePulse((n) => n + 1)
    setStretch({
      sx: Number((1.09 + ratio * 0.05).toFixed(3)),
      sy: Number((1.18 + ratio * 0.06).toFixed(3)),
    })

    clearGlideTimers()
    moveTimerRef.current = setTimeout(() => {
      setMoving(false)
      setStretch({ sx: 1, sy: 1 })
    }, 330)
    settleTimerRef.current = setTimeout(() => {
      movingRef.current = false
      // Agar sirpanish vaqtida oyna o'lchami o'zgargan bo'lsa, tinchlangach qayta moslash
      if (pendingSyncRef.current) {
        pendingSyncRef.current = false
        requestAnimationFrame(() => measureActiveRef.current?.(false))
      }
    }, 490)
  }, [clearGlideTimers])

  // Linza ichidagi kattalashtirilgan optik nusxani haqiqiy tugmalar bilan sinxronlash
  // (har bosishda qayta klonlamasdan, faqat o'lcham/tarkib o'zgargandagina klonlaydi — 60fps!)
  const syncMirror = useCallback((force = false) => {
    const track = trackRef.current
    const mainHost = mainStageRef.current
    if (!track || !mainHost) return
    const items = Array.from(track.children).filter(
      (el) =>
        !el.classList.contains('liquid-lens-underlay') &&
        !el.classList.contains('liquid-lens-glass')
    )
    const sig = `${track.clientWidth}x${track.clientHeight}|${items.map((el) => `${el.offsetLeft},${el.offsetTop},${el.offsetWidth},${el.offsetHeight}`).join(';')}`

    if (!force && mirrorSigRef.current === sig && mainHost.children.length === items.length) {
      // Tugmalar o'rni o'zgarmagan — faqat aktiv rang/klassni tezkor yangilaymiz (0 DOM klonlash!)
      for (let i = 0; i < items.length; i++) {
        const src = items[i]
        const dst = mainHost.children[i]
        if (dst) {
          dst.className = src.className
          const isAct = src.getAttribute('data-liquid-active')
          if (isAct) dst.setAttribute('data-liquid-active', isAct)
          else dst.removeAttribute('data-liquid-active')
        }
      }
      return
    }

    mirrorSigRef.current = sig
    const hosts = [mainHost, cyanStageRef.current, warmStageRef.current]
    for (const host of hosts) {
      if (!host) continue
      const frag = document.createDocumentFragment()
      for (const el of items) {
        const clone = el.cloneNode(true)
        clone.removeAttribute('id')
        clone.removeAttribute('role')
        clone.removeAttribute('aria-current')
        clone.removeAttribute('aria-selected')
        clone.removeAttribute('tabindex')
        clone.setAttribute('aria-hidden', 'true')
        clone.style.position = 'absolute'
        clone.style.left = `${el.offsetLeft}px`
        clone.style.top = `${el.offsetTop}px`
        clone.style.width = `${el.offsetWidth}px`
        clone.style.height = `${el.offsetHeight}px`
        clone.style.margin = '0'
        clone.style.pointerEvents = 'none'
        frag.appendChild(clone)
      }
      host.replaceChildren(frag)
    }
  }, [])

  const measureActive = useCallback((isKeyChange = false) => {
    const track = trackRef.current
    if (!track) return
    const tw = track.clientWidth
    const th = track.clientHeight
    if (tw > 0 && th > 0) {
      setTrackSize((prev) => (prev.width === tw && prev.height === th ? prev : { width: tw, height: th }))
    }

    const activeEl = track.querySelector('[data-liquid-active="true"]')
    if (!activeEl) {
      setBox(null)
      return
    }
    const next = {
      left: activeEl.offsetLeft,
      top: activeEl.offsetTop,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
    }
    if (next.width === 0 || next.height === 0) return

    const prev = prevBoxRef.current
    const movedEnough =
      prev && (Math.abs(prev.left - next.left) > 2 || Math.abs(prev.top - next.top) > 2)

    prevBoxRef.current = next
    setBox(next)
    syncMirror()

    if (!readyRef.current) {
      // Birinchi joylashuvdan keyingi kadrda silliq animatsiyani doimiy yoqamiz
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          readyRef.current = true
          setReady(true)
        })
      })
      return
    }

    if (isKeyChange && movedEnough) {
      const dist = Math.hypot(next.left - prev.left, next.top - prev.top)
      triggerGlide(dist)
    }
  }, [syncMirror, triggerGlide])

  useLayoutEffect(() => {
    measureActiveRef.current = measureActive
  }, [measureActive])

  useLayoutEffect(() => {
    measureActive(true)
  }, [activeKey, measureActive])

  // Linza birinchi bor DOM ga chiqqanida yoki track o'lchami o'zgarganda nusxani sinxronlash
  const hasBox = Boolean(box)
  useLayoutEffect(() => {
    if (hasBox) {
      syncMirror(false)
    }
  }, [hasBox, trackSize.width, trackSize.height, syncMirror])

  // Ekran o'lchami yoki dock ixchamlashganda qayta o'lchash (sirpanishni buzmagan holda!)
  useEffect(() => {
    const track = trackRef.current
    if (!track) return undefined
    let raf = 0
    const sync = () => {
      if (movingRef.current) {
        pendingSyncRef.current = true
        return
      }
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => measureActive(false))
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null
    ro?.observe(track)
    track.addEventListener('transitionend', sync)
    window.addEventListener('resize', sync)
    if (document.fonts?.ready) {
      document.fonts.ready.then(sync).catch(() => {})
    }
    return () => {
      cancelAnimationFrame(raf)
      ro?.disconnect()
      track.removeEventListener('transitionend', sync)
      window.removeEventListener('resize', sync)
      clearGlideTimers()
    }
  }, [measureActive, clearGlideTimers])

  // Barmoq / sichqoncha bilan tugmalar ustidan sudrab ko'rish
  const findItemAtClientX = (clientX) => {
    const track = trackRef.current
    if (!track) return null
    const items = Array.from(track.querySelectorAll('[data-liquid-key]'))
    if (!items.length) return null
    let closest = items[0]
    let minDist = Infinity
    for (const el of items) {
      const r = el.getBoundingClientRect()
      const cx = r.left + r.width / 2
      const d = Math.abs(clientX - cx)
      if (d < minDist) {
        minDist = d
        closest = el
      }
    }
    return closest
  }

  const handlePointerDown = (e) => {
    if (!scrubbable || (e.pointerType === 'mouse' && e.button !== 0)) return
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
    if (!scrubbable || !d.active) return
    const dx = Math.abs(e.clientX - d.startX)
    const dy = Math.abs(e.clientY - d.startY)
    if (!d.moved) {
      if (dy > 14 && dy > dx) {
        d.active = false
        return
      }
      if (dx < 8) return
      d.moved = true
      syncMirror()
      setDragging(true)
      e.currentTarget.setPointerCapture?.(e.pointerId)
    }
    const track = trackRef.current
    if (!track || !box) return
    const rect = track.getBoundingClientRect()
    const relX = e.clientX - rect.left
    const half = box.width / 2
    const clamped = Math.max(half + 2, Math.min(rect.width - half - 2, relX))
    setDragCenterX(clamped)

    const hit = findItemAtClientX(e.clientX)
    if (hit) {
      d.hoverKey = hit.getAttribute('data-liquid-key')
      setBox((prev) => (prev ? { ...prev, width: hit.offsetWidth, height: hit.offsetHeight, top: hit.offsetTop } : prev))
    }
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
      e.currentTarget.releasePointerCapture?.(e.pointerId)
      suppressClickRef.current = true
      setTimeout(() => {
        suppressClickRef.current = false
      }, 160)
      // Avval transition'ni qayta yoqamiz (dragCenterX 1 kadr saqlanadi), so'ng silliq joyiga sirpanadi
      setDragging(false)
      requestAnimationFrame(() => {
        setDragCenterX(null)
        if (targetKey && targetKey !== activeKey && onSelectKey) {
          onSelectKey(targetKey)
        } else {
          measureActive(false)
          triggerGlide(90)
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

  const lensLeft = dragCenterX != null && box ? dragCenterX - box.width / 2 : box?.left ?? 0
  const lensTop = box?.top ?? 0
  const isGliding = moving || dragging
  const curSx = dragging ? 1.12 : stretch.sx
  const curSy = dragging ? 1.22 : stretch.sy
  const shouldTransition = ready && !dragging

  const stageStyle = {
    width: trackSize.width ? `${trackSize.width}px` : '100%',
    height: trackSize.height ? `${trackSize.height}px` : '100%',
    transform: `translate3d(${-lensLeft}px, ${-lensTop}px, 0)`,
  }

  return (
    <Tag
      ref={trackRef}
      className={`liquid-track ${className}`}
      onPointerDown={scrubbable ? handlePointerDown : undefined}
      onPointerMove={scrubbable ? handlePointerMove : undefined}
      onPointerUp={scrubbable ? finishDrag : undefined}
      onPointerCancel={scrubbable ? finishDrag : undefined}
      onClickCapture={scrubbable ? handleClickCapture : undefined}
      {...rest}
    >
      {/* 1-qatlam: Tinch holatda faol tugma tagidagi yumshoq shisha yostiqcha */}
      {box && (
        <span
          aria-hidden="true"
          data-variant={variant}
          data-moving={isGliding ? 'true' : 'false'}
          data-animate={shouldTransition ? 'true' : 'false'}
          className="liquid-lens-underlay"
          style={{
            width: `${box.width}px`,
            height: `${box.height}px`,
            transform: `translate3d(${lensLeft}px, ${lensTop}px, 0) scale(${curSx}, ${curSy})`,
          }}
        />
      )}

      {/* Haqiqiy interaktiv tugmalar qatlami */}
      {children}

      {/* 2-qatlam: Optik kattalashtiruvchi (lupa) + RGB xromatik prizmali Liquid Glass kapsula */}
      {box && (
        <span
          aria-hidden="true"
          data-variant={variant}
          data-moving={isGliding ? 'true' : 'false'}
          data-animate={shouldTransition ? 'true' : 'false'}
          data-pulse={glidePulse}
          className="liquid-lens-glass"
          style={{
            width: `${box.width}px`,
            height: `${box.height}px`,
            transform: `translate3d(${lensLeft}px, ${lensTop}px, 0) scale(${curSx}, ${curSy})`,
          }}
        >
          {/* Sirpanish / sudrash paytida ochiladigan optik lupa va RGB prizma qatlami */}
          <span
            className="liquid-lens-optic"
            data-variant={variant}
            data-moving={isGliding ? 'true' : 'false'}
          >
            {/* Shisha tomchisining markaziy yorug' gumbazi (tagidagi kichik matnni yopadi — 0% ikkilanish!) */}
            <span className="liquid-lens-dome" />

            {/* Kattalashtirilgan tiniq asosiy sahna */}
            <span
              ref={mainStageRef}
              data-animate={shouldTransition ? 'true' : 'false'}
              className="liquid-lens-stage liquid-lens-stage-main"
              style={stageStyle}
            />

            {/* Egri chekkada ko'k-moviy (Cyan) xromatik sinish qatlami */}
            <span className="liquid-lens-prism-mask">
              <span className="liquid-lens-prism-offset liquid-lens-prism-cyan">
                <span
                  ref={cyanStageRef}
                  data-animate={shouldTransition ? 'true' : 'false'}
                  className="liquid-lens-stage"
                  style={stageStyle}
                />
              </span>
            </span>

            {/* Egri chekkada qizil-pushti (Warm/Magenta) xromatik sinish qatlami */}
            <span className="liquid-lens-prism-mask">
              <span className="liquid-lens-prism-offset liquid-lens-prism-warm">
                <span
                  ref={warmStageRef}
                  data-animate={shouldTransition ? 'true' : 'false'}
                  className="liquid-lens-stage"
                  style={stageStyle}
                />
              </span>
            </span>

            {/* Linza ustidagi yumshoq markaziy billur yaltirash (MeeTube dome highlight) */}
            <span className="liquid-lens-glint" />
          </span>
        </span>
      )}
    </Tag>
  )
}
