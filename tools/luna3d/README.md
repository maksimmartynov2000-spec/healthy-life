# 3D-Луня: как получены кадры

Модель Луни строится скриптом `luna.py` по рисунку из приложения (`src/js/20-art.js`): тело, уши на «шарнирах», лапки, лицо. Свет, цвета и пропорции подобраны под плоскую Луню. Чужих моделей и текстур нет.

## Что нужно

Blender как модуль Python (`bpy`) и Pillow — в отдельной среде, в репозиторий они не попадают:

```
python3.13 -m venv venv
venv/bin/pip install bpy pillow
```

## Кадры

24 кадра в секунду, прозрачный фон, без пола (тень рисует `sprite.py`):

```
cd tools/luna3d
NOFLOOR=1 ANIM=jump RES=600x668 venv/bin/python luna.py joy front kadry/jump/f_#### 24
NOFLOOR=1 ANIM=wave RES=600x668 venv/bin/python luna.py joy front kadry/wave/f_#### 24
```

Около 7 секунд на кадр на 4 ядрах, по 60 кадров на анимацию.

Для заставки (лицо `idle`: сначала обычное, потом радостное; моргание на кадрах 4–8, действие с кадра 13):

```
NOFLOOR=1 ANIM=hop RES=600x668 venv/bin/python luna.py idle front kadry/hop/f_#### 24
NOFLOOR=1 ANIM=hug RES=600x668 venv/bin/python luna.py idle front kadry/hug/f_#### 24
NOFLOOR=1 ANIM=sleep END=84 RES=600x668 venv/bin/python luna.py idle front kadry/sleep/f_#### 24
```

Посмотреть несколько кадров быстро: `FRAMES=1-50 STEP=12 RES=300x334`. Поза объятия — `HUG_UP`, `HUG_FWD` (градусы).

## Сетка для приложения

```
python3 sprite.py kadry/jump ../../luna-jump.webp 300
python3 sprite.py kadry/wave ../../luna-wave.webp 300
python3 sprite.py kadry/hop ../../luna-hop.webp 300 --once
python3 sprite.py kadry/hug ../../luna-hug.webp 300 --once
python3 sprite.py kadry/sleep ../../luna-sleep.webp 300 --once
```

`--once` — для заставки: кадры в начале не отрезаются (по их номерам заставка знает, когда моргнуть и когда действовать: `blink`, `act` в `L3D`).

Скрипт отрезает одинаковые кадры в начале и в конце, обрезает поле, рисует мягкую тень и печатает строку `c, r, n, w, h` — её нужно перенести в таблицу `L3D` в `src/js/22-luna3d.js` (проверка `node tools/check.js luna3d` сверит размеры файла с таблицей).

Одиночный кадр на фоне приложения: `venv/bin/python luna.py <idle|joy|sleep> <front|three> out.png 64`. Переменные: `RES=ШxВ`, `NOSTARS=1` — без звёздочек, `NOFLOOR=1` — без пола, `TZ_`, `DIST`, `CAMH` — куда смотрит камера.
