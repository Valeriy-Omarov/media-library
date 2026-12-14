# Mesh → Points / Media Library — бриф для агента

Сайт: каталог `/` + инструмент `/mesh/`.

## Library

Айтемы живут в `public/library/`:

- `films/{slug}/seasons/sN/` (или без seasons)
- `books/{slug}/`
- `music/{slug}/`

В каждом айтеме: `meta.json`, `prompts/`, `images/`, `models/model.glb`, `scenes/default.json`.  
Каталог: `public/library/index.json`.

## Открыть сцену

```
/mesh/?scene=/library/films/.../scenes/default.json
```

## Локальный push в inbox (без library)

```bash
cd /Users/v-omarov/fbx-points && npm run push -- /absolute/path/to/model.glb
```

Для постоянного хранения клади GLB в `public/library/.../models/`, обнови `scenes/default.json` и `index.json`.
