# Переменные сайта на Render

Их вписывают в **Environment** статического сайта `medconnect-web` до сборки. Оба адреса без слэша в конце. Сокету не нужен суффикс `/api` и не нужен `ws://`: страница на HTTPS, и браузер поднимает WSS сам.

```text
VITE_API_URL=https://medconnect-api.onrender.com/api
VITE_SOCKET_URL=https://medconnect-api.onrender.com
```

Если API называется иначе, замените хост в обеих строках. У первой строки суффикс `/api` обязателен.

Эти значения вшиваются в страницы во время `npm run build`. После любой правки откройте сайт → **Manual Deploy** → **Deploy latest commit**. Сохранить переменную и обновить вкладку браузера недостаточно.

Правило для обновления страниц, если его не оказалось само:

- **Source:** `/*`
- **Destination:** `/index.html`
- **Action:** **Rewrite**

Локальный Docker эти переменные не использует. Там клиент собран с `/api`, а Nginx на том же адресе пересылает `/api` и `/socket.io` на backend.
