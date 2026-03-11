// HATCHME API - Part 2: Express Server

const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const JWT_SECRET = process.env.JWT_SECRET || 'hatchme-secret';
const MAX_DAILY_FEEDS = 3;
const STREAK_PAYOUTS = {1:0.0001, 2:0.0002, 3:0.0003, 4:0.00035};

// Middleware
const auth = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({error:'No token'});
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const result = await pool.query('SELECT * FROM users WHERE user_id = $1', [decoded.user_id]);
    if (!result.rows[0]) return res.status(401).json({error:'User not found'});
    req.user = result.rows[0];
    next();
  } catch { res.status(401).json({error:'Invalid token'}); }
};

// ==================== AUTH ====================

app.post('/api/auth/register', async (req, res) => {
  const { email, password, username } = req.body;
  try {
    const hash = await bcrypt.hash(password, 10);
    const code = Math.random().toString(36).substring(2,12).toUpperCase();
    const result = await pool.query(
      'INSERT INTO users (email,password_hash,username,referral_code) VALUES ($1,$2,$3,$4) RETURNING *',
      [email, hash, username, code]
    );
    const token = jwt.sign({user_id: result.rows[0].user_id}, JWT_SECRET, {expiresIn:'7d'});
    res.json({user: result.rows[0], token});
  } catch (e) { res.status(400).json({error:'Email/username exists'}); }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  if (!result.rows[0] || !await bcrypt.compare(password, result.rows[0].password_hash)) {
    return res.status(401).json({error:'Invalid credentials'});
  }
  const token = jwt.sign({user_id: result.rows[0].user_id}, JWT_SECRET, {expiresIn:'7d'});
  res.json({user: result.rows[0], token});
});

// ==================== USER ====================

app.get('/api/users/me', auth, async (req, res) => {
  res.json(req.user);
});

app.get('/api/users/wallet', auth, async (req, res) => {
  res.json({wallet_balance: req.user.wallet_balance, cashback_balance: req.user.cashback_balance});
});

app.post('/api/users/withdraw', auth, async (req, res) => {
  const { amount } = req.body;
  if (req.user.cashback_balance < amount) return res.status(400).json({error:'Insufficient'});
  await pool.query(
    'UPDATE users SET cashback_balance = cashback_balance - $1, wallet_balance = wallet_balance + $1 WHERE user_id = $2',
    [amount, req.user.user_id]
  );
  res.json({success:true});
});

// ==================== EGGS ====================

app.get('/api/eggs', auth, async (req, res) => {
  const result = await pool.query(
    'SELECT e.*, t.tier_name FROM user_eggs e JOIN egg_tiers t ON e.tier_id = t.tier_id WHERE e.user_id = $1 ORDER BY e.created_at DESC',
    [req.user.user_id]
  );
  res.json(result.rows);
});

app.post('/api/eggs/:eggId/hatch', auth, async (req, res) => {
  const egg = await pool.query('SELECT * FROM user_eggs WHERE egg_id = $1 AND user_id = $2', [req.params.eggId, req.user.user_id]);
  if (!egg.rows[0]) return res.status(404).json({error:'Not found'});
  if (egg.rows[0].is_hatched) return res.status(400).json({error:'Already hatched'});
  if (new Date(egg.rows[0].hatch_at) > new Date()) return res.status(400).json({error:'Not ready'});
  
  // Random cashback
  const tier = await pool.query('SELECT * FROM egg_tiers WHERE tier_id = $1', [egg.rows[0].tier_id]);
  const cashback = Math.random() * (tier.rows[0].max_value - tier.rows[0].min_value) + tier.rows[0].min_value;
  
  // Random monster
  const monster = await pool.query('SELECT monster_id FROM monsters ORDER BY RANDOM() LIMIT 1');
  
  await pool.query('UPDATE user_eggs SET is_hatched = true, hatched_at = NOW(), cashback_amount = $1 WHERE egg_id = $2', [cashback, req.params.eggId]);
  await pool.query('INSERT INTO user_monsters (user_id, monster_id) VALUES ($1, $2)', [req.user.user_id, monster.rows[0].monster_id]);
  
  res.json({success:true, cashback_amount: cashback, monster_id: monster.rows[0].monster_id});
});

app.post('/api/eggs/:eggId/unlock', auth, async (req, res) => {
  const { user_monster_id } = req.body;
  const egg = await pool.query('SELECT * FROM user_eggs WHERE egg_id = $1 AND user_id = $2', [req.params.eggId, req.user.user_id]);
  if (!egg.rows[0] || !egg.rows[0].is_hatched || egg.rows[0].cashback_unlocked) {
    return res.status(400).json({error:'Egg not ready'});
  }
  
  const monster = await pool.query('SELECT * FROM user_monsters WHERE user_monster_id = $1 AND user_id = $2', [user_monster_id, req.user.user_id]);
  if (!monster.rows[0]) return res.status(404).json({error:'Monster not found'});
  
  const payout = STREAK_PAYOUTS[monster.rows[0].streak_stage] || 0.0001;
  const unlockAmount = egg.rows[0].cashback_amount * payout;
  
  await pool.query('UPDATE user_eggs SET cashback_unlocked = true WHERE egg_id = $1', [req.params.eggId]);
  await pool.query('UPDATE users SET cashback_balance = cashback_balance + $1 WHERE user_id = $2', [unlockAmount, req.user.user_id]);
  await pool.query('UPDATE user_monsters SET total_fed_count = total_fed_count + 1, last_fed_at = NOW() WHERE user_monster_id = $1', [user_monster_id]);
  
  // Log streak
  const today = new Date().toISOString().split('T')[0];
  await pool.query(
    `INSERT INTO user_daily_streaks (user_monster_id, watch_date, ads_watched, streak_change) VALUES ($1,$2,1,1)
     ON CONFLICT (user_monster_id, watch_date) DO UPDATE SET ads_watched = user_daily_streaks.ads_watched + 1`,
    [user_monster_id, today]
  );
  
  res.json({success:true, unlock_amount: unlockAmount});
});

// ==================== MONSTERS ====================

app.get('/api/monsters', auth, async (req, res) => {
  const result = await pool.query(
    'SELECT um.*, m.name, m.element, m.category, m.rarity FROM user_monsters um JOIN monsters m ON um.monster_id = m.monster_id WHERE um.user_id = $1',
    [req.user.user_id]
  );
  res.json(result.rows);
});

app.post('/api/monsters/:monsterId/feed', auth, async (req, res) => {
  const monster = await pool.query('SELECT * FROM user_monsters WHERE user_monster_id = $1 AND user_id = $2', [req.params.monsterId, req.user.user_id]);
  if (!monster.rows[0]) return res.status(404).json({error:'Not found'});
  
  const today = new Date().toISOString().split('T')[0];
  const feeds = await pool.query('SELECT feeds_completed FROM user_daily_streaks WHERE user_monster_id = $1 AND watch_date = $2', [req.params.monsterId, today]);
  if (feeds.rows[0]?.feeds_completed >= MAX_DAILY_FEEDS) {
    return res.status(400).json({error:'Daily limit reached'});
  }
  
  res.json({success:true, ad_config: {reward_callback: '/api/ads/rewarded'}, feeds_remaining: MAX_DAILY_FEEDS - (feeds.rows[0]?.feeds_completed || 0)});
});

// ==================== QUESTS ====================

app.get('/api/quests', auth, async (req, res) => {
  const result = await pool.query(
    'SELECT q.*, up.current_progress, up.is_completed, up.is_claimed FROM quests q LEFT JOIN user_quest_progress up ON q.quest_id = up.quest_id AND up.user_id = $1 WHERE q.is_active = true ORDER BY q.order_index',
    [req.user.user_id]
  );
  res.json(result.rows);
});

app.post('/api/quests/:questId/claim', auth, async (req, res) => {
  const quest = await pool.query(
    'SELECT q.*, up.is_completed, up.is_claimed FROM quests q JOIN user_quest_progress up ON q.quest_id = up.quest_id WHERE q.quest_id = $1 AND up.user_id = $2',
    [req.params.questId, req.user.user_id]
  );
  if (!quest.rows[0] || !quest.rows[0].is_completed || quest.rows[0].is_claimed) {
    return res.status(400).json({error:'Cannot claim'});
  }
  
  await pool.query(
    'INSERT INTO user_eggs (user_id, tier_id, egg_value, hatch_at, quest_id) VALUES ($1, $2, $3, NOW() + INTERVAL \'72 hours\', $4)',
    [req.user.user_id, quest.rows[0].reward_egg_tier_id, quest.rows[0].reward_value, quest.rows[0].quest_id]
  );
  await pool.query('UPDATE user_quest_progress SET is_claimed = true WHERE user_id = $1 AND quest_id = $2', [req.user.user_id, req.params.questId]);
  
  res.json({success:true});
});

// ==================== ADS ====================

app.post('/api/ads/rewarded', auth, async (req, res) => {
  const { user_monster_id } = req.body;
  const today = new Date().toISOString().split('T')[0];
  
  await pool.query(
    'INSERT INTO ad_watch_history (user_id, user_monster_id, ad_network) VALUES ($1, $2, $3)',
    [req.user.user_id, user_monster_id, 'admob']
  );
  await pool.query(
    `INSERT INTO user_daily_streaks (user_monster_id, watch_date, ads_watched, feeds_completed, streak_change) VALUES ($1,$2,1,1,1)
     ON CONFLICT (user_monster_id, watch_date) DO UPDATE SET ads_watched = user_daily_streaks.ads_watched + 1, feeds_completed = user_daily_streaks.feeds_completed + 1`,
    [user_monster_id, today]
  );
  
  res.json({success:true});
});

// ==================== MERCHANT ====================

app.post('/api/merchants/register', async (req, res) => {
  const { email, password, merchant_name } = req.body;
  const hash = await bcrypt.hash(password, 10);
  const result = await pool.query('INSERT INTO merchants (email,password_hash,merchant_name) VALUES ($1,$2,$3) RETURNING *', [email, hash, merchant_name]);
  const token = jwt.sign({merchant_id: result.rows[0].merchant_id}, JWT_SECRET, {expiresIn:'30d'});
  res.json({merchant: result.rows[0], token});
});

app.post('/api/merchants/login', async (req, res) => {
  const { email, password } = req.body;
  const result = await pool.query('SELECT * FROM merchants WHERE email = $1', [email]);
  if (!result.rows[0] || !await bcrypt.compare(password, result.rows[0].password_hash)) {
    return res.status(401).json({error:'Invalid'});
  }
  const token = jwt.sign({merchant_id: result.rows[0].merchant_id}, JWT_SECRET, {expiresIn:'30d'});
  res.json({merchant: result.rows[0], token});
});

const merchantAuth = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({error:'No token'});
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const result = await pool.query('SELECT * FROM merchants WHERE merchant_id = $1', [decoded.merchant_id]);
    req.merchant = result.rows[0];
    next();
  } catch { res.status(401).json({error:'Invalid'}); }
};

app.get('/api/merchants/balance', merchantAuth, async (req, res) => {
  res.json({credit_balance: req.merchant.credit_balance});
});

app.post('/api/merchants/topup', merchantAuth, async (req, res) => {
  const { amount } = req.body;
  await pool.query('UPDATE merchants SET credit_balance = credit_balance + $1 WHERE merchant_id = $2', [amount, req.merchant.merchant_id]);
  res.json({success:true});
});

app.post('/api/merchants/issue-egg', merchantAuth, async (req, res) => {
  const { user_id, tier_id, egg_value } = req.body;
  const tier = await pool.query('SELECT * FROM egg_tiers WHERE tier_id = $1', [tier_id]);
  const credit = egg_value * (1 - tier.rows[0].deduction_pct / 100);
  
  if (req.merchant.credit_balance < credit) return res.status(400).json({error:'Insufficient credit'});
  
  await pool.query('UPDATE merchants SET credit_balance = credit_balance - $1 WHERE merchant_id = $2', [credit, req.merchant.merchant_id]);
  const egg = await pool.query(
    'INSERT INTO user_eggs (user_id, tier_id, egg_value, hatch_at, purchased_from_merchant_id) VALUES ($1,$2,$3,NOW() + INTERVAL \'72 hours\',$4) RETURNING *',
    [user_id, tier_id, egg_value, req.merchant.merchant_id]
  );
  
  await pool.query('INSERT INTO merchant_transactions (merchant_id, transaction_type, amount) VALUES ($1,\'egg_issued\',$2)', [req.merchant.merchant_id, -credit]);
  
  res.json({success:true, egg: egg.rows[0]});
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`HatchMe API running on port ${PORT}`));

module.exports = app;