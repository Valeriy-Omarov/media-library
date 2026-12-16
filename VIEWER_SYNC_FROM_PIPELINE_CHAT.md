# Синхрон для агента вьюера — правки из чата пайплайна

Этот файл написан **чатом `prompt-scene-tool` / LumWorld**, не чатом вьюера.  
Читать вместе с `AGENT.md`. Цель: агент вьюера знал, что уже сделано «мимо» него, и не откатывал / не дублировал.

Смержено в `media-library` `main` и задеплоено на Netlify (16.12.2026).

---

## 1. Texture: Original / Display (два GLB)

### Зачем

Чёрный фон + тёмные материалы → точки пропадают; яркие сцены перегружают streaks.  
Решение: **не remap во вьюере**, а bake текстур в пайплайне после Tripo → sibling GLB.

### Контракт ассетов

| Файл | Кто пишет | Что |
|---|---|---|
| `models/model.glb` | Tripo / pack | оригинал, не перезаписывать bake’ом |
| `models/model.display.glb` | `prompt-scene-tool` → `pipeline/bake_display.py` | те же меши; LAB lift теней + soft-compress бликов |
| `scenes/default.json` → `model` | pack | всегда `../models/model.glb` (оригинал) |

Bake **не** в рантайме вьюера. Параметры bake живут в пайплайне (`SHADOW_LIFT`, `HIGHLIGHT_KNEE`, …).

### UI / код вьюера

- Блок **Геометрия** → segmented **Texture**: `Display` (дефолт) / `Original`
- Логика: `src/lib/scene.ts` → `siblingDisplayModelUrl`, `siblingOriginalModelUrl`, `urlExists`
- `src/main.ts`: при `?scene=` проверяет наличие `*.display.glb`; если нет — Display disabled, грузит Original
- Переключатель перезагружает меш, камеру сохраняет
- Export scene JSON пишет **original** URL

### Не делать

- Не удалять переключатель и не «упрощать» обратно к одному GLB без просьбы пользователя
- Не переносить bake в шейдер/семплер точек — продукт так не решили
- Не требовать `model.display` в `scene.json` — соглашение по имени sibling

---

## 2. Streak divisor (÷2 / ÷3 / ÷4)

### Зачем

После порога яркости в ярких сценах слишком много линий. Нужно прореживать **уже прошедшие порог** линии, не трогая threshold.

### Поведение

- Контрол в блоке **Линии**: `1` / `÷2` / `÷3` / `÷4`
- `1` = все threshold-линии (как раньше)
- `÷N` = оставить ~**1/N** из них (стабильный hash по позиции точки в шейдере)

### Код

- Шейдер: `src/shaders/streaks.ts` — uniform `uDivisor`, `setStreakDivisor`
- Состояние / дефолт: `SceneParams.streakDivisor: 1 | 2 | 3 | 4` в `src/lib/scene.ts` (`DEFAULT_SCENE_PARAMS.streakDivisor = 1`)
- UI: `mesh/index.html` → `#streak-divisor`
- Make Default / API: `src/lib/viewerDefaultsApi.ts`, `netlify/functions/viewer-defaults.mjs` (ключ `streakDivisor`, fallback `1` для старых blob)

### Не делать

- Не убирать контрол
- Не путать с threshold: divisor **после** порога, не вместо

---

## 3. Связанный контекст (уже было раньше)

- Display-params глобальные, не в scene JSON — см. `VIEWER_GLOBAL_DISPLAY.md`
- Scene `version: 2`: `title` / `model` / `camera` only; `params` из v1 игнорировать

---

## 4. Как работать дальше

1. Перед правками streaks / загрузки модели / Texture UI — перечитать этот файл + актуальный `main`.
2. Новые контролы линий/текстур — в том же стиле segmented / global defaults.
3. Если пользователь просит менять кривую bake — это **пайплайн** (`~/prompt-scene-tool`), не вьюер.
4. Коммиты/деплой — только по явной просьбе.
