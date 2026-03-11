// =============================================
// HATCHME API - Express Server
// =============================================

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const { Pool } = require('pg');
const multer = require('multer');
const AWS = require('aws-sdk');
const cron = require('node-cron');

const app = express();
const PORT = process.env.PORT || 3000;

// Database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Too many requests, please try again later.' }
});
app.use('/api/', limiter);

// Auth middleware
const authenticate = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const result = await pool.query('SELECT * FROM users WHERE user_id = $1', [decoded.user_id]);
    if (result.rows.length === 0) return res.status(401).json({ error: 'User not found' });
    req.user = result.rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// Admin middleware
const requireAdmin = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const result = await pool.query('SELECT * FROM admin_users WHERE admin_id = $1', [decoded.admin_id]);
    if (result.rows.length === 0) return res.status(401).json({ error: 'Not an admin' });
    req.admin = result.rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// =============================================
// CONSTANTS
// =============================================
const MAX_DAILY_FEEDS = 3;
const STREAK_PAYOUTS = { 1: 0.0001, 2: 0.0002, 3: 0.0003, 4: 0.00035 };
const DAYS_PER_STAGE = 8;

// =============================================
// AUTH ROUTES
// =============================================

// Register
app.post('/api/auth/register', async (req, res) => {
  const { email, password, username, phone, referral_code } = req.body;
  
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const referralCode = Math.random().toString(36).substring(2, 12).toUpperCase();
    
    let referredBy = null;
    if (referral_code) {
      const refResult = await pool.query('SELECT user_id FROM users WHERE referral_code = $1', [referral_code]);
      if (refResult.rows.length > 0) referredBy = refResult.rows[0].user_id;
    }
    
    const result = await pool.query(
      `INSERT INTO users (email, password_hash, username, phone, referral_code, referred_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [email, hashedPassword, username, phone, referralCode, referredBy]
    );
    
    const token = jwt.sign({ user_id: result.rows[0].user_id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ user: result.rows[0], token });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Email or username already exists' });
    }
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  
  try {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const valid = await bcrypt.compare(password, result.rows[0].password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const token = jwt.sign({ user_id: result.rows[0].user_id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.json({ user: result.rows[0], token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// =============================================
// USER ROUTES
// =============================================

// Get user profile
app.get('/api/users/me', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.*, 
        (SELECT COUNT(*) FROM user_eggs WHERE user_id = u.user_id AND is_hatched = true) as total_eggs,
        (SELECT COUNT(*) FROM user_monsters WHERE user_id = u.user_id) as total_monsters,
        (SELECT COUNT(DISTINCT monster_id) FROM user_monsters WHERE user_id = u.user_id) as unique_monsters
       FROM users u WHERE user_id = $1`,
      [req.user.user_id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get wallet info
app.get('/api/users/wallet', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT wallet_balance, cashback_balance FROM users WHERE user_id = $1',
      [req.user.user_id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Withdraw cashback
app.post('/api/users/withdraw', authenticate, async (req, res) => {
  const { amount } = req.body;
  
  try {
    const user = await pool.query('SELECT cashback_balance FROM users WHERE user_id = $1', [req.user.user_id]);
    
    if (user.rows[0].cashback_balance < amount) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }
    
    await pool.query(
      'UPDATE users SET cashback_balance = cashback_balance - $1, wallet_balance = wallet_balance + $1 WHERE user_id = $2',
      [amount, req.user.user_id]
    );
    
    res.json({ success: true, new_balance: user.rows[0].cashback_balance - amount });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// =============================================
// EGG ROUTES
// =============================================

// Get user's eggs
app.get('/api/eggs', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT e.*, t.tier_name, t.image_key 
       FROM user_eggs e 
       JOIN egg_tiers t ON e.tier_id = t.tier_id 
       WHERE e.user_id = $1 
       ORDER BY e.created_at DESC`,
      [req.user.user_id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get egg details
app.get('/api/eggs/:eggId', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT e.*, t.tier_name, t.image_key, t.hatch_time_hours
       FROM user_eggs e 
       JOIN egg_tiers t ON e.tier_id = t.tier_id 
       WHERE e.egg_id = $1 AND e.user_id = $2`,
      [req.params.eggId, req.user.user_id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Egg not found' });
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Hatch egg
app.post('/api/eggs/:eggId/hatch', authenticate, async (req, res) => {
  try {
    const egg = await pool.query(
      'SELECT * FROM user_eggs WHERE egg_id = $1 AND user_id = $2',
      [req.params.eggId, req.user.user_id]
    );
    
    if (egg.rows.length === 0) {
      return res.status(404).json({ error: 'Egg not found' });
    }
    
    if (egg.rows[0].is_hatched) {
      return res.status(400).json({ error: 'Egg already hatched' });
    }
    
    if (new Date(egg.rows[0].hatch_at) > new Date()) {
      return res.status(400).json({ error: 'Egg not ready to hatch yet' });
    }
    
    // Calculate cashback amount (random within tier range)
    const tier = await pool.query('SELECT * FROM egg_tiers WHERE tier_id = $1', [egg.rows[0].tier_id]);
    const minValue = tier.rows[0].min_value;
    const maxValue = tier.rows[0].max_value;
    const cashbackAmount = Math.random() * (maxValue - minValue) + minValue;
    
    // Update egg
    await pool.query(
      'UPDATE user_eggs SET is_hatched = true, hatched_at = NOW(), cashback_amount = $1 WHERE egg_id = $2',
      [cashbackAmount, req.params.eggId]
    );
    
    // Create a random monster for the user
    const monsters = await pool.query('SELECT monster_id FROM monsters ORDER BY RANDOM() LIMIT 1');
    const monsterId = monsters.rows[0].monster_id;
    
    await pool.query(
      'INSERT INTO user_monsters (user_id, monster_id) VALUES ($1, $2)',
      [req.user.user_id, monsterId]
    );
    
    res.json({ 
      success: true, 
      cashback_amount: cashbackAmount,
      monster_id: monsterId,
      message: 'Egg hatched! You received a new monster!'
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Unlock cashback (feed monster + watch ad)
app.post('/api/eggs/:eggId/unlock', authenticate, async (req, res) => {
  try {
    const egg = await pool.query(
      'SELECT * FROM user_eggs WHERE egg_id = $1 AND user_id = $2',
      [req.params.eggId, req.user.user_id]
    );
    
    if (egg.rows.length === 0) {
      return res.status(404).json({ error: 'Egg not found' });
    }
    
    if (!egg.rows[0].is_hatched) {
      return res.status(400).json({ error: 'Egg must be hatched first' });
    }
    
    if (egg.rows[0].cashback_unlocked) {
      return res.status(400).json({ error: 'Cashback already unlocked' });
    }
    
    const { user_monster_id } = req.body;
    
    // Check today's feed count for this monster
    const today = new Date().toISOString().split('T')[0];
    const feedCount = await pool.query(
      `SELECT COUNT(*) FROM user_daily_streaks 
       WHERE user_monster_id = $1 AND watch_date = $2`,
      [user_monster_id, today]
    );
    
    if (parseInt(feedCount.rows[0].count) >= MAX_DAILY_FEEDS) {
      return res.status(400).json({ error: 'Daily feed limit reached' });
    }
    
    // Get monster streak info
    const monster = await pool.query(
      'SELECT * FROM user_monsters WHERE user_monster_id = $1 AND user_id = $2',
      [user_monster_id, req.user.user_id]
    );
    
    if (monster.rows.length === 0) {
      return res.status(404).json({ error: 'Monster not found' });
    }
    
    const streakStage = monster.rows[0].streak_stage;
    const payoutRate = STREAK_PAYOUTS[streakStage] || STREAK_PAYOUTS[1];
    const unlockAmount = egg.rows[0].cashback_amount * payoutRate;
    
    // Update egg as unlocked
    await pool.query(
      'UPDATE user_eggs SET cashback_unlocked = true, cashback_unlocked_at = NOW() WHERE egg_id = $1',
      [req.params.eggId]
    );
    
    // Add to user's cashback balance
    await pool.query(
      'UPDATE users SET cashback_balance = cashback_balance + $1 WHERE user_id = $2',
      [unlockAmount, req.user.user_id]
    );
    
    // Update monster feed count and streak
    const newFeedCount = monster.rows[0].total_fed_count + 1;
    await pool.query(
      'UPDATE user_monsters SET total_fed_count = $1, last_fed_at = NOW() WHERE user_monster_id = $2',
      [newFeedCount, user_monster_id]
    );
    
    // Log daily streak
    const streakChange = 1; // Since they're feeding (watching ad)
    await pool.query(
      `INSERT INTO user_daily_streaks (user_id, user_monster_id, watch_date, ads_watched, feeds_completed, streak_change)
       VALUES ($1, $2, $3, 1, 1, $4)
       ON CONFLICT (user_monster_id, watch_date) 
       DO UPDATE SET ads_watched = user_daily_streaks.ads_watched + 1, feeds_completed = user_daily_streaks.feeds_completed + 1`,
      [req.user.user_id, user_monster_id, today, streakChange]
    );
    
    // Update streak calculation
    await updateMonsterStreak(user_monster_id);
    
    // Log ad watch
    await pool.query(
      'INSERT INTO ad_watch_history (user_id, user_monster_id, egg_id, ad_network) VALUES ($1, $2, $3, $4)',
      [req.user.user_id, user_monster_id, req.params.eggId, 'admob']
    );
    
    // Update quest progress
    await updateQuestProgress(req.user.user_id, 'feed_monster', 1);
    
    res.json({ 
      success: true, 
      unlock_amount: unlockAmount,
      new_cashback_balance: await getCashbackBalance(req.user.user_id)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Helper function to update streak
async function updateMonsterStreak(userMonsterId) {
  const today = new Date().toISOString().split('T')[0];
  
  // Get last 8 days of streak data
  const streakData = await pool.query(
    `SELECT streak_change FROM user_daily_streaks 
     WHERE user_monster_id = $1 AND watch_date <= $2
     ORDER BY watch_date DESC LIMIT 8`,
    [userMonsterId, today]
  );
  
  // Calculate current streak
  let currentStreak = 0;
  for (const row of streakData.rows) {
    if (row.streak_change > 0) {
      currentStreak++;
    } else if (row.streak_change < 0) {
      currentStreak = Math.max(0, currentStreak - 1);
    }
  }
  
  // Calculate streak stage (every 8 days)
  const streakStage = Math.min(4, Math.floor(currentStreak / DAYS_PER_STAGE) + 1);
  
  await pool.query(
    'UPDATE user_monsters SET current_streak = $1, streak_stage = $2 WHERE user_monster_id = $3',
    [currentStreak, streakStage, userMonsterId]
  );
}

// Helper function to get cashback balance
async function getCashbackBalance(userId) {
  const result = await pool.query('SELECT cashback_balance FROM users WHERE user_id = $1', [userId]);
  return result.rows[0].cashback_balance;
}

// Helper function to update quest progress
async function updateQuestProgress(userId, questType, increment) {
  const quests = await pool.query(
    `SELECT q.*, up.current_progress, up.is_completed, up.is_claimed
     FROM quests q
     LEFT JOIN user_quest_progress up ON q.quest_id = up.quest_id AND up.user_id = $1
     WHERE q.quest_type = $2 AND q.is_active = true
     ORDER BY q.order_index`,
    [userId, questType]
  );
  
  for (const quest of quests.rows) {
    if (quest.is_claimed) continue;
    
    const newProgress = (quest.current_progress || 0) + increment;
    const isCompleted = newProgress >= quest.target_value;
    
    if (quest.current_progress === null) {
      await pool.query(
        `INSERT INTO user_quest_progress (user_id, quest_id, current_progress, is_completed, completed_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, quest.quest_id, newProgress, isCompleted, isCompleted ? new Date() : null]
      );
    } else {
      await pool.query(
        `UPDATE user_quest_progress 
         SET current_progress = $1, is_completed = $2, completed_at = COALESCE(completed_at, CASE WHEN $2 THEN NOW() ELSE NULL END)
         WHERE user_id = $3 AND quest_id = $4`,
        [newProgress, isCompleted, userId, quest.quest_id]
      );
    }
  }
}

// =============================================
// MONSTER ROUTES
// =============================================

// Get user's monsters
app.get('/api/monsters', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT um.*, m.name, m.element, m.category, m.rarity, m.description,
        me.name as evolution_name, me.image_key as evolution_image
       FROM user_monsters um
       JOIN monsters m ON um.monster_id = m.monster_id
       LEFT JOIN monster_evolutions me ON m.monster_id = me.monster_id AND um.evolution_stage = me.evolution_stage
       WHERE um.user_id = $1
       ORDER BY um.created_at DESC`,
      [req.user.user_id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get monster details
app.get('/api/monsters/:monsterId', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT um.*, m.name, m.element, m.category, m.rarity, m.description,
        m.base_hp, m.base_attack, m.base_defense, m.base_speed
       FROM user_monsters um
       JOIN monsters m ON um.monster_id = m.monster_id
       WHERE um.user_monster_id = $1 AND um.user_id = $2`,
      [req.params.monsterId, req.user.user_id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Monster not found' });
    }
    
    // Get evolution data
    const evolutions = await pool.query(
      'SELECT * FROM monster_evolutions WHERE monster_id = $1 ORDER BY evolution_stage',
      [result.rows[0].monster_id]
    );
    
    res.json({ ...result.rows[0], evolutions: evolutions.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Feed monster (triggers ad)
app.post('/api/monsters/:monsterId/feed', authenticate, async (req, res) => {
  try {
    const monster = await pool.query(
      'SELECT * FROM user_monsters WHERE user_monster_id = $1 AND user_id = $2',
      [req.params.monsterId, req.user.user_id]
    );
    
    if (monster.rows.length === 0) {
      return res.status(404).json({ error: 'Monster not found' });
    }
    
    // Check daily limit
    const today = new Date().toISOString().split('T')[0];
    const todayFeeds = await pool.query(
      'SELECT feeds_completed FROM user_daily_streaks WHERE user_monster_id = $1 AND watch_date = $2',
      [req.params.monsterId, today]
    );
    
    if (todayFeeds.rows.length > 0 && todayFeeds.rows[0].feeds_completed >= MAX_DAILY_FEEDS) {
      return res.status(400).json({ error: 'Daily feed limit reached (3 per day)' });
    }
    
    // Return ad configuration
    res.json({
      success: true,
      ad_config: {
        ad_unit_id: process.env.AD_UNIT_ID,
        reward_callback: `/api/ads/rewarded`,
        user_monster_id: req.params.monsterId
      },
      feeds_remaining: MAX_DAILY_FEEDS - (todayFeeds.rows[0]?.feeds_completed || 0)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// =============================================
// QUEST ROUTES
// =============================================

// Get available quests
app.get('/api/quests', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT q.*, up.current_progress, up.is_completed, up.is_claimed
       FROM quests q
       LEFT JOIN user_quest_progress up ON q.quest_id = up.quest_id AND up.user_id = $1
       WHERE q.is_active = true
       ORDER BY q.order_index`,
      [req.user.user_id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get quest progress
app.get('/api/quests/progress', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT q.quest_name, q.quest_type, q.target_value, up.current_progress, up.is_completed, up.is_claimed
       FROM user_quest_progress up
       JOIN quests q ON up.quest_id = q.quest_id
       WHERE up.user_id = $1
       ORDER BY up.updated_at DESC`,
      [req.user.user_id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Claim quest reward
app.post('/api/quests/:questId/claim', authenticate, async (req, res) => {
  try {
    const quest = await pool.query(
      `SELECT q.*, up.current_progress, up.is_completed, up.is_claimed
       FROM quests q
       JOIN user_quest_progress up ON q.quest_id = up.quest_id
       WHERE q.quest_id = $1 AND up.user_id = $2`,
      [req.params.questId, req.user.user_id]
    );
    
    if (quest.rows.length === 0) {
      return res.status(404).json({ error: 'Quest not found' });
    }
    
    if (!quest.rows[0].is_completed) {
      return res.status(400).json({ error: 'Quest not completed' });
    }
    
    if (quest.rows[0].is_claimed) {
      return res.status(400).json({ error: 'Reward already claimed' });
    }
    
    // Create egg reward
    await pool.query(
      `INSERT INTO user_eggs (user_id, tier_id, egg_value, hatch_at, quest_id)
       VALUES ($1, $2, $3, NOW() + INTERVAL '72 hours', $4)`,
      [req.user.user_id, quest.rows[0].reward_egg_tier_id, quest.rows[0].reward_egg_value, quest.rows[0].quest_id]
    );
    
    // Mark as claimed
    await pool.query(
      'UPDATE user_quest_progress SET is_claimed = true, claimed_at = NOW() WHERE user_id = $1 AND quest_id = $2',
      [req.user.user_id, req.params.questId]
    );
    
    res.json({ success: true, message: 'Reward claimed! Check your eggs.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// =============================================
// AD REWARD CALLBACK
// =============================================

app.post('/api/ads/rewarded', authenticate, async (req, res) => {
  const { user_monster_id, egg_id, ad_network } = req.body;
  
  try {
    // Verify user owns the monster
    const monster = await pool.query(
      'SELECT * FROM user_monsters WHERE user_monster_id = $1 AND user_id = $2',
      [user_monster_id, req.user.user_id]
    );
    
    if (monster.rows.length === 0) {
      return res.status(404).json({ error: 'Monster not found' });
    }
    
    // Log ad watch
    await pool.query(
      'INSERT INTO ad_watch_history (user_id, user_monster_id, egg_id, ad_network, ad_rewarded) VALUES ($1, $2, $3, $4, true)',
      [req.user.user_id, user_monster_id, egg_id, ad_network || 'admob']
    );
    
    // Update feed count
    const today = new Date().toISOString().split('T')[0];
    await pool.query(
      `INSERT INTO user_daily_streaks (user_id, user_monster_id, watch_date, ads_watched, feeds_completed, streak_change)
       VALUES ($1, $2, $3, 1, 1, 1)
       ON CONFLICT (user_monster_id, watch_date) 
       DO UPDATE SET ads_watched = user_daily_streaks.ads_watched + 1, feeds_completed = user_daily_streaks.feeds_completed + 1`,
      [req.user.user_id, user_monster_id, today]
    );
    
    // Update monster total feed count
    await pool.query(
      'UPDATE user_monsters SET total_fed_count = total_fed_count + 1, last_fed_at = NOW() WHERE user_monster_id = $1',
      [user_monster_id]
    );
    
    // Update streak
    await updateMonsterStreak(user_monster_id);
    
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// =============================================
// STREAK ROUTES
// =============================================

// Get all streaks
app.get('/api/streaks', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT um.user_monster_id, um.current_streak, um.streak_stage, m.name, m.element,
        COALESCE(uds.ads_watched, 0) as today_ads, COALESCE(uds.feeds_completed, 0) as today_feeds
       FROM user_monsters um
       JOIN monsters m ON um.monster_id = m.monster_id
       LEFT JOIN user_daily_streaks uds ON um.user_monster_id = uds.user_monster_id AND uds.watch_date = CURRENT_DATE
       WHERE um.user_id = $1`,
      [req.user.user_id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get specific monster streak
app.get('/api/streaks/:monsterId', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT um.user_monster_id, um.current_streak, um.streak_stage, m.name,
        COALESCE(uds.ads_watched, 0) as today_ads, COALESCE(uds.feeds_completed, 0) as today_feeds
       FROM user_monsters um
       JOIN monsters m ON um.monster_id = m.monster_id
       LEFT JOIN user_daily_streaks uds ON um.user_monster_id = uds.user_monster_id AND uds.watch_date = CURRENT_DATE
       WHERE um.user_monster_id = $1 AND um.user_id = $2`,
      [req.params.monsterId, req.user.user_id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Monster not found' });
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// =============================================
// MERCHANT ROUTES
// =============================================

// Merchant register
app.post('/api/merchants/register', async (req, res) => {
  const { email, password, merchant_name, description } = req.body;
  
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const merchantCode = 'MCH' + Math.random().toString(36).substring(2, 8).toUpperCase();
    
    const result = await pool.query(
      `INSERT INTO merchants (email, password_hash, merchant_name, merchant_code, description)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [email, hashedPassword, merchant_name, merchantCode, description]
    );
    
    const token = jwt.sign({ merchant_id: result.rows[0].merchant_id }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.status(201).json({ merchant: result.rows[0], token });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Email already registered' });
    }
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Merchant login
app.post('/api/merchants/login', async (req, res) => {
  const { email, password } = req.body;
  
  try {
    const result = await pool.query('SELECT * FROM merchants WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const valid = await bcrypt.compare(password, result.rows[0].password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const token = jwt.sign({ merchant_id: result.rows[0].merchant_id }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.json({ merchant: result.rows[0], token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Merchant middleware
const authenticateMerchant = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const result = await pool.query('SELECT * FROM merchants WHERE merchant_id = $1', [decoded.merchant_id]);
    if (result.rows.length === 0) return res.status(401).json({ error: 'Merchant not found' });
    req.merchant = result.rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// Get merchant balance
app.get('/api/merchants/balance', authenticateMerchant, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT credit_balance FROM merchants WHERE merchant_id = $1',
      [req.merchant.merchant_id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Merchant top up
app.post('/api/merchants/topup', authenticateMerchant, async (req, res) => {
  const { amount, payment_method_id } = req.body;
  
  try {
    // In production, process payment here
    // For now, just add to balance
    
    await pool.query(
      'UPDATE merchants SET credit_balance = credit_balance + $1 WHERE merchant_id = $2',
      [amount, req.merchant.merchant_id]
    );
    
    await pool.query(
      'INSERT INTO merchant_transactions (merchant_id, transaction_type, amount) VALUES ($1, $2, $3)',
      [req.merchant.merchant_id, 'topup', amount]
    );
    
    res.json({ success: true, new_balance: req.merchant.credit_balance + amount });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Issue egg to user
app.post('/api/merchants/issue-egg', authenticateMerchant, async (req, res) => {
  const { user_id, tier_id, egg_value } = req.body;
  
  try {
    // Check merchant has enough credit
    const tier = await pool.query('SELECT * FROM egg_tiers WHERE tier_id = $1', [tier_id]);
    const merchantCredit = egg_value * (1 - tier.rows[0].deduction_percentage / 100);
    
    if (req.merchant.credit_balance < merchantCredit) {
      return res.status(400).json({ error: 'Insufficient credit balance' });
    }
    
    // Deduct credit
    await pool.query(
      'UPDATE merchants SET credit_balance = credit_balance - $1 WHERE merchant_id = $2',
      [merchantCredit, req.merchant.merchant_id]
    );
    
    // Calculate hatch time based on tier
    const hatchHours = tier.rows[0].hatch_time_hours;
    
    // Create egg
    const eggResult = await pool.query(
      `INSERT INTO user_eggs (user_id, tier_id, egg_value, hatch_at, purchased_from_merchant_id)
       VALUES ($1, $2, $3, NOW() + INTERVAL '${hatchHours} hours', $4) RETURNING *`,
      [user_id, tier_id, egg_value, req.merchant.merchant_id]
    );
    
    // Record transaction
    await pool.query(
      'INSERT INTO merchant_transactions (merchant_id, transaction_type, amount, egg_id, user_id) VALUES ($1, $2, $3, $4, $5)',
      [req.merchant.merchant_id, 'egg_issued', -merchantCredit, eggResult.rows[0].egg_id, user_id]
    );
    
    // Add to platform revenue
    const platformRevenue = egg_value - merchantCredit;
    await pool.query(
      'INSERT INTO platform_revenue (source, amount, reference_id) VALUES ($1, $2, $3)',
      ['merchant_egg_sale', platformRevenue, eggResult.rows[0].egg_id]
    );
    
    res.json({ success: true, egg: eggResult.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get merchant transactions
app.get('/api/merchants/transactions', authenticateMerchant, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM merchant_transactions WHERE merchant_id = $1 ORDER BY created_at DESC LIMIT 50',
      [req.merchant.merchant_id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// =============================================
// ADMIN ROUTES
// =============================================

// Get all quests (admin)
app.get('/api/admin/quests', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM quests ORDER BY order_index');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create quest (admin)
app.post('/api/admin/quests', requireAdmin, async (req, res) => {
  const { quest_name, quest_type, description, target_value, target_monster_id, reward_egg_tier_id, reward_egg_value } = req.body;
  
  try {
    const result = await pool.query(
      `INSERT INTO quests (quest_name, quest_type, description, target_value, target_monster_id, reward_egg_tier_id, reward_egg_value)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [quest_name, quest_type, description, target_value, target_monster_id, reward_egg_tier_id, reward_egg_value]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update quest (admin)
app.put('/api/admin/quests/:questId', requireAdmin, async (req, res) => {
  const { quest_name, quest_type, description, target_value, target_monster_id, reward_egg_tier_id, reward_egg_value, is_active, order_index } = req.body;
  
  try {
    const result = await pool.query(
      `UPDATE quests SET quest_name = $1, quest_type = $2, description = $3, target_value = $4,
       target_monster_id = $5, reward_egg_tier_id = $6, reward_egg_value = $7, is_active = $8, order_index = $9
       WHERE quest_id = $10 RETURNING *`,
      [quest_name, quest_type, description, target_value, target_monster_id, reward_egg_tier_id, reward_egg_value, is_active, order_index, req.params.questId]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete quest (admin)
app.delete('/api/admin/quests/:questId', requireAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM quests WHERE quest_id = $1', [req.params.questId]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all monsters (admin)
app.get('/api/admin/monsters', requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM monsters ORDER BY monster_id');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get monsters with images (admin)
app.get('/api/admin/monsters/:monsterId', requireAdmin, async (req, res) => {
  try {
    const monster = await pool.query('SELECT * FROM monsters WHERE monster_id = $1', [req.params.monsterId]);
    const evolutions = await pool.query('SELECT * FROM monster_evolutions WHERE monster_id = $1', [req.params.monsterId]);
    const images = await pool.query('SELECT * FROM monster_images WHERE monster_id = $1', [req.params.monsterId]);
    
    res.json({ ...monster.rows[0], evolutions: evolutions.rows, images: images.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update monster (admin)
app.put('/api/admin/monsters/:monsterId', requireAdmin, async (req, res) => {
  const { name, element, category, rarity, description, base_hp, base_attack, base_defense, base_speed } = req.body;
  
  try {
    const result = await pool.query(
      `UPDATE monsters SET name = $1, element = $2, category = $3, rarity = $4, description = $5,
       base_hp = $6, base_attack = $7, base_defense = $8, base_speed = $9
       WHERE monster_id = $10 RETURNING *`,
      [name, element, category, rarity, description, base_hp, base_attack, base_defense, base_speed, req.params.monsterId]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get platform revenue (admin)
app.get('/api/admin/revenue', requireAdmin, async (req, res) => {
  try {
    const total = await pool.query(
      "SELECT COALESCE(SUM(amount), 0) as total FROM platform_revenue WHERE created_at > NOW() - INTERVAL '30 days'"
    );
    const bySource = await pool.query(
      "SELECT source, SUM(amount) as total FROM platform_revenue WHERE created_at > NOW() - INTERVAL '30 days' GROUP BY source"
    );
    
    res.json({ total: total.rows[0].total, by_source: bySource.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get platform stats (admin)
app.get('/api/admin/stats', requireAdmin, async (req, res) => {
  try {
    const stats = {
      total_users: (await pool.query('SELECT COUNT(*) FROM users')).rows[0].count,
      total_merchants: (await pool.query('SELECT COUNT(*) FROM merchants')).rows[0].count,
      total_eggs_issued: (await pool.query('SELECT COUNT(*) FROM user_eggs')).rows[0].count,
      total_monsters: (await pool.query('SELECT COUNT(*) FROM user_monsters')).rows[0].count,
      total_revenue: (await pool.query("SELECT COALESCE(SUM(amount), 0) FROM platform_revenue")).rows[0].sum
    };
    res.json(stats);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// =============================================
// SCHEDULED JOBS
// =============================================

// Hatch eggs every minute
cron.schedule('* * * * *', async () => {
  try {
    await pool.query(
      "UPDATE user_eggs SET is_hatched = true, hatched_at = NOW() WHERE is_hatched = false AND hatch_at <= NOW()"
    );
    console.log('Egg hatching job completed');
  } catch (err) {
    console.error('Egg hatching job failed:', err);
  }
});

// Update streaks daily at midnight
cron.schedule('0 0 * * *', async () => {
  try {
    // Mark monsters with 0 feeds yesterday as streak -1
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];
    
    await pool.query(
      `UPDATE user_daily_streaks 
       SET streak_change = -1 
       WHERE watch_date = $1 AND ads_watched = 0`,
      [yesterdayStr]
    );
    console.log('Streak update job completed');
  } catch (err) {
    console.error('Streak update job failed:', err);
  }
});

// =============================================
// START SERVER
// =============================================

app.listen(PORT, () => {
  console.log(`HatchMe API running on port ${PORT}`);
});

module.exports = app;