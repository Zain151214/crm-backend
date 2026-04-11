# CRM Backend


## Stack

- **Runtime:** Node.js (TypeScript)
- **Framework:** NestJS
- **Database:** PostgreSQL
- **ORM:** Prisma

## Run locally

1. **Node:** v24.x (project targets current LTS-style versions).
2. **PostgreSQL:** create a database (e.g. `crm_db`).
3. **Environment:** `.env` with at least:
   - `DATABASE_URL` — PostgreSQL connection string
   - `JWT_SECRET` — secret for signing access tokens
   - `PORT` — optional; default **3002**
4. **Install & migrate**

   ```bash
   npm install
   npx prisma migrate deploy
   ```

5. **Seed (optional):** `npx prisma db seed`
6. **Dev server:** `npm run start:dev`


## Data model

- **Organization** has many **Users** and **Customers**.
- **User** belongs to one organization; **Customer** can be assigned to a user and linked to that user’s organization.
- **Note** belongs to a customer and organization; **ActivityLog** records actions (e.g. create / assign / delete).

Prisma schema: [`prisma/schema.prisma`](prisma/schema.prisma).

## Architecture

- **Modular NestJS:** feature modules (`auth`, `users`, `organizations`, `customers`, `notes`, `activity-log`) with controllers and injectable services.
- **PrismaService** as the single database client; business rules live in services, not controllers.
- **DTOs + `ValidationPipe`:** `whitelist`, `forbidNonWhitelisted`, `transform` so only validated input reaches handlers and types stay consistent.


### Safe customer assignment under concurrency

Assignment and org move run inside a **Prisma transaction**. Before counting active customers and updating the row, the code runs **`SELECT … FOR UPDATE`** on the target **organization** and **assignee user**. That is **pessimistic row locking**: two concurrent assign operations serialize on the same org/user, so limits stay correct (max active customers per organization; max **5** active assignments per user) without lost updates.

### Customer soft delete

Customers use **`deletedAt`** instead of hard deletes. Lists and fetches for “active” data filter `deletedAt: null`, so history stays in the database while the API surface stays simple. Restore paths re-check assignment limits (again using a transaction and `FOR UPDATE` where needed) so bringing a customer back does not violate caps.

### Security and abuse resistance

- Passwords hashed with **bcrypt**; JWTs for API auth.
- **Global rate limiting** (`@nestjs/throttler`) to reduce brute-force and noisy clients.
- **CORS** enabled with credentials support for browser clients.


---

Recommended Node version for this repo: **v24.14.1**.
