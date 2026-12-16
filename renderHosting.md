# Хостинг ветки cpRender

Локальный `docker compose up -d` не меняется: Nginx по-прежнему единственная точка входа на вашем компьютере. На Render Nginx нет. Сайт и API — два разных адреса с HTTPS. Браузер сам открывает чат по WSS, потому что адрес сокета начинается с `https://`. Отдельно включать WSS не нужно.

Почта с Render идёт через Mailjet по HTTPS. Порт 587 там закрыт, пароль приложения Gmail на Render не используется. Локально, пока ключи Mailjet пусты, письма по-прежнему уходят через Gmail.

Все сервисы бесплатные, карту не привязывайте. Планы **Starter**, **Pro**, **Flex** и **Dedicated** не выбирайте.

Имена по умолчанию:

- API: `https://medconnect-api.onrender.com`
- сайт: `https://medconnect-web.onrender.com`

Если Render напишет, что имя занято, замените его в `render.yaml`, запушьте ветку и подставьте фактические адреса во все блоки ниже.

## 1. Mailjet

1. Откройте https://www.mailjet.com и зарегистрируйтесь на бесплатном плане. Карту не привязывайте. Телефон не нужен: подтверждается почта.
2. Откройте письмо Mailjet и подтвердите вход в аккаунт.
3. **Account settings** → **Senders & domains** → **Add a sender address**. Адрес `gicurij78@gmail.com`. На этот ящик придёт ссылка, откройте её. Без подтверждённого отправителя письма на другие адреса не уйдут.
4. **Account settings** → **API key management** (или пункт **API**). Скопируйте **API Key** и **Secret Key**. Secret второй раз могут не показать. Это `MAILJET_API_KEY` и `MAILJET_SECRET_KEY`.

Получателям аккаунт Mailjet не нужен. Письмо приходит на адрес из формы регистрации, внутри ссылка подтверждения MedConnect. Бесплатный предел — 200 писем в день. Письмо с отправителем `@gmail.com` иногда попадает в спам.

## 2. Supabase

1. Откройте https://supabase.com/dashboard и войдите через GitHub.
2. **New project**. Имя `medconnect`, регион **Central EU (Frankfurt)**, план **Free**. Пароль базы из букв и цифр, без `@ # : / ?`. Пример: `Medconnect2026`. Запишите его.
3. Дождитесь зелёного статуса проекта.
4. **Project Settings** (шестерёнка) → **Database** → **Connection string**.
5. Метод **Session pooler**. Не **Direct connection** и не **Transaction pooler**. Вид **URI**. Порт в адресе должен быть `5432`, не `6543`.
6. Если в строке осталось `[YOUR-PASSWORD]`, замените его на пароль проекта. Это `DATABASE_URL`.

## 3. MongoDB Atlas

1. Откройте https://www.mongodb.com/cloud/atlas/register и войдите через Google или GitHub.
2. Кластер **M0**, подпись **FREE**. Не **Flex** и не **Dedicated**. Имя `medconnect`. Регион **Frankfurt** (`eu-central-1`). Если его нет в бесплатных, берите **Ireland** (`eu-west-1`).
3. **Database Access** → **Add New Database User**. Имя `medconnect`, пароль из букв и цифр, например `Medconnect2026`. Роль **Read and write to any database**.
4. **Network Access** → **Add IP Address** → **Allow Access from Anywhere**. В поле будет `0.0.0.0/0`. **Confirm**. Иначе Render до базы не дойдёт. После показа кластер удалите.
5. **Database** → **Connect** → **Drivers**. В строку подставьте пароль вместо `<password>` и имя базы `medconnect` перед `?`:

```text
mongodb+srv://medconnect:Medconnect2026@xxxx.mongodb.net/medconnect?retryWrites=true&w=majority
```

Это `MONGO_URI`.

## 4. Render

Ветка `cpRender` уже должна быть на GitHub. В ней лежит `render.yaml`.

1. Откройте https://dashboard.render.com и войдите через GitHub. Разрешите доступ к репозиторию `MedConnect`.
2. **New** → **Blueprint**.
3. Выберите репозиторий `YuryHich/MedConnect` и ветку `cpRender`.
4. Render прочитает `render.yaml` и спросит значения с пометкой sync: false. Вставьте блоки из [renderBackend.md](renderBackend.md) и [renderFrontend.md](renderFrontend.md). Имена сервисов оставьте `medconnect-api` и `medconnect-web`, если они свободны.
5. Тариф API должен остаться **Free**. Подтвердите создание.
6. Дождитесь, пока оба сервиса станут **Live**. Первая сборка занимает несколько минут.

Если имя занято, поменяйте `name` обоих сервисов в `render.yaml`, запушьте `cpRender` и создайте Blueprint заново. Адреса во всех переменных замените на фактические.

Nginx на Render не настраивается и из проекта для локального Docker не убирается. Статический сайт сам отдаёт страницы, а запросы `/api` и сокет идут на адрес API, который вшит при сборке.

## 5. Первая проверка

Откройте `https://medconnect-api.onrender.com/health`. В первый раз Render около минуты показывает страницу пробуждения. Затем JSON: `database` и `mongo` равны `connected`, `mail` равен `true`.

В логах API (**Logs**) должна быть строка `Mailjet готов`. Если её нет, ключи или отправитель не совпадают с подтверждённым ящиком.

Сайт: `https://medconnect-web.onrender.com`. Обновление страницы врача не должно давать 404. Если даёт, откройте статический сайт → **Redirects/Rewrites** и добавьте правило вручную: источник `/`*, назначение `/index.html`, действие **Rewrite**. В `render.yaml` это правило уже есть; ручной шаг нужен только если Render его не применил.

Дальше пройдите [renderTesting.md](renderTesting.md).

Бесплатный API засыпает через 15 минут без запросов. Перед защитой откройте сайт заранее и подождите, если видите страницу пробуждения. С телефона в Беларуси сначала откройте адрес без VPN. Если вместо сайта страница ограничения, этот хост с телефона без VPN не откроется.
