# Verdict — Full-Stack Review & Rating Platform

A multi-category public review and rating platform built with **Node.js (Express)**, **SQLite (`node:sqlite`)**, **React 19 + Vite**, and **Google Authentication (Google Identity Services)**.

## Features Implemented
- **12 Categories**: Movies, Series, TV Shows, Sports, Games, Places, Shops, Malls, Restaurants, Gaming Areas, Parks, Other items.
- **Half-Star Ratings (`0.5★` – `5.0★`)**, rating distribution histograms, exact star filters, and sorting.
- **6-Tier Badge System** (`New Voice` → `Grand Master`) with automatic upgrades and strict daily review limits (3 to 20/day).
- **48-Hour Points Lock-In Engine**: `+8` base points immediately; views, likes, dislikes, and milestones (`50 views +10`, `100 views +20`, `25 likes +30`, `dislikes > likes -10`) settle and lock after 48 hours (`0–150` pts cap per review).
- **Google Authentication + Unique Username Onboarding**: Public profiles at `/u/:username`, Follow/Unfollow, Reviewer Dashboard (`/dashboard`), Shareable review links (`/review/:id`), Report system, and Admin Control Panel (`/admin`).

## Deploy on Your Own Server & Link a Custom Domain

1. **Install dependencies & build the frontend:**
   ```bash
   npm install
   npm run build
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   - Set `GOOGLE_CLIENT_ID` from [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials) (add your domain `https://yourdomain.com` to **Authorized JavaScript origins**).
   - Set `ADMIN_EMAIL` to your Google email address.
   - Set `SESSION_SECRET` to a long random string.
   - Set `ALLOW_DEMO_AUTH=false` for production.

3. **Run the production server:**
   ```bash
   NODE_ENV=production npm start
   ```
   The server listens on `PORT` (default `8080`) and persists data in `data/reviews.db`.

4. **Link your domain (Nginx reverse proxy example):**
   ```nginx
   server {
       server_name yourdomain.com www.yourdomain.com;
       location / {
           proxy_pass http://127.0.0.1:8080;
           proxy_http_version 1.1;
           proxy_set_header Host $host;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```
   Then enable HTTPS with `certbot --nginx -d yourdomain.com`.
