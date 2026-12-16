# Проверка ветки cpRender

## Локально, как раньше

Mailjet для этой проверки не нужен. Пустые `MAILJET_API_KEY` и `MAILJET_SECRET_KEY` оставляют письма на Gmail.

```powershell
cd D:\uni\ITWP2\MedConnect
docker compose up -d
```

Откройте http://localhost и http://localhost:5000/health . В JSON `database` и `mongo` равны `connected`. Если в `.env` заполнен SMTP, `mail` равен `true`, в логах строка `SMTP готов`.

Зарегистрируйте `gicurij78+local@gmail.com`. Письмо придёт в `gicurij78@gmail.com`, ссылка начнётся с `http://localhost/verify-email`. После подтверждения войдите и запишитесь к врачу.

## После выкладки на Render

Дождитесь **Live** у обоих сервисов. Первое открытие API может занять около минуты.

1. Откройте `https://medconnect-api.onrender.com/health`. Ожидается `database: connected`, `mongo: connected`, `mail: true`. Если база `disconnected`, проверьте `DATABASE_URL` (Session pooler, порт 5432, `DB_SSL=true`) или `MONGO_URI` и правило Atlas `0.0.0.0/0`.
2. В логах API найдите `Mailjet готов`. Если там `Mailjet недоступен`, ключи неверные или отправитель не подтверждён.
3. Откройте `https://medconnect-web.onrender.com`. Каталог врачей должен загрузиться. Если страница пустая или вход пишет, что сервер недоступен, `VITE_API_URL` собран неправильно. Он должен быть `https://medconnect-api.onrender.com/api`, с `/api` на конце. После исправления переменной откройте сайт → **Manual Deploy** → **Deploy latest commit**. Просто сохранить переменную недостаточно: адрес вшивается при сборке.
4. Обновите страницу любого врача. Должна открыться та же карточка, не 404.
5. Зарегистрируйте новый ящик, не демо-аккаунт. Почта `gicurij78+render@gmail.com` придёт в `gicurij78@gmail.com`, в том числе в спам: у отправителя `@gmail.com` через Mailjet нет подписи домена. Ссылка должна начинаться с `https://medconnect-web.onrender.com/verify-email`. Откройте её, войдите.
6. Запишитесь на свободное окно. В другом браузере или окне инкогнито войдите врачом `doctor@medconnect.by` / `Doctor123!` и напишите в чат этой консультации. Сообщение должно появиться у пациента без перезагрузки. Соединение при этом идёт по WSS: страница и `VITE_SOCKET_URL` оба на `https://`.
7. С телефона без VPN откройте адрес сайта. Если видите страницу ограничения доступа, хост из Беларуси без VPN закрыт. Если сайт открылся, повторите вход пациента.

Демо-вход, если письмо ещё не дошло: `patient@medconnect.by` / `Patient123!`. Он не проверяет Mailjet.

Кнопки «Видео» на телефоне нет. На ноутбуке камера доступна, потому что адрес уже с HTTPS.
