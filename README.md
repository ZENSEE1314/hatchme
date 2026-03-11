# 🥚 HatchMe - Gamified Cashback Platform

A scalable gamified cashback platform combining merchant marketing, cashback rewards, ad monetization, and monster collecting gameplay.

## 🎮 Core Game Loop

1. User buys from merchant OR completes quests → Receive egg
2. Egg hatches after 3 days → Get cashback + random monster
3. Feed monster (watch ad) → Unlock cashback
4. Cashback accumulates based on monster streak level

## 🚀 Quick Deploy

### Option 1: Render (Free)

1. Fork this repo or push to your GitHub
2. Go to [Render Dashboard](https://dashboard.render.com)
3. Click "New" → "Blueprint"
4. Connect your GitHub and select this repo
5. Click "Apply Blueprint"

That's it! It will create:
- ✅ Free PostgreSQL database
- ✅ API server with auto-scaling

### Option 2: Vercel + Neon (Free)

1. Deploy API to Vercel
2. Create free database at [Neon](https://neon.tech)
3. Add `DATABASE_URL` env var

### Option 3: Railway

1. Go to [Railway.app](https://railway.app)
2. Click "New Project" → "Deploy from GitHub repo"
3. Add PostgreSQL plugin

## 📦 Local Development

```bash
# Clone the repo
git clone https://github.com/ZENSEE1314/hatchme.git
cd hatchme

# Install dependencies
npm install

# Set up database (PostgreSQL)
psql -U postgres -f part1-schema.sql

# Set environment variables
export DATABASE_URL=postgres://user:pass@localhost:5432/hatchme
export JWT_SECRET=your-secret-key

# Run API
npm start
```

## 🔌 API Endpoints

### Auth
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login

### Users
- `GET /api/users/me` - Get profile
- `GET /api/users/wallet` - Get wallet balance
- `POST /api/users/withdraw` - Withdraw cashback

### Eggs
- `GET /api/eggs` - List user's eggs
- `POST /api/eggs/:eggId/hatch` - Hatch egg
- `POST /api/eggs/:eggId/unlock` - Unlock cashback (watch ad)

### Monsters
- `GET /api/monsters` - List user's monsters
- `POST /api/monsters/:monsterId/feed` - Feed monster (get ad config)

### Quests
- `GET /api/quests` - List quests with progress
- `POST /api/quests/:questId/claim` - Claim quest reward

### Merchants
- `POST /api/merchants/register` - Register merchant
- `POST /api/merchants/issue-egg` - Issue egg to user

## 💰 Revenue Model

| Source | Description |
|--------|-------------|
| Merchant Top-up | 20-40% of egg sales |
| Ad Revenue | 5-25% per ad view |

## 📊 Database Schema

- **users** - User accounts, wallet, cashback
- **monsters** - 150 monster types (5 elements, 3 categories)
- **user_monsters** - User's monster collection with streaks
- **eggs** - Egg tiers (Bronze→Mystic)
- **quests** - Quest chains (feed, invite, spend, collect)
- **merchants** - Merchant accounts with credit system
- **platform_revenue** - Revenue tracking

## 🛠️ Tech Stack

- **Backend:** Node.js, Express, PostgreSQL
- **Frontend:** React (coming soon)
- **Database:** PostgreSQL
- **Hosting:** Render / Vercel / Railway

## 📄 License

MIT