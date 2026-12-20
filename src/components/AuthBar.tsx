import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { login, logout, register, type AuthUser } from '../lib/auth';
import './auth.css';

interface AuthBarProps {
  user: AuthUser | null;
  onAuthChange: (user: AuthUser | null) => void;
}

type Mode = 'login' | 'register';

// 右上角的登入狀態列：未登入顯示訪客模式＋登入按鈕，已登入顯示帳號＋登出按鈕
export function AuthBar({ user, onAuthChange }: AuthBarProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const openDialog = () => {
    setMode('login');
    setUsername('');
    setPassword('');
    setConfirm('');
    setError('');
    setOpen(true);
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setPassword('');
    setConfirm('');
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (mode === 'register' && password !== confirm) {
      setError('兩次輸入的密碼不一致');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const submit = mode === 'login' ? login : register;
      onAuthChange(await submit(username, password));
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '發生錯誤，請稍後再試');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    onAuthChange(null);
  };

  return (
    <>
      <div className="auth-bar">
        {user ? (
          <>
            <span className="auth-status">
              👤 <strong>{user.username}</strong>
            </span>
            <button type="button" className="auth-btn auth-btn--outline" onClick={handleLogout}>
              登出
            </button>
          </>
        ) : (
          <>
            <span className="auth-status">🧭 訪客模式</span>
            <button type="button" className="auth-btn" onClick={openDialog}>
              登入
            </button>
          </>
        )}
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            className="auth-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
          >
            <motion.div
              className="auth-dialog"
              role="dialog"
              aria-modal="true"
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2 }}
            >
              <button
                type="button"
                className="auth-close"
                aria-label="關閉"
                onClick={() => setOpen(false)}
              >
                ×
              </button>

              <div className="auth-tabs">
                <button
                  type="button"
                  className={mode === 'login' ? 'is-active' : ''}
                  disabled={loading}
                  onClick={() => switchMode('login')}
                >
                  登入
                </button>
                <button
                  type="button"
                  className={mode === 'register' ? 'is-active' : ''}
                  disabled={loading}
                  onClick={() => switchMode('register')}
                >
                  註冊
                </button>
              </div>

              <p className="auth-notice">
                ⚠️ 這是練習用會員功能，請勿使用真實或常用密碼。資料只存在這個瀏覽器。
              </p>

              <form className="auth-form" onSubmit={handleSubmit}>
                <label>
                  帳號
                  <input
                    autoFocus
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    placeholder="3–20 個英數字或底線"
                    required
                  />
                </label>
                <label>
                  測試密碼
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder={mode === 'register' ? '至少 6 個字元' : ''}
                    required
                  />
                </label>
                {mode === 'register' && (
                  <label>
                    確認密碼
                    <input
                      type="password"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      autoComplete="new-password"
                      required
                    />
                  </label>
                )}

                {error && (
                  <p className="auth-error" role="alert">
                    {error}
                  </p>
                )}

                <button type="submit" className="auth-btn auth-submit" disabled={loading}>
                  {loading ? '處理中…' : mode === 'login' ? '登入' : '註冊並登入'}
                </button>
              </form>

              <p className="auth-hint">
                {mode === 'login' ? '還沒有帳號？' : '已經有帳號了？'}
                <button
                  type="button"
                  className="auth-link"
                  disabled={loading}
                  onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                >
                  {mode === 'login' ? '立即註冊' : '前往登入'}
                </button>
              </p>
              <p className="auth-hint">不登入也可以關閉視窗，以訪客模式繼續遊戲</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
