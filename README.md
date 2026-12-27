# inventory-api

REST API складського обліку: Products, Receipts, Write-offs, Stock. Express + Drizzle + SQLite. Терміни — у [GLOSSARY.md](GLOSSARY.md).

Потрібен Node.js (проєкт перевірено на v26) і npm.

## Запуск

```sh
npm install
npm run dev
```

Сервер слухає `http://localhost:3000`. Міграції застосовуються автоматично при старті, а файл БД `./data/inventory.db` створюється сам.

Змінні середовища (необов'язкові; `.env` застосунок **не** читає, задавайте їх у оболонці):

| Змінна | За замовчуванням |
| --- | --- |
| `PORT` | `3000` |
| `DATABASE_URL` | `./data/inventory.db` |

Продакшн-збірка: `npm run build`, потім `npm start`. З `NODE_ENV=production` cookie сесії має прапорець `secure`, тож працює лише через HTTPS.

## Тести

```sh
npm test            # усі тести (БД у пам'яті, файл не чіпається)
npm run typecheck
```

## Перший працівник (Employee)

Усі ендпоінти, крім `GET /health` і `POST /auth/login`, потребують входу, а Employee створюється лише через CLI:

```sh
npm run employee:create -- --email ann@example.com --name Ann
```

Пароль (мінімум 12 символів) скрипт запитає без відлуння. Для неінтерактивного запуску передайте його через змінну `EMPLOYEE_PASSWORD`.

Вхід:

```sh
curl -c cookies.txt -H "Content-Type: application/json" \
  -d '{"email":"ann@example.com","password":"<ваш пароль>"}' \
  http://localhost:3000/auth/login
```

Далі додавайте `-b cookies.txt` до запитів, наприклад: `curl -b cookies.txt http://localhost:3000/stock`.

## Ендпоінти

| Метод і шлях | Призначення |
| --- | --- |
| `GET /health` | перевірка живості (без входу) |
| `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | сесія |
| `POST /products`, `GET /products`, `GET /products/:id`, `PATCH /products/:id` | каталог Products |
| `POST /products/:id/receipts`, `POST /products/:id/write-offs` | надходження та списання (`{"quantity": 2.5, "comment": "..."}`) |
| `GET /products/:id/movements` | історія Movements із `balanceAfter` |
| `GET /stock` | залишки всіх Products |

SKU при створенні обрізається від пробілів і зберігається в нижньому регістрі, тож `АБ-1` і `аб-1` — той самий SKU (відповідь `409`).
