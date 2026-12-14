# VTP: Vehicle Transport Platform (POC walkthrough)

A working full-stack proof of concept for a Canadian vehicle-logistics operator. It covers terminal intake and inspections, dispatch and billing, with role-based access, background jobs and a fully containerized deployment.

**Stack:** Next.js 16 · React 19 · TypeScript (strict) · Tailwind CSS · NestJS 11 · Node 22 · Prisma 6 · PostgreSQL 17 · Redis 7 · BullMQ · Docker Compose · pnpm monorepo

| Run with | Roles | Lifecycle | Services |
|---|---|---|---|
| **1 command:** `docker compose up --build -d` | **4:** Admin · Warehouse · Dispatch · Finance | **9 stages**, validated, with an audit trail | **6:** web · api · worker · postgres · redis · db-init |

![Warehouse Manager dashboard](screenshots/02-warehouse-dashboard.jpg)

*A PDF version of this walkthrough is in [VTP-POC-Walkthrough.pdf](VTP-POC-Walkthrough.pdf).*

---

## What the platform does

Vehicles arrive at a terminal, get registered, assigned a yard slot and inspected, and are released for dispatch. A dispatcher builds a load and assigns it to a driver; the system tracks the trip and bills the customer automatically.

### Role-based modules

- **Warehouse Manager:** terminal dashboard, vehicle intake (VIN validation and decoding), inventory with search and filters, inspections with damage and photo capture, live yard map.
- **Dispatcher:** dispatch board, assign-load wizard with capacity checks, simulated truck tracking, trip timeline.
- **Finance Manager:** receivables, aging, invoices with provincial tax (HST, GST, QST), payment recording, order billing with customer details and invoice generation preview.
- **Administrator:** platform-wide control centre, job queue health, audit trail.

### Engineering highlights

- A single **status-transition service** enforces the lifecycle, uses optimistic concurrency, and writes an audit log entry for every change.
- A **BullMQ worker** sends notifications, generates invoices and sweeps for overdue invoices. Jobs retry with exponential backoff; a final failure alerts the admin.
- **JWT and role-based access** are enforced on every API route. Inputs are validated against whitelisted DTOs, and passwords are bcrypt-hashed.
- Money is stored as **integer cents (CAD)**; tax is computed per province in basis points.
- Migrations and seed are **idempotent**, so rerunning them is safe.

### Architecture (Docker Compose)

```
 Public network                                   Internal network (not exposed in production config)
 ┌──────────────┐   ┌──────────────┐   ┌────────┐   ┌─────────────┐  ┌─────────┐  ┌───────────────────────┐
 │ web  :3000   │──▶│ api  :3001   │──▶│ worker │   │ postgres 17 │  │ redis 7 │  │ db-init               │
 │ Next.js UI   │   │ NestJS REST  │   │ BullMQ │   │ named volume│  │ AOF     │  │ prisma migrate + seed │
 └──────────────┘   └──────────────┘   └────────┘   └─────────────┘  └─────────┘  └───────────────────────┘
```

Startup order: postgres and redis healthy → migrations → seed → api healthy → worker and web. The setup uses multi-stage Dockerfiles, non-root containers, graceful shutdown, restart policies, and separate dev (hot-reload) and production configs.

---

## End-to-end walkthrough: from arrival to invoice

Every step below runs against the live containers and persists in PostgreSQL. The status lifecycle is enforced on the server:

`Expected → Arrived → Awaiting inspection → Inspection in progress → Inspection completed → Ready for dispatch → Assigned to driver → Dispatched → Delivered`

### 1. Vehicle arrives and is registered (Warehouse Manager)

The intake form validates the VIN check digit and decodes the manufacturer, model year and country. It captures the customer and transport order, pickup and destination, arrival time, condition and notes, and assigns a free yard slot. Arrival photos are uploaded to the vehicle's arrival inspection.

![Vehicle intake](screenshots/03-intake.jpg)

### 2. Vehicle is placed in the yard (Warehouse Manager)

Slot assignment is unique per slot and enforced in the database. The yard map shows occupancy by zone, coloured by status; selecting a vehicle opens its record.

![Yard map](screenshots/05-yard.jpg)

### 3. Inspection is performed and recorded (Warehouse Manager)

The inspector records exterior and interior condition, odometer, fuel and keys. They log each damage by area, type and severity, tick any missing accessories, attach photos and add notes. Drafts can be saved and resumed.

![Inspection form](screenshots/07-inspection-form.jpg)

### 4. Vehicle becomes Ready for dispatch (Warehouse Manager)

Completing the inspection with *Release to dispatch* moves the vehicle to **Ready for dispatch**. The server rejects this unless a full inspection has been completed. The vehicle record shows the lifecycle stepper, inspections and the complete audit trail.

![Vehicle record](screenshots/08-vehicle-detail.jpg)

### 5. Dispatcher assigns the load to a driver (Dispatcher)

Ready vehicles are grouped into loads by order and pickup terminal. The dispatcher selects vehicles, picks an available driver (trailer capacity is enforced), sets the pickup time and can override the destination. Distance, transit time and ETA are estimated.

![Assign load](screenshots/10-assign-load.jpg)

### 6. Dispatch status is updated and tracked (Dispatcher)

**Mark departed** moves the vehicles to Dispatched and frees their yard slots. **Mark delivered** completes them and makes the driver available again. Each action has a confirmation dialog. The truck position is *simulated*, interpolated from departure time and ETA, as the brief allows.

![Dispatch detail](screenshots/11-dispatch-detail.jpg)

### 7. Finance reviews the order's invoice (Finance Manager)

When a load is dispatched, a background job generates the order's invoice: per-vehicle transport lines, a fuel surcharge and the correct provincial tax. Finance previews it and records payments, and the status moves from Issued to Partially paid to Paid automatically.

![Invoice](screenshots/13-invoice.jpg)

**Order billing** shows billing status per transport order, the customer's billing details, and an invoice generation preview. Generating queues a background job.

![Order billing](screenshots/13b-order-billing.jpg)

---

## Role dashboards

Navigation, dashboards and API permissions are scoped to the signed-in role.

**Dispatcher:** ready loads, driver availability, active trips (simulated positions) and dispatch activity.

![Dispatch board](screenshots/09-dispatch-board.jpg)

**Finance:** outstanding and overdue receivables, invoiced vs. collected by month, aging, and a filterable invoice list.

![Finance overview](screenshots/12-finance.jpg)

**Administrator:** platform totals, vehicles by lifecycle status, background-job queue health and the audit trail.

![Admin control centre](screenshots/14-admin.jpg)

### More screens

| | |
|---|---|
| ![Inventory](screenshots/04-inventory.jpg) **Inventory:** search, status and inspection filters, sorting, pagination | ![Inspection queue](screenshots/06-inspection-queue.jpg) **Inspection queue**, ordered by time waiting |
| ![Access denied](screenshots/15-access-denied.jpg) **Access control:** a Finance user opening a Warehouse page (the API also returns 403) | ![Swagger](screenshots/16-swagger.jpg) **REST API** documented with OpenAPI / Swagger |
| ![Login](screenshots/01-login.jpg) **Sign-in**, with one-click demo accounts for each role | |

---

## Run it locally

Requires only Docker Desktop. Nothing else is installed on the host.

```bash
cp .env.example .env            # optional: local defaults are built in
docker compose up --build -d    # builds, migrates, seeds and starts everything

# Web app      http://localhost:3000
# API / docs   http://localhost:3001/api/docs
# Stop         docker compose down        (data is kept)
# Reset        docker compose down -v
```

### Demo accounts

Password for every account: **`VtpDemo2026!`**

| Role | Email |
|---|---|
| Administrator | `admin@vtp.demo` |
| Warehouse Manager | `warehouse@vtp.demo` |
| Dispatcher | `dispatch@vtp.demo` |
| Finance Manager | `finance@vtp.demo` |

Additional terminal managers: `warehouse.mtl@vtp.demo`, `warehouse.yyc@vtp.demo`

### Verified in the containers

- ✅ All six services start healthy in the required order
- ✅ Migrations and seed run automatically and are safe to rerun
- ✅ Full workflow: intake → inspection → ready → dispatch → delivered → invoice → paid
- ✅ Worker jobs complete: notifications and invoice generation
- ✅ Role checks: 401 without a token, 403 across roles
- ✅ Data persists across `docker compose down` / `up`, and the stack rebuilds from an empty database
- ✅ App containers run as a non-root user

### Sample data

Seeded with realistic Canadian data: 3 terminals (Brampton ON, Laval QC, Calgary AB), 37 vehicles across every lifecycle stage, 13 transport orders, 10 customers (dealerships, auctions, rental fleets), 7 drivers, and sample inspections, dispatches, invoices and payments, on routes between Toronto, Montréal, Ottawa, Calgary, Vancouver and more.

> **Scope:** this is a proof of concept. GPS tracking, email and SMS notifications and payments are simulated, as the brief allows. The REST API also covers users, customers, orders and drivers beyond the screens shown here.
