// =============================================
// HATCHME FRONTEND - React App Structure
// =============================================

import React, { useState, useEffect, createContext, useContext } from 'react';
import { BrowserRouter, Routes, Route, Link, Navigate, useNavigate } from 'react-router-dom';
import axios from 'axios';
import './App.css';

// =============================================
// API CONFIG
// =============================================
const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:3000/api';

const api = axios.create({
  baseURL: API_BASE,
});

// Add auth token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('hatchme_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// =============================================
// AUTH CONTEXT
// =============================================
const AuthContext = createContext(null);

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('hatchme_token');
    if (token) {
      api.get('/users/me')
        .then(res => setUser(res.data))
        .catch(() => localStorage.removeItem('hatchme_token'))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('hatchme_token', res.data.token);
    setUser(res.data.user);
    return res.data;
  };

  const register = async (data) => {
    const res = await api.post('/auth/register', data);
    localStorage.setItem('hatchme_token', res.data.token);
    setUser(res.data.user);
    return res.data;
  };

  const logout = () => {
    localStorage.removeItem('hatchme_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

const useAuth = () => useContext(AuthContext);

// =============================================
// COMPONENTS
// =============================================

// Header Component
function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="header">
      <div className="header-logo">
        <span className="logo-egg">🥚</span>
        <span className="logo-text">HatchMe</span>
      </div>
      {user && (
        <div className="header-stats">
          <div className="stat">
            <span className="stat-label">Wallet</span>
            <span className="stat-value">${user.wallet_balance?.toFixed(2) || '0.00'}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Cashback</span>
            <span className="stat-value cashback">${user.cashback_balance?.toFixed(2) || '0.00'}</span>
          </div>
        </div>
      )}
      <div className="header-actions">
        {user ? (
          <>
            <Link to="/profile" className="btn-icon">👤</Link>
            <button onClick={() => { logout(); navigate('/login'); }} className="btn-icon">🚪</button>
          </>
        ) : (
          <Link to="/login" className="btn-primary">Login</Link>
        )}
      </div>
    </header>
  );
}

// Navigation Component
function Navigation() {
  return (
    <nav className="navigation">
      <Link to="/" className="nav-link">🏠 Home</Link>
      <Link to="/monsters" className="nav-link">🐲 Monsters</Link>
      <Link to="/eggs" className="nav-link">🥚 Eggs</Link>
      <Link to="/quests" className="nav-link">📜 Quests</Link>
      <Link to="/wallet" className="nav-link">💰 Wallet</Link>
    </nav>
  );
}

// Login Page
function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    }
  };

  return (
    <div className="page login-page">
      <div className="card login-card">
        <h1>🥚 HatchMe</h1>
        <p>Login to your account</p>
        {error && <div className="error-message">{error}</div>}
        <form onSubmit={handleSubmit}>
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />
          <button type="submit" className="btn-primary full-width">Login</button>
        </form>
        <p className="register-link">
          Don't have an account? <Link to="/register">Register</Link>
        </p>
      </div>
    </div>
  );
}

// Register Page
function RegisterPage() {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    username: '',
    phone: '',
    referral_code: ''
  });
  const [error, setError] = useState('');
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await register(formData);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed');
    }
  };

  return (
    <div className="page register-page">
      <div className="card register-card">
        <h1>🥚 Join HatchMe</h1>
        <p>Create your account</p>
        {error && <div className="error-message">{error}</div>}
        <form onSubmit={handleSubmit}>
          <input
            type="email"
            placeholder="Email"
            value={formData.email}
            onChange={e => setFormData({...formData, email: e.target.value})}
            required
          />
          <input
            type="password"
            placeholder="Password"
            value={formData.password}
            onChange={e => setFormData({...formData, password: e.target.value})}
            required
          />
          <input
            type="text"
            placeholder="Username"
            value={formData.username}
            onChange={e => setFormData({...formData, username: e.target.value})}
            required
          />
          <input
            type="tel"
            placeholder="Phone (optional)"
            value={formData.phone}
            onChange={e => setFormData({...formData, phone: e.target.value})}
          />
          <input
            type="text"
            placeholder="Referral Code (optional)"
            value={formData.referral_code}
            onChange={e => setFormData({...formData, referral_code: e.target.value})}
          />
          <button type="submit" className="btn-primary full-width">Register</button>
        </form>
        <p className="login-link">
          Already have an account? <Link to="/login">Login</Link>
        </p>
      </div>
    </div>
  );
}

// Home Page
function HomePage() {
  const [eggs, setEggs] = useState([]);
  const [monsters, setMonsters] = useState([]);
  const [quests, setQuests] = useState([]);
  const { user } = useAuth();

  useEffect(() => {
    api.get('/eggs').then(res => setEggs(res.data));
    api.get('/monsters').then(res => setMonsters(res.data));
    api.get('/quests').then(res => setQuests(res.data));
  }, []);

  const readyToHatch = eggs.filter(e => e.is_hatched === false && new Date(e.hatch_at) <= new Date());
  const hatchableEggs = eggs.filter(e => e.is_hatched === false && new Date(e.hatch_at) > new Date());
  const hatchedEggs = eggs.filter(e => e.is_hatched === true && !e.cashback_unlocked);

  return (
    <div className="page home-page">
      <div className="welcome-banner">
        <h2>Welcome back, {user?.username}! 👋</h2>
        <p>Collect monsters, hatch eggs, and earn cashback!</p>
      </div>

      {/* Quick Stats */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">🥚</div>
          <div className="stat-info">
            <span className="stat-value">{eggs.length}</span>
            <span className="stat-label">Total Eggs</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">🐲</div>
          <div className="stat-info">
            <span className="stat-value">{monsters.length}</span>
            <span className="stat-label">Monsters</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">💰</div>
          <div className="stat-info">
            <span className="stat-value">${user?.cashback_balance?.toFixed(2) || '0.00'}</span>
            <span className="stat-label">Cashback</span>
          </div>
        </div>
      </div>

      {/* Ready to Hatch */}
      {readyToHatch.length > 0 && (
        <div className="section">
          <h3>🎉 Ready to Hatch!</h3>
          <div className="egg-grid">
            {readyToHatch.map(egg => (
              <EggCard key={egg.egg_id} egg={egg} onHatch={() => {}} />
            ))}
          </div>
        </div>
      )}

      {/* Hatched - Cashback Ready */}
      {hatchedEggs.length > 0 && (
        <div className="section">
          <h3>💎 Cashback Ready to Unlock!</h3>
          <div className="egg-grid">
            {hatchedEggs.map(egg => (
              <EggCard key={egg.egg_id} egg={egg} showUnlock />
            ))}
          </div>
        </div>
      )}

      {/* Active Quests */}
      <div className="section">
        <h3>📜 Active Quests</h3>
        <div className="quest-list">
          {quests.slice(0, 3).map(quest => (
            <QuestCard key={quest.quest_id} quest={quest} />
          ))}
        </div>
        <Link to="/quests" className="btn-secondary">View All Quests</Link>
      </div>

      {/* Monster Collection Preview */}
      {monsters.length > 0 && (
        <div className="section">
          <h3>🐲 Your Monsters</h3>
          <div className="monster-scroll">
            {monsters.slice(0, 6).map(monster => (
              <MonsterCard key={monster.user_monster_id} monster={monster} compact />
            ))}
          </div>
          <Link to="/monsters" className="btn-secondary">View All Monsters</Link>
        </div>
      )}
    </div>
  );
}

// Egg Card Component
function EggCard({ egg, onHatch, showUnlock }) {
  const [hatching, setHatching] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  const handleHatch = async () => {
    setHatching(true);
    try {
      await api.post(`/eggs/${egg.egg_id}/hatch`);
      onHatch();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to hatch');
    }
    setHatching(false);
  };

  const handleUnlock = async (userMonsterId) => {
    setUnlocking(true);
    try {
      await api.post(`/eggs/${egg.egg_id}/unlock`, { user_monster_id: userMonsterId });
      alert('Cashback unlocked!');
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to unlock');
    }
    setUnlocking(false);
  };

  const getTimeRemaining = () => {
    const diff = new Date(egg.hatch_at) - new Date();
    if (diff <= 0) return 'Ready!';
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${mins}m`;
  };

  return (
    <div className={`egg-card tier-${egg.tier_name?.toLowerCase()}`}>
      <div className="egg-icon">
        {egg.is_hatched ? '🐣' : '🥚'}
      </div>
      <div className="egg-info">
        <span className="egg-tier">{egg.tier_name} Egg</span>
        <span className="egg-value">${egg.egg_value?.toFixed(2)}</span>
        {!egg.is_hatched && (
          <span className="egg-timer">{getTimeRemaining()}</span>
        )}
        {egg.is_hatched && !egg.cashback_unlocked && (
          <span className="egg-cashback">+${egg.cashback_amount?.toFixed(2)} cashback</span>
        )}
      </div>
      {egg.is_hatched === false && new Date(egg.hatch_at) <= new Date() && (
        <button onClick={handleHatch} disabled={hatching} className="btn-primary">
          {hatching ? 'Hatching...' : 'Hatch!'}
        </button>
      )}
      {showUnlock && egg.is_hatched && !egg.cashback_unlocked && (
        <button onClick={() => handleUnlock()} disabled={unlocking} className="btn-success">
          {unlocking ? 'Unlocking...' : 'Unlock Cashback'}
        </button>
      )}
    </div>
  );
}

// Quest Card Component
function QuestCard({ quest }) {
  const [claiming, setClaiming] = useState(false);
  const progress = quest.current_progress || 0;
  const percent = Math.min(100, (progress / quest.target_value) * 100);

  const handleClaim = async () => {
    setClaiming(true);
    try {
      await api.post(`/quests/${quest.quest_id}/claim`);
      alert('Reward claimed!');
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to claim');
    }
    setClaiming(false);
  };

  return (
    <div className={`quest-card ${quest.is_completed ? 'completed' : ''} ${quest.is_claimed ? 'claimed' : ''}`}>
      <div className="quest-icon">
        {quest.quest_type === 'feed_monster' && '🍖'}
        {quest.quest_type === 'invite_friends' && '👥'}
        {quest.quest_type === 'spending' && '🛒'}
        {quest.quest_type === 'monster_collection' && '🐲'}
      </div>
      <div className="quest-info">
        <h4>{quest.quest_name}</h4>
        <p>{quest.description}</p>
        <div className="quest-progress">
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${percent}%` }}></div>
          </div>
          <span className="progress-text">{progress} / {quest.target_value}</span>
        </div>
      </div>
      {quest.is_completed && !quest.is_claimed && (
        <button onClick={handleClaim} disabled={claiming} className="btn-claim">
          {claiming ? 'Claiming...' : `Claim $${quest.reward_egg_value}`}
        </button>
      )}
      {quest.is_claimed && <span className="claimed-badge">✓ Claimed</span>}
    </div>
  );
}

// Monster Card Component
function MonsterCard({ monster, compact }) {
  const elementIcons = {
    Fire: '🔥',
    Water: '💧',
    Wind: '🌪️',
    Earth: '🌍',
    Shadow: '👻'
  };

  return (
    <div className={`monster-card ${compact ? 'compact' : ''} element-${monster.element?.toLowerCase()}`}>
      <div className="monster-avatar">
        {elementIcons[monster.element] || '🐲'}
      </div>
      {!compact && (
        <>
          <div className="monster-name">{monster.name}</div>
          <div className="monster-details">
            <span className="monster-element">{elementIcons[monster.element]} {monster.element}</span>
            <span className="monster-rarity">{monster.rarity}</span>
          </div>
          <div className="monster-streak">
            <span className="streak-flames">🔥{'🔥'.repeat(Math.min(monster.streak_stage, 4))}</span>
            <span className="streak-stage">Stage {monster.streak_stage}</span>
          </div>
          <div className="monster-stats">
            <div>Level {monster.level || 1}</div>
            <div>Streak: {monster.current_streak} days</div>
          </div>
        </>
      )}
      {compact && (
        <div className="monster-name-compact">{monster.name}</div>
      )}
    </div>
  );
}

// Monsters Page
function MonstersPage() {
  const [monsters, setMonsters] = useState([]);
  const [selectedMonster, setSelectedMonster] = useState(null);

  useEffect(() => {
    api.get('/monsters').then(res => setMonsters(res.data));
  }, []);

  return (
    <div className="page monsters-page">
      <h2>🐲 Your Monster Collection</h2>
      <p>{monsters.length} monsters collected</p>
      
      <div className="monster-grid">
        {monsters.map(monster => (
          <div key={monster.user_monster_id} onClick={() => setSelectedMonster(monster)}>
            <MonsterCard monster={monster} />
          </div>
        ))}
      </div>

      {monsters.length === 0 && (
        <div className="empty-state">
          <p>No monsters yet! Hatch some eggs to get started.</p>
          <Link to="/eggs" className="btn-primary">View Eggs</Link>
        </div>
      )}

      {/* Monster Detail Modal */}
      {selectedMonster && (
        <div className="modal" onClick={() => setSelectedMonster(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <button className="close-btn" onClick={() => setSelectedMonster(null)}>×</button>
            <MonsterCard monster={selectedMonster} />
            
            <div className="monster-actions">
              <button className="btn-primary">Feed Monster 🐟</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Eggs Page
function EggsPage() {
  const [eggs, setEggs] = useState([]);

  useEffect(() => {
    api.get('/eggs').then(res => setEggs(res.data));
  }, []);

  const activeEggs = eggs.filter(e => !e.is_hatched);
  const hatchedEggs = eggs.filter(e => e.is_hatched);

  return (
    <div className="page eggs-page">
      <h2>🥚 Your Eggs</h2>
      
      {activeEggs.length > 0 && (
        <div className="section">
          <h3>Incubating</h3>
          <div className="egg-grid">
            {activeEggs.map(egg => (
              <EggCard key={egg.egg_id} egg={egg} onHatch={() => {}} />
            ))}
          </div>
        </div>
      )}

      {hatchedEggs.length > 0 && (
        <div className="section">
          <h3>Hatched</h3>
          <div className="egg-grid">
            {hatchedEggs.map(egg => (
              <EggCard key={egg.egg_id} egg={egg} showUnlock />
            ))}
          </div>
        </div>
      )}

      {eggs.length === 0 && (
        <div className="empty-state">
          <p>No eggs yet! Buy from a merchant or complete quests.</p>
        </div>
      )}
    </div>
  );
}

// Quests Page
function QuestsPage() {
  const [quests, setQuests] = useState([]);
  const [progress, setProgress] = useState([]);

  useEffect(() => {
    api.get('/quests').then(res => setQuests(res.data));
    api.get('/quests/progress').then(res => setProgress(res.data));
  }, []);

  return (
    <div className="page quests-page">
      <h2>📜 Quests</h2>
      <div className="quest-list">
        {quests.map(quest => (
          <QuestCard key={quest.quest_id} quest={quest} />
        ))}
      </div>
    </div>
  );
}

// Wallet Page
function WalletPage() {
  const [wallet, setWallet] = useState({ wallet_balance: 0, cashback_balance: 0 });
  const [withdrawAmount, setWithdrawAmount] = useState('');

  useEffect(() => {
    api.get('/users/wallet').then(res => setWallet(res.data));
  }, []);

  const handleWithdraw = async () => {
    const amount = parseFloat(withdrawAmount);
    if (amount > wallet.cashback_balance) {
      alert('Insufficient balance');
      return;
    }
    try {
      await api.post('/users/withdraw', { amount });
      alert('Withdrawal successful!');
      setWithdrawAmount('');
      const res = await api.get('/users/wallet');
      setWallet(res.data);
    } catch (err) {
      alert(err.response?.data?.error || 'Withdrawal failed');
    }
  };

  return (
    <div className="page wallet-page">
      <h2>💰 Wallet</h2>
      
      <div className="balance-cards">
        <div className="balance-card">
          <span className="balance-label">Wallet Balance</span>
          <span className="balance-value">${wallet.wallet_balance?.toFixed(2) || '0.00'}</span>
        </div>
        <div className="balance-card cashback">
          <span className="balance-label">Cashback Balance</span>
          <span className="balance-value">${wallet.cashback_balance?.toFixed(2) || '0.00'}</span>
        </div>
      </div>

      <div className="withdraw-section">
        <h3>Withdraw Cashback</h3>
        <div className="withdraw-form">
          <input
            type="number"
            placeholder="Amount"
            value={withdrawAmount}
            onChange={e => setWithdrawAmount(e.target.value)}
            min="1"
            max={wallet.cashback_balance}
          />
          <button onClick={handleWithdraw} className="btn-primary">Withdraw</button>
        </div>
      </div>
    </div>
  );
}

// Profile Page
function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="page profile-page">
      <div className="profile-header">
        <div className="avatar">👤</div>
        <h2>{user?.username}</h2>
        <p>{user?.email}</p>
        <p className="referral-code">Your Code: {user?.referral_code}</p>
      </div>

      <div className="profile-stats">
        <div className="stat">
          <span className="label">Verified</span>
          <span className="value">{user?.is_verified ? '✓ Yes' : '✗ No'}</span>
        </div>
        <div className="stat">
          <span className="label">Wallet</span>
          <span className="value">${user?.wallet_balance?.toFixed(2)}</span>
        </div>
        <div className="stat">
          <span className="label">Cashback</span>
          <span className="value">${user?.cashback_balance?.toFixed(2)}</span>
        </div>
      </div>

      <button onClick={() => { logout(); navigate('/login'); }} className="btn-danger">
        Logout
      </button>
    </div>
  );
}

// Protected Route Wrapper
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) return <div className="loading">Loading...</div>;
  if (!user) return <Navigate to="/login" />;

  return children;
}

// =============================================
// MAIN APP
// =============================================

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="app">
          <Header />
          <Navigation />
          <main className="main-content">
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              
              <Route path="/" element={
                <ProtectedRoute>
                  <HomePage />
                </ProtectedRoute>
              } />
              <Route path="/monsters" element={
                <ProtectedRoute>
                  <MonstersPage />
                </ProtectedRoute>
              } />
              <Route path="/eggs" element={
                <ProtectedRoute>
                  <EggsPage />
                </ProtectedRoute>
              } />
              <Route path="/quests" element={
                <ProtectedRoute>
                  <QuestsPage />
                </ProtectedRoute>
              } />
              <Route path="/wallet" element={
                <ProtectedRoute>
                  <WalletPage />
                </ProtectedRoute>
              } />
              <Route path="/profile" element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              } />
            </Routes>
          </main>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;