# Источники общих компонентов Z2

Страницы свободные, части общие. Контракт — словари из `skeleton/blocks.py` и исходные JSON, без ограничений числа блоков, метрик, строк, шагов или фактов. Пропсы Astro: `data`, `language` (`en-GB` / `en-US`); в Jinja — одноимённые переменные. Все изменения внешней разметки перечислены ниже. CSS взят из установленных пакетов и пересчитан на токены ядра; дополнительные стили Publishing Components адаптированы из локального Rails-источника.

| Блок / примитив | Источник, URL, лицензия | Изменения |
|---|---|---|
| `problem_pairs` | Свой; форма парных сравнений из обзора магазинов | `items`: ровно две `images` с `src`, `alt`, `label`, обязательный boolean `illustrative`, `title`, `problem`, `solution`; иллюстрации помечены на каждой картинке. |
| `alternatives` | Свой; форма сравнения категорий из обзора магазинов | `items`: `icon`, `name`, `reason`, `featured`, `criteria` с обязательными `status: yes/no/partial` и `label`. |
| `vs_table` | Свой; форма таблицы сравнения из обзора магазинов | `ours`, `other`, `rows`: `label` и две ячейки `ours`/`other` со статусом `yes/no/partial` и подписью `label`. |
| `mechanism` | Свой; форма объяснения механизма из обзора магазинов | `eyebrow`, `title`, `text`, `items`, необязательный доверенный сборочный `svg` и `steps` существующего компонента. |
| `self_test` | Свой; форма самостоятельной проверки из обзора магазинов | `eyebrow`, `title`, `steps` (строки), `result_label`, `result`. |
| `announcement_bar` | Свой; форма предложения из обзора магазинов, код не копировался | Текст и дата `ends_at`; без даты отсчёт отсутствует, при неверном формате сборка завершается ошибкой. |
| `product_hero` | Свой; форма товарного экрана из обзора магазинов | `title`, `level`, `variant: card`, `media`, `benefits`, `price`, `action`, `risk`; вложенные `bundle_picker` и `trust_row` или одноимённые Astro-слоты. Рейтинг и счётчик только при `reviews.source`, `count`, `checked`. |
| `bundle_picker` | Свой; форма выбора набора из обзора магазинов | GET на `cart_href`; `list_price` и `options` с `value`, `name`, `quantity`, `total`, `selected`, `badge`, `gifts`; якорь вычисляется из цены единицы и количества. |
| `trust_row` | Свой; строка доверия из обзора магазинов | `items` с `icon`, `title`, `text`; `payments` — текстовые способы оплаты; `level` для заголовка. |
| `sticky_buy` | Свой; мобильная полоса покупки из обзора магазинов | `name`, `price`, `href`, `label`; липкая полоса без скрипта. |
| `answer_hero` | Свой | H1 по умолчанию, уровень `data.level`; одно крупное число с `meaning`, обычные строки сравнения, один `scope` на панель. `important` у ответа; действие и краткий источник внутри панели. |
| `primary_action` | [GOV.UK Button](https://design-system.service.gov.uk/components/button/), MIT | Нативная ссылка с `govuk-button`, свой цвет действия; без start-иконки, тени и JS. |
| `status_note` | Свой | Факт, дата и действие из контракта; видимый префикс «Note:», без значка и CSS GOV.UK warning text. |
| `Icon` | Lucide ISC и Feather MIT; полный текст в `../icons/LICENSE-lucide.txt` | Локальный спрайт, 24px, currentColor, скрыт от AT по умолчанию; label задаёт имя SVG. Astro и Jinja дают одинаковый HTML. |
| `variant_picker` | Свой | Список ссылок с данными, без минимального количества вариантов. |
| `graphic` | Свой адаптер; общий [Vega-Lite](https://vega.github.io/vega-lite/), BSD-3-Clause, через `engine/charts/` | `plot` сохраняет `alt`, `caption`, `points`; `svg` и `small_svg` содержат доверенные сборочные SVG шириной 680 и 358 px. На телефоне bullet/bars с 1–8 точками заменены читаемыми строками, малый SVG в details; на компьютере SVG. ID уникальны, цвета привязаны к токенам; малую выборку графиком не показываем. |
| `evidence` | Своя композиция + [GOV.UK Table](https://design-system.service.gov.uk/components/table/) и [Details](https://design-system.service.gov.uk/components/details/), MIT | Вывод → график или мобильные строки → практическая фраза → краткий источник; абзац, таблица и полная марка в details. |
| `peer_compare` | Своя композиция `evidence`; GOV.UK Table / Details, MIT | Заголовок из `conclusion`, состав группы и `rank_note` второстепенной строкой; односторонняя выборка отмечена предупреждением. |
| `compare_matrix` | [GOV.UK Table](https://design-system.service.gov.uk/components/table/), MIT | Заголовки столбцов и строк, числовые классы; без пределов количества сущностей и строк. |
| `cause_breakdown` | Своя композиция `evidence`; GOV.UK Table / Details, MIT | Причины, проверки, цена и ориентир остаются исходными данными. |
| `data_block` | Своя композиция `evidence`; GOV.UK Table / Details, MIT | Явное раскрытие `open` / `summary` / `link`, выбирает сайт. |
| `full_table` | [GOV.UK Table](https://design-system.service.gov.uk/components/table/), [MOJ Sortable table](https://design-patterns.service.justice.gov.uk/components/sortable-table/), MIT | Полная таблица в HTML. Поиск и сортировка — улучшение отдельным JS; кнопки сортировки появляются только после запуска JS. На узком экране многоколоночные строки переходят в подписанные записи. |
| `steps` | [Publishing Components Step-by-step navigation](https://components.publishing.service.gov.uk/component-guide/step_by_step_nav), MIT | Прежний адаптер заменён своим нумерованным OL; крупные цифры Source Serif, без кружков, вертикальной линии и gem-c-step-nav-классов. Данные и ссылки шагов сохранены. |
| `cost_range` | Своя композиция `evidence`; GOV.UK Table / Details, MIT | Формат денег из локали; география, источник и оговорки из данных. |
| `checklist` | Свой | Обычный нумерованный список, без требований к количеству. |
| `source_quote` | Свой | `blockquote cite`, статья, дата сверки и объяснение; несверенная цитата не выводится. |
| `method_note` | Свой | Абзацы и ссылка на метод; без собственного порядка блоков страницы. |
| `faq` | [GOV.UK Details](https://design-system.service.gov.uk/components/details/), MIT | Нативный `<details>`, только вопросы с ответом, без JS-аккордеона. |
| `related_links` | [Publishing Components Related navigation](https://components.publishing.service.gov.uk/component-guide/related_navigation), MIT | Группы и классы ссылок сохранены; без случайных ID, GA4 и автоматического обрезания числа ссылок; дубли удаляются. |
| `offer` | Свой | Обычный раздел после бесплатного ответа; скрыт, когда `available=false`. |
| `feedback` | [Publishing Components Feedback](https://components.publishing.service.gov.uk/component-guide/feedback), [GOV.UK Textarea](https://design-system.service.gov.uk/components/textarea/), [Button](https://design-system.service.gov.uk/components/button/), MIT | Классы формы и схема сообщения; форма сразу доступна, действие задаёт сайт, без GOV.UK endpoint, аналитики, JS-открытия и скрытого honeypot. |
| `list_item` | Своя запись списка + [GOV.UK Summary list](https://design-system.service.gov.uk/components/summary-list/), MIT | Название, одинаковые поля, дата проверки, ссылка; неизвестные поля подписаны словами. |
| `list_filters` | [MOJ Filter](https://design-patterns.service.justice.gov.uk/components/filter/), MIT | `moj-filter/header/options`; только подтверждённые поля. Ссылки на срезы доступны без JS; select появляется при улучшении JS. Убраны закрытие панели, теги выбранного фильтра и декоративные изображения. |
| `tool_input` | [GOV.UK Text input](https://design-system.service.gov.uk/components/text-input/), [Error message](https://design-system.service.gov.uk/components/error-message/), [Button](https://design-system.service.gov.uk/components/button/), MIT | GET-форма, подсказки и связанные ошибки, ожидание и приватность из данных; без ограничений числа полей. |
| `tool_result` | Своя композиция `evidence`; GOV.UK Table / Details, MIT | Вывод и постоянная ссылка; пустой результат содержит причину и следующий шаг. |
| `facts` | [GOV.UK Summary list](https://design-system.service.gov.uk/components/summary-list/), MIT | Исходные пары в DL с рядами; добавлен источник; без пределов числа полей. |
| `page_nav` | [GOV.UK Breadcrumbs](https://design-system.service.gov.uk/components/breadcrumbs/), [Publishing Components Contents list](https://components.publishing.service.gov.uk/component-guide/contents_list), MIT | Крошки и список якорей; нативное раскрытие, без обязательных шести разделов. Сайт задаёт `open`; в стенде оглавление открыто, от 1024 px стоит сбоку. Убраны белая тень, трекеры и брендинг. |
| `freshness` | [Publishing Components Metadata](https://components.publishing.service.gov.uk/component-guide/metadata), MIT, адаптация | Марка данных «источник · период · выборка» с единственной ссылкой CSV; `time` и выпуск отдельно, компактный вариант для первого экрана. Проп `csv` позволяет использовать экспорт таблицы вместо исходного CSV источника. Без Rails, аналитики, фиксированных полей государственного издателя. |
| `Disclosure` | [GOV.UK Details](https://design-system.service.gov.uk/components/details/), MIT | Разметка `govuk-details/summary/summary-text/text`, slot / Jinja caller, необязательные `id` и `open`; CSS-анимация только при поддержке, учитывает reduced motion. |
| `Stack`, `Cluster`, `Sidebar`, `Switcher`, `Center`, `Grid` | Свой код по идеям [Every Layout](https://every-layout.dev/) | Код книги не копировался. Нативные flex/grid, CSS-переменные отступов и ширин; slot / доверенный Jinja fragment. |
| `site_header` | Свой | Белая шапка с тонкой линией, `wordmark` или `name` из `data` / `brand`; строка независимости из `independence` или `brand.department` ниже, в подвале и около действия. Без государственных знаков и тёмной полосы. |

## GOV.UK без бренда

Сохраняются настройки [официального пути](https://frontend.design-system.service.gov.uk/using-govuk-frontend-without-govuk-branding/) для 6.5.1: свой `$govuk-font-family`, `$govuk-functional-colours` и собственный `theme-color`. После Z2б шапка — собственный `site_header`; Generic header исключён из Sass. GDS Transport и брендовые assets не включаются. MOJ 11.1.0 собирается отдельным Sass-проходом из-за его конфигурации GOV.UK base, затем обе части помещаются в `@layer govuk`. Переопределения вида идут через токены, без правок установленных пакетов.

MIT: [GOV.UK Frontend](https://github.com/alphagov/govuk-frontend/blob/main/LICENSE.txt), [MOJ Frontend](https://github.com/ministryofjustice/moj-frontend/blob/main/LICENSE), [Publishing Components](https://github.com/alphagov/govuk_publishing_components/blob/main/LICENCE.md). Source Sans 3, Source Serif 4, Public Sans, Schibsted Grotesk, Hanken Grotesk, Atkinson Hyperlegible Next, IBM Plex Sans и IBM Plex Mono: SIL OFL 1.1; лицензии поставляются вместе с локальными шрифтами. Оригинальная лицензия Publishing Components сохранена в `licenses/`.

## Раскрытие и порт

У блоков данных абзац, подробная подпись и таблица находятся в «Figures and explanation». `reveal` (Astro/Jinja) или `data.disclosure` принимает `open`, `summary`, `link`; для `link` адрес `separate_href` обязателен. Таблица показывает первые пять строк и раскрытие остальных, поиск при более 20 строках. Порядок и `listPreview=5` задаются в `stand/compositions.json`. В каталоге вопросы вынесены к списку, на телефоне закрыты; пояснение адреса регистрации находится один раз у фильтра.

Jinja-порт написан отдельно, используя те же классы и семантику. `govuk-frontend-jinja` не вызывается: его 4.x-макросы не являются эталоном GOV.UK Frontend 6.5.1. Эталон — установленная разметка Frontend и Astro. Тест проверяет независимость порта сравнением восьми `<main>` в двух обликах и изменением шаблона во временной копии. `focus_label` отмечает строку объекта в общей таблице, язык определяет её вид.

## WordPress article kit

`wp/kit-*.php`, `wp/kit.css`, `wp/article-kit.js` — собственная реализация,
[договор](wp/CONTRACT.md). Композиционные идеи: оглавление Moz, автор Stripe,
мобильная строка Search Engine Land; чужой код и оформление не копировались.
Сайты с разными языками передают одни структуры данных с разными токенами языка.

| Значок | Источник | Лицензия / изменение |
|---|---|---|
| thumbs-up | [Lucide](https://github.com/lucide-icons/lucide), установленный lucide-static 1.56.0 | ISC; currentColor, symbol |
| thumbs-down | Lucide 1.56.0 | ISC; currentColor, symbol |
| share-2 | Lucide 1.56.0 | ISC / MIT для Feather-derived; symbol |
| link | Lucide 1.56.0 | ISC / MIT для Feather-derived; symbol |
| list | Lucide 1.56.0 | ISC / MIT для Feather-derived; symbol |
| arrow-up | Lucide 1.56.0 | ISC / MIT для Feather-derived; symbol |
| chevron-down | Lucide 1.56.0 | ISC / MIT для Feather-derived; symbol |
| Telegram | [Simple Icons 16.0.0](https://github.com/simple-icons/simple-icons/blob/16.0.0/icons/telegram.svg) | CC0-1.0; неизменённый path, currentColor |
| Facebook | [Simple Icons 16.0.0](https://github.com/simple-icons/simple-icons/blob/16.0.0/icons/facebook.svg) | CC0-1.0; неизменённый path, currentColor |
| X | [Simple Icons 16.0.0](https://github.com/simple-icons/simple-icons/blob/16.0.0/icons/x.svg) | CC0-1.0; неизменённый path, currentColor |
| Viber | [Simple Icons 16.0.0](https://github.com/simple-icons/simple-icons/blob/16.0.0/icons/viber.svg) | CC0-1.0; неизменённый path, currentColor |
| LinkedIn | Текст `in`, свой HTML | Знак отсутствует в выбранном выпуске Simple Icons; логотип не заимствован |

Полные лицензии и уведомление: `engine/icons/LICENSE-lucide.txt`,
`engine/icons/LICENSE-simple-icons.md`, `engine/icons/NOTICE-article.md`.
Спрайт статьи собирается существующим `icons/build.mjs`, отдельно от прежнего
спрайта, поэтому прежние имена и количество значков Astro/Jinja не меняются.

## Необязательные варианты для блога (17.10.2026)

Старые словари сохраняют прежние варианты. Примеры новых полей: `components/test/blog.json`; Astro-рендер для проверки паритета — `stand/dist/{default,civic-uk}/recipes/blog.html` после сборки стенда.

| Блок | Дополнение к контракту |
|---|---|
| `graphic` | `image: {src, width, height, alt, srcset?, sizes?}` включает растровый режим вместо `plot`. Размеры — положительные целые, `alt` непустой. Одна картинка, `loading="lazy"`; без `srcset` используется единственный `src`, без `sizes` — `100vw`. `title`, `caption`, `source: {name, href}` находятся в `figcaption`. Файлы и варианты разрешения готовит сайт; блок не создаёт второй файл. |
| `offer` | `name` — имя услуги со ссылкой `name_href` (по умолчанию `href`). `facts: [{label, value}]` заменяет абзацы `price`/`timing`; `note` заменяет `guarantee`/`boundary`, которые остаются запасным вариантом. Любое новое поле или `variant: "card"` включает карточку и кнопку `.offer-button` во всю ширину. `cta_id` выводится как `data-cta-id` на `section`. Без новых полей сохраняются прежние пять абзацев и ссылка. |
| `answer_hero` | `variant: "answer-first"` меняет порядок на число → `meaning` → `answer`, скрывает `dt` визуально при наличии `meaning` и убирает пробел перед `%`/`x`; перед прочими единицами пробел остаётся. `findings: [строка]` добавляет список после ответа; `links: [{href, label}]` — нижнюю строку ссылок на метод и цитату. Эти два поля доступны и в прежнем варианте. |
| `page_nav` | `label` меняет видимую подпись и `aria-label`; по умолчанию остаётся локализованное «Jump to a section». `variant: "sidebar"` выводит открытый список без `details`, с монономерами `01`, `02`… или `sections[].number`. `sections[].current: true` даёт `aria-current="location"`; строка позволяет передать другое значение ARIA. Сайт может обновлять этот атрибут при прокрутке, JS блока для этого не требуется. |
| `related_links` | `variant: "rows"` выводит ссылку целиком строкой: `value` → `name` → `date` (ISO-дата в `time`). Ноль сохраняется; при отсутствии значения его колонка остаётся пустой. Группы и удаление повторных `href` работают как прежде. Заголовок не больше H2; язык может убрать верхнюю полосу у всех вариантов блока своим CSS. |

`check --browser` проверяет 390, 768, **1100**, 1440 и 1920 px. `graphic-visible` и `heading-order` — ошибки; `hover-feedback` — предупреждение для `.related-row`, `.rows a`, `.row a`, `.feature-card`, `.hub`, `.card`, `.b-list_item`. Проверка картинки учитывает загрузку файла, геометрию и скрывающие стили предков; H3 сравнивается с предшествующим H2 внутри прозы. Прежняя мобильная форма `.chart-figure--rows` с видимыми читаемыми строками считается списком; если скрыты и строки, и картинка, это ошибка. Наведение проверяется вместе с потомками и псевдоэлементами, в обоих режимах движения.

Полные снимки для просмотра: `node engine/review/shoot.mjs urls.txt out --width 390 --full` сохраняет все плитки и `shots.jsonl` с координатами. `python engine/review/screens.py urls.txt out --full` нарезает всю страницу на экраны 390/1440 px; без `--full` сохраняется прежний лимит числа экранов. 16000 было пределом полной высоты, теперь это предел одной плитки. Таймауты, повторы, параллелизм и качество JPEG сохранены из прежнего инструмента съёмки.

## Commerce: доказательства и закрытие

| Блок | Контракт данных |
|---|---|
| `stat_cards` | `items: [{value, label, source: {name, href}}]`; карточка без источника пропускается с предупреждением. |
| `threshold_ladder` | `level_label`, `other`, `ours`, `items: [{level, other, ours}]`, `source: {name, href}`. |
| `rule_cards` | `items: [{eyebrow, title, text, href, link_label}]`. |
| `reviews` | `source`, `count`, `checked`, `rating`; без любого из первых трёх сводка скрыта. `items: [{name, detail?, bundle?, date?, text, photo?}]`. |
| `founder_note` | `portrait: {src, alt}`, `quote`, `name`, `role`. |
| `guarantee` | `seal`, `items: [{title, text}]`, `href`, `link_label`. |
| `story_article` | `disclosure` обязателен; `category`, `intro`, `author`, `date`, `reading_time`, `opening`, `sections`, `references`. Раздел содержит `title`, `paragraphs`, необязательные `quote`, `action`, `update`, `steps`, `reviews`, `references`; при `science: true` непустой список `{name, href}` обязателен. |
| `choice_close` | `items: [{title, text}]`, `action: {href, label}`. |

Все блоки принимают `title` и `level` (по умолчанию 2).
