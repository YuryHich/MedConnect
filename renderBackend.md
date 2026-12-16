# Переменные API на Render

Их спрашивает Blueprint или их вписывают в **Environment** сервиса `medconnect-api`. Кавычек вокруг значений нет. Секрет из локального `.env` сюда не копируйте: пароль Gmail на Render не используется.

`CORS_ORIGIN` — точный адрес сайта, без слэша и без `*`. Его же видит Socket.IO. Локальный Docker по-прежнему работает с `*`, потому что там страница и API на одном адресе за Nginx.

```text
NODE_VERSION=20
DATABASE_URL=postgresql://postgres.PROJECT:Medconnect2026@aws-0-eu-central-1.pooler.supabase.com:5432/postgres
DB_SSL=true
MONGO_URI=mongodb+srv://medconnect:Medconnect2026@xxxx.mongodb.net/medconnect?retryWrites=true&w=majority
JWT_SECRET=medconnect-zashchita
JWT_EXPIRES_IN=8h
PUBLIC_APP_URL=https://medconnect-web.onrender.com
CORS_ORIGIN=https://medconnect-web.onrender.com
APP_TIMEZONE=Europe/Minsk
MAIL_FROM_NAME=MedConnect API
MAILJET_API_KEY=ключ-API-из-кабинета-mailjet
MAILJET_SECRET_KEY=секретный-ключ-из-кабинета-mailjet
MAILJET_SENDER_EMAIL=gicurij78@gmail.com
```

Что заменить на свои значения:

- `DATABASE_URL` — строка Session pooler из Supabase, порт `5432`.
- `MONGO_URI` — строка Atlas с паролем и базой `medconnect`.
- `JWT_SECRET` — любая своя фраза, не `replace-this-on-the-server` из примера.
- `PUBLIC_APP_URL` и `CORS_ORIGIN` — фактический адрес статического сайта, если имя не `medconnect-web`.
- `MAILJET_API_KEY` и `MAILJET_SECRET_KEY` — пара ключей со страницы API key management. Секрет сохраните сразу.

`NODE_VERSION`, `DB_SSL`, `JWT_EXPIRES_IN`, `APP_TIMEZONE` и `MAIL_FROM_NAME` уже проставлены в `render.yaml`. Если Blueprint их не спрашивает, вставлять второй раз не нужно.

После смены `PUBLIC_APP_URL` или `CORS_ORIGIN` откройте API → **Manual Deploy** → **Deploy latest commit**.
