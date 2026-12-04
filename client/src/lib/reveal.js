import { useEffect } from 'react'

// Fades in every element marked data-reveal when it scrolls into view,
// including elements that appear later (lists that finish loading, tab changes).
export function useReveal(rootRef, key) {
  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    if (!('IntersectionObserver' in window)) {
      root.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-visible'))
      return undefined
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-visible')
            io.unobserve(e.target)
          }
        }
      },
      { rootMargin: '0px 0px -40px 0px', threshold: 0.05 }
    )
    const watch = () => root.querySelectorAll('[data-reveal]:not(.is-visible)').forEach((el) => io.observe(el))
    watch()
    const mo = new MutationObserver(watch)
    mo.observe(root, { childList: true, subtree: true })
    return () => {
      io.disconnect()
      mo.disconnect()
    }
  }, [rootRef, key])
}

export const delay = (i, step = 60) => ({ '--reveal-delay': `${Math.min(i, 8) * step}ms` })
