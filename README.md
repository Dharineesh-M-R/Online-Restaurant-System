# 🍽️ Foodie Delight – All-in-One Restaurant Operating System

[![Live Demo](https://img.shields.io/badge/Live%20Demo-allinonerestsys.vercel.app-orange?style=for-the-badge&logo=vercel)](https://allinonerestsys.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-16.1.6-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.0-blue?style=for-the-badge&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.0-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-Express-green?style=for-the-badge&logo=node.js)](https://nodejs.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase)](https://supabase.com/)

> **A real-time, full-stack digital hospitality operating system** unifying Contactless QR Dine-in, Waiter Floor POS, Paperless Kitchen Display System (KDS), Cashier Billing Desk, and Enterprise Management Analytics into a high-performance web platform.

🌐 **Production Deployment:** [https://allinonerestsys.vercel.app/](https://allinonerestsys.vercel.app/)

---

## 📑 Table of Contents
- [Key Features & Portals](#-key-features--portals)
- [System Architecture & Lifecycle](#-system-architecture--lifecycle)
- [Route Directory](#-route-directory)
- [Database Schema & Architecture](#-database-schema--architecture)
- [Tech Stack](#-tech-stack)
- [Local Development Setup](#-local-development-setup)
- [Environment Variables](#-environment-variables)
- [Deployment Guide](#-deployment-guide)
- [Security & Access Control](#-security--access-control)

---

## 🌟 Key Features & Portals

### 1. 📱 Contactless Guest QR Experience
* **Scan & Dine:** Guests scan unique QR codes at dining tables (`/customer/menu?table=7`) or express takeaway tokens (`/customer/parcel`).
* **Smart Menu Filtering:** Instant category filter dropdown, instant search bar, and explicit dietary tag filters (**Veg**, **Non-Veg**, **Egg**).
* **Multi-Size Portions:** Seamless selection of dish variants (e.g. *Half (₹180)* vs. *Full (₹280)*, *Single* vs. *Double*) that persist into the kitchen and final invoice.
* **Course-by-Course Ordering:** Guests can submit multiple rounds/serves to the kitchen without closing their active table tab.
* **Live Running Tab & Service Bells:** Dedicated status page (`/customer/getbill?table=7`) showing real-time item status (`Preparing` / `Ready` / `Served`), with one-tap **"Call Waiter"** and **"Request Bill"** alerts.
* **Guest Review Engine:** Post-meal 5-star rating modal (`/feedback`) capturing itemized Food, Service, and Ambience ratings with tags and feedback.

### 2. 🧑‍🍳 Paperless Kitchen Display System (KDS)
* **Real-Time Ticket Queue:** Incoming order items grouped by Table Number or Takeaway Token with order time stamps and serve counts.
* **Clear Portion Badges:** Prominent high-contrast tags (*"HALF"*, *"FULL"*, *"PARCEL"*) to prevent chef plating mistakes.
* **Interactive Station Workflow:** Order items advance across lifecycle states:
  $$\text{Pending} \longrightarrow \text{Preparing (Chef Claimed)} \longrightarrow \text{Ready (Plated)}$$
* **Chef Assignment:** Tracks which chef claimed and prepared each ticket item for kitchen accountability.

### 3. 🤵 Waiter Floor POS & Service Station
* **Interactive Floor Grid:** Color-coded table occupancy map filtered by **Dining Zones** (e.g., *AC Dining*, *Main Hall*, *Rooftop Terrace*).
* **Direct POS Punch-in:** Waiters can add add-ons (extra rotis, gravies, beverages) directly from a fast touch-optimized POS catalog.
* **Ready-to-Serve Alerts:** Dedicated shelf alerting waitstaff the moment a dish is marked **"Ready"** by the kitchen.
* **Audio-Visual Notifications:** Real-time bells for guest water/waiter calls and bill checkout requests.

### 4. 🧾 Cashier Billing Desk & Settlement
* **Unified Unbilled Ledger:** Shows all active dine-in tables and parcel tokens with live running balances and itemized quantities.
* **Detailed Settlement Breakdown:** Shows portion sizes, packaging charges, subtotal, and automatic 5% GST tax computation.
* **Discounts & Promotions:** Dynamic percentage and fixed rupee discount application with live recalculation.
* **Omnichannel Payment:** Supports **UPI QR**, **Cash**, and **Card** settlements. Completing payment instantly prints/renders the invoice and resets the table to `Available`.

### 5. 📊 Executive Management & Operations Portal
* **Live Executive Pulse:** Real-time occupancy rate, floating unbilled revenue, and live kitchen workload.
* **24-Hour Peak Dining Hours (IST):** Hourly traffic and revenue volume bar chart configured to Asia/Kolkata (+05:30) service windows.
* **Operational Turnaround:** Live metrics for **Average Table Turnaround Duration** and **Average Kitchen Prep Speed** (dynamically zeroed out on idle shifts).
* **Table & Dining Zone Manager:** Create, update, or soft-disable dining zones, seating capacities, and parcel tokens, with one-click individual PNG QR standee downloads.
* **Menu Catalog & Stock Control:** Real-time switches to toggle items In-Stock / Unavailable, configure portion variants (JSONB), spice levels, and prep times.
* **Staff Roster & HR Attendance:** Role-based profiles (Manager, Cashier, Waiter, Chef), shift scheduling, and instant access deactivation.

---

## 🔄 System Architecture & Lifecycle

```mermaid
flowchart TD
    subgraph Guest ["📱 Guest Experience"]
        G1["Scan QR Standee\n(/?table=7)"] --> G2["Browse Menu &\nChoose Portions (Half/Full)"]
        G2 --> G3["Add to Cart &\nSend to Kitchen"]
        G3 --> G4["Track Live Status\n& Call Waiter / Bill"]
    end

    subgraph Supabase ["⚡ Supabase PostgreSQL Database"]
        DB1[("tables & dining_zones")]
        DB2[("menu_items & categories")]
        DB3[("orders & order_items")]
        DB4[("table_sessions & payments")]
        DB5[("staff & guest_feedback")]
    end

    subgraph Staff ["🧑‍🍳 Staff & Operations Operations"]
        G3 -.->|Persist Items| DB3
        DB3 --> K1["🍳 Kitchen Display (KDS)\nTicket Received (Pending)"]
        K1 --> K2["Chef Starts Prep\n(Preparing)"]
        K2 --> K3["Plated & Ready Alert\n(Ready)"]
        K3 --> W1["🤵 Waiter Delivers Dish\n(Mark Served)"]
        W1 --> B1["🧾 Cashier Desk\nTable Settlement (UPI/Cash)"]
        B1 --> M1["📊 Management Dashboard\nKPIs & Turnaround Updated"]
    end
```

---

## 🗺️ Route Directory

| URL Path | Role | Description |
| :--- | :--- | :--- |
| `/customer/menu?table=:num` | Guest | Contactless table digital menu with dietary tags and variant selector |
| `/customer/cart?table=:num` | Guest | Cart review, portion check, special notes, and order dispatch |
| `/customer/getbill?table=:num` | Guest | Live table tab status, order timeline, waiter bell, and bill request |
| `/customer/parcel` | Guest | Express takeaway ordering desk with auto-assigned parcel token |
| `/feedback?table=:num` | Guest | 5-Star post-meal feedback form for food, service, and ambience |
| `/waiter` | Staff | Waiter interactive floor plan, zone filters, and direct POS order puncher |
| `/kitchen` | Staff | Paperless Kitchen Display System (KDS) with station and ticket queues |
| `/billing` | Staff | Cashier settlement desk, tax computation, discount, and receipts |
| `/management` | Admin | Executive analytics, menu editor, table zones, and staff roster |
| `/login` | Staff | Secure PIN and credential authentication for restaurant staff |

---

## 🗄️ Database Schema & Architecture

The database is built on **PostgreSQL (Supabase)** with relational foreign keys and JSONB variant support:

```sql
-- Core Dining Tables & Zones
CREATE TABLE public.dining_zones (
  id uuid NOT NULL DEFAULT uuid_generate_v4() PRIMARY KEY,
  name text NOT NULL UNIQUE,
  color text NOT NULL DEFAULT '#f97316',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE public.tables (
  id uuid NOT NULL DEFAULT uuid_generate_v4() PRIMARY KEY,
  table_number integer NOT NULL UNIQUE,
  qr_code text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied')),
  zone_id uuid REFERENCES public.dining_zones(id) ON DELETE SET NULL,
  capacity integer NOT NULL DEFAULT 4 CHECK (capacity > 0),
  table_type text NOT NULL DEFAULT 'dine_in' CHECK (table_type IN ('dine_in', 'parcel')),
  is_active boolean NOT NULL DEFAULT true
);

-- Categories & Multi-Variant Menu Items
CREATE TABLE public.categories (
  id uuid NOT NULL DEFAULT uuid_generate_v4() PRIMARY KEY,
  name text NOT NULL UNIQUE,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE public.menu_items (
  id uuid NOT NULL DEFAULT uuid_generate_v4() PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL,
  price numeric NOT NULL,
  image_url text,
  category_id uuid NOT NULL REFERENCES public.categories(id),
  is_available boolean NOT NULL DEFAULT true,
  dietary_type text NOT NULL DEFAULT 'veg' CHECK (dietary_type IN ('veg', 'non_veg', 'egg')),
  spice_level text NOT NULL DEFAULT 'medium' CHECK (spice_level IN ('none', 'mild', 'medium', 'spicy')),
  prep_time_mins integer NOT NULL DEFAULT 15,
  variants jsonb NOT NULL DEFAULT '[]'::jsonb -- Example: [{"name": "Half", "price": 180}, {"name": "Full", "price": 280}]
);

-- Transactional Orders & Itemized Serves
CREATE TABLE public.orders (
  id uuid NOT NULL DEFAULT uuid_generate_v4() PRIMARY KEY,
  table_id uuid NOT NULL REFERENCES public.tables(id),
  total_amount numeric NOT NULL DEFAULT 0.00,
  order_status text NOT NULL DEFAULT 'pending',
  session_id uuid REFERENCES public.table_sessions(session_id),
  waiter_id uuid REFERENCES public.staff(id),
  created_at timestamptz DEFAULT now()
);

CREATE TABLE public.order_items (
  id uuid NOT NULL DEFAULT uuid_generate_v4() PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  price numeric NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'preparing', 'ready', 'served', 'cancelled')),
  notes text,
  variant_name text,
  is_parcel boolean NOT NULL DEFAULT false,
  packaging_charge numeric NOT NULL DEFAULT 0.00,
  chef_id uuid REFERENCES public.staff(id),
  created_at timestamptz DEFAULT now()
);

CREATE TABLE public.order_serves (
  id uuid NOT NULL DEFAULT uuid_generate_v4() PRIMARY KEY,
  order_item_id uuid NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
  quantity_served integer NOT NULL,
  served_at timestamptz DEFAULT now(),
  waiter_id uuid REFERENCES public.staff(id)
);

-- Financial Settlement & Invoicing
CREATE TABLE public.payments (
  id uuid NOT NULL DEFAULT uuid_generate_v4() PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.orders(id),
  payment_method text NOT NULL CHECK (payment_method IN ('cash', 'card', 'upi')),
  payment_status text NOT NULL DEFAULT 'completed',
  amount numeric NOT NULL,
  discount_amount numeric NOT NULL DEFAULT 0.00,
  created_at timestamptz DEFAULT now()
);
```

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend Framework** | **Next.js 16.1 (App Router, Turbopack)** |
| **UI Library** | **React 19**, **Tailwind CSS 4.0**, **Lucide Icons** |
| **Language** | **TypeScript 5** |
| **Backend Framework** | **Node.js**, **Express 4** (ES Modules) |
| **Database & Auth** | **Supabase (Managed PostgreSQL)** |
| **Hosting & Deploy** | **Vercel** (Frontend) & **Render / Railway** (Backend API) |

---

## 🚀 Local Development Setup

### 1. Clone the Repository
```bash
git clone https://github.com/your-username/Online-Restaurant-System.git
cd Online-Restaurant-System
```

### 2. Configure Backend
```bash
cd backend
npm install
```
Create a `.env` file in `backend/`:
```env
PORT=5000
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-supabase-anon-or-service-role-key
CLIENT_URL=http://localhost:3000
```
Start the backend server:
```bash
npm start
# Server running on http://localhost:5000
```

### 3. Configure Frontend
```bash
cd ../frontend
npm install
```
Create a `.env.local` file in `frontend/`:
```env
NEXT_PUBLIC_API_URL=http://localhost:5000
```
Start the Next.js development server:
```bash
npm run dev
# Frontend running on http://localhost:3000
```

---

## 🔑 Environment Variables Reference

### Frontend (`frontend/.env.local` or Vercel Settings)
| Variable | Required | Description | Example |
| :--- | :---: | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | **Yes** | Root URL of your deployed Express backend API | `https://your-api.onrender.com` |
| `NEXT_PUBLIC_LATITUDE` | Optional | Geofencing latitude for table QR scans | `12.9716` |
| `NEXT_PUBLIC_LONGITUDE`| Optional | Geofencing longitude for table QR scans | `77.5946` |

### Backend (`backend/.env` or Cloud Host Settings)
| Variable | Required | Description | Example |
| :--- | :---: | :--- | :--- |
| `PORT` | Optional | Port for the Express server (defaults to 5000) | `5000` |
| `SUPABASE_URL` | **Yes** | Your Supabase project REST URL | `https://xyz.supabase.co` |
| `SUPABASE_KEY` | **Yes** | Supabase anon/service API key | `eyJhbGci...` |
| `CLIENT_URL` | Optional | Allowed origin for CORS whitelist | `https://allinonerestsys.vercel.app` |

---

## 🚢 Deployment Guide

### Deploying Frontend to Vercel
1. Push your repository to GitHub.
2. In the [Vercel Dashboard](https://vercel.com/), click **Add New Project** and select `Online-Restaurant-System`.
3. Set the **Root Directory** to `frontend`.
4. Under **Environment Variables**, add:
   * `NEXT_PUBLIC_API_URL` = `https://your-deployed-backend-api.com`
5. Click **Deploy**.

### Deploying Backend to Render or Railway
1. Create a **New Web Service** connected to your repository.
2. Set the **Root Directory** to `backend`.
3. Set the **Build Command** to `npm install` and **Start Command** to `node server.js`.
4. Under **Environment Variables**, configure `SUPABASE_URL`, `SUPABASE_KEY`, and `PORT`.
5. Copy the assigned URL (e.g., `https://api.onrender.com`) and set it as `NEXT_PUBLIC_API_URL` in Vercel.

---

## 🛡️ Security & Access Control

* **Staff Route Guard:** Real-time client and server auth validation (`StaffRouteGuard.tsx`) protects `/waiter`, `/kitchen`, `/billing`, and `/management`.
* **Instant Deactivation:** Deactivated staff members in the HR Roster immediately lose portal authorization on their next request.
* **CORS & Private Network Access:** Backend CORS allows communication from Vercel production domains, local environments, and mobile devices connected via local Wi-Fi.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE). Built with ❤️ for modern dining establishments.
