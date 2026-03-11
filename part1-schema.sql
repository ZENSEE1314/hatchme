-- HATCHME - Core Database Schema

-- Users
CREATE TABLE users (
    user_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    username VARCHAR(100) UNIQUE NOT NULL,
    wallet_balance DECIMAL(15,2) DEFAULT 0.00,
    cashback_balance DECIMAL(15,2) DEFAULT 0.00,
    referral_code VARCHAR(20) UNIQUE,
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Egg Tiers
CREATE TABLE egg_tiers (
    tier_id SERIAL PRIMARY KEY,
    tier_name VARCHAR(50) NOT NULL,
    deduction_pct DECIMAL(5,2) NOT NULL,
    ad_deduction_pct DECIMAL(5,2) NOT NULL,
    hatch_hours INT DEFAULT 72,
    min_value DECIMAL(15,2),
    max_value DECIMAL(15,2)
);

INSERT INTO egg_tiers VALUES 
(1,'Bronze',20,5,72,5,25),
(2,'Silver',25,10,72,25,50),
(3,'Gold',30,15,72,50,100),
(4,'Diamond',35,20,48,100,250),
(5,'Mystic',40,25,24,250,1000);

-- User Eggs
CREATE TABLE user_eggs (
    egg_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(user_id),
    tier_id INT REFERENCES egg_tiers(tier_id),
    egg_value DECIMAL(15,2) NOT NULL,
    hatch_at TIMESTAMP NOT NULL,
    is_hatched BOOLEAN DEFAULT FALSE,
    cashback_amount DECIMAL(15,2),
    cashback_unlocked BOOLEAN DEFAULT FALSE,
    purchased_from_merchant_id UUID,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Monsters (150 total - showing sample)
CREATE TABLE monsters (
    monster_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    element VARCHAR(50) NOT NULL,
    category VARCHAR(50) NOT NULL,
    rarity VARCHAR(50) NOT NULL
);

-- Sample 20 monsters
INSERT INTO monsters (name, element, category, rarity) VALUES
('Flamefox','Fire','Animal','Rare'),('Aquafish','Water','Animal','Common'),
('Zephyrmoth','Wind','Animal','Common'),('Rockpup','Earth','Animal','Common'),
('Shadowkit','Shadow','Animal','Common'),('Emberbloom','Fire','Plant','Common'),
('Bubblefern','Water','Plant','Common'),('Breezeflower','Wind','Plant','Common'),
('Rockmoss','Earth','Plant','Common'),('Nightshade','Shadow','Plant','Common'),
('Emberbee','Fire','Insect','Common'),('Bubblefly','Water','Insect','Common'),
('Breezebee','Wind','Insect','Common'),('Rockant','Earth','Insect','Common'),
('Nightfly','Shadow','Insect','Common'),('Magmadragon','Fire','Animal','Legendary'),
('Tidalwhale','Water','Animal','Epic'),('Aerodragon','Wind','Animal','Legendary'),
('Golemlion','Earth','Animal','Legendary'),('Darkmatter','Shadow','Animal','Legendary');

-- User Monsters
CREATE TABLE user_monsters (
    user_monster_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(user_id),
    monster_id INT REFERENCES monsters(monster_id),
    evolution_stage INT DEFAULT 1,
    current_streak INT DEFAULT 0,
    streak_stage INT DEFAULT 1,
    total_fed_count INT DEFAULT 0,
    last_fed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Quests
CREATE TABLE quests (
    quest_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    quest_name VARCHAR(255) NOT NULL,
    quest_type VARCHAR(50) NOT NULL,
    target_value INT NOT NULL,
    reward_egg_tier_id INT REFERENCES egg_tiers(tier_id),
    reward_value DECIMAL(15,2),
    is_active BOOLEAN DEFAULT TRUE,
    order_index INT DEFAULT 0
);

INSERT INTO quests (quest_name, quest_type, target_value, reward_egg_tier_id, reward_value, order_index) VALUES
('First Feed','feed_monster',1,1,5,1),
('Monster Trainer','feed_monster',30,2,15,2),
('First Monster','monster_collection',1,1,5,3),
('Collector','monster_collection',10,3,50,4),
('Big Spender','spending',50,2,20,5),
('First Friend','invite_friends',1,2,10,6);

-- User Quest Progress
CREATE TABLE user_quest_progress (
    progress_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(user_id),
    quest_id UUID REFERENCES quests(quest_id),
    current_progress INT DEFAULT 0,
    is_completed BOOLEAN DEFAULT FALSE,
    is_claimed BOOLEAN DEFAULT FALSE,
    UNIQUE(user_id, quest_id)
);

-- Daily Streaks
CREATE TABLE user_daily_streaks (
    streak_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_monster_id UUID REFERENCES user_monsters(user_monster_id),
    watch_date DATE NOT NULL,
    ads_watched INT DEFAULT 0,
    streak_change INT DEFAULT 0,
    UNIQUE(user_monster_id, watch_date)
);

-- Ad Watch History
CREATE TABLE ad_watch_history (
    watch_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(user_id),
    user_monster_id UUID REFERENCES user_monsters(user_monster_id),
    ad_network VARCHAR(50),
    watch_at TIMESTAMP DEFAULT NOW()
);

-- Merchants
CREATE TABLE merchants (
    merchant_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    merchant_name VARCHAR(255) NOT NULL,
    credit_balance DECIMAL(15,2) DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Merchant Transactions
CREATE TABLE merchant_transactions (
    transaction_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID REFERENCES merchants(merchant_id),
    transaction_type VARCHAR(50),
    amount DECIMAL(15,2),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Platform Revenue
CREATE TABLE platform_revenue (
    revenue_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    source VARCHAR(100),
    amount DECIMAL(15,2),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_eggs_user ON user_eggs(user_id);
CREATE INDEX idx_monsters_user ON user_monsters(user_id);
CREATE INDEX idx_quests_user ON user_quest_progress(user_id);