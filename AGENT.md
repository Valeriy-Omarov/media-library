# Бриф для чата: Mesh → Points + Media Library

Этот чат — **только** вьюер и каталог сцен.  
Генерация сцен из названия фильма (`/LumWorld`, `prompt-scene-tool`, Tripo, правила промптов) — **другой** чат / другой репо. Сюда не тащить.

---

## Репозиторий и прод

| | |
|---|---|
| Локально | `~/fbx-points` |
| GitHub | https://github.com/Valeriy-Omarov/media-library (`main`) |
| Прод | https://media-library-mesh.netlify.app/ |
| Mesh | https://media-library-mesh.netlify.app/mesh/ |

```bash
cd ~/fbx-points
npm install
npm run dev          # http://127.0.0.1:5174/
npm run build
# деплой (сайт уже linked):
npx netlify deploy --prod --dir=dist --site media-library-mesh --no-build
```

Пуш в `main` сам на Netlify **не** обязан быть привязан — часто деплой руками через CLI.

---

## Что это за продукт

1. **Каталог** `/` — карточки из `public/library/index.json`.
2. **Mesh → Points** `/mesh/` — GLB/FBX → облако точек + линии (streaks), параметры, экспорт.

Пайплайн генерации кладёт готовые `model.glb` + `scenes/default.json` в library. Вьюер их **открывает**, не создаёт с нуля (кроме ручной загрузки файла).

---

## Library

```text
public/library/
  index.json
  films/{slug}/                    # фильм без сезонов
    meta.json, prompts/, images/, models/model.glb, scenes/default.json
  films/{slug}/seasons/sN/         # сериал
  books/{slug}/                    # заготовка
  music/{slug}/                    # заготовка
```

Открыть сцену:

```text
/mesh/?scene=/library/films/.../scenes/default.json
```

`scenes/default.json`: `model` → `../models/model.glb` + опционально `camera` (+ `title`).  
Рядом: `models/model.display.glb` — bake текстур (lift + compress) после Tripo; оригинал не трогать.  
Во вьюере (Геометрия → Texture): **Display** (дефолт) / **Original**.  
Display-params (**не** в JSON сцены) — глобальные дефолты вьюера: `DEFAULT_SCENE_PARAMS`.  
Контракт: **`VIEWER_GLOBAL_DISPLAY.md`**.  
Правки, сделанные чатом пайплайна (Texture toggle, streak divisor): **`VIEWER_SYNC_FROM_PIPELINE_CHAT.md`** — прочитать в начале сессии.

Локальный inbox (без library):

```bash
npm run push -- /absolute/path/to/model.glb
```

Inbox **не** должен перебивать `?scene=` / `?mesh=`.

---

## Важные фичи вьюера (уже есть)

- GLB + FBX; формат брать из **пути файла**, не из title сцены.
- Точки: count, jitter, seed, shape, size X/Y, brightness, soft backface, occluded opacity (depth proxy).
- Линии (streaks): on/off, threshold, **divisor ÷2/÷3/÷4**, opacity, width; отдельно **Streak Occluded** On/Off.
- Группы контролов (accordion): геометрия / точки / линии / экспорт.
- Мобильное меню (drawer) + на десктопе переключатель desktop/mobile preview.
- Eye-loader по центру при загрузке сцены (indeterminate, без %).
- Debug: показ исходного меша с текстурой.

Built-in дефолты: `src/lib/scene.ts` → `DEFAULT_SCENE_PARAMS`.  
На проде поверх них — shared store через `/api/viewer-defaults` (Netlify Blobs).  
Кнопка **Make Default** (пароль `VIEWER_DEFAULTS_PASSWORD` / `1234`) перезаписывает серверные дефолты для всех устройств.  
Не читать `params` из scene JSON в library.

---

## Отложено (не делать, пока пользователь явно не попросит)

**Occlusion snap при пролёте камеры** сквозь меш (`Occluded opacity < 1`):  
идея — fade по расстоянию вдоль луча взгляда до хита / soft depth.  
Пользователь сказал: «запомни, вернёмся позже».

---

## Границы — не трогать в этом чате

- `~/prompt-scene-tool` и private git `Valeriy-Omarov/prompt-scene-tool`
- `/LumWorld`, `prompt_rules.md`, JOB пайплайна, Tripo-ключи, GenerateImage
- Переписывание чужих `prompts/main.md` без задачи на вьюер

Если нужна новая сцена «из фильма» — пользователь идёт в чат с `/LumWorld`, не сюда.

---

## Как работать

1. Читать этот файл + `VIEWER_SYNC_FROM_PIPELINE_CHAT.md` + актуальный код (`src/main.ts`, `src/lib/scene.ts`, `mesh/index.html`).
2. Менять только вьюер/каталог/library-структуру под задачу пользователя.
3. После правок — локальный `npm run build`; на прод — только если сказал «кати» / «выкати».
4. Коммиты/пуш — только по явной просьбе.

Язык ответов пользователю: русский.
