# BillFlow — B2B SaaS Billing System

A scalable B2B SaaS Billing System built with **Node.js, Express.js, MySQL, Redis, and NGINX**, designed to demonstrate real-world backend engineering and System Design concepts.

BillFlow provides an organized platform for managing organizations, subscription plans, subscriptions, and payments while implementing performance and scalability techniques such as caching, database replication, and load balancing.

---

## Table of Contents

- [Project Overview](#-project-overview)
- [Key Features](#-key-features)
- [Technology Stack](#-technology-stack)
- [System Architecture](#-system-architecture)
- [Request Flow](#-request-flow)
- [Database Architecture](#-database-architecture)
- [Redis Caching](#-redis-caching)
- [Load Balancing with NGINX](#-load-balancing-with-nginx)
- [Database Schema](#-database-schema)
- [Project Structure](#-project-structure)
- [API Overview](#-api-overview)
- [Environment Configuration](#-environment-configuration)
- [Installation and Setup](#-installation-and-setup)
- [Running the Project](#-running-the-project)
- [Testing and Verification](#-testing-and-verification)
- [Future Enhancements](#-future-enhancements)

---

## 📌 Project Overview

BillFlow is a B2B SaaS Billing Management System developed to understand how scalable backend applications are designed and implemented.

The project focuses on more than basic CRUD operations. It demonstrates practical implementation of important System Design concepts:

- Client-Server Architecture
- RESTful API Design
- Reverse Proxy
- Load Balancing
- Redis Caching
- Cache Invalidation
- MySQL Primary-Replica Replication
- Read/Write Separation
- Database Connection Pooling

The goal is to build a backend architecture that can handle increasing traffic efficiently while maintaining data consistency and application reliability.

---

## 🚀 Key Features

### 1. Organization Management
- Manage organizations.
- Store organization-related information.
- Support organization-based subscription management.

### 2. Subscription Plan Management
- Create and manage subscription plans.
- Maintain plan pricing and billing cycles.
- Retrieve plans through REST APIs.

### 3. Subscription Management
- Manage organization subscriptions.
- Support subscription cancellation.
- Maintain subscription status.
- Enforce the rule of one active subscription per organization.

### 4. Redis Caching
- Implemented Cache-Aside caching strategy.
- Store frequently requested plan data in Redis.
- Configured a 60-second cache expiration time.
- Implemented cache invalidation after plan updates.
- Added cache bypass functionality using `?cache=false`.

### 5. MySQL Primary-Replica Replication
- Configured two separate MySQL instances.
- Primary database handles write operations.
- Replica database handles plan read operations.
- Configured MySQL binary logging and replication.
- Implemented fallback to Primary when Replica reads fail.

### 6. NGINX Load Balancing
- Configured NGINX as a reverse proxy.
- Distributed incoming requests across multiple Node.js backend instances.
- Implemented Round Robin load balancing.

### 7. Database Connection Pooling
- Used MySQL connection pools for efficient database connectivity.
- Maintained separate connections for Primary and Replica databases.

---

## 🛠 Technology Stack

| Technology | Purpose |
|---|---|
| Node.js | Backend runtime |
| Express.js | REST API development |
| MySQL 8.0 | Relational database |
| Redis | In-memory caching |
| NGINX | Reverse proxy and load balancer |
| React | Frontend development |
| JavaScript | Application development |
| mysql2 | MySQL connectivity |
| Nodemon | Development server |
| Autocannon | HTTP load testing |
| Git & GitHub | Version control |

---

## 🏗 System Architecture

The following architecture illustrates the major components and their interactions.

```mermaid
flowchart TD
    A["Client / React Frontend"] --> B["NGINX Reverse Proxy"]

    B --> C["Node.js Backend Instance 1"]
    B --> D["Node.js Backend Instance 2"]

    C --> E["Express API"]
    D --> E

    E --> F{"Redis Cache"}

    F -->|"Cache Hit"| G["Return Cached Data"]

    F -->|"Cache Miss"| H["MySQL Replica"]

    H -->|"Read Failure"| I["MySQL Primary"]

    I --> J["Return Database Data"]
    H --> J

    J --> K["Store in Redis Cache"]

    E -->|"Write Operations"| I

    I -->|"Replication"| H
```

### Architecture Explanation

1. Client sends an HTTP request.
2. NGINX receives the incoming request.
3. NGINX distributes traffic between backend instances.
4. Express.js processes the API request.
5. Redis is checked before accessing the database for cached plan data.
6. If data exists in Redis, it is returned immediately.
7. If Redis has a cache miss, the application fetches plan data from the MySQL Replica.
8. If Replica reading fails, the application falls back to Primary.
9. Retrieved data is stored in Redis for subsequent requests.

**Important:** The current Redis and Replica read-routing implementation is integrated with the Plans API. Other application operations may still use the Primary database directly.

---

## 🔄 Request Flow

### Cache Hit Flow

```mermaid
sequenceDiagram
    participant Client
    participant API as Express API
    participant Redis
    participant DB as MySQL Replica

    Client->>API: GET /plans
    API->>Redis: Check billflow:plans
    Redis-->>API: Cached Data
    API-->>Client: Return Plans
    Note over API,DB: Database query is skipped
```

### Cache Miss Flow

```mermaid
sequenceDiagram
    participant Client
    participant API as Express API
    participant Redis
    participant DB as MySQL Replica

    Client->>API: GET /plans
    API->>Redis: Check Cache
    Redis-->>API: Cache Miss
    API->>DB: SELECT Plans
    DB-->>API: Plan Records
    API->>Redis: Store Data (TTL: 60s)
    API-->>Client: Return Plans
```

---

## 🗄 Database Architecture

BillFlow uses MySQL Primary-Replica Replication to separate write operations from selected read operations.

### Primary Database

The Primary database is responsible for:

- INSERT operations
- UPDATE operations
- DELETE operations
- Maintaining the main application data

**Configuration:**

| Property | Value |
|---|---|
| Database | MySQL 8.0 |
| Server ID | 1 |
| Port | 3306 |
| Role | Primary |
| Binary Logging | Enabled |

### Replica Database

The Replica database receives changes from the Primary through MySQL replication.

It is used for read operations such as retrieving subscription plans.

**Configuration:**

| Property | Value |
|---|---|
| Database | MySQL 8.0 |
| Server ID | 2 |
| Port | 3307 |
| Role | Replica |
| Read Only | Enabled |

### Replication Architecture

```mermaid
flowchart TD
    A["Application"] --> B["MySQL Primary"]

    B -->|"Binary Log Events"| C["MySQL Replica"]

    B -->|"Write Operations"| D["INSERT / UPDATE / DELETE"]

    C -->|"Read Operations"| E["SELECT Queries"]
```

### Read/Write Separation

| Operation | Database |
|---|---|
| Create Plan | Primary |
| Update Plan | Primary |
| Delete Plan | Primary |
| Retrieve Plans | Replica |
| Replica Read Failure | Primary Fallback |

**Note:** MySQL replication is asynchronous in this setup. Therefore, a small replication delay may occur between Primary and Replica.

---

## ⚡ Redis Caching

Redis is implemented to reduce repeated database queries and improve API response performance.

### Caching Strategy

BillFlow uses the **Cache-Aside Pattern**.

**Cache Key:**

```text
billflow:plans
```

**Cache Expiration:**

```text
60 seconds
```

### Cache Working

1. Client requests plan data.
2. Application checks Redis.
3. If cache exists, return cached data.
4. If cache does not exist, fetch data from MySQL Replica.
5. Store retrieved data in Redis.
6. Return the response.

### Cache Invalidation

When a plan is created or updated:

- The operation is performed on the Primary database.
- The existing Redis cache is invalidated.
- The next request fetches fresh data from the Replica.

### Cache Bypass

To bypass Redis during testing:

```http
GET /plans?cache=false
```

This forces the application to fetch data from the database instead of using cached plan data.

---

## ⚖️ Load Balancing with NGINX

NGINX is configured as a Reverse Proxy and Load Balancer.

It distributes incoming traffic across multiple Node.js backend instances.

### Load Balancing Architecture

```mermaid
flowchart TD
    A["Client Request"] --> B["NGINX :8080"]

    B -->|"Round Robin"| C["Node.js Server 1 :3001"]
    B -->|"Round Robin"| D["Node.js Server 2 :3002"]

    C --> E["Express Application"]
    D --> E
```

### Configuration Overview

- NGINX listens on port `8080`.
- Backend Instance 1 runs on port `3001`.
- Backend Instance 2 runs on port `3002`.
- Round Robin distributes requests between backend instances.

### Example NGINX Configuration

```nginx
upstream billflow_backend {
    server 127.0.0.1:3001;
    server 127.0.0.1:3002;
}

server {
    listen 8080;

    location / {
        proxy_pass http://billflow_backend;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

*The configuration above is an illustrative example. The actual local NGINX setup may use a different backend address depending on the Windows/WSL environment.*

---

## 🧱 Database Schema

BillFlow currently uses the following main database tables:

### 1. Organizations

Stores organization information.

### 2. Plans

Stores available subscription plans.

| Column | Description |
|---|---|
| id | Unique plan ID |
| name | Plan name |
| price | Subscription price |
| billing_cycle | Monthly or yearly |
| created_at | Creation timestamp |

### 3. Subscriptions

Stores subscription details associated with organizations and plans.

### Entity Relationship Diagram

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ SUBSCRIPTIONS : has
    PLANS ||--o{ SUBSCRIPTIONS : assigned_to

    ORGANIZATIONS {
        int id PK
    }

    PLANS {
        int id PK
        varchar name
        decimal price
        varchar billing_cycle
        timestamp created_at
    }

    SUBSCRIPTIONS {
        int id PK
        int organization_id FK
        int plan_id FK
    }
```

---

## 📂 Project Structure

```text
b2b-saas-billing/
│
├── frontend/
│   ├── public/
│   └── src/
│       ├── App.css
│       └── ...
│
├── src/
│   ├── config/
│   │   ├── db.js
│   │   ├── primaryDB.js
│   │   ├── secondayDB.js
│   │   └── redis.js
│   │
│   ├── controllers/
│   │   ├── organizationController.js
│   │   ├── planController.js
│   │   └── subscriptionController.js
│   │
│   ├── routes/
│   │   ├── organizationRoutes.js
│   │   ├── planRoutes.js
│   │   └── subscriptionRoutes.js
│   │
│   └── server.js
│
├── .env
├── .gitignore
├── package.json
└── README.md
```

*The tree represents the main known project components. Update it if additional files or folders are added.*

---

## 🔌 API Overview

The backend exposes REST APIs for managing organizations, plans, and subscriptions.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health/db` | Check database connectivity |
| GET | `/plans` | Retrieve subscription plans |
| GET | `/plans?cache=false` | Retrieve plans without Redis cache |
| POST | Plan creation route | Create a subscription plan |
| PUT | Plan update route | Update a subscription plan |
| PATCH | `/subscriptions/:id/cancel` | Cancel a subscription |

Organization and subscription operations are also handled through their respective route modules.

*For exact request bodies and additional endpoints, refer to the corresponding route and controller files.*

---

## ⚙ Environment Configuration

Create a `.env` file in the project root.

Example:

```env
PORT=3000

# Primary MySQL Database
DB_HOST=127.0.0.1
DB_USER=your_primary_user
DB_PASSWORD=your_primary_password
DB_NAME=b2b_saas_billing
DB_PORT=3306

# Replica MySQL Database
REPLICA_DB_HOST=127.0.0.1
REPLICA_DB_USER=your_replica_user
REPLICA_DB_PASSWORD=your_replica_password
REPLICA_DB_NAME=b2b_saas_billing
REPLICA_DB_PORT=3307

# Redis Configuration
REDIS_HOST=your_redis_host
REDIS_PORT=6379
```

**Security:** Never commit your actual `.env` file, database passwords, or private credentials to GitHub.

---

## 💻 Installation and Setup

### Prerequisites

Install the following:

- Node.js
- npm
- MySQL 8.0
- Redis
- NGINX
- Git

### Step 1: Clone Repository

```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
```

### Step 2: Navigate to Project

```bash
cd b2b-saas-billing
```

### Step 3: Install Dependencies

```bash
npm install
```

### Step 4: Configure Environment Variables

Create the `.env` file and configure Primary MySQL, Replica MySQL, and Redis credentials.

### Step 5: Start MySQL

Ensure that both Primary and Replica MySQL services are configured and running.

### Step 6: Start Redis

Start your Redis server and verify the connection:

```bash
redis-cli ping
```

Expected output:

```text
PONG
```

If Redis is running inside WSL on a separate address, use the appropriate host and port.

### Step 7: Start Backend

```bash
npm run dev
```

Backend server:

```text
http://localhost:3000
```

---

## ▶ Running the Project

### Start Backend Instance 1

In PowerShell:

```powershell
$env:PORT=3001; npm run dev
```

### Start Backend Instance 2

Open another PowerShell terminal:

```powershell
$env:PORT=3002; npm run dev
```

### Start NGINX

Ensure the NGINX service is running with the BillFlow configuration.

### Access Application

Direct backend:

```text
http://localhost:3000
```

NGINX reverse proxy:

```text
http://localhost:8080
```

*These are local development addresses. The frontend may use a separate development server depending on its configuration.*

---

## 🧪 Testing and Verification

The following practical checks have been performed during development.

### 1. Redis Cache Verification

First request:

```text
GET /plans
```

Expected application logs:

```text
Plans Cache MISS
Plans fetched from Replica DB
Plans stored in Redis Cache
```

Second request:

```text
GET /plans
```

Expected logs:

```text
Plans Cache HIT
```

### 2. MySQL Replication Verification

A test record was inserted into the Primary database and verified on the Replica.

The record was subsequently deleted from the Primary and its deletion was also reflected on the Replica.

Replication status was checked using:

```sql
SHOW REPLICA STATUS\G
```

Important status values:

```text
Replica_IO_Running: Yes
Replica_SQL_Running: Yes
Seconds_Behind_Source: 0
Last_IO_Errno: 0
Last_SQL_Errno: 0
```

### 3. API Verification

Plans API:

```http
GET http://localhost:3000/plans
```

Cache bypass:

```http
GET http://localhost:3000/plans?cache=false
```

### 4. Load Balancer Verification

Multiple backend instances were started on separate ports and requests were sent through NGINX.

The requests were distributed between the backend instances using Round Robin.

---

## 🔮 Future Enhancements

The following improvements are planned for future development:

- Cloud deployment using AWS or another cloud provider.
- CDN integration using Cloudflare.
- Authentication and Role-Based Access Control (RBAC).
- Payment gateway integration.
- Automated subscription renewal.
- Subscription invoices and billing history.
- Monitoring and centralized logging.
- Docker containerization.
- CI/CD pipeline.
- Automated unit and integration testing.
- Improved production-grade security and fault tolerance.

---

## 🎯 Learning Outcomes

Through BillFlow, the following backend engineering and System Design concepts have been explored practically:

- Designing RESTful backend services.
- Implementing Reverse Proxy and Load Balancing.
- Understanding and implementing Redis Cache-Aside.
- Implementing cache expiration and invalidation.
- Configuring MySQL Primary-Replica Replication.
- Separating selected read and write operations.
- Working with multiple database instances.
- Understanding application scalability and performance.

---

## 👨‍💻 Author

**YOUR NAME**

B.Tech Computer Science & Engineering

GitHub: [MY_GITHUB_PROFILE](https://github.com/Shivyadav7464)

---

⭐ If you find this project useful, consider giving it a star!
