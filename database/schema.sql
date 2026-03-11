-- =============================================
-- HATCHME DATABASE SCHEMA
-- =============================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================
-- USERS
-- =============================================
CREATE TABLE users (
    user_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    username VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20),
    avatar_url VARCHAR(500),
    is_verified BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    wallet_balance DECIMAL(15,2) DEFAULT 0.00,
    cashback_balance DECIMAL(15,2) DEFAULT 0.00,
    referral_code VARCHAR(20) UNIQUE,
    referred_by UUID REFERENCES users(user_id),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_referral ON users(referral_code);

-- =============================================
-- MONSTERS (Master Data)
-- =============================================
CREATE TABLE monsters (
    monster_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    element VARCHAR(50) NOT NULL,
    category VARCHAR(50) NOT NULL,
    rarity VARCHAR(50) NOT NULL,
    description TEXT,
    base_hp INTEGER DEFAULT 100,
    base_attack INTEGER DEFAULT 50,
    base_defense INTEGER DEFAULT 50,
    base_speed INTEGER DEFAULT 50,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Elements: Fire, Water, Wind, Earth, Shadow
-- Categories: Animal, Plant, Insect
-- Rarity: Common, Rare, Epic, Legendary, Mystic

-- =============================================
-- MONSTER EVOLUTIONS
-- =============================================
CREATE TABLE monster_evolutions (
    evolution_id SERIAL PRIMARY KEY,
    monster_id INTEGER REFERENCES monsters(monster_id),
    evolution_stage INTEGER NOT NULL,
    name VARCHAR(100) NOT NULL,
    image_key VARCHAR(100),
    hp_bonus INTEGER DEFAULT 0,
    attack_bonus INTEGER DEFAULT 0,
    defense_bonus INTEGER DEFAULT 0,
    speed_bonus INTEGER DEFAULT 0,
    feed_count_required INTEGER DEFAULT 0,
    level_required INTEGER DEFAULT 1,
    quest_id_required UUID,
    UNIQUE(monster_id, evolution_stage)
);

-- =============================================
-- USER MONSTERS
-- =============================================
CREATE TABLE user_monsters (
    user_monster_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
    monster_id INTEGER REFERENCES monsters(monster_id),
    evolution_stage INTEGER DEFAULT 1,
    current_streak INTEGER DEFAULT 0,
    streak_stage INTEGER DEFAULT 1,
    level INTEGER DEFAULT 1,
    total_fed_count INTEGER DEFAULT 0,
    last_fed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_user_monsters_user ON user_monsters(user_id);
CREATE INDEX idx_user_monsters_monster ON user_monsters(monster_id);

-- =============================================
-- EGG TIERS
-- =============================================
CREATE TABLE egg_tiers (
    tier_id SERIAL PRIMARY KEY,
    tier_name VARCHAR(50) NOT NULL UNIQUE,
    tier_order INTEGER NOT NULL,
    deduction_percentage DECIMAL(5,2) NOT NULL,
    ad_deduction_percentage DECIMAL(5,2) NOT NULL,
    hatch_time_hours INTEGER DEFAULT 72,
    min_value DECIMAL(15,2) DEFAULT 0,
    max_value DECIMAL(15,2) DEFAULT 0,
    image_key VARCHAR(50),
    is_active BOOLEAN DEFAULT TRUE
);

-- Default egg tiers
INSERT INTO egg_tiers (tier_name, tier_order, deduction_percentage, ad_deduction_percentage, hatch_time_hours, min_value, max_value, image_key) VALUES
('Bronze', 1, 20.00, 5.00, 72, 5.00, 25.00, 'bronze_egg'),
('Silver', 2, 25.00, 10.00, 72, 25.01, 50.00, 'silver_egg'),
('Gold', 3, 30.00, 15.00, 72, 50.01, 100.00, 'gold_egg'),
('Diamond', 4, 35.00, 20.00, 48, 100.01, 250.00, 'diamond_egg'),
('Mystic', 5, 40.00, 25.00, 24, 250.01, 1000.00, 'mystic_egg');

-- =============================================
-- USER EGGS
-- =============================================
CREATE TABLE user_eggs (
    egg_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
    tier_id INTEGER REFERENCES egg_tiers(tier_id),
    egg_value DECIMAL(15,2) NOT NULL,
    hatch_at TIMESTAMP NOT NULL,
    is_hatched BOOLEAN DEFAULT FALSE,
    hatched_at TIMESTAMP,
    cashback_amount DECIMAL(15,2),
    cashback_unlocked BOOLEAN DEFAULT FALSE,
    cashback_unlocked_at TIMESTAMP,
    purchased_from_merchant_id UUID,
    quest_id UUID,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_user_eggs_user ON user_eggs(user_id);
CREATE INDEX idx_user_eggs_hatch ON user_eggs(hatch_at);
CREATE INDEX idx_user_eggs_hatched ON user_eggs(is_hatched);

-- =============================================
-- MERCHANTS
-- =============================================
CREATE TABLE merchants (
    merchant_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    merchant_name VARCHAR(255) NOT NULL,
    merchant_code VARCHAR(50) UNIQUE,
    description TEXT,
    logo_url VARCHAR(500),
    credit_balance DECIMAL(15,2) DEFAULT 0.00,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_merchants_email ON merchants(email);
CREATE INDEX idx_merchants_code ON merchants(merchant_code);

-- =============================================
-- MERCHANT TRANSACTIONS
-- =============================================
CREATE TABLE merchant_transactions (
    transaction_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID REFERENCES merchants(merchant_id),
    transaction_type VARCHAR(50) NOT NULL,
    amount DECIMAL(15,2) NOT NULL,
    egg_id UUID,
    user_id UUID,
    description TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_merchant_transactions_merchant ON merchant_transactions(merchant_id);
CREATE INDEX idx_merchant_transactions_type ON merchant_transactions(transaction_type);

-- =============================================
-- QUESTS (Master Data)
-- =============================================
CREATE TABLE quests (
    quest_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    quest_name VARCHAR(255) NOT NULL,
    quest_type VARCHAR(50) NOT NULL,
    description TEXT,
    target_value INTEGER NOT NULL,
    target_monster_id INTEGER,
    reward_egg_tier_id INTEGER REFERENCES egg_tiers(tier_id),
    reward_egg_value DECIMAL(15,2),
    reward_wallet_amount DECIMAL(15,2) DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    order_index INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Default quests
INSERT INTO quests (quest_name, quest_type, description, target_value, reward_egg_tier_id, reward_egg_value, order_index) VALUES
('First Feed', 'feed_monster', 'Feed your monster for the first time', 1, 1, 5.00, 1),
('Getting Started', 'feed_monster', 'Feed your monster 10 times', 10, 1, 10.00, 2),
('Monster Trainer', 'feed_monster', 'Feed your monster 30 times', 30, 2, 15.00, 3),
('Master Feeder', 'feed_monster', 'Feed your monster 100 times', 100, 3, 50.00, 4),
('First Collection', 'monster_collection', 'Collect your first monster', 1, 1, 5.00, 5),
('Collector', 'monster_collection', 'Collect 10 different monsters', 10, 3, 50.00, 6),
('Master Collector', 'monster_collection', 'Collect 50 different monsters', 50, 4, 100.00, 7),
('Big Spender', 'spending', 'Spend $50 total', 50, 2, 20.00, 8),
('VIP Shopper', 'spending', 'Spend $200 total', 200, 3, 80.00, 9),
('Whale', 'spending', 'Spend $500 total', 500, 4, 200.00, 10),
('First Friend', 'invite_friends', 'Invite your first friend', 1, 2, 10.00, 11),
('Social Butterfly', 'invite_friends', 'Invite 3 friends', 3, 3, 50.00, 12),
('Network Master', 'invite_friends', 'Invite 10 friends', 10, 5, 200.00, 13);

-- =============================================
-- USER QUEST PROGRESS
-- =============================================
CREATE TABLE user_quest_progress (
    progress_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
    quest_id UUID REFERENCES quests(quest_id),
    current_progress INTEGER DEFAULT 0,
    is_completed BOOLEAN DEFAULT FALSE,
    is_claimed BOOLEAN DEFAULT FALSE,
    completed_at TIMESTAMP,
    claimed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(user_id, quest_id)
);

CREATE INDEX idx_user_quest_progress_user ON user_quest_progress(user_id);
CREATE INDEX idx_user_quest_progress_quest ON user_quest_progress(quest_id);

-- =============================================
-- AD WATCH HISTORY
-- =============================================
CREATE TABLE ad_watch_history (
    watch_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
    user_monster_id UUID REFERENCES user_monsters(user_monster_id),
    egg_id UUID,
    ad_network VARCHAR(50),
    ad_id VARCHAR(100),
    ad_rewarded BOOLEAN DEFAULT TRUE,
    revenue DECIMAL(10,4) DEFAULT 0,
    watch_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_ad_watch_user ON ad_watch_history(user_id);
CREATE INDEX idx_ad_watch_date ON ad_watch_history(watch_at);
CREATE INDEX idx_ad_watch_monster ON ad_watch_history(user_monster_id);

-- =============================================
-- USER DAILY STREAKS
-- =============================================
CREATE TABLE user_daily_streaks (
    streak_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
    user_monster_id UUID REFERENCES user_monsters(user_monster_id) ON DELETE CASCADE,
    watch_date DATE NOT NULL,
    ads_watched INTEGER DEFAULT 0,
    feeds_completed INTEGER DEFAULT 0,
    streak_change INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(user_monster_id, watch_date)
);

CREATE INDEX idx_user_daily_streaks_user ON user_daily_streaks(user_id);
CREATE INDEX idx_user_daily_streaks_date ON user_daily_streaks(watch_date);

-- =============================================
-- INVITES (Friend Tracking)
-- =============================================
CREATE TABLE user_invites (
    invite_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    inviter_id UUID REFERENCES users(user_id),
    invitee_id UUID REFERENCES users(user_id),
    invite_code VARCHAR(20),
    is_verified BOOLEAN DEFAULT FALSE,
    has_first_action BOOLEAN DEFAULT FALSE,
    verified_at TIMESTAMP,
    first_action_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(invitee_id)
);

CREATE INDEX idx_user_invites_inviter ON user_invites(inviter_id);

-- =============================================
-- PLATFORM REVENUE
-- =============================================
CREATE TABLE platform_revenue (
    revenue_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    source VARCHAR(100) NOT NULL,
    amount DECIMAL(15,2) NOT NULL,
    reference_type VARCHAR(50),
    reference_id UUID,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_platform_revenue_source ON platform_revenue(source);
CREATE INDEX idx_platform_revenue_date ON platform_revenue(created_at);

-- =============================================
-- ADMIN USERS
-- =============================================
CREATE TABLE admin_users (
    admin_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    username VARCHAR(100) NOT NULL,
    role VARCHAR(50) DEFAULT 'admin',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    last_login TIMESTAMP
);

-- Default admin (password: admin123)
INSERT INTO admin_users (email, password_hash, username, role) VALUES
('admin@hatchme.com', crypt('admin123', gen_salt('bf')), 'admin', 'super_admin');

-- =============================================
-- MONSTER IMAGES (Reference Table)
-- =============================================
CREATE TABLE monster_images (
    image_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    monster_id INTEGER REFERENCES monsters(monster_id),
    evolution_stage INTEGER NOT NULL,
    image_url VARCHAR(500) NOT NULL,
    thumbnail_url VARCHAR(500),
    cloud_key VARCHAR(255),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(monster_id, evolution_stage)
);

-- =============================================
-- FUNCTIONS & TRIGGERS
-- =============================================

-- Auto-hatch eggs function
CREATE OR REPLACE FUNCTION check_and_hatch_eggs()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE user_eggs
    SET is_hatched = TRUE,
        hatched_at = NOW()
    WHERE is_hatched = FALSE
    AND hatch_at <= NOW();
END;
$$;

-- Create trigger for auto-hatching
CREATE OR REPLACE FUNCTION setup_egg_hatch_trigger()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    -- This will be called by a cron job
    PERFORM check_and_hatch_eggs();
    RETURN NULL;
END;
$$;

-- Update timestamp trigger
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS trigger AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER update_users_timestamp
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_merchants_timestamp
    BEFORE UPDATE ON merchants
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_user_monsters_timestamp
    BEFORE UPDATE ON user_monsters
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_user_quest_progress_timestamp
    BEFORE UPDATE ON user_quest_progress
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- =============================================
-- SEED DATA: 150 MONSTERS
-- =============================================

-- Fire Animals (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Flamefox', 'Fire', 'Animal', 'Rare', 'A fiery fox that breathes flames'),
('Infernowolf', 'Fire', 'Animal', 'Epic', 'A massive wolf wreathed in fire'),
('Blazetail', 'Fire', 'Animal', 'Common', 'A lizard with a flaming tail'),
('Embercat', 'Fire', 'Animal', 'Common', 'A small cat with ember-like fur'),
('Phoenix hatchling', 'Fire', 'Animal', 'Legendary', 'A baby phoenix of rebirth'),
('Magmadragon', 'Fire', 'Animal', 'Legendary', 'A dragon born from magma'),
('Cinderbear', 'Fire', 'Animal', 'Rare', 'A bear made of living coal'),
('Sparkmole', 'Fire', 'Animal', 'Common', 'A mole that sparks with heat'),
('Firebird', 'Fire', 'Animal', 'Epic', 'A bird of pure flame'),
('Lavahound', 'Fire', 'Animal', 'Rare', 'A dog-like creature of molten rock');

-- Water Animals (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Aquafish', 'Water', 'Animal', 'Common', 'A fish made of pure water'),
('Tidalwhale', 'Water', 'Animal', 'Epic', 'A whale that controls tides'),
('Frostwolf', 'Water', 'Animal', 'Rare', 'A wolf of eternal frost'),
('Bubblefrog', 'Water', 'Animal', 'Common', 'A frog covered in bubbles'),
('Stormshark', 'Water', 'Animal', 'Rare', 'A shark that summons storms'),
('Glaceon', 'Water', 'Animal', 'Rare', 'An ice-element fox'),
('Seasnake', 'Water', 'Animal', 'Common', 'A serpent of the deep'),
('Koromon', 'Water', 'Animal', 'Common', 'A small water creature'),
('Leviathan', 'Water', 'Animal', 'Legendary', 'An ancient sea monster'),
('Purewater', 'Water', 'Animal', 'Epic', 'A spirit of pure water');

-- Wind Animals (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Zephyrmoth', 'Wind', 'Animal', 'Common', 'A moth that creates breezes'),
('Gustwing', 'Wind', 'Animal', 'Rare', 'A bird that flies faster than wind'),
('Tornadofang', 'Wind', 'Animal', 'Epic', 'A wolf that summons tornadoes'),
('Breezrabbit', 'Wind', 'Animal', 'Common', 'A rabbit that leaves wind trails'),
('Stormcrow', 'Wind', 'Animal', 'Rare', 'A crow that heralds storms'),
('Aerodragon', 'Wind', 'Animal', 'Legendary', 'A dragon of the skies'),
('Cloudcat', 'Wind', 'Animal', 'Common', 'A cat made of clouds'),
('Hurricoon', 'Wind', 'Animal', 'Rare', 'A raccoon that controls wind'),
('Mistbat', 'Wind', 'Animal', 'Common', 'A bat shrouded in mist'),
('Tempestwing', 'Wind', 'Animal', 'Epic', 'A wing creature of pure tempest');

-- Earth Animals (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Rockpup', 'Earth', 'Animal', 'Common', 'A puppy made of rocks'),
('TerraBear', 'Earth', 'Animal', 'Rare', 'A bear that embodies earth'),
('Quakemole', 'Earth', 'Animal', 'Common', 'A mole that causes earthquakes'),
('Stonemaw', 'Earth', 'Animal', 'Epic', 'A creature that consumes stone'),
('Cave Troll', 'Earth', 'Animal', 'Rare', 'A troll from deep caves'),
('Golemlion', 'Earth', 'Animal', 'Legendary', 'A lion carved from golem'),
('Dustbunny', 'Earth', 'Animal', 'Common', 'A bunny of dust and earth'),
('Fossilmander', 'Earth', 'Animal', 'Rare', 'An ancient salamander'),
('Crystalstag', 'Earth', 'Animal', 'Epic', 'A stag with crystalline antlers'),
('Mountainguard', 'Earth', 'Animal', 'Legendary', 'A guardian of mountains');

-- Shadow Animals (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Shadowkit', 'Shadow', 'Animal', 'Common', 'A kitten made of shadow'),
('Nightfang', 'Shadow', 'Animal', 'Rare', 'A wolf that hunts in night'),
('Voidbat', 'Shadow', 'Animal', 'Common', 'A bat from the void'),
('Darkmatter', 'Shadow', 'Animal', 'Legendary', 'A creature of pure darkness'),
('Ghostcat', 'Shadow', 'Animal', 'Rare', 'A cat that walks between worlds'),
('Umbradragon', 'Shadow', 'Animal', 'Epic', 'A dragon of eternal shadow'),
('Specterfox', 'Shadow', 'Animal', 'Rare', 'A fox that phases through objects'),
('Eclipseshark', 'Shadow', 'Animal', 'Epic', 'A shark of total eclipse'),
('Wraithowl', 'Shadow', 'Animal', 'Common', 'An owl of the spirit world'),
('Netherhound', 'Shadow', 'Animal', 'Legendary', 'A hound from the netherworld');

-- Fire Plants (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Emberbloom', 'Fire', 'Plant', 'Common', 'A flower that burns with eternal flame'),
('Blazeroot', 'Fire', 'Plant', 'Rare', 'A root vegetable of fire'),
('Cinderfern', 'Fire', 'Plant', 'Common', 'A fern of living ash'),
('Magmabloom', 'Fire', 'Plant', 'Epic', 'A flower from volcanic soil'),
('Flamecactus', 'Fire', 'Plant', 'Common', 'A cactus that radiates heat'),
('Infernovine', 'Fire', 'Plant', 'Rare', 'A vine that spreads fire'),
('Phoenixbloom', 'Fire', 'Plant', 'Legendary', 'A flower of rebirth'),
('Sparksage', 'Fire', 'Plant', 'Common', 'A herb that crackles with energy'),
('Charcoal tree', 'Fire', 'Plant', 'Rare', 'A tree of living charcoal'),
('Sunflowon', 'Fire', 'Plant', 'Epic', 'A flower that IS sunlight');

-- Water Plants (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Bubblefern', 'Water', 'Plant', 'Common', 'A fern with bubble-like spores'),
('Coralkelp', 'Water', 'Plant', 'Rare', 'A kelp made of coral'),
('Dropletroot', 'Water', 'Plant', 'Common', 'A root that stores water'),
('Oceanorchid', 'Water', 'Plant', 'Epic', 'An orchid of the deep sea'),
('Raindropia', 'Water', 'Plant', 'Common', 'A creature of living rain'),
('Seamoss', 'Water', 'Plant', 'Rare', 'Moss from the ocean floor'),
('Tidalbloom', 'Water', 'Plant', 'Legendary 'A flower that controls tides'),
('Aquavine', 'Water', 'Plant', 'Common', 'A vine of pure water'),
('Frostpetal', 'Water', 'Plant', 'Rare', 'A petal of eternal frost'),
('Leviathanshroom', 'Water', 'Plant', 'Epic', 'A mushroom of the deep');

-- Wind Plants (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Breezeflower', 'Wind', 'Plant', 'Common', 'A flower carried by wind'),
('Cloudmoss', 'Wind', 'Plant', 'Common', 'Moss that floats on air'),
('Gustgrass', 'Wind', 'Plant', 'Common', 'Grass that sways forever'),
('Hurricane lily', 'Wind', 'Plant', 'Epic', 'A lily that summons storms'),
('Zephyranthes', 'Wind', 'Plant', 'Rare', 'A flower of the west wind'),
('Aerovine', 'Wind', 'Plant', 'Rare', 'A vine that travels on wind'),
('Tornadograss', 'Wind', 'Plant', 'Rare', 'Grass that forms tornadoes'),
('Mistflower', 'Wind', 'Plant', 'Common', 'A flower that creates mist'),
('Stormpetal', 'Wind', 'Plant', 'Epic', 'A petal that brings storms'),
('Tempestree', 'Wind', 'Plant', 'Legendary', 'A tree that is always stormy');

-- Earth Plants (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Rockmoss', 'Earth', 'Plant', 'Common', 'Moss made of stone'),
('Terraroot', 'Earth', 'Plant', 'Common', 'A root from deep earth'),
('Stoneshroom', 'Earth', 'Plant', 'Common', 'A mushroom of stone'),
('Crystalvine', 'Earth', 'Plant', 'Epic', 'A vine of crystals'),
('Mountaingrass', 'Earth', 'Plant', 'Common', 'Grass from mountains'),
('Fossiltree', 'Earth', 'Plant', 'Rare', 'A tree turned to fossil'),
('Caveflower', 'Earth', 'Plant', 'Rare', 'A flower of deep caves'),
('Golembulb', 'Earth', 'Plant', 'Rare', 'A bulb that is a living golem'),
('Quakebloom', 'Earth', 'Plant', 'Legendary', 'A flower that causes earthquakes'),
('Dwarven oak', 'Earth', 'Plant', 'Epic', 'A short but ancient tree');

-- Shadow Plants (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Nightshade', 'Shadow', 'Plant', 'Common', 'A flower of the night'),
('Voidvine', 'Shadow', 'Plant', 'Common', 'A vine from the void'),
('Ghostbloom', 'Shadow', 'Plant', 'Rare', 'A flower visible only at night'),
('Darkthorn', 'Shadow', 'Plant', 'Common', 'A thorn of pure shadow'),
('Eclipse lily', 'Shadow', 'Plant', 'Epic', 'A lily of total darkness'),
('Shadownut', 'Shadow', 'Plant', 'Common', 'A nut of shadow energy'),
('Umbrafern', 'Shadow', 'Plant', 'Common', 'A fern of eternal shadow'),
('Wraithvine', 'Shadow', 'Plant', 'Rare', 'A vine of the spirit world'),
('Netherbloom', 'Shadow', 'Plant', 'Legendary', 'A flower from the underworld'),
('Spectergrass', 'Shadow', 'Plant', 'Rare', 'Grass that phases through ground');

-- Fire Insects (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Emberbee', 'Fire', 'Insect', 'Common', 'A bee with fiery wings'),
('Cinderfly', 'Fire', 'Insect', 'Common', 'A fly of living ash'),
('Blazewasp', 'Fire', 'Insect', 'Rare', 'A wasp that injects fire'),
('Magmabeetle', 'Fire', 'Insect', 'Common', 'A beetle of molten rock'),
('Phoenixcaterpillar', 'Fire', 'Insect', 'Epic', 'A caterpillar of rebirth'),
('Sparkbug', 'Fire', 'Insect', 'Common', 'A bug that sparks with energy'),
('Flameant', 'Fire', 'Insect', 'Common', 'An ant that carries embers'),
('Infernospider', 'Fire', 'Insect', 'Rare', 'A spider of living flame'),
('Charredfly', 'Fire', 'Insect', 'Common', 'A fly born from charcoal'),
('Sunburst moth', 'Fire', 'Insect', 'Epic', 'A moth of pure sunlight');

-- Water Insects (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Bubblefly', 'Water', 'Insect', 'Common', 'A fly covered in bubbles'),
('Dropletbug', 'Water', 'Insect', 'Common', 'A bug made of water drops'),
('Tidalant', 'Water', 'Insect', 'Common', 'An ant that controls tides'),
('Frostcaterpillar', 'Water', 'Insect', 'Rare', 'A caterpillar of eternal frost'),
('Oceanbee', 'Water', 'Insect', 'Rare', 'A bee from the ocean'),
('Seamossbug', 'Water', 'Insect', 'Common', 'A bug of sea moss'),
('Aquawasp', 'Water', 'Insect', 'Common', 'A wasp of water'),
('Leviathan mite', 'Water', 'Insect', 'Epic', 'A tiny creature of the deep'),
('Rainfly', 'Water', 'Insect', 'Common', 'A fly that appears with rain'),
('Coralspider', 'Water', 'Insect', 'Rare', 'A spider of living coral');

-- Wind Insects (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Breezebee', 'Wind', 'Insect', 'Common', 'A bee that rides the wind'),
('Gustbutterfly', 'Wind', 'Insect', 'Common', 'A butterfly of wind'),
('Zephyrfly', 'Wind', 'Insect', 'Common', 'A fly that follows breezes'),
('Hurricanehorn', 'Wind', 'Insect', 'Epic', 'A beetle that creates storms'),
('Cloudmoth', 'Wind', 'Insect', 'Common', 'A moth of cloud form'),
('Tornadocricket', 'Wind', 'Insect', 'Rare', 'A cricket that summons tornadoes'),
('Aeroant', 'Wind', 'Insect', 'Common', 'An ant that flies on air'),
('Mistfly', 'Wind', 'Insect', 'Common', 'A fly of morning mist'),
('Stormwasp', 'Wind', 'Insect', 'Rare', 'A wasp that heralds storms'),
('Tempestbeetle', 'Wind', 'Insect', 'Legendary', 'A beetle of pure tempest');

-- Earth Insects (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Rockant', 'Earth', 'Insect', 'Common', 'An ant of living stone'),
('Stonefly', 'Earth', 'Insect', 'Common', 'A fly made of stone'),
('Crystalbug', 'Earth', 'Insect', 'Rare', 'A bug of crystals'),
('Cavernworm', 'Earth', 'Insect', 'Common', 'A worm from deep caves'),
('Fossilmantis', 'Earth', 'Insect', 'Epic', 'A mantis of ancient times'),
('Dirtbee', 'Earth', 'Insect', 'Common', 'A bee of the earth'),
('Mountainspect', 'Earth', 'Insect', 'Common', 'A spider of mountains'),
('Golemroach', 'Earth', 'Insect', 'Rare', 'A roach that is a tiny golem'),
('Quakeworm', 'Earth', 'Insect', 'Rare', 'A worm that causes earthquakes'),
('Dwarven beetle', 'Earth', 'Insect', 'Epic', 'A beetle of the deep');

-- Shadow Insects (10)
INSERT INTO monsters (name, element, category, rarity, description) VALUES
('Nightfly', 'Shadow', 'Insect', 'Common', 'A fly of eternal night'),
('Shadowbee', 'Shadow', 'Insect', 'Common', 'A bee of darkness'),
('Voidwasp', 'Shadow', 'Insect', 'Rare', 'A wasp from the void'),
('Ghostmoth', 'Shadow', 'Insect', 'Common', 'A moth of spirits'),
('Eclipse beetle', 'Shadow', 'Insect', 'Epic', 'A beetle of total eclipse'),
('Netherant', 'Shadow', 'Insect', 'Common', 'An ant from the underworld'),
('Wraithspider', 'Shadow', 'Insect', 'Rare', 'A spider of the spirit world'),
('Darkfly', 'Shadow', 'Insect', 'Common', 'A fly of pure darkness'),
('Umbracricket', 'Shadow', 'Insect', 'Common', 'A cricket of shadow'),
('Specterfly', 'Shadow', 'Insect', 'Legendary', 'A fly that phases between worlds');

-- Add evolution data for a few sample monsters
INSERT INTO monster_evolutions (monster_id, evolution_stage, name, image_key, hp_bonus, attack_bonus) VALUES
(1, 1, 'Baby Flamefox', 'flamefox_baby', 0, 0),
(1, 2, 'Flamefox', 'flamefox_mature', 50, 25),
(1, 3, 'Inferno Fox', 'flamefox_ultimate', 100, 50);

-- Grant permissions (for application user)
-- GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO hatchme_app;
-- GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO hatchme_app;