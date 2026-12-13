// Guide pages: mark the section you are reading in the table of contents.
(() => {
  const links = [...document.querySelectorAll('.toc a[href^="#"]')]
  if (!links.length) return
  const sections = links.map((a) => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean)
  let current = null
  const update = () => {
    let active = sections[0]
    for (const s of sections) if (s.getBoundingClientRect().top <= 120) active = s
    // At the very bottom the last section counts, even when it is too short to reach the top.
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) active = sections[sections.length - 1]
    if (active === current) return
    current = active
    for (const a of links) {
      const on = a.getAttribute('href') === `#${active.id}`
      if (on) {
        a.setAttribute('aria-current', 'true')
        const toc = a.closest('.toc')
        if (toc && toc.scrollHeight > toc.clientHeight) {
          const r = a.getBoundingClientRect()
          const t = toc.getBoundingClientRect()
          if (r.top < t.top || r.bottom > t.bottom) a.scrollIntoView({ block: 'nearest' })
        }
      } else a.removeAttribute('aria-current')
    }
  }
  addEventListener('scroll', update, { passive: true })
  addEventListener('resize', update)
  addEventListener('hashchange', () => setTimeout(update, 50))
  update()
})()
