# Задача: глобальные параметры отображения (не в scene JSON)

Бриф от чата пайплайна (`prompt-scene-tool`). Читать вместе с `AGENT.md`.

## Зачем

Display-params (count, jitter, brightness, streaks, occluded opacity, shape size…) — это **как вьюер рисует все модели**, а не данные конкретной сцены.

Пайплайн больше **не** пишет `params` в новые `scenes/default.json` (`version: 2`: только `title`, `model`, `camera`).  
Старые файлы (`version: 1` + `params`) ещё лежат в library — их не обязательно переписывать.

После Tripo пайплайн кладёт **два GLB**:
- `models/model.glb` — оригинал
- `models/model.display.glb` — те же меши, текстуры после bake (lift теней + soft-compress бликов)

Вьюер: переключатель **Texture: Display / Original** в блоке «Геометрия». Дефолт Display; если `*.display.glb` нет — Original. Remap яркости **не** делается в рантайме вьюера.

## Что сделать во вьюере (`~/fbx-points`)

### 1. Единый источник params

Оставить канон в коде, например:

- `src/lib/scene.ts` → `DEFAULT_SCENE_PARAMS`
- при необходимости тот же снимок в `scripts/make-default-scene.mjs` **только** если скрипт ещё нужен; для новых сцен пайплайн params не пишет

Смена дефолтов = правка **только** вьюера. Пайплайн синхронизировать не нужно.

### 2. Загрузка `?scene=`

При `fetchScene` / `loadSceneFromUrl`:

1. Загрузить JSON сцены.
2. Взять `model` (обязательно), `title`, `camera` если есть.
3. **Не** применять `scene.params` к стейту (игнорировать, даже если поле есть в старых файлах).
4. Всегда выставлять отображение из `DEFAULT_SCENE_PARAMS` (или копии в runtime state из этого канона).
5. Затем грузить GLB и при наличии — камеру из JSON.

Итог: любая сцена из library открывается с **одинаковыми** текущими глобальными настройками вьюера.

### 3. Тип / валидация SceneFile

- Поддержать `version: 1` и `version: 2`.
- `params` — опционально и **deprecated**; не требовать для валидности.
- Обязательны: `version`, `model` (и разумно `params` не требовать).

Обновить `fetchScene` / типы в `src/lib/scene.ts`, чтобы сцена без `params` не падала.

### 4. UI / Export

- Слайдеры по-прежнему меняют **текущий** runtime state вьюера (глобальный режим сессии).
- **Export → Scene JSON**: экспортировать контент сцены (`model`, `title`, `camera`), **без** зашивки params в library-канон; либо явно пометить export как «снимок UI для отладки», не как формат library.
- `make-default-scene.mjs`: либо писать JSON без `params` (`version: 2`), либо удалить/не использовать для library, если pack идёт только из пайплайна.

### 5. Не делать без просьбы

- Массово не переписывать все существующие `public/library/**/scenes/default.json`.
- Не трогать `~/prompt-scene-tool` (кроме чтения этого ТЗ).

### 6. Проверка

- Открыть старую сцену с `params` в JSON → визуал = текущие `DEFAULT_SCENE_PARAMS`, не числа из файла.
- Открыть/подложить JSON `version: 2` без `params` → грузится, те же глобальные дефолты.
- Сменить дефолт в коде → все сцены при следующем открытии отражают новое значение.

### 7. Деплой

Только если пользователь сказал «кати» / «выкати».

## Контракт scene JSON (целевой)

```json
{
  "version": 2,
  "title": "…",
  "model": "../models/model.glb",
  "camera": {
    "position": [2.4, 1.6, 2.8],
    "target": [0, 0, 0]
  }
}
```

Поле `params` отсутствует. Старое `version: 1` + `params` — читать, `params` игнорировать.
