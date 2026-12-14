import '../style.css'
import './catalog.css'

type LibraryItem = {
  id: string
  type: 'film' | 'book' | 'music' | string
  subtype?: string
  title: string
  subtitle?: string
  path: string
  preview?: string
  scene?: string
}

type LibraryIndex = {
  version: number
  items: LibraryItem[]
}

const grid = document.querySelector<HTMLElement>('#grid')!
const empty = document.querySelector<HTMLElement>('#empty')!
const filters = document.querySelector<HTMLElement>('#filters')!

let items: LibraryItem[] = []
let filterType = 'all'

function libraryUrl(path: string): string {
  const clean = path.replace(/^\//, '')
  return `/library/${clean}`
}

function render(): void {
  const visible =
    filterType === 'all' ? items : items.filter((it) => it.type === filterType)

  grid.querySelectorAll('.card').forEach((el) => el.remove())

  if (!visible.length) {
    empty.hidden = false
    empty.textContent =
      items.length === 0
        ? 'Библиотека пуста или index.json не найден'
        : 'В этой категории пока нет айтемов'
    return
  }

  empty.hidden = true

  for (const item of visible) {
    const card = document.createElement('article')
    card.className = 'card'

    const preview = item.preview
      ? `<img class="card__preview" src="${libraryUrl(item.preview)}" alt="" loading="lazy" />`
      : `<div class="card__preview card__preview--empty">No preview</div>`

    const sceneHref = item.scene
      ? `/mesh/?scene=${encodeURIComponent(libraryUrl(item.scene))}`
      : null

    card.innerHTML = `
      ${preview}
      <div class="card__body">
        <div class="card__eyebrow">${item.type}${item.subtype ? ` · ${item.subtype}` : ''}</div>
        <h2 class="card__title">${item.title}</h2>
        ${item.subtitle ? `<p class="card__subtitle">${item.subtitle}</p>` : ''}
        <div class="card__actions">
          ${
            sceneHref
              ? `<a class="btn btn--primary" href="${sceneHref}">Open scene</a>`
              : ''
          }
          <a class="btn" href="${libraryUrl(item.path)}/" target="_blank" rel="noreferrer">Folder</a>
        </div>
      </div>
    `
    grid.appendChild(card)
  }
}

filters.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button[data-type]')
  if (!btn) return
  filterType = btn.getAttribute('data-type') || 'all'
  filters.querySelectorAll('.chip').forEach((el) => {
    el.classList.toggle('is-active', el === btn)
  })
  render()
})

async function boot(): Promise<void> {
  try {
    const res = await fetch('/library/index.json', { cache: 'no-store' })
    if (!res.ok) throw new Error(String(res.status))
    const data = (await res.json()) as LibraryIndex
    items = data.items ?? []
  } catch (err) {
    console.error(err)
    items = []
  }
  render()
}

void boot()
