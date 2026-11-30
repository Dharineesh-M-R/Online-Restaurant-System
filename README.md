# 🍽️ Foodie Delight – All-in-One Restaurant Operating System

[![Live Application](https://img.shields.io/badge/Live%20Platform-allinonerestsys.vercel.app-orange?style=for-the-badge&logo=vercel)](https://allinonerestsys.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-16.1.6-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.0-blue?style=for-the-badge&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.0-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-Express-green?style=for-the-badge&logo=node.js)](https://nodejs.org/)
[![Supabase](https://img.shields.io/badge/Database-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase)](https://supabase.com/)
[![License](https://img.shields.io/badge/License-Proprietary-red?style=for-the-badge)](LICENSE)

> **Enterprise-grade restaurant management and point-of-sale platform** engineered to streamline front-of-house guest ordering, back-of-house kitchen prep pipelines, cashier settlement, and executive operational analytics. Built with an event-driven architecture to cut table turnaround times, eliminate order errors, and provide real-time sales visibility.

🌐 **Live Application:** [https://allinonerestsys.vercel.app/](https://allinonerestsys.vercel.app/)

---

## 📑 Table of Contents
- [Executive Overview & Business Value](#-executive-overview--business-value)
- [System Architecture & Lifecycle](#-system-architecture--lifecycle)
- [Core Module Breakdown](#-core-module-breakdown)
- [Data Architecture](#-data-architecture)
- [Technology Stack](#-technology-stack)
- [Key Engineering Highlights](#-key-engineering-highlights)
- [Local Development & Configuration](#-local-development--configuration)
- [Commercial Inquiries & Contact](#-commercial-inquiries--contact)
- [Intellectual Property & License](#-intellectual-property--license)

---

## 💼 Executive Overview & Business Value

Foodie Delight bridges the physical-to-digital gap in high-volume dining establishments by synchronizing five mission-critical workflows into one reactive system:

* **⚡ 15-Minute Faster Table Turnaround:** Contactless table ordering and instant UPI billing allow guests to order and settle at their own pace, freeing tables faster during peak lunch and dinner windows.
* **🎯 Zero Handwriting & Verbal Errors:** Customer orders and custom portion choices route directly to kitchen prep screens with explicit dietary tags (**Veg**, **Non-Veg**, **Egg**) and portion size badges.
* **📈 Higher Average Order Value (AOV):** Dynamic multi-portion variant upselling (*Half* vs. *Full*, *Single* vs. *Double*) gives diners portion flexibility while maximizing dish profitability.
* **📊 360° Operations Pulse:** Real-time visibility into active floor capacity, unbilled floating revenue, live kitchen load, and IST-aligned peak rush hours.

---

## 🔄 System Architecture & Lifecycle

```mermaid
flowchart TD
    subgraph GuestExperience ["📱 Guest Experience"]
        G1["Scan Table QR Standee"] --> G2["Explore Menu with Live Dietary\n& Multi-Portion Selectors"]
        G2 --> G3["Dispatch Round / Serve to Kitchen"]
        G3 --> G4["Track Course Progress\n& Request Waiter / Bill"]
    end

    subgraph CoreEngine ["⚡ Real-Time Cloud Engine"]
        DB[("ACID-Compliant PostgreSQL Engine\nRelational Schema • Foreign Keys • Audit Trails")]
    end

    subgraph Operations ["🧑‍🍳 Kitchen & Floor Operations"]
        G3 -.->|Sync Order Item| DB
        DB --> K1["Kitchen Display System (KDS)\nTicket Received (Pending)"]
        K1 --> K2["Chef Claims Ticket\n(Preparing)"]
        K2 --> K3["Plated & Audio-Visual Alert\n(Ready)"]
        K3 --> W1["Waiter Station Notified\n(Mark Served)"]
        W1 --> B1["Cashier POS Settlement\n(UPI • Cash • Card)"]
        B1 --> M1["Executive Analytics Updated\n(Turnaround • Revenue • Shift KPIs)"]
    end
```

---

## 🧩 Core Module Breakdown

### 1. 📱 Contactless Guest Experience
* **Dynamic Table & Takeaway Scanning:** Instant onboarding via table-specific QR codes or express parcel tokens.
* **Portion & Dietary Intelligence:** Instant dietary badges, spice indicators, and flexible portion selectors that accurately sync pricing through kitchen prep and invoice generation.
* **Multi-Round Serving:** Diners can add supplementary starters, breads, or gravies across multiple courses without interrupting their active session.
* **Service Desk Bells:** Interactive status dashboard with one-tap requests to summon waitstaff or ask for the final check.
* **Post-Dining Sentiment:** Built-in 5-star review modal capturing itemized ratings for Food, Service, and Ambience.

### 2. 🍳 Paperless Kitchen Display System (KDS)
* **Live Ticket Stream:** Incoming orders automatically prioritized by ticket timestamp, table number, or parcel token.
* **Visual Portion Safety:** Prominent, high-contrast badges (*"HALF"*, *"FULL"*, *"PARCEL"*) ensure exact portion plating.
* **Three-Stage Prep Workflow:** Items transition seamlessly through `Pending` $\rightarrow$ `Preparing` $\rightarrow$ `Ready`.
* **Chef Station Accountability:** Assigns prep tasks to specific kitchen staff to track station speed and station bottlenecks.

### 3. 🤵 Waiter Floor POS & Service Station
* **Zoned Floor Mapping:** Real-time occupancy grid organized by custom dining zones (e.g., *Main Hall*, *AC Dining*, *Rooftop*).
* **Speed POS Puncher:** Waiters can rapidly enter verbal add-ons directly from a touch-first POS interface.
* **Plated-Ready Alerts:** Dedicated notification queue alerting waitstaff the moment a dish is plated, ensuring food is served hot.
* **Service Bell Monitor:** Instant visual indicators when a customer rings for service or requests checkout.

### 4. 🧾 Cashier Billing Desk & Settlement
* **Unified Unbilled Ledger:** Consolidated view of all active dine-in sessions and takeaway tokens with real-time totals.
* **Line-Item Transparency:** Itemized breakdown of dish variants, packaging charges, promotional discounts, and automated 5% GST calculation.
* **Omnichannel Settlement:** Seamless checkout supporting **UPI QR**, **Cash**, and **Card**. Table sessions automatically archive and free up table capacity upon settlement.

### 5. 📊 Executive Management & Business Intelligence
* **Live Operational Pulse:** Instant snapshot of table occupancy rate, unbilled floating revenue, and active kitchen load.
* **24-Hour Peak Rush Analysis (IST):** Hourly traffic and revenue volume bar chart configured to Asia/Kolkata (+05:30) service windows.
* **Efficiency & Turnaround Tracking:** Computes average table turnaround times and kitchen preparation speeds, dynamically zeroing out during idle shifts.
* **Menu & Stock Controls:** Real-time toggles for item availability, portion pricing, prep times, and dietary metadata.
* **Staff Roster & HR Attendance:** Role-based profiles (Manager, Cashier, Waiter, Chef), shift management, and instant access deactivation.

---

## 🗄️ Data Architecture

Built on **PostgreSQL (Supabase)** with a normalized, ACID-compliant relational schema engineered for high-concurrency restaurant throughput:

* **Floor & Zone Topology:** Hierarchical modeling of dining zones, individual table seating capacities, live occupancy states, and reusable takeaway parcel token pools.
* **Dynamic Menu Engine:** Categorized catalog supporting dietary classifications, spice levels, prep-time SLAs, and flexible JSONB portion variant pricing.
* **Session & Course Lifecycle:** Multi-round order tracking linking table sessions, itemized kitchen tickets, course serve numbers, and packaging charges.
* **Financial & Audit Ledgers:** Itemized payment records, automated tax and discount computations, and historical billing archives.
* **Staff & Sentiment Governance:** Role-based access control (RBAC), shift attendance logs, and guest sentiment feedback records.

---

## 🛠️ Technology Stack

| Layer | Technologies | Key Highlights |
| :--- | :--- | :--- |
| **Frontend Framework** | **Next.js 16.1** | App Router, Server Components, Turbopack Bundling |
| **UI Architecture** | **React 19**, **Tailwind CSS 4.0** | Responsive mobile-first design, micro-interactions, Lucide Icons |
| **Type Safety** | **TypeScript 5** | Strict type safety across orders, cart states, and API responses |
| **Backend API** | **Node.js**, **Express 4** | Modular RESTful architecture, ES Modules, async error handlers |
| **Database & Auth** | **Supabase (PostgreSQL)** | Relational integrity, foreign key cascading, JSONB indexing |
| **Deployment** | **Vercel** & Cloud Hosting | Edge caching, automated CI/CD pipeline, high-availability hosting |

---

## ⚡ Key Engineering Highlights

* **Production-Grade Resilience:** Intelligent API client dynamically adapts between production domain environments and local Wi-Fi / LAN IP addresses for mobile hardware testing.
* **Staff Route Security:** Client-side guards coupled with live backend authorization prevent unauthorized portal access and immediately revoke deactivated staff credentials.
* **Zero-Drift Operational Metrics:** Turnaround times and ticket speed calculations handle empty/idle shifts gracefully without displaying misleading hardcoded averages.
* **Optimized Bundle Size:** Clean tree-shaking and dynamic component loading ensure sub-second page loads even on cellular guest networks.

---

## 💻 Local Development & Configuration

### Prerequisites
* **Node.js** 18.x or higher
* **npm** or **yarn**
* A configured **Supabase** project (PostgreSQL)

### 1. Repository Setup
```bash
git clone https://github.com/your-username/Online-Restaurant-System.git
cd Online-Restaurant-System
```

### 2. Backend Service Setup
```bash
cd backend
npm install
```
Configure `backend/.env`:
```env
PORT=5000
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-supabase-service-key
CLIENT_URL=http://localhost:3000
```
Start the API service:
```bash
npm start
# Express API listening on http://localhost:5000
```

### 3. Frontend Application Setup
```bash
cd ../frontend
npm install
```
Configure `frontend/.env.local`:
```env
NEXT_PUBLIC_API_URL=http://localhost:5000
```
Start the development server:
```bash
npm run dev
# Next.js running on http://localhost:3000
```

---

## 📬 Commercial Inquiries & Contact

This project is actively maintained and available for commercial licensing, bespoke white-label deployments, or technical demonstration.

* **Live Demo:** [https://allinonerestsys.vercel.app/](https://allinonerestsys.vercel.app/)
* **Developer / Commercial Inquiries:** Please open an issue or connect via [LinkedIn](https://linkedin.com) / Email.

---

## 🔒 Intellectual Property & License

**Copyright © 2026. All Rights Reserved.**

This software, its design systems, database schemas, and source code are **proprietary and confidential**. 
* Unauthorized copying, reverse engineering, redistribution, publication, or commercial exploitation in whole or in part without prior written permission is strictly prohibited.
* For commercial licensing terms, custom deployments, or technical inquiries, contact the repository owner.
