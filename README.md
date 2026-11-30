# 📌 noticeboard-api

**[🇺🇦 Українська](#-українська) · [🇬🇧 English](#-english)**

---

## 🇺🇦 Українська

REST API для дошки оголошень: реєстрація, JWT-автентифікація з refresh-токенами та CRUD оголошень з перевіркою власника. Це чистий JSON API без рендерингу HTML. Клієнтом може бути React, мобільний застосунок або будь-що, що вміє слати HTTP-запити.

### Можливості

- Реєстрація та вхід, паролі зберігаються як **bcrypt**-хеші і ніколи не повертаються у відповідях
- **JWT**: access token живе 15 хв, refresh token живе 7 днів
- **Token rotation**: при кожному `/auth/refresh` старий refresh-токен видаляється з БД, а новий записується
- Одна активна сесія на користувача: новий вхід замінює попередній refresh-токен
- Публічний перегляд оголошень з **пагінацією** (10 на сторінку), **пошуком** по `title` без урахування регістру та **сортуванням** `newest` / `oldest`
- Створення, редагування й видалення оголошень доступні лише автентифікованим користувачам і тільки для **власних** оголошень
- Валідація body, params і query через **Zod**, з детальними помилками
- Документація **OpenAPI / Swagger UI** за адресою `/api-docs`

### Стек

| Шар | Технологія |
|---|---|
| Runtime | Node.js 22+, TypeScript (ESM) |
| HTTP | Express 5 |
| ORM / БД | Prisma 7, PostgreSQL 16 (Docker) |
| Auth | jsonwebtoken, bcrypt |
| Валідація | Zod 4 |
| Документація | @asteasolutions/zod-to-openapi, swagger-ui-express |

### Швидкий старт

Потрібно мати встановленими **Node.js 22+** і **Docker**.

```bash
git clone https://github.com/Gilona-itsme/noticeboard-api.git
cd noticeboard-api
npm install
cp .env.example .env              # заповніть JWT_SECRET
docker compose up -d              # PostgreSQL на порту 5432
npx prisma migrate dev            # створить таблиці
npx prisma generate               # згенерує Prisma Client
npm run dev
```

API: `http://localhost:3000`, документація: `http://localhost:3000/api-docs`

### Змінні середовища

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/noticeboard"
JWT_SECRET=your_secret_key_here
PORT=3000
> Якщо порт 5432 зайнятий іншим PostgreSQL, додайте в `.env` `DB_PORT=5433` і змініть порт у `DATABASE_URL` на 5433.
```

Згенерувати `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### Ендпоінти

#### Auth

| Метод | Шлях | Доступ | Опис |
|---|---|---|---|
| POST | `/auth/register` | public | Реєстрація, повертає `user` і пару токенів (201) |
| POST | `/auth/login` | public | Вхід за `username` і `password`, повертає `user` і нову пару токенів |
| POST | `/auth/refresh` | public | Нова пара токенів за refresh token (rotation) |
| POST | `/auth/logout` | 🔒 | Інвалідує refresh token (204) |
| GET | `/auth/me` | 🔒 | Профіль поточного користувача |

#### Announcements

| Метод | Шлях | Доступ | Опис |
|---|---|---|---|
| GET | `/announcements` | public | Список з пагінацією, пошуком і сортуванням |
| GET | `/announcements/:id` | public | Одне оголошення з даними автора |
| POST | `/announcements` | 🔒 | Створення (201) |
| PATCH | `/announcements/:id` | 🔒 власник | Часткове оновлення |
| DELETE | `/announcements/:id` | 🔒 власник | Видалення (204) |

🔒 означає заголовок `Authorization: Bearer <accessToken>`.

**Query-параметри `GET /announcements`:**

| Параметр | Тип | За замовчуванням | Опис |
|---|---|---|---|
| `page` | ціле ≥ 1 | `1` | Номер сторінки |
| `search` | рядок | — | Підрядок у `title`, без урахування регістру |
| `sort` | `newest` \| `oldest` | `newest` | Сортування за `createdAt` |

### Валідація оголошень

| Поле | Правило |
|---|---|
| `title` | рядок, 5–50 символів |
| `description` | рядок, мінімум 10 символів |
| `price` | число, більше нуля |
| `category` | `sale` \| `service` \| `job` \| `other` |

Для `PATCH` усі поля необов'язкові, але тіло не може бути порожнім `{}`. Поле `userId` у тілі ігнорується: автор завжди визначається з токена.

### Формат помилок

Усі помилки повертаються в однаковому форматі:

```json
{
  "message": "Validation failed",
  "details": {
    "title": ["Too small: expected string to have >=5 characters"]
  }
}
```

| Код | Коли |
|---|---|
| 400 | Невалідне тіло, параметри або query; некоректний JSON |
| 401 | Немає токена, токен невалідний або прострочений, невірні облікові дані |
| 403 | Спроба змінити чи видалити чуже оголошення |
| 404 | Ресурс або маршрут не знайдено |
| 409 | Username або email уже зайняті |
| 500 | Внутрішня помилка сервера |

### Як працює автентифікація

```
register / login ──► { accessToken (15m), refreshToken (7d) }
                              │                    │
             Authorization: Bearer ...        зберігається в БД
                              │               (1 на користувача)
                     захищені маршрути                │
                                          access прострочився?
                                                      ▼
                                    POST /auth/refresh { refreshToken }
                                    старий токен видаляється з БД,
                                    видається й записується нова пара
```

### Тестування

У папці `requests/` лежать готові сценарії для розширення VS Code **[REST Client](https://marketplace.visualstudio.com/items?itemName=humao.rest-client)**:

| Файл | Що перевіряє |
|---|---|
| `auth.http` | реєстрація, вхід, refresh з rotation, logout, профіль |
| `announcements.http` | список (пагінація, пошук, сортування), CRUD, валідація, ownership |

Запускайте запити по черзі згори вниз: токени з відповідей підставляються в наступні запити автоматично.

### Структура

```
├── prisma/
│   ├── migrations/            # SQL-міграції
│   ├── schema.prisma          # моделі User, RefreshToken, Announcement + enum Category
│   └── client.ts              # Prisma Client
├── src/
│   ├── controllers/           # бізнес-логіка маршрутів
│   ├── middleware/            # authenticate, validate, errorHandler, notFoundHandler
│   ├── routes/                # Express Router + опис OpenAPI-шляхів
│   ├── utils/jwt.ts           # створення та перевірка токенів
│   ├── validators/            # Zod-схеми запитів і відповідей
│   └── openapi.ts             # registry, bearerAuth, генерація документа
├── requests/                  # .http-сценарії для REST Client
├── app.ts
├── docker-compose.yml
├── .env.example
└── tsconfig.json / tsconfig.build.json
```

### Скрипти

| Команда | Що робить |
|---|---|
| `npm run dev` | Запуск у режимі розробки з автоперезапуском |
| `npm run build` | Генерація Prisma Client і збірка в `dist` |
| `npm start` | Запуск зібраної версії |
| `npx tsc --noEmit` | Перевірка типів без збірки |
| `npx prisma migrate dev` | Застосувати міграції |
| `npx prisma studio` | Переглянути дані в БД через GUI |
| `docker compose up -d` | Запустити PostgreSQL |
| `docker compose down -v` | Зупинити й видалити БД разом з даними |

---

## 🇬🇧 English

A REST API for a classifieds board: user registration, JWT authentication with refresh tokens, and announcement CRUD with ownership checks. It's a pure JSON API with no HTML rendering, so any HTTP client can use it, whether that's a React app, a mobile app or something else.

### Features

- Sign up and log in, with passwords stored as **bcrypt** hashes and never returned in responses
- **JWT**: access tokens last 15 min and refresh tokens last 7 days
- **Token rotation**: every `/auth/refresh` deletes the old refresh token from the DB and stores a new one
- One active session per user: a new login replaces the previous refresh token
- Public announcement listing with **pagination** (10 per page), case-insensitive **search** by `title`, and `newest` / `oldest` **sorting**
- Only authenticated users can create announcements, and they can edit or delete only **their own**
- Body, params and query validation with **Zod**, with detailed errors
- **OpenAPI / Swagger UI** documentation at `/api-docs`

### Tech stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 22+, TypeScript (ESM) |
| HTTP | Express 5 |
| ORM / DB | Prisma 7, PostgreSQL 16 (Docker) |
| Auth | jsonwebtoken, bcrypt |
| Validation | Zod 4 |
| Docs | @asteasolutions/zod-to-openapi, swagger-ui-express |

### Getting started

You'll need **Node.js 22+** and **Docker** installed.

```bash
git clone https://github.com/Gilona-itsme/noticeboard-api.git
cd noticeboard-api
npm install
cp .env.example .env              # set JWT_SECRET
docker compose up -d              # PostgreSQL on port 5432
npx prisma migrate dev            # creates the tables
npx prisma generate               # generates Prisma Client
npm run dev
```

API: `http://localhost:3000`, docs: `http://localhost:3000/api-docs`

### Environment variables

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/noticeboard"
JWT_SECRET=your_secret_key_here
PORT=3000
> If port 5432 is already taken by another PostgreSQL, add `DB_PORT=5433` to `.env` and change the port in `DATABASE_URL` to 5433.
```

Generate a `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### Endpoints

#### Auth

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/auth/register` | public | Sign up and get `user` plus a token pair (201) |
| POST | `/auth/login` | public | Log in with `username` and `password` and get `user` plus a new token pair |
| POST | `/auth/refresh` | public | Swap a refresh token for a new pair (rotation) |
| POST | `/auth/logout` | 🔒 | Invalidate the refresh token (204) |
| GET | `/auth/me` | 🔒 | Get the current user's profile |

#### Announcements

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/announcements` | public | Paginated, searchable, sortable list |
| GET | `/announcements/:id` | public | A single announcement with author data |
| POST | `/announcements` | 🔒 | Create an announcement (201) |
| PATCH | `/announcements/:id` | 🔒 owner | Update some fields |
| DELETE | `/announcements/:id` | 🔒 owner | Delete an announcement (204) |

🔒 means the request needs the `Authorization: Bearer <accessToken>` header.

**`GET /announcements` query parameters:**

| Parameter | Type | Default | Description |
|---|---|---|---|
| `page` | integer ≥ 1 | `1` | Page number |
| `search` | string | — | Case-insensitive substring of `title` |
| `sort` | `newest` \| `oldest` | `newest` | Sort by `createdAt` |

### Announcement validation

| Field | Rule |
|---|---|
| `title` | string, 5–50 characters |
| `description` | string, at least 10 characters |
| `price` | number greater than zero |
| `category` | `sale` \| `service` \| `job` \| `other` |

For `PATCH` every field is optional, but the body can't be an empty `{}`. Any `userId` in the body is ignored, because the author always comes from the token.

### Error format

All errors share the same shape:

```json
{
  "message": "Validation failed",
  "details": {
    "title": ["Too small: expected string to have >=5 characters"]
  }
}
```

| Code | When |
|---|---|
| 400 | Invalid body, route params or query, or malformed JSON |
| 401 | Token missing, invalid or expired, or wrong credentials |
| 403 | Editing or deleting someone else's announcement |
| 404 | Resource or route not found |
| 409 | Username or email already taken |
| 500 | Internal server error |

### Authentication flow

```
register / login ──► { accessToken (15m), refreshToken (7d) }
                              │                    │
             Authorization: Bearer ...        stored in the DB
                              │                (1 per user)
                      protected routes                 │
                                            access token expired?
                                                       ▼
                                    POST /auth/refresh { refreshToken }
                                    the old token is deleted from the DB
                                    and a new pair is issued and stored
```

### Testing

The `requests/` folder holds ready-made scenarios for the VS Code **[REST Client](https://marketplace.visualstudio.com/items?itemName=humao.rest-client)** extension:

| File | What it covers |
|---|---|
| `auth.http` | sign up, log in, refresh with rotation, logout, profile |
| `announcements.http` | listing (pagination, search, sorting), CRUD, validation, ownership |

Run the requests in order from top to bottom: tokens from earlier responses are filled into later requests automatically.

### Project structure

```
├── prisma/
│   ├── migrations/            # SQL migrations
│   ├── schema.prisma          # User, RefreshToken, Announcement models + Category enum
│   └── client.ts              # Prisma Client
├── src/
│   ├── controllers/           # route business logic
│   ├── middleware/            # authenticate, validate, errorHandler, notFoundHandler
│   ├── routes/                # Express routers + OpenAPI path registration
│   ├── utils/jwt.ts           # token creation and verification
│   ├── validators/            # request and response Zod schemas
│   └── openapi.ts             # registry, bearerAuth, document generation
├── requests/                  # .http scenarios for REST Client
├── app.ts
├── docker-compose.yml
├── .env.example
└── tsconfig.json / tsconfig.build.json
```

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server with auto-restart |
| `npm run build` | Generate Prisma Client and build to `dist` |
| `npm start` | Run the built version |
| `npx tsc --noEmit` | Type-check without building |
| `npx prisma migrate dev` | Apply migrations |
| `npx prisma studio` | Browse the database in a GUI |
| `docker compose up -d` | Start PostgreSQL |
| `docker compose down -v` | Stop and remove the DB along with its data |
