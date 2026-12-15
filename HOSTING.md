# Хостинг MedConnect на сутки: Oracle Cloud и DuckDNS

Сайт для показа преподавателю. После защиты машину удаляете, данные никому не оставляете. Демо-пароли пользователей можно не менять. На сервер руками переносятся только почтовый пароль и одна любая фраза для `JWT_SECRET`.

Локальные файлы `.env`, `server/.env` и `client/.env` в git не входят. Пароль приложения Gmail туда не копируйте и в этот файл не вписывайте.

Дальше по порядку. Консоль Oracle на английском, подписи кнопок ниже такие, как на экране.

## Что вписать на сервере

Файл создаётся уже на виртуальной машине, командой `nano .env` из шага 8. Ноутбук туда не копируете.

| Строка | Что писать |
|---|---|
| `POSTGRES_PASSWORD` | `medconnect` |
| `JWT_SECRET` | Любая своя фраза, например `medconnect-zashchita`. Не строка `replace-this-on-the-server` из `.env.example` |
| `PUBLIC_APP_URL` | `https://имя.duckdns.org` — с `https://`, без слэша в конце |
| `DOMAIN` | `имя.duckdns.org` — без `https://` |
| `SMTP_USER` | `gicurij78@gmail.com` |
| `SMTP_PASS` | Значение строки `SMTP_PASS` из `D:\uni\ITWP2\MedConnect\.env` на вашем компьютере. Откройте файл в редакторе, скопируйте только значение после `=`. В чат, в git и на скриншот его не кладите |
| Остальные строки | Как в блоке из шага 8, их не выдумываете |

Пароль от SSH, пароль аккаунта Oracle и токен DuckDNS в `.env` не входят. Токен DuckDNS на сервер не нужен: адрес вы пропишете мышкой на сайте DuckDNS.

## 1. Отправить код на GitHub

Репозиторий уже привязан: `https://github.com/YuryHich/MedConnect.git`. Ветка курсовой — `cp`. Пока она только на компьютере, серверу нечего скачивать.

В PowerShell:

```powershell
cd D:\uni\ITWP2\MedConnect
git status
```

В списке не должно быть `.env`, `server/.env` и `client/.env`. Если они есть, остановитесь и не продолжайте коммит.

Дальше добавьте файлы курсовой. Папку `server/postman` и корневой `package-lock.json` не добавляйте, серверу они не нужны:

```powershell
git add -A
git reset -- server/postman package-lock.json
git status
```

Ещё раз убедитесь, что `.env` нет в списке. Коммит и отправка ветки:

```powershell
git commit -m "Курсовая: регистрация, роли, запись и комната консультации"
git push -u origin cp
```

Если GitHub попросит вход, войдите в браузере. Ветка `cp` после этого видна на сайте репозитория.

Репозиторий лучше оставить приватным: GitHub → страница MedConnect → **Settings** → внизу **Danger zone** здесь не трогайте. Приватность смотрится на главной странице репозитория под названием. Если написано Public, нажмите **Settings** → **General** → внизу **Change visibility** → **Private**. Для клонирования на сервер тогда понадобится токен из шага 7.

## 2. Аккаунт Oracle Cloud

1. Откройте https://www.oracle.com/cloud/free/ и нажмите **Start for free**.
2. Введите почту, страну и имя. На почту придёт код, введите его.
3. На шаге региона (**Home Region**) выберите **Germany Central (Frankfurt)** или **Netherlands Northwest (Amsterdam)**. Этот выбор потом не меняется, бесплатная машина живёт только в нём.
4. Пароль аккаунта Oracle задайте нормальный и сохраните его в менеджере паролей. Это вход в консоль, не пароль от сайта MedConnect.
5. Карту попросят для проверки. Деньги списываются, только если создать платную машину. В шаге 3 берите форму с пометкой **Always Free-eligible** и больше ничего в Oracle не создавайте.
6. Дождитесь письма, что аккаунт готов, и войдите на https://cloud.oracle.com.

Если регистрация обрывается на стране или регионе, Oracle этот аккаунт не откроет. Тогда этот гайд дальше не идёт: нужен любой другой VPS с Ubuntu, а команды Docker из шага 8 те же.

## 3. Виртуальная машина

В консоли слева нажмите меню (три полоски) → **Compute** → **Instances** → **Create instance**.

1. **Name:** `medconnect`.
2. Блок **Image and shape** → **Change shape**.
   - Выберите **Ampere**.
   - Форма **VM.Standard.A1.Flex**.
   - **Number of OCPUs:** `2`.
   - **Amount of memory (GB):** `12`.
   - Внизу карточки должна быть пометка **Always Free-eligible**.
   - Нажмите **Select shape**.
3. Если Ampere пишет **Out of capacity**, в том же окне смените **Availability domain** и нажмите ещё раз. Не выбирайте **VM.Standard.E2.1.Micro**: там 1 ГБ памяти, контейнеры не влезут. Запасной бесплатный размер, если большой Ampere не дают: 1 OCPU и 6 ГБ на той же форме A1.Flex.
4. **Change image** → **Ubuntu** → **Canonical Ubuntu 24.04** → **Select image**. Образ должен соответствовать Ampere (aarch64). Если консоль ругается, сначала оставьте форму Ampere, потом снова выберите Ubuntu.
5. Блок **Networking**. Оставьте **Create new virtual cloud network** и **Create new public subnet**. Галочка **Assign a public IPv4 address** включена.
6. Блок **Add SSH keys**. Выберите **Generate a key pair for me**.
   - Нажмите **Save private key** и сохраните файл, например в `C:\Users\Yurec\Downloads\medconnect.key`.
   - Нажмите **Save public key** рядом, на всякий случай.
   - Без этого файла на машину не зайти. В git его не кладите.
7. **Create**. Статус сменится на **RUNNING** через одну-две минуты. Поле **Public IP address** на странице инстанса — это адрес сервера. Скопируйте его.

## 4. Открыть сайту дорогу в консоли Oracle

SSH (порт 22) уже открыт. Сайт ходит на 80 и 443, их надо добавить отдельно. Пока правило только внутри Ubuntu, с телефона сайт всё равно не откроется, и наоборот.

1. На странице инстанса найдите блок **Primary VNIC** → ссылка подсети (**Subnet**).
2. На странице подсети блок **Security Lists** → **Default Security List**.
3. **Add Ingress Rules**. Первое правило:
   - **Source CIDR:** `0.0.0.0/0`
   - **IP Protocol:** TCP
   - **Destination Port Range:** `80`
   - **Source Port Range** оставьте пустым
   - Галочку **Stateless** не ставьте
   - **Add Ingress Rules**
4. Нажмите **Add Ingress Rules** ещё раз и повторите то же самое с портом `443`.

Порты 5000, 5432, 27017, 5050 и 8081 не добавляйте.

## 5. Имя на DuckDNS

1. Откройте https://www.duckdns.org и нажмите **Sign in with Google**. Войдите тем ящиком, которым удобно.
2. В поле **sub domain** введите `medconnect`. Если имя занято, возьмите другое, например `medconnect320601`. Нажмите **add domain**.
3. В строке нового имени вставьте **Public IP** из Oracle и нажмите **update ip**. Должно появиться `success`.
4. Токен сверху страницы никуда не копируйте, для разового показа он не нужен.

На своём компьютере в PowerShell:

```powershell
nslookup medconnect.duckdns.org
```

В ответе должен быть IP машины Oracle. Если там другой адрес, подождите пару минут и проверьте ещё раз. Пока имя не смотрит на этот IP, сертификат не выпустится. Дальше в гайде вместо `medconnect.duckdns.org` подставляйте своё имя, если взяли другое.

## 6. Зайти на сервер и открыть порты внутри Ubuntu

В PowerShell на компьютере. Подставьте свой IP и путь к скачанному ключу:

```powershell
icacls C:\Users\Yurec\Downloads\medconnect.key /inheritance:r
icacls C:\Users\Yurec\Downloads\medconnect.key /grant:r "${env:USERNAME}:(R)"
ssh -i C:\Users\Yurec\Downloads\medconnect.key ubuntu@ВАШ_IP
```

На вопрос `Are you sure you want to continue connecting` введите `yes`.

Вы окажетесь в чёрном окне с приглашением `ubuntu@...`. Все команды ниже вводятся там, не в PowerShell.

Oracle режет сайты ещё и правилами внутри системы. `ufw` не включайте: на их образе Ubuntu после этого машина может больше не загрузиться.

```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y iptables-persistent
sudo netfilter-persistent save
```

Проверка: в списке строки 80 и 443 стоят выше `REJECT`.

```bash
sudo iptables -L INPUT -n --line-numbers
```

## 7. Поставить Docker и забрать код

Всё ещё на сервере:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit
```

С компьютера зайдите снова той же командой `ssh -i ... ubuntu@IP`. Без повторного входа Docker ответит, что прав не хватает.

Публичный репозиторий:

```bash
git clone -b cp https://github.com/YuryHich/MedConnect.git
cd MedConnect
```

Приватный репозиторий спросит логин. Пароль от сайта GitHub не подойдёт, нужен токен на одни сутки:

1. На GitHub нажмите аватар справа сверху → **Settings**.
2. Слева внизу **Developer settings** → **Personal access tokens** → **Tokens (classic)** → **Generate new token** → **Generate new token (classic)**.
3. **Note:** `medconnect-day`. **Expiration:** 1 day. Галочка **repo**. **Generate token**.
4. Скопируйте токен сразу, второй раз GitHub его не покажет.
5. На сервере снова `git clone -b cp https://github.com/YuryHich/MedConnect.git`.
6. **Username:** `YuryHich`. **Password:** вставьте токен. Символы на экране не появляются, это нормально. Enter.

После показа токен удалите: GitHub → **Settings** → **Developer settings** → токен → **Delete**.

## 8. Файл с секретами и запуск

На сервере, в каталоге `~/MedConnect`:

```bash
cd ~/MedConnect
nano .env
```

Вставьте этот текст. Замените три места: `JWT_SECRET`, имя DuckDNS в двух строках и `SMTP_PASS`.

```text
POSTGRES_USER=medconnect
POSTGRES_PASSWORD=medconnect
POSTGRES_DB=medconnect

JWT_SECRET=medconnect-zashchita
JWT_EXPIRES_IN=8h
CORS_ORIGIN=*

PUBLIC_APP_URL=https://medconnect.duckdns.org
APP_TIMEZONE=Europe/Minsk

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=gicurij78@gmail.com
SMTP_PASS=сюда-значение-из-локального-файла
MAIL_FROM_NAME=MedConnect API

DOMAIN=medconnect.duckdns.org

PGADMIN_DEFAULT_EMAIL=admin@medconnect.by
PGADMIN_DEFAULT_PASSWORD=medconnect
```

В nano: вставить правой кнопкой или Shift+Insert. Сохранить: **Ctrl+O**, Enter, выйти: **Ctrl+X**.

`SMTP_PASS` одной строкой, без пробелов и без кавычек. `DOMAIN` без `https://`. Имя в `PUBLIC_APP_URL` и `DOMAIN` одно и то же.

Запуск. Первая сборка на Ampere занимает несколько минут:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Эта команда поднимает Postgres, Mongo, API и сайт, снаружи оставляет только Caddy на портах 80 и 443. Он сам получает сертификат. Миграции и демо-данные выполняются при старте API.

Подождите, пока команда закончится, затем:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
docker logs medconnect-cp-caddy --tail 40
docker logs medconnect-cp-backend --tail 40
```

У всех сервисов статус running, у backend ещё healthy. В логе Caddy нет ошибки сертификата. В логе backend есть строка, что SMTP готов. С сервера:

```bash
curl -s https://medconnect.duckdns.org/health
```

В ответе `database` и `mongo` равны `connected`. `mail` равен `true`, если строки SMTP заполнены. Это ещё не гарантия, что письмо ушло: Google иногда один раз просит подтвердить вход с нового IP. Демо-аккаунты ниже входят и без письма.

Не запускайте `docker compose --profile tools` и не добавляйте файл `docker-compose.dev.yml`. Первое открывает панели баз без нормального входа, второе публикует Postgres и Mongo наружу.

## 9. Проверка с телефона

Выключите Wi‑Fi. В браузере телефона откройте `https://medconnect.duckdns.org`. В строке адреса должен быть замок.

| Роль | Почта | Пароль |
|---|---|---|
| Админ | admin@medconnect.by | Admin123! |
| Врач | doctor@medconnect.by | Doctor123! |
| Пациент | patient@medconnect.by | Patient123! |

С телефона войдите пациентом, откройте врача и запишитесь на свободное окно. С ноутбука войдите врачом в ту же консультацию и напишите в чат: сообщение должно появиться на телефоне. Кнопки «Видео» на телефоне нет, так задумано. Камеру смотрите с ноутбука по адресу `https://...`.

Порт 5000 с телефона не открывается. Если страница не грузится, пройдите раздел «Если не открывается» ниже.

## 10. Удалить всё после показа

На сервере:

```bash
cd ~/MedConnect
docker compose -f docker-compose.yml -f docker-compose.prod.yml down -v
exit
```

В консоли Oracle: **Compute** → **Instances** → `medconnect` → **More actions** → **Terminate**. Подтвердите удаление загрузочного диска (**Delete the boot volume**).

На https://www.duckdns.org в строке имени нажмите удаление поддомена. Токен GitHub из шага 7 удалите, если создавали. Пароль приложения Gmail менять не нужно: он остался только в локальном `.env` и в уже стёртом файле на машине.

## Если не открывается

**Out of capacity при создании машины.** Другой Availability domain, затем 1 OCPU и 6 ГБ. Форму Micro не берите.

**SSH не пускает.** Проверьте IP, пользователя `ubuntu` и файл ключа. Команды `icacls` из шага 6 снимают ошибку `UNPROTECTED PRIVATE KEY FILE` на Windows.

**Сайт в браузере крутится и отваливается по таймауту.** Не добавлены правила 80 и 443 в Security List или не выполнены команды `iptables`. Нужны оба слоя.

**Caddy пишет ошибку сертификата.** `nslookup` ещё не показывает IP Oracle, либо порт 80 снаружи закрыт. Поправьте DNS и файрвол, затем на сервере ещё раз:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

**Страница есть, чат молчит.** Подождите минуту после старта и обновите страницу. В `docker ps` контейнер `medconnect-cp-backend` должен быть healthy.

**Письмо регистрации не пришло.** Зайдите демо-пациентом: для показа этого хватает. Текст ошибки почты:

```bash
docker logs medconnect-cp-backend --tail 80
```

Чаще всего Google просит подтвердить вход в ящике `gicurij78@gmail.com`. После подтверждения регистрацию можно повторить.
