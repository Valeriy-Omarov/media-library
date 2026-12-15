# Media Library + Mesh → Points

Статический сайт для Netlify: библиотека айтемов (фильмы / книги / музыка) и инструмент **Mesh → Points**.

## Локально

```bash
cd fbx-points
npm install
npm run dev
```

- Каталог: http://127.0.0.1:5174/
- Инструмент: http://127.0.0.1:5174/mesh/
- Сцена: http://127.0.0.1:5174/mesh/?scene=/library/films/.../scenes/default.json

## Netlify (live)

- Каталог: https://media-library-mesh.netlify.app/
- Mesh → Points: https://media-library-mesh.netlify.app/mesh/
- Админка: https://app.netlify.com/projects/media-library-mesh
- GitHub: https://github.com/Valeriy-Omarov/media-library

`netlify.toml`: `npm run build` → `dist`.

Повторный деплой из чистого клона после `npm ci`: `npm run build`, затем
`npx netlify deploy --prod --dir=dist --site media-library-mesh --no-build`.

Чтобы пуш в GitHub сам катил прод — в Netlify UI: Site configuration → Build & deploy → Link repository.

## Структура library

```text
public/library/
  index.json
  films/{slug}/seasons/sN/   # или films/{slug}/ для фильма без сезонов
    meta.json
    prompts/
    images/
    models/model.glb
    scenes/default.json
  books/{slug}/              # заготовка
  music/{slug}/              # заготовка
```

`scenes/default.json` хранит путь к GLB и параметры Mesh → Points.  
В инструменте: **Export → Scene JSON** — скачать текущие параметры для коммита в library.

## Агент

После генерации модели положи файлы в `public/library/...` и обнови `index.json`, либо локально:

```bash
npm run push -- /path/to/model.glb
```
