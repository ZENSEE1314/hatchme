# HatchMe - Gamified Cashback Platform

## 📋 Executive Summary

**HatchMe** is a scalable gamified cashback platform combining merchant marketing, cashback rewards, ad monetization, and monster collecting gameplay.

**Core Loop:** Buy from merchant → Get egg → Hatch after 3 days → Feed monster → Watch ad → Unlock cashback

---

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              HATCHME PLATFORM                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐   │
│  │   Web App   │    │ Mobile App  │    │  Admin Web  │    │  Merchant   │   │
│  │   (React)   │    │   (React)   │    │   (React)   │    │    Portal   │   │
│  └──────┬──────┘    └──────┬──────┘    └──────┬──────┘    └──────┬──────┘   │
│         │                  │                  │                  │          │
│         └──────────────────┼──────────────────┼──────────────────┘          │
│                            ▼                                              │
│                 ┌─────────────────────┐                                    │
│                 │     API Gateway      │                                    │
│                 │     (Kong/Nginx)     │                                    │
│                 └──────────┬────────────┘                                    │
│                            │                                                 │
│         ┌──────────────────┼──────────────────┐                            │
│         │                  │                  │                            │
│         ▼                  ▼                  ▼                            │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐                        │
│  │  User Svc   │   │ Merchant Svc │   │  Admin Svc  │                        │
│  │  (Node.js)  │   │  (Node.js)   │   │  (Node.js)  │                        │
│  └──────┬──────┘   └──────┬──────┘   └──────┬──────┘                        │
│         │                  │                  │                              │
│         └──────────────────┼──────────────────┘                              │
│                            ▼                                                 │
│                 ┌─────────────────────┐                                    │
│                 │   Message Queue      │                                    │
│                 │   (RabbitMQ/Kafka)  │                                    │
│                 └──────────┬────────────┘                                    │
│                            │                                                 │
│         ┌──────────────────┼──────────────────┐                            │
│         │                  │                  │                            │
│         ▼                  ▼                  ▼                            │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐                        │
│  │  PostgreSQL │   │    Redis    │   │    S3/GCS   │                        │
│  │  (Primary)  │   │   (Cache)   │   │  (Images)   │                        │
│  └─────────────┘   └─────────────┘   └─────────────┘                        │
│                                                                              │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                        EXTERNAL SERVICES                            │   │
│  │  • Ad Networks (Google AdMob, Unity Ads, AppLovin)                │   │
│  │  • Payment Gateways (Stripe, PayPal)                                │   │
│  │  • Email/SMS Services (SendGrid, Twilio)                           │   │
│  │  • AI Image Generation (OpenAI DALL-E, Stable Diffusion)           │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 🗄️ Database Schema

### PostgreSQL Tables

```sql
-- =============================================
-- USERS
-- =============================================
CREATE TABLE users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    username VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20),
    is_verified BOOLEAN DEFAULT FALSE,
    wallet_balance DECIMAL(15,2) DEFAULT 0.00,
    cashback_balance DECIMAL(15,2) DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_username ON users(username);

-- =============================================
-- MONSTERS (Master Data)
-- =============================================
CREATE TABLE monsters (
    monster_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    element VARCHAR(50) NOT NULL, -- Fire, Water, Wind, Earth, Shadow
    category VARCHAR(50) NOT NULL, -- Animal, Plant, Insect
    rarity VARCHAR(50) NOT NULL,   -- Common, Rare, Epic, Legendary
    base_evolution_stage INT DEFAULT 1,
    created_at TIMESTAMP DEFAULT NOW()
);

-- =============================================
-- USER MONSTERS
-- =============================================
CREATE TABLE user_monsters (
    user_monster_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(user_id),
    monster_id INT REFERENCES monsters(monster_id),
    evolution_stage INT DEFAULT 1,
    current_streak INT DEFAULT 0,
    streak_stage INT DEFAULT 1, -- 1-4
    last_fed_at TIMESTAMP,
    total_fed_count INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_user_monsters_user ON user_monsters(user_id);

-- =============================================
-- EGGS (Master Data)
-- =============================================
CREATE TABLE egg_tiers (
    tier_id SERIAL PRIMARY KEY,
    tier_name VARCHAR(50) NOT NULL, -- Bronze, Silver, Gold, Diamond, Mystic
    deduction_percentage DECIMAL(5,2) NOT NULL,
    ad_deduction_percentage DECIMAL(5,2) NOT NULL,
    hatch_time_hours INT DEFAULT 72
);

-- =============================================
-- USER EGGS
-- =============================================
CREATE TABLE user_eggs (
    egg_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(user_id),
    tier_id INT REFERENCES egg_tiers(tier_id),
    hatch_at TIMESTAMP NOT NULL,
    is_hatched BOOLEAN DEFAULT FALSE,
    cashback_amount DECIMAL(15,2),
    is_unlocked BOOLEAN DEFAULT FALSE,
    purchased_from_merchant_id UUID,
    quest_id UUID,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_user_eggs_user ON user_eggs(user_id);
CREATE INDEX idx_user_eggs_hatch ON user_eggs(hatch_at);

-- =============================================
-- MERCHANTS
-- =============================================
CREATE TABLE merchants (
    merchant_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    merchant_name VARCHAR(255) NOT NULL,
    credit_balance DECIMAL(15,2) DEFAULT 0.00,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- =============================================
-- MERCHANT TRANSACTIONS
-- =============================================
CREATE TABLE merchant_transactions (
    transaction_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    merchant_id UUID REFERENCES merchants(merchant_id),
    transaction_type VARCHAR(50) NOT NULL, -- topup, egg_issued, ad_shown, cashback_paid
    amount DECIMAL(15,2) NOT NULL,
    reference_id UUID,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_merchant_transactions_merchant ON merchant_transactions(merchant_id);

-- =============================================
-- QUESTS (Master Data)
-- =============================================
CREATE TABLE quests (
    quest_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quest_name VARCHAR(255) NOT NULL,
    quest_type VARCHAR(50) NOT NULL, -- invite_friends, feed_monster, spending, monster_collection
    target_value INT NOT NULL,
    reward_egg_tier_id INT REFERENCES egg_tiers(tier_id),
    reward_egg_value DECIMAL(15,2),
    is_active BOOLEAN DEFAULT TRUE,
    order_index INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- =============================================
-- USER QUEST PROGRESS
-- =============================================
CREATE TABLE user_quest_progress (
    progress_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(user_id),
    quest_id UUID REFERENCES quests(quest_id),
    current_progress INT DEFAULT 0,
    is_completed BOOLEAN DEFAULT FALSE,
    completed_at TIMESTAMP,
    rewarded_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(user_id, quest_id)
);

-- =============================================
-- AD WATCH HISTORY
-- =============================================
CREATE TABLE ad_watch_history (
    watch_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(user_id),
    user_monster_id UUID REFERENCES user_monsters(user_monster_id),
    ad_network VARCHAR(50),
    ad_rewarded BOOLEAN DEFAULT TRUE,
    watch_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_ad_watch_user ON ad_watch_history(user_id);
CREATE INDEX idx_ad_watch_date ON ad_watch_history(watch_at);

-- =============================================
-- USER STREAKS (Daily Tracking)
-- =============================================
CREATE TABLE user_daily_streaks (
    streak_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(user_id),
    user_monster_id UUID REFERENCES user_monsters(user_monster_id),
    watch_date DATE NOT NULL,
    ads_watched INT DEFAULT 0,
    streak_change INT DEFAULT 0, -- -1, 0, or +1
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(user_monster_id, watch_date)
);

-- =============================================
-- INVITES (Friend Tracking)
-- =============================================
CREATE TABLE user_invites (
    invite_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    inviter_id UUID REFERENCES users(user_id),
    invitee_id UUID REFERENCES users(user_id),
    is_verified BOOLEAN DEFAULT FALSE,
    has_first_action BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- =============================================
-- PLATFORM REVENUE
-- =============================================
CREATE TABLE platform_revenue (
    revenue_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source VARCHAR(100) NOT NULL, -- merchant_topup, ad_revenue, etc.
    amount DECIMAL(15,2) NOT NULL,
    reference_id UUID,
    created_at TIMESTAMP DEFAULT NOW()
);
```

---

## 🐲 Monster Database Structure

```javascript
// Monster Schema
{
  monster_id: 1,
  name: "Flamefox",
  element: "Fire",
  category: "Animal",
  rarity: "Rare",
  description: "A fiery fox that breathes flames",
  
  // Evolution stages
  evolution: {
    1: { name: "Baby Flamefox", image_key: "flamefox_baby" },
    2: { name: "Flamefox", image_key: "flamefox_mature" },
    3: { name: "Inferno Fox", image_key: "flamefox_ultimate" }
  },
  
  // Evolution requirements
  evolution_requirements: {
    2: { feed_count: 50, level: 10 },
    3: { feed_count: 150, level: 30, quest_complete: "flamefox_awakening" }
  },
  
  // Stats
  stats: {
    hp: 100,
    attack: 85,
    defense: 70,
    speed: 90
  },
  
  // Elemental strengths/weaknesses
  strengths: ["Wind", "Ice"],
  weaknesses: ["Water", "Earth"]
}
```

### Element Matrix

| Attack → | Fire | Water | Wind | Earth | Shadow |
|----------|------|-------|------|-------|--------|
| Fire     | 1.0  | 0.5   | 1.5  | 1.0   | 1.0    |
| Water    | 1.5  | 1.0   | 0.5  | 1.0   | 1.0    |
| Wind     | 0.5  | 1.5   | 1.0  | 1.0   | 1.0    |
| Earth    | 1.0  | 1.0   | 1.5  | 1.0   | 0.5    |
| Shadow   | 1.0  | 1.0   | 1.0  | 1.5   | 1.0    |

---

## 🔄 Quest Engine Design

### Quest Types & Configuration

```javascript
// Quest Engine Configuration
const questTypes = {
  INVITE_FRIENDS: {
    table: 'user_invites',
    checkField: 'is_verified',
    incrementOn: 'invitee registration + verification'
  },
  
  FEED_MONSTER: {
    table: 'user_monsters',
    checkField: 'total_fed_count',
    incrementOn: 'ad watched + monster fed'
  },
  
  SPENDING: {
    table: 'merchant_transactions',
    checkField: 'amount',
    filter: { transaction_type: 'purchase' },
    incrementOn: 'purchase completed'
  },
  
  MONSTER_COLLECTION: {
    table: 'user_monsters',
    checkField: 'count(distinct monster_id)',
    incrementOn: 'new monster obtained'
  }
};

// Default Quest Chain
const defaultQuests = [
  {
    quest_name: "First Steps",
    quest_type: "feed_monster",
    target_value: 1,
    reward_egg_tier: "Bronze",
    reward_value: 5.00
  },
  {
    quest_name: "Monster Trainer",
    quest_type: "feed_monster",
    target_value: 30,
    reward_egg_tier: "Silver",
    reward_value: 15.00
  },
  {
    quest_name: "Big Spender",
    quest_type: "spending",
    target_value: 100.00,
    reward_egg_tier: "Gold",
    reward_value: 50.00
  },
  {
    quest_name: "Collection Master",
    quest_type: "monster_collection",
    target_value: 10,
    reward_egg_tier: "Diamond",
    reward_value: 100.00
  },
  {
    quest_name: "Network Expert",
    quest_type: "invite_friends",
    target_value: 3,
    reward_egg_tier: "Mystic",
    reward_value: 200.00
  }
];
```

---

## 💰 Cashback Unlock Algorithm

```javascript
// Cashback Unlock System
class CashbackSystem {
  
  // Constants
  const MAX_DAILY_FEEDS = 3;
  const ADS_PER_FEED = 1;
  const DAILY_ADS_FOR_STREAK_BONUS = 3;
  
  // Payout percentages by streak stage
  const STREAK_PAYOUTS = {
    1: 0.01,  // 0.01%
    2: 0.02,  // 0.02%
    3: 0.03,  // 0.03%
    4: 0.035  // 0.035%
  };
  
  // Days needed per streak stage
  const DAYS_PER_STAGE = 8;
  
  /**
   * Unlock cashback when user feeds monster and watches ad
   */
  async unlockCashback(userId, userMonsterId, eggId) {
    // 1. Get user's egg
    const egg = await this.getEgg(eggId);
    if (!egg.is_hatched || egg.is_unlocked) {
      throw new Error('Egg not ready for cashback unlock');
    }
    
    // 2. Get user's monster
    const monster = await this.getUserMonster(userMonsterId);
    
    // 3. Get today's ad watch count for this monster
    const todayAds = await this.getTodayAdCount(userMonsterId);
    
    if (todayAds < this.ADS_PER_FEED) {
      throw new Error('Must watch ad to unlock cashback');
    }
    
    // 4. Calculate cashback amount
    const payoutRate = this.STREAK_PAYOUTS[monster.streak_stage];
    const cashbackAmount = egg.cashback_amount * payoutRate;
    
    // 5. Update egg as unlocked
    await this.markEggUnlocked(eggId, cashbackAmount);
    
    // 6. Add to user's cashback balance
    await this.addToCashbackBalance(userId, cashbackAmount);
    
    // 7. Update streak
    await this.updateStreak(userMonsterId, todayAds);
    
    return { cashbackAmount, newBalance: await this.getCashbackBalance(userId) };
  }
  
  /**
   * Update monster streak based on ads watched today
   */
  async updateStreak(userMonsterId, adsWatchedToday) {
    const monster = await this.getUserMonster(userMonsterId);
    let streakChange = 0;
    
    if (adsWatchedToday >= this.DAILY_ADS_FOR_STREAK_BONUS) {
      streakChange = 1; // Streak up
    } else if (adsWatchedToday > 0) {
      streakChange = 0; // Streak maintained
    } else {
      streakChange = -1; // Streak down
    }
    
    monster.current_streak += streakChange;
    
    // Calculate streak stage (every 8 days)
    monster.streak_stage = Math.min(
      4, 
      Math.floor(monster.current_streak / this.DAYS_PER_STAGE) + 1
    );
    
    // Clamp streak
    monster.current_streak = Math.max(0, monster.current_streak);
    
    await monster.save();
    
    // Log daily streak record
    await this.logDailyStreak(userMonsterId, adsWatchedToday, streakChange);
  }
}
```

---

## 💳 Merchant Credit Deduction Logic

```javascript
// Merchant Credit Deduction
class MerchantDeductionService {
  
  /**
   * Calculate deductions for egg issuance
   * Bronze: 20%, Silver: 25%, Gold: 30%, Diamond: 35%, Mystic: 40%
   */
  calculateEggDeduction(eggTier, saleAmount) {
    const deductionRates = {
      Bronze: 0.20,
      Silver: 0.25,
      Gold: 0.30,
      Diamond: 0.35,
      Mystic: 0.40
    };
    
    const rate = deductionRates[eggTier] || 0.20;
    const deduction = saleAmount * rate;
    const merchantCredit = saleAmount - deduction;
    
    return {
      saleAmount,
      deduction,
      merchantCredit,
      deductionRate: rate * 100 + '%'
    };
  }
  
  /**
   * Calculate ad cost deduction per feed
   * Bronze: 5%, Silver: 10%, Gold: 15%, Diamond: 20%, Mystic: 25%
   */
  calculateAdDeduction(eggTier) {
    const adRates = {
      Bronze: 0.05,
      Silver: 0.10,
      Gold: 0.15,
      Diamond: 0.20,
      Mystic: 0.25
    };
    
    return adRates[eggTier] || 0.05;
  }
  
  /**
   * Process complete transaction
   */
  async processEggPurchase(merchantId, eggTier, saleAmount) {
    const merchant = await this.getMerchant(merchantId);
    
    // Calculate egg distribution
    const { deduction, merchantCredit } = this.calculateEggDeduction(eggTier, saleAmount);
    
    // Check merchant has enough credit
    if (merchant.credit_balance < merchantCredit) {
      throw new Error('Insufficient merchant credit');
    }
    
    // Deduct credit
    await merchant.deductCredit(merchantCredit);
    
    // Record transaction
    await this.recordTransaction({
      merchantId,
      type: 'egg_issued',
      amount: -merchantCredit,
      reference_id: uuid()
    });
    
    // Add to platform revenue
    await this.recordRevenue({
      source: 'merchant_egg_sale',
      amount: deduction
    });
    
    return { success: true, creditDeducted: merchantCredit };
  }
  
  /**
   * Process ad shown deduction
   */
  async processAdShow(merchantId, eggTier, baseAdCost = 1.00) {
    const adRate = this.calculateAdDeduction(eggTier);
    const adDeduction = baseAdCost * adRate;
    
    const merchant = await this.getMerchant(merchantId);
    
    if (merchant.credit_balance < adDeduction) {
      throw new Error('Insufficient merchant credit for ad');
    }
    
    await merchant.deductCredit(adDeduction);
    
    await this.recordTransaction({
      merchantId,
      type: 'ad_shown',
      amount: -adDeduction
    });
    
    await this.recordRevenue({
      source: 'ad_revenue',
      amount: adDeduction
    });
    
    return { success: true, adCost: adDeduction };
  }
}
```

---

## 🧬 Monster Evolution Logic

```javascript
// Monster Evolution System
class MonsterEvolutionService {
  
  /**
   * Check and process evolution
   */
  async checkEvolution(userMonsterId) {
    const userMonster = await this.getUserMonster(userMonsterId);
    const monster = await this.getMonsterData(userMonster.monster_id);
    
    const currentStage = userMonster.evolution_stage;
    if (currentStage >= 3) return { evolved: false, reason: 'Already at max stage' };
    
    const nextStage = currentStage + 1;
    const requirements = monster.evolution_requirements[nextStage];
    
    if (!requirements) return { evolved: false, reason: 'No evolution data' };
    
    // Check requirements
    const canEvolve = await this.checkRequirements(userMonster, requirements);
    
    if (canEvolve) {
      userMonster.evolution_stage = nextStage;
      await userMonster.save();
      
      return { 
        evolved: true, 
        newStage: nextStage,
        newName: monster.evolution[nextStage].name,
        newImageKey: monster.evolution[nextStage].image_key
      };
    }
    
    return { evolved: false, reason: 'Requirements not met' };
  }
  
  async checkRequirements(userMonster, requirements) {
    if (requirements.feed_count && userMonster.total_fed_count < requirements.feed_count) {
      return false;
    }
    
    if (requirements.level) {
      const level = await this.calculateLevel(userMonster);
      if (level < requirements.level) return false;
    }
    
    if (requirements.quest_complete) {
      const questComplete = await this.checkQuestComplete(
        userMonster.user_id, 
        requirements.quest_complete
      );
      if (!questComplete) return false;
    }
    
    return true;
  }
  
  calculateLevel(userMonster) {
    // Level formula: sqrt(total_fed_count)
    return Math.floor(Math.sqrt(userMonster.total_fed_count)) + 1;
  }
}
```

---

## 🖼️ Image Storage System

### S3/GCS Bucket Structure

```
hatchme-images/
├── monsters/
│   ├── {monster_id}/
│   │   ├── stage_1/
│   │   │   ├── {monster_id}_stage1.png
│   │   │   ├── {monster_id}_stage1_thumb.png
│   │   │   └── {monster_id}_stage1_animation.gif
│   │   ├── stage_2/
│   │   │   └── ...
│   │   └── stage_3/
│   │       └── ...
│   │
│   ├── elements/
│   │   ├── fire_sprite.png
│   │   ├── water_sprite.png
│   │   └── ...
│   │
│   └── backgrounds/
│       ├── battle_bg_fire.png
│       └── ...
│
├── eggs/
│   ├── bronze_egg.png
│   ├── silver_egg.png
│   ├── gold_egg.png
│   ├── diamond_egg.png
│   └── mystic_egg.png
│
├── ui/
│   ├── buttons/
│   ├── icons/
│   └── backgrounds/
│
└── ads/
    └── placeholder_ad.png
```

### Image Requirements

| Type | Format | Size | Background |
|------|--------|------|------------|
| Monster Stage 1 | PNG | 512x512 | Transparent |
| Monster Stage 2 | PNG | 512x512 | Transparent |
| Monster Stage 3 | PNG | 512x512 | Transparent |
| Thumbnail | PNG | 128x128 | Transparent |
| Animation | GIF/WebP | 512x512 | Transparent |
| Egg | PNG | 256x256 | Transparent |

### Admin Image API

```javascript
// Image Upload Endpoint
POST /api/admin/images/upload
Content-Type: multipart/form-data

{
  monster_id: 1,
  stage: 2,
  file: [binary]
}

// AI Generation Endpoint
POST /api/admin/images/generate
{
  monster_id: 1,
  stage: 2,
  prompt: "Baby flamefox, cute fire fox, pixel art style",
  style: "game-ready"
}

// Bulk Download
GET /api/admin/images/download
?monster_id=1
&stages=1,2,3
// Returns ZIP file
```

---

## 🔌 API Endpoints

### User API

```javascript
// Authentication
POST   /api/auth/register
POST   /api/auth/login
POST   /api/auth/verify-email
POST   /api/auth/forgot-password
POST   /api/auth/reset-password

// User Profile
GET    /api/users/me
PUT    /api/users/me
GET    /api/users/wallet
POST   /api/users/withdraw

// Eggs
GET    /api/eggs                    // List user's eggs
GET    /api/eggs/:eggId             // Get egg details
POST   /api/eggs/:eggId/hatch       // Hatch egg
POST   /api/eggs/:eggId/unlock      // Unlock cashback (watch ad)

// Monsters
GET    /api/monsters                // List user's monsters
GET    /api/monsters/:monsterId     // Get monster details
POST   /api/monsters/:monsterId/feed // Feed monster (triggers ad)

// Quests
GET    /api/quests                  // List available quests
GET    /api/quests/progress         // Get quest progress
POST   /api/quests/:questId/claim   // Claim quest reward

// Streaks
GET    /api/streaks                 // Get all streak data
GET    /api/streaks/:monsterId      // Get specific monster streak
```

### Merchant API

```javascript
// Auth
POST   /api/merchants/register
POST   /api/merchants/login
GET    /api/merchants/me

// Credits
GET    /api/merchants/balance
POST   /api/merchants/topup
GET    /api/merchants/transactions

// Egg Distribution
POST   /api/merchants/issue-egg
POST   /api/merchants/bulk-issue

// Analytics
GET    /api/merchants/analytics/overview
GET    /api/merchants/analytics/eggs-issued
GET    /api/merchants/analytics/cashback-paid
```

### Admin API

```javascript
// Quests
GET    /api/admin/quests
POST   /api/admin/quests
PUT    /api/admin/quests/:questId
DELETE /api/admin/quests/:questId

// Monsters
GET    /api/admin/monsters
POST   /api/admin/monsters
PUT    /api/admin/monsters/:monsterId
DELETE /api/admin/monsters/:monsterId

// Images
POST   /api/admin/images/upload
POST   /api/admin/images/generate
GET    /api/admin/images/download
GET    /api/admin/images/monster/:monsterId
PUT    /api/admin/images/monster/:monsterId

// Merchants
GET    /api/admin/merchants
POST   /api/admin/merchants
PUT    /api/admin/merchants/:merchantId
DELETE /api/admin/merchants/:merchantId

// Platform Revenue
GET    /api/admin/revenue
GET    /api/admin/revenue/breakdown

// System
GET    /api/admin/stats
GET    /api/admin/users
GET    /api/admin/logs
```

---

## 🎨 Frontend Layout

### User Web App

```
┌─────────────────────────────────────────────────────────────────┐
│  HEADER (Logo, Wallet Balance, Cashback, Profile)              │
├─────────────────────────────────────────────────────────────────┤
│  NAV: Home | Monsters | Eggs | Quests | Wallet                 │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐         │
│  │  WALLET      │  │  CASHBACK    │  │  EGGS        │         │
│  │  $1,234.56   │  │  $567.89     │  │  🐣 5        │         │
│  │  Balance     │  │  Available   │  │  Ready       │         │
│  └──────────────┘  └──────────────┘  └──────────────┘         │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                    MONSTER COLLECTION                     │  │
│  │  ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐              │  │
│  │  │🔥  │ │💧  │ │🌪️  │ │🌍  │ │👻  │ │⭐  │              │  │
│  │  │    │ │    │ │    │ │    │ │    │ │    │              │  │
│  │  │Lv.5│ │Lv.3│ │Lv.8│ │Lv.2│ │Lv.1│ │Lv.│              │  │
│  │  └────┘ └────┘ └────┘ └────┘ └────┘ └────┘              │  │
│  │  Streak: 🔥🔥🔥🔥  Stage 2                                │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                    ACTIVE EGGS                            │  │
│  │  🥚 Bronze    Hatches in: 2d 14h                          │  │
│  │  🥚 Silver    Hatches in: 0d 8h                            │  │
│  │  🥚 Gold      Ready to hatch!  [HATCH]                    │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                    QUESTS                                 │  │
│  │  ✓ Feed Monster 30 times    [Claim $15]                   │  │
│  │  ⟳ Invite 3 Friends         1/3 friends                   │  │
│  │  ⟳ Spend $100               $45/$100                      │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Monster Detail View

```
┌─────────────────────────────────────────────────────────────────┐
│  ← Back                                           💰 $567.89   │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│                      ┌───────────────┐                          │
│                      │               │                          │
│                      │   🦊         │                          │
│                      │  Flamefox    │                          │
│                      │               │                          │
│                      │  Stage 2     │                          │
│                      └───────────────┘                          │
│                                                                 │
│  Element: 🔥 Fire     Category: Animal     Rarity: Rare        │
│                                                                 │
│  ════════════════════════════════════════════════════════     │
│  STATS                                                         │
│  HP:      ████████████░░░░  100/100                          │
│  Attack:  ██████████████░░░  85/85                            │
│  Defense: ████████████░░░░░░  70/70                            │
│  Speed:   ████████████████░░  90/90                            │
│                                                                 │
│  ════════════════════════════════════════════════════════     │
│  STREAK                                                       │
│  🔥🔥🔥🔥🔥🔥🔥🔥  Stage 2 (0.02%)                           │
│  Current: 12 days                                             │
│  Next stage: 4 days                                           │
│                                                                 │
│  Today: 1/3 feeds                                             │
│                                                                 │
│  ════════════════════════════════════════════════════════     │
│  FEED MONSTER 🐟                                              │
│  [Watch Ad to Feed]                      (3 feeds remaining)  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🎛️ Admin Dashboard

### Dashboard Overview

```
┌─────────────────────────────────────────────────────────────────┐
│  HATCHME ADMIN                                  👤 Admin       │
├─────────────────────────────────────────────────────────────────┤
│  NAV: Dashboard | Users | Merchants | Quests | Monsters | Images│
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐               │
│  │ Users   │ │Revenue  │ │ Eggs    │ │ Active  │               │
│  │ 12,456  │ │$45,678  │ │ 8,234   │ │ Merch.  │               │
│  │ +124    │ │+$2,345  │ │ +567    │ │ 234     │               │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘               │
│                                                                 │
│  ┌─────────────────────────┐ ┌─────────────────────────────┐ │
│  │ REVENUE CHART           │ │ TOP MERCHANTS                │ │
│  │                         │ │ 1. Shop A     $5,234         │ │
│  │    ▂▄▆█░░░░░░░          │ │ 2. Shop B     $3,456        │ │
│  │    ▂▄▆██▄▆█░░░          │ │ 3. Shop C     $2,789        │ │
│  │    ▂▄▆██████▄▆          │ │                               │ │
│  │                         │ │                               │ │
│  └─────────────────────────┘ └─────────────────────────────┘ │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Monster Management

```
┌─────────────────────────────────────────────────────────────────┐
│  Monsters                              [+ Add Monster]          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Filter: [Element ▼] [Category ▼] [Rarity ▼] [Search...]       │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ ID   │ Name       │ Element │ Category │ Rarity │ Actions│ │
│  ├──────┼────────────┼─────────┼──────────┼────────┼────────┤  │
│  │ 1    │ Flamefox   │ Fire    │ Animal   │ Rare   │ ✏️🗑️  │  │
│  │ 2    │ Aquatle   │ Water   │ Animal   │ Common │ ✏️🗑️  │  │
│  │ ...  │ ...       │ ...     │ ...      │ ...    │ ...    │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  Monster #1: Flamefox                         [Edit] [Images]   │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Name: Flamefox                                           │   │
│  │ Element: [Fire ▼]  Category: [Animal ▼]  Rarity: [Rare]│   │
│  │                                                         │   │
│  │ Evolution:                                               │   │
│  │ Stage 1: Baby Flamefox      [Upload] [Generate AI]      │   │
│  │ Stage 2: Flamefox           [Upload] [Generate AI]      │   │
│  │ Stage 3: Inferno Fox        [Upload] [Generate AI]      │   │
│  │                                                         │   │
│  │ Evolution Requirements:                                  │   │
│  │ Stage 2: Feed 50 times, Level 10                        │   │
│  │ Stage 3: Feed 150 times, Level 30                       │   │
│  │                                                         │   │
│  │                           [Save Changes]                 │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  [Download All Images (ZIP)]                                   │
└─────────────────────────────────────────────────────────────────┘
```

### Quest Management

```
┌─────────────────────────────────────────────────────────────────┐
│  Quests                                 [+ Create Quest]        │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Drag & drop to reorder:                                        │
│                                                                 │
│  1️⃣  [Feed Monster 1 time]        Bronze $5         [✏️][🗑️]  │
│  2️⃣  [Feed Monster 30 times]     Silver $15        [✏️][🗑️]  │
│  3️⃣  [Spend $100]                 Gold $50          [✏️][🗑️]  │
│  4️⃣  [Collect 10 monsters]       Diamond $100      [✏️][🗑️]  │
│  5️⃣  [Invite 3 friends]          Mystic $200       [✏️][🗑️]  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 📊 Scalability Design

### Horizontal Scaling

```
                    ┌─────────────┐
                    │   Load      │
                    │   Balancer  │
                    └──────┬──────┘
                           │
     ┌─────────────────────┼─────────────────────┐
     │                     │                     │
┌────▼────┐          ┌────▼────┐          ┌────▼────┐
│ Server 1│          │ Server 2│          │ Server 3│
│ User Svc│          │ User Svc│          │ User Svc│
└────┬────┘          └────┬────┘          └────┬────┘
     │                     │                     │
     └─────────────────────┼─────────────────────┘
                           │
                    ┌──────▼──────┐
                    │  PostgreSQL │
                    │  Primary    │
                    └──────┬──────┘
                           │
              ┌────────────┼────────────┐
              │            │            │
        ┌─────▼─────┐ ┌────▼────┐ ┌─────▼─────┐
        │ Read Replica 1    │ Read Replica 2    │ Read Replica 3
```

### Caching Strategy

```
Redis Cache Layers:
├── Session Cache (TTL: 24h)
│   └── User sessions, auth tokens
├── Hot Data (TTL: 1m)
│   ├── User balances
│   ├── Egg hatch timers
│   └── Streak data
├── Monster Data (TTL: 1h)
│   ├── Monster master data
│   └── Evolution requirements
└── Quest Progress (TTL: 5m)
    └── Quest states per user
```

### Rate Limiting

```javascript
// Rate limit configuration
const rateLimits = {
  // Auth endpoints
  '/api/auth/login': { windowMs: 900000, max: 5 }, // 5 attempts per 15 min
  '/api/auth/register': { windowMs: 3600000, max: 3 }, // 3 per hour
  
  // Game actions
  '/api/monsters/*/feed': { windowMs: 86400000, max: 3 }, // 3 feeds per day per monster
  '/api/eggs/*/hatch': { windowMs: 3600000, max: 10 }, // 10 hatches per hour
  
  // Merchant
  '/api/merchants/issue-egg': { windowMs: 60000, max: 100 } // 100 per minute
};
```

---

## 💵 Revenue Model

### Revenue Streams

| Source | Description | Estimated % |
|--------|-------------|-------------|
| Merchant Top-up | 20-40% of egg sales | 40% |
| Ad Revenue | 5-25% per ad view | 30% |
| Cashback Unlocks | Platform keeps some % | 20% |
| Premium Features | Future monetization | 10% |

### Unit Economics

```
Per Transaction:
├── Merchant sells $100 worth
├── HatchMe takes 25% (Bronze) = $25
├── User gets egg worth $75
│
├── After 3 days, egg hatches
├── User feeds monster (watches ad)
├── Ad network pays ~$0.50 per ad
├── Platform keeps 50% = $0.25
│
└── User unlocks cashback
    └── 0.01% - 0.035% of $75 = $0.0075 - $0.026
```

---

## 🚀 Deployment

### Docker Compose (Development)

```yaml
version: '3.8'
services:
  postgres:
    image: postgres:15
    environment:
      POSTGRES_DB: hatchme
      POSTGRES_PASSWORD: dev_password
    volumes:
      - postgres_data:/var/lib/postgresql/data
  
  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data
  
  api:
    build: ./api
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgresql://postgres:dev_password@postgres:5432/hatchme
      REDIS_URL: redis://redis:6379
    depends_on:
      - postgres
      - redis
  
  web:
    build: ./web
    ports:
      - "80:80"

volumes:
  postgres_data:
  redis_data:
```

### Kubernetes (Production)

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: hatchme-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: hatchme-api
  template:
    spec:
      containers:
      - name: api
        image: hatchme/api:latest
        resources:
          requests:
            memory: "512Mi"
            cpu: "500m"
          limits:
            memory: "1Gi"
            cpu: "1000m"
```

---

## 📝 Implementation Priority

### Phase 1 - MVP (Weeks 1-4)
- [ ] User auth & profiles
- [ ] Basic wallet system
- [ ] Egg purchase & hatching
- [ ] Basic monster display
- [ ] Feed & ad integration
- [ ] Simple cashback unlock
- [ ] Basic quest system

### Phase 2 - Game Features (Weeks 5-8)
- [ ] 150 monster database
- [ ] Monster evolution
- [ ] Streak system
- [ ] Full quest chains
- [ ] Monster collection quests

### Phase 3 - Merchant Portal (Weeks 9-12)
- [ ] Merchant registration
- [ ] Credit top-up
- [ ] Egg distribution
- [ ] Analytics dashboard

### Phase 4 - Admin Panel (Weeks 13-16)
- [ ] Quest management
- [ ] Monster management
- [ ] Image upload/generation
- [ ] Revenue analytics
- [ ] Platform controls

### Phase 5 - Scale (Weeks 17-20)
- [ ] Horizontal scaling
- [ ] Advanced caching
- [ ] Performance optimization
- [ ] Additional monetization

---

*Document Version: 1.0*  
*Platform: HatchMe - Gamified Cashback System*