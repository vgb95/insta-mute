(function () {
  'use strict'

  // X ya no usa data-testid: nos apoyamos en los nombres de icono, que no dependen del idioma.
  const icon = (name) => `[data-icon="${name}"], use[href="#${name}"]`

  const CSS = `
    .im-delete:hover { color: rgb(244, 33, 46) !important; }
    .im-toast {
      position: fixed; z-index: 2147483647; pointer-events: none;
      display: flex; align-items: center; gap: 8px; white-space: nowrap;
      padding: 10px 18px; border-radius: 9999px;
      background: #000; color: #fff; border: 1px solid #2f3336;
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
      font: 700 15px/20px TwitterChirp, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      animation: im-toast 1.8s both;
    }
    .im-toast svg { width: 18px; height: 18px; }
    .im-toast span span {
      display: inline-block; white-space: pre;
      animation: im-letter 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
    @keyframes im-toast {
      0%   { opacity: 0; transform: translateY(8px) scale(0.92); }
      15%  { opacity: 1; transform: none; animation-timing-function: linear; }
      78%  { opacity: 1; transform: none; animation-timing-function: ease-in; }
      100% { opacity: 0; transform: translateY(-10px) scale(0.98); }
    }
    @keyframes im-letter {
      from { opacity: 0; transform: translateY(6px); filter: blur(4px); }
    }
    @media (prefers-reduced-motion: reduce) {
      .im-toast, .im-toast span span { animation-name: none; }
    }
  `

  // Iconos de línea con el mismo trazo que el de Grok
  const PATHS = {
    mute: 'M11 5 6.5 8.5H3v7h3.5L11 19V5zM15.5 9.5l5 5M20.5 9.5l-5 5',
    delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  }

  const svg = (kind) =>
    `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[kind]}"/></svg>`

  function toast(anchor, kind, text) {
    const el = document.createElement('div')
    el.className = 'im-toast'
    el.setAttribute('role', 'status')
    el.innerHTML = svg(kind) + '<span></span>'
    ;[...text].forEach((char, i) => {
      const letter = document.createElement('span')
      letter.textContent = char
      letter.style.animationDelay = 0.1 + i * Math.min(0.07, 0.5 / text.length) + 's'
      el.lastChild.appendChild(letter)
    })
    document.body.appendChild(el)

    // Centrado sobre el botón, sin salirse de la ventana
    const x = anchor.left + anchor.width / 2 - el.offsetWidth / 2
    const y = anchor.top - el.offsetHeight - 8
    el.style.left = Math.max(8, Math.min(x, innerWidth - el.offsetWidth - 8)) + 'px'
    el.style.top = (y < 8 ? anchor.bottom + 8 : y) + 'px'
    setTimeout(() => el.remove(), 1800)
  }

  function waitFor(find, timeout = 3000) {
    return new Promise((resolve) => {
      const start = Date.now()
      const timer = setInterval(() => {
        const el = find()
        if (el || Date.now() - start >= timeout) {
          clearInterval(timer)
          resolve(el || null)
        }
      }, 50)
    })
  }

  // Abre el menú ··· del tuit y devuelve la opción con ese icono
  async function menuItem(article, iconName, extra = () => true) {
    const caret = article.querySelector(icon('icon-more-dots-hor'))?.closest('button')
    if (!caret) return null
    caret.click()
    return waitFor(() =>
      [...document.querySelectorAll('[role="menuitem"]')].find(
        (item) => item.querySelector(icon(iconName)) && extra(item)
      )
    )
  }

  function closeMenu() {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    )
  }

  async function mute(article, rect) {
    // "Silenciar a @x", no "Silenciar esta conversación" (mismo icono)
    const item = await menuItem(article, 'icon-sound-off', (i) => i.textContent.includes('@'))
    if (!item) {
      closeMenu()
      return false
    }
    item.click()
    toast(rect, 'mute', 'shhh…')
    return true
  }

  async function remove(article, rect) {
    const item = await menuItem(article, 'icon-trashcan')
    if (!item) {
      closeMenu()
      return false
    }
    item.click()
    const confirm = await waitFor(() =>
      document.querySelector('[role="dialog"] button.bg-btn-destructive')
    )
    if (!confirm) return false
    confirm.click()
    toast(rect, 'delete', 'Post eliminado')
    return true
  }

  function currentUser() {
    // El avatar del menú de cuenta lleva alt="@usuario"
    return document.querySelector('button[aria-haspopup] img[alt^="@"]')
      ?.alt.slice(1)
      .toLowerCase()
  }

  function author(article) {
    const link =
      article.querySelector('a[id$="-time"]') || article.querySelector('a[href*="/status/"]')
    // Los anuncios no tienen enlace con hora: vale el primer enlace a un perfil
    const href =
      link?.getAttribute('href') ||
      [...article.querySelectorAll('a[href^="/"]')]
        .map((a) => a.getAttribute('href'))
        .find((h) => /^\/\w+$/.test(h))
    return href?.split('/')[1].toLowerCase()
  }

  function makeButton(anchor, kind, handle, article) {
    // Clonar el botón de X hereda tamaño, color, hover y tema claro/oscuro
    const btn = anchor.cloneNode(true)
    btn.removeAttribute('id')
    btn.removeAttribute('data-base-ui-tooltip-trigger')
    btn.removeAttribute('data-engagement-action')
    btn.classList.add('im-btn', 'im-' + kind)
    const label = kind === 'delete' ? 'Borrar mi post' : 'Silenciar a @' + handle
    btn.title = label
    btn.setAttribute('aria-label', label)
    btn.querySelector('svg').outerHTML = svg(kind)

    btn.addEventListener('click', async (e) => {
      e.preventDefault()
      e.stopPropagation()
      if (btn.disabled) return
      btn.disabled = true
      const rect = btn.getBoundingClientRect()
      if (await (kind === 'delete' ? remove : mute)(article, rect)) {
        article.dataset.imDone = handle
        btn.remove()
      } else {
        btn.disabled = false
        toast(rect, kind, kind === 'delete' ? 'No se pudo borrar' : 'No se pudo silenciar')
      }
    })
    return btn
  }

  function sync() {
    const me = currentUser()
    if (!me) return

    for (const article of document.querySelectorAll('article')) {
      if (article.parentElement.closest('article')) continue // tuit citado

      const handle = author(article)
      if (!handle || article.dataset.imDone === handle) continue

      // A la izquierda de Grok; si ese tuit no lo tiene, junto a marcador
      // ("button :is": la línea "Traducido de..." lleva un icono de Grok que no es botón)
      const anchor = (
        article.querySelector(`button :is(${icon('icon-logo-grok')})`) ||
        article.querySelector(`button :is(${icon('icon-bookmark')})`)
      )?.closest('button')
      if (!anchor) continue

      // En tus posts, papelera; en los demás, silenciar
      const kind = handle === me ? 'delete' : 'mute'
      const key = kind + ':' + handle
      const old = article.querySelector('.im-btn')
      if (old?.dataset.imKey === key) continue // X recicla nodos al hacer scroll
      old?.remove()

      const btn = makeButton(anchor, kind, handle, article)
      btn.dataset.imKey = key
      anchor.before(btn)
    }
  }

  const style = document.createElement('style')
  style.textContent = CSS
  document.head.appendChild(style)

  let queued = false
  new MutationObserver(() => {
    if (queued) return
    queued = true
    setTimeout(() => {
      queued = false
      sync()
    }, 100)
  }).observe(document.body, { childList: true, subtree: true })

  sync()
})()
