# Inventory Management Web (HTML + CSS + JS + Node + SQLite)

This is a simple web version of your Excel/VBA inventory app:
- Login (with show password)
- Dashboard (KPIs + Top Items)
- Stock (add/update items)
- Users (admin only)
- Logs
- Search in tables

## Requirements
- Node.js 18+ (recommended)

## Setup
1) Open terminal in this folder
2) Install dependencies:
   npm install
3) Run:
   npm start
4) Open in browser:
   http://localhost:3000

## Default login
- Username: admin
- Password: admin123

(You should change the password after first login.)

## Notes
- Database is SQLite and auto-created at `data/app.db`
- For online hosting:
  - Upload this project to your VPS/server
  - Run `npm install` then `npm start`
  - Put it behind Nginx/Apache reverse proxy (optional)

## Change the background image
Replace:
`public/assets/warehouse_bg.png`
