# MedConnect

Платформа для онлайн-консультаций с врачами (чат, видео, оплата).

Курсовой проект выполняется в виде серии лабораторных работ. Каждая лабораторная
работа находится в отдельной ветке репозитория и содержит весь накопленный код,
поэтому любую ветку можно запустить и проверить независимо.

| Ветка | Работа | Содержание |
|-------|--------|------------|
| `21` | ЛР №1 | REST API на Node.js + Express, хранение во временном массиве |
| `22`, `lab12` | ЛР №2 | PostgreSQL + ORM Sequelize, модели, миграции, сиды |
| `23` | ЛР №3 | Аутентификация JWT, bcrypt, ролевая модель доступа (RBAC) |
| `24` | ЛР №4 | React-клиент (Vite), useState/useEffect, localStorage |
| `25` | ЛР №5 | Интеграция React с REST API: axios, JWT, оптимистичные обновления |
| `26` | ЛР №6 | MongoDB + Mongoose, вложенные документы (отзывы, теги, расписание) |
| `27` | ЛР №7 | Socket.IO: чат консультации, комнаты, история в MongoDB |
| `28`, `main` | ЛР №8 | Docker и Docker Compose: backend, frontend, PostgreSQL, MongoDB |
| `cp` | Курсовой проект | Почта и роли, запись по расписанию, защита правок, новый интерфейс, внешние API |

Ветка `main` совпадает с итогом лабораторной работы №8. Чтобы проверить
конкретную работу:

```bash
git clone https://github.com/YuryHich/MedConnect.git
cd MedConnect
git checkout 21    # ЛР №1; далее 22 / lab12 / 23 / 24 / 25 / 26 / 27 / 28
```

Демонстрационные учётные записи (с ЛР №3):

| Роль | Email | Пароль |
|------|-------|--------|
| admin | admin@medconnect.by | Admin123! |
| doctor | doctor@medconnect.by | Doctor123! |
| patient | patient@medconnect.by | Patient123! |

## Курсовой проект (ветка cp)

Ветка `cp` построена на ЛР №8 и доводит MedConnect до законченного приложения:
регистрация с подтверждением почты, три роли с жёстким разделением прав,
запись в свободные окна врача, комната консультации с чатом и локальной
камерой, админка со статистикой, защита от одновременных правок и
адаптивный интерфейс для телефона.

### Быстрый старт (Docker)

```bash
copy .env.example .env      # заполните SMTP_USER и SMTP_PASS (пароль приложения Gmail)
docker compose up --build
```

- клиент: http://localhost
- API: http://localhost:5000/health (в ответе `mail: true`, если SMTP настроен)

Курсовая использует свои тома (`medconnect_cp_*`) и имена контейнеров
(`medconnect-cp-*`), поэтому данные ЛР №8 не затрагиваются. Миграции и сиды
выполняются при старте backend, сид MongoDB идемпотентный: отзывы между
перезапусками не теряются.

Без `SMTP_*` письма не отправляются, а ссылки подтверждения и сброса пароля
пишутся в лог: `docker logs medconnect-cp-backend`.

### Разработка без пересборки образов

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db mongo
cd server && npm install && npx sequelize-cli db:migrate && npx sequelize-cli db:seed:all && npm run seed:mongo && npm run dev
cd client && npm install && npm run dev     # http://localhost:5173, Vite проксирует /api и /socket.io
```

`server/.env` — по образцу `server/.env.example` (Postgres на 5433, Mongo на 27018).

Проверка правил API на демо-данных (роли, 409, последний админ, запись, отзывы):

```bash
cd server && node scripts/api-smoke.js
# с реальной отправкой письма регистрации на ваш ящик:
SMOKE_REGISTER_EMAIL=you@gmail.com node scripts/api-smoke.js
# то же внутри работающего Compose:
docker exec -e API_URL=http://127.0.0.1:5000/api medconnect-cp-backend node scripts/api-smoke.js
```

Скрипт оставляет тестовую запись и правку карточки в демо-данных. Чистое
состояние перед защитой: `docker compose down -v && docker compose up -d`.

### Роли

| Возможность | Гость | Пациент | Врач | Админ |
|-------------|:-----:|:-------:|:----:|:-----:|
| Каталог, страница врача, поиск и сортировка | + | + | + | + |
| Регистрация, подтверждение почты, сброс пароля | + | | | |
| Запись в свободный слот, своя комната, чат, видео | | + | + | + |
| Отзыв о враче (один на врача) | | + | + (не о себе) | + |
| Удалить свой аккаунт | | + | + | + если есть другой админ |
| Правка своей карточки в каталоге | | | + | |
| Статус «проведена» / «отменена» своих приёмов | | отмена своей записи | + | все записи |
| Правка любой карточки врача | | | | + |
| Пользователи: роли, удаление | | | | + |
| Статистика | | | | + |

Все регистрируются пациентами. Роль врача выдаёт администратор: создаётся
новая карточка или привязывается существующая без аккаунта. При снятии роли
карточка скрывается из каталога, будущие приёмы врача отменяются. Последнего
администратора нельзя разжаловать или удалить: строки админов блокируются
в транзакции (`SELECT … FOR UPDATE`), поэтому два админа не могут
одновременно убрать друг друга.

### Почта и токены

- Nodemailer через `smtp.gmail.com:587`, отправитель «MedConnect API».
  Адрес отправителя — сам ящик Gmail: подменить домен без своего SMTP нельзя.
- Ссылки подтверждения и сброса — одноразовые случайные токены; в PostgreSQL
  хранится только их SHA-256 и срок жизни. Сами JWT в базе не хранятся.
- В JWT записывается `tokenVersion`. Смена пароля, роли или удаление аккаунта
  увеличивают его, и все выданные ранее токены перестают работать.
- Ответы «восстановить пароль» и «отправить письмо ещё раз» одинаковы для
  существующей и несуществующей почты; частота писем ограничена.

### Защита от одновременных правок

Подход из ПЗ №22 перенесён на Sequelize. Карточка врача, роль пользователя,
статус консультации и профиль имеют целое поле `revision`.

1. Клиент отправляет `revision` и только изменённые поля.
2. Сервер выполняет `UPDATE … WHERE id = :id AND revision = :revision`.
   Если строка уже изменена — `409 STALE_REVISION`, в теле свежая запись.
3. Клиент оставляет введённое пользователем, остальные поля обновляет
   с сервера, показывает, что изменилось, и подсвечивает совпавшие поля.
   Повторное сохранение — осознанная перезапись.
4. Пока форма карточки открыта, раз в 4 секунды и при возврате на вкладку
   клиент проверяет версию и подтягивает чужие изменения заранее.

Запись на один слот защищена блокировкой строки врача в транзакции: два
пациента не займут одно время.

### Две базы данных

| PostgreSQL | MongoDB |
|------------|---------|
| `Users`: почта, хеш пароля, роль, подтверждение почты, хеши токенов из писем, `tokenVersion`, `revision` | `messages`: история чата по `consultationId` |
| `Doctors`: карточка, `userId`, расписание (JSONB), город, описание, `isActive`, рейтинг, `revision` | `doctorProfiles`: отзывы, привязанные к карточке через `pgDoctorId` |
| `Consultations`: запись, статус, цена, `revision` | |

Рейтинг и число отзывов после каждой правки пересчитываются по всем отзывам
документа под блокировкой строки врача, поэтому одновременные отзывы не
теряют оценку.

### Внешние API (без ключей, через backend)

- [Nager.Date](https://date.nager.at) — государственные праздники Беларуси.
  В праздник запись закрыта, список праздников виден в форме записи. При
  недоступности сервиса запись не блокируется.
- [Open-Meteo](https://open-meteo.com) — погода в городе врача на его странице.

### Видео

Кнопка «Видео» в консультации формата «видео» запрашивает доступ к камере
(`getUserMedia`) и показывает своё изображение в углу. Остальная область —
состояние собеседника: не подключён, в комнате, включил камеру (через
Socket.IO). Поток между участниками не передаётся: для этого нужен WebRTC с
TURN-сервером. На телефонах и планшетах кнопка видео скрыта, чат доступен.
Браузер разрешает камеру только на `localhost` или по HTTPS.

### Публикация

Ветка `cpRender`: Render, Supabase, MongoDB Atlas и письма через Mailjet. Порядок и готовые блоки переменных — в [renderHosting.md](renderHosting.md), проверка — в [renderTesting.md](renderTesting.md).

### Публикация на VPS

Пошаговый путь Oracle Cloud Always Free и DuckDNS, включая что вписать в `.env` на сервере, лежит в [HOSTING.md](HOSTING.md).

Бесплатные PaaS усыпляют процесс (Socket.IO рвётся) и разносят базы по
разным сервисам, поэтому проект рассчитан на одну виртуальную машину с
Docker (Oracle Cloud Always Free или любой VPS):

```bash
# в .env: PUBLIC_APP_URL=https://ваш-домен, DOMAIN=ваш-домен, свои JWT_SECRET и пароли
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

`docker-compose.prod.yml` добавляет Caddy, который сам выпускает сертификат
Let's Encrypt (HTTPS нужен для камеры) и закрывает прямой доступ к порту API.
Наружу открыты только 80 и 443; pgAdmin и mongo-express не запускаются.

### Новые маршруты API

| Метод | Маршрут | Доступ | Назначение |
|-------|---------|--------|------------|
| POST | `/api/auth/register` | гость | регистрация пациента, письмо подтверждения |
| POST | `/api/auth/verify-email` | гость | подтверждение по токену, выдача JWT |
| POST | `/api/auth/resend-verification` | гость | повторное письмо |
| POST | `/api/auth/login` | гость | вход (403, если почта не подтверждена) |
| POST | `/api/auth/forgot-password` / `reset-password` | гость | сброс пароля |
| GET / PATCH / DELETE | `/api/auth/me` | вход | профиль, смена ФИО, удаление аккаунта |
| POST | `/api/auth/change-password` | вход | смена пароля, новый JWT |
| GET | `/api/doctors` | все | `?search=&specialty=&sort=rating\|price\|experience\|name\|reviews&order=` |
| PATCH | `/api/doctors/:id` | врач (своя) / админ | правка карточки с `revision` |
| GET | `/api/doctors/:id/slots?date=` | все | окна приёма, занятость, праздник |
| GET | `/api/doctors/:id/weather` | все | погода (Open-Meteo) |
| GET / POST / DELETE | `/api/doctors/:id/reviews` | вход | отзывы (MongoDB) |
| GET | `/api/consultations` | вход | `?search=&status=&format=&period=&scope=&sort=&order=` |
| POST | `/api/consultations` | вход | запись в свободный слот |
| PATCH | `/api/consultations/:id/status` | участник / админ | статус с `revision` |
| GET / PATCH / DELETE | `/api/users`, `/api/users/:id/role`, `/api/users/:id` | админ | пользователи и роли |
| GET | `/api/stats` | админ | сводка для страницы статистики |
| GET | `/api/config/validation` | все | лимиты из `server/config/validation.txt` |
| GET | `/api/holidays?year=` | все | праздники Беларуси |

Ошибки: `{ error, code?, details?, current? }`. `details` — ошибки по полям,
`current` — свежая запись при `409 STALE_REVISION`.

## Лабораторная работа №8 (ветка 28)

Всё приложение поднимается одной командой. Frontend (Nginx, порт 80) проксирует
`/api` и `/socket.io` на backend. PostgreSQL и MongoDB работают во внутренней
сети `backend-net`, наружу смотрят только frontend и опубликованный порт API.

### Запуск

```bash
copy .env.example .env
docker compose up --build
```

Откройте http://localhost — клиент. API: http://localhost:5000/health.

Миграции и сиды выполняются при старте контейнера backend. Данные БД и логи
backend сохраняются в томах `pgdata`, `mongodata`, `backend_logs`.

Опциональные веб-интерфейсы БД:

```bash
docker compose --profile tools up -d pgadmin mongo-express
```

### Остановка

```bash
docker compose down          # контейнеры
docker compose down -v       # вместе с томами
```

## Лабораторная работа №7 (ветка 27)

Чат консультации в реальном времени. Пациент и врач подключаются к комнате
`consultation:<id>` через Socket.IO. JWT проверяется на handshake, история
сообщений хранится в MongoDB.

### Запуск

```bash
# терминал 1 – сервер (Socket.IO слушает тот же порт, что и REST)
cd server
npm install
npm run dev            # http://localhost:3000

# терминал 2 – клиент
cd client
npm install
copy .env.example .env # VITE_API_URL и VITE_SOCKET_URL
npm run dev            # http://localhost:5173
```

Войдите пациентом в одном окне браузера и врачом в другом, откройте одну и ту же
консультацию кнопкой «Открыть чат».

### События Socket.IO

| Событие | Направление | Назначение |
|---------|-------------|------------|
| `join` / `leave` | клиент → сервер | вход и выход из комнаты консультации |
| `chat:message` | оба направления | текст сообщения (acknowledgement) |
| `chat:typing` | оба направления | индикатор «печатает» |
| `chat:system` | сервер → комната | подключение и отключение участников |
| `GET /messages?consultationId=` | REST | история без сокета |

Кнопка «Видеозвонок» – заглушка будущего WebRTC.

## Лабораторная работа №6 (ветка 26)

Параллельно с реляционным API (PostgreSQL + Sequelize) реализовано документное
хранилище профилей врачей на MongoDB и Mongoose. Реляционные маршруты `/doctors`
сохранены, документные доступны по префиксу `/mongo/doctors`.

Выбран локальный MongoDB 7 в Docker (п. 8 задания допускает локальную установку
вместо Atlas). Данные просматриваются в mongo-express.

### Запуск MongoDB

```bash
docker network create medconnect-net

docker run -d --name medconnect-mongo --network medconnect-net \
  -p 27017:27017 -v medconnect_mongodata:/data/db mongo:7

docker run -d --name medconnect-mongo-express --network medconnect-net \
  -e ME_CONFIG_MONGODB_URL=mongodb://medconnect-mongo:27017 \
  -e ME_CONFIG_BASICAUTH=false -e ME_CONFIG_MONGODB_ENABLE_ADMIN=true \
  -p 8081:8081 mongo-express:latest
```

mongo-express: `http://localhost:8081`.

### Запуск приложения

Дополнительно к шагам ЛР №5 в `.env` задаётся `MONGO_URI` (см. `.env.example`):

```bash
cd server
npm install
npm run seed:mongo     # профили врачей с отзывами и расписанием
npm run dev            # http://localhost:3000
```

### Маршруты документного API

| Метод | Маршрут | Назначение |
|-------|---------|------------|
| GET | `/mongo/doctors` | Список (`?specialty=&tag=&city=&limit=&skip=`) |
| GET | `/mongo/doctors/stats` | Агрегация: средний рейтинг по специализациям |
| GET | `/mongo/doctors/:id` | Профиль целиком, включая вложенные массивы |
| POST | `/mongo/doctors` | Создание документа |
| PUT | `/mongo/doctors/:id` | Обновление документа |
| DELETE | `/mongo/doctors/:id` | Удаление с возвратом удалённого документа |
| POST | `/mongo/doctors/:id/reviews` | `$push` отзыва |
| PATCH | `/mongo/doctors/:id/reviews/:reviewId` | позиционный оператор `$` |
| DELETE | `/mongo/doctors/:id/reviews/:reviewId` | `$pull` отзыва |
| POST | `/mongo/doctors/:id/tags` | `$addToSet` тега |
| POST | `/mongo/doctors/:id/schedule` | слот в расписании (`$addToSet` / `$push`) |

## Лабораторная работа №5 (ветка 25)

Клиент работает с серверным API: список консультаций загружается с сервера,
в `localStorage` остаётся только JWT-токен.

### Запуск

Нужны два процесса. Сначала сервер (см. ЛР №3), затем клиент:

```bash
# терминал 1
cd server
npm install
npx sequelize-cli db:migrate
npx sequelize-cli db:seed:all
npm run dev            # http://localhost:3000

# терминал 2
cd client
npm install
copy .env.example .env # VITE_API_URL=http://localhost:3000/api
npm run dev            # http://localhost:5173
```

Войти можно любой демонстрационной учётной записью из таблицы ЛР №3.

### Реализовано

- `src/api.js`: экземпляр axios, перехватчик запроса с `Authorization: Bearer`,
  перехватчик ответа с единой обработкой ошибок и выходом по 401
- состояния загрузки и ошибки, кнопка «Повторить»
- оптимистичные добавление, редактирование и удаление с откатом по снимку
- серверный поиск с задержкой 400 мс (`?search=`)
- постраничная навигация (`?limit=&offset=`)
- отмена запросов через `AbortController`

### Изменение в API

`GET /consultations` теперь принимает `?search=&status=&format=&limit=&offset=`
и возвращает `{ items, total, limit, offset }`.

## Лабораторная работа №4 (ветка 24)

Клиентская часть на React + Vite. Автономное приложение: список консультаций
хранится в `localStorage` браузера под ключом `medconnect.consultations`,
серверное API не используется.

### Запуск

```bash
cd client
npm install
npm run dev
```

Приложение открывается на `http://localhost:5173`.

### Реализовано

- CRUD консультаций: добавление, редактирование, удаление, переключение статуса
- фильтрация по специализации и статусу, поиск по врачу и пациенту
- сортировка по дате, стоимости и имени врача (5 вариантов)
- сводная статистика по статусам и сумме проведённых консультаций
- хук `useLocalStorage` с ленивой инициализацией состояния
- побочные эффекты: `document.title`, имитация загрузки (1 с),
  автосохранение с задержкой 500 мс
- горячие клавиши: `Enter` — добавить, `Escape` — отменить редактирование

## Лабораторная работа №3 (ветка 23)

Аутентификация по JWT и ролевая модель доступа. Роли: `patient`, `doctor`,
`admin`.

### Запуск

Дополнительно к шагам ЛР №2 в `.env` задаются `JWT_SECRET` и `JWT_EXPIRES_IN`
(см. `.env.example`). После `db:seed:all` доступны демонстрационные учётные
записи:

| Роль | Email | Пароль |
|------|-------|--------|
| admin | `admin@medconnect.by` | `Admin123!` |
| doctor | `doctor@medconnect.by` | `Doctor123!` |
| patient | `patient@medconnect.by` | `Patient123!` |

### Маршруты аутентификации

| Метод | Маршрут | Назначение | Успешный статус |
|-------|---------|------------|-----------------|
| POST | `/auth/register` | Регистрация (`email`, `password`, `fullName`, `role`) | 201 |
| POST | `/auth/login` | Вход, выдача JWT | 200 |
| GET | `/auth/me` | Текущий пользователь по токену | 200 |
| GET | `/profile` | Профиль и консультации пользователя | 200 |
| GET | `/users` | Список пользователей (только admin) | 200 |
| PATCH | `/users/:id/role` | Изменение роли (только admin) | 200 |
| DELETE | `/users/:id` | Удаление пользователя (только admin) | 204 |

Токен передаётся в заголовке `Authorization: Bearer <token>`.

### Права доступа

| Маршрут | Аноним | patient | doctor | admin |
|---------|--------|---------|--------|-------|
| `GET /doctors` | + | + | + | + |
| `POST/PUT/DELETE /doctors` | 401 | 403 | 403 | + |
| `GET /consultations` | 401 | только свои | все | все |
| `POST /consultations` | 401 | + | + | + |
| `PUT/DELETE /consultations/:id` | 401 | только свои | все | все |
| `GET /users` | 401 | 403 | 403 | + |

### Демонстрационные скрипты

```bash
node scripts/jwt-demo.js      # структура JWT и проверка подписи
node scripts/bcrypt-demo.js   # влияние соли на хеш пароля
```

## Лабораторная работа №2 (ветки 22 и lab12)

Данные хранятся в PostgreSQL, доступ через ORM Sequelize. Модель данных:
`Doctor` (врач) и `Consultation` (консультация), связанные отношением
один-ко-многим.

### 1. База данных

PostgreSQL запускается в Docker (данные сохраняются в именованном томе):

```bash
docker run -d --name medconnect-pg \
  -e POSTGRES_USER=medconnect \
  -e POSTGRES_PASSWORD=medconnect \
  -e POSTGRES_DB=medconnect \
  -p 5432:5432 \
  -v medconnect_pgdata:/var/lib/postgresql/data \
  postgres:16-alpine
```

Опционально pgAdmin для просмотра структуры (`http://localhost:5050`):

```bash
docker run -d --name medconnect-pgadmin \
  -e PGADMIN_DEFAULT_EMAIL=admin@medconnect.by \
  -e PGADMIN_DEFAULT_PASSWORD=medconnect \
  -p 5050:80 dpage/pgadmin4:latest
```

### 2. Приложение

```bash
cd server
npm install
copy .env.example .env          # Linux/macOS: cp .env.example .env
npx sequelize-cli db:migrate    # создание таблиц + миграция добавления price
npx sequelize-cli db:seed:all   # тестовые данные
npm run dev
```

Сервер поднимается на `http://localhost:3000`.

### Маршруты

Все маршруты доступны как по корневому пути, так и с префиксом `/api`.

| Метод | Маршрут | Назначение | Успешный статус |
|-------|---------|------------|-----------------|
| GET | `/consultations` | Список консультаций (с данными врача) | 200 |
| GET | `/consultations/:id` | Консультация по идентификатору | 200 |
| POST | `/consultations` | Создание консультации | 201 |
| PUT | `/consultations/:id` | Полное обновление консультации | 200 |
| DELETE | `/consultations/:id` | Удаление консультации | 204 |
| GET | `/doctors` | Список врачей (`?limit=&offset=&specialty=`) | 200 |
| GET | `/doctors/:id` | Врач вместе со своими консультациями | 200 |
| POST | `/doctors` | Создание врача | 201 |
| PUT | `/doctors/:id` | Полное обновление врача | 200 |
| DELETE | `/doctors/:id` | Удаление врача (каскадно) | 204 |
| GET | `/health` | Проверка сервера и соединения с БД | 200 |

Ошибки возвращаются в формате `{ "error": "текст ошибки" }` со статусами
400 (некорректные данные), 404 (ресурс не найден), 409 (нарушение уникальности)
и 500 (внутренняя ошибка).

### Пример запроса

```bash
curl -X POST http://localhost:3000/consultations \
  -H "Content-Type: application/json" \
  -d '{"doctorId":4,"patientName":"Ольга Климова","date":"2026-09-15","startTime":"10:00","endTime":"10:30","format":"video","price":55}'
```
