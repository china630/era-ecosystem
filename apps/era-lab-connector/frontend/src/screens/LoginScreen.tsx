import { useCallback, useState, type KeyboardEvent } from 'react';
import type { MsgKey } from '../i18n';
import { Button } from '../ui/Button';

type Props = {
  tr: (k: MsgKey) => string;
  version: string;
  loading?: boolean;
  loginForm: { login: string; password: string; orgNo: string };
  setLoginForm: (f: { login: string; password: string; orgNo: string }) => void;
  msg: string;
  onLogin: () => void;
  onClearOrg: () => void;
  onCaptureOnly: () => void;
  /** Resolve clinic API URL from control plane when org code is complete. */
  onResolveOrg?: (orgNo: string) => void | Promise<void>;
  resolveHint?: string;
};

export function LoginScreen({
  tr,
  version,
  loading,
  loginForm,
  setLoginForm,
  msg,
  onLogin,
  onClearOrg,
  onCaptureOnly,
  onResolveOrg,
  resolveHint,
}: Props) {
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  const maybeResolveOrg = useCallback(
    (orgNo: string) => {
      if (orgNo.length === 6 && onResolveOrg) void onResolveOrg(orgNo);
    },
    [onResolveOrg],
  );

  const syncCapsLock = useCallback((e: KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  }, []);

  const handleEnterSubmit = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      syncCapsLock(e);
      if (e.key === 'Enter' && !loading) {
        e.preventDefault();
        onLogin();
      }
    },
    [loading, onLogin, syncCapsLock],
  );

  return (
    <div className="login-shell">
      <section className="login-card">
        <div className="login-brand">ERA</div>
        <h1>{tr('signIn')}</h1>
        <p className="muted">Lab Connector v{version}</p>
        {loading ? <p className="muted">…</p> : null}
        <label>
          {tr('username')}
          <input
            value={loginForm.login}
            autoComplete="username"
            disabled={!!loading}
            onChange={(e) => setLoginForm({ ...loginForm, login: e.target.value })}
            onKeyDown={handleEnterSubmit}
          />
        </label>
        <label>
          {tr('password')}
          <span className="password-row">
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={loginForm.password}
              disabled={!!loading}
              onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
              onKeyDown={handleEnterSubmit}
              onKeyUp={syncCapsLock}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="password-toggle"
              disabled={!!loading}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? tr('eyeHide') : tr('eyeShow')}
            </Button>
          </span>
          {capsLockOn ? <span className="caps-hint">{tr('capsLockOn')}</span> : null}
        </label>
        <label>
          {tr('orgId')}
          <input
            value={loginForm.orgNo}
            inputMode="numeric"
            maxLength={6}
            disabled={!!loading}
            onChange={(e) => {
              const orgNo = e.target.value.replace(/\D/g, '').slice(0, 6);
              setLoginForm({ ...loginForm, orgNo });
              if (orgNo.length === 6) maybeResolveOrg(orgNo);
            }}
            onBlur={() => maybeResolveOrg(loginForm.orgNo)}
            onKeyDown={handleEnterSubmit}
          />
        </label>
        {resolveHint ? <p className="muted login-resolve-hint">{resolveHint}</p> : null}
        {msg ? <p className="warn login-error" role="status">{msg}</p> : null}
        <div className="login-actions-stack">
          <Button type="button" variant="primary" className="login-sign-in" disabled={!!loading} onClick={onLogin}>
            {tr('signInBtn')}
          </Button>
          <Button type="button" variant="ghost" className="login-change-org" disabled={!!loading} onClick={onClearOrg}>
            {tr('changeOrg')}
          </Button>
        </div>
        <Button type="button" variant="ghost" className="capture-only-link" disabled={!!loading} onClick={onCaptureOnly}>
          {tr('captureOnlyLink')}
        </Button>
      </section>
      <style>{`
        .login-shell{
          display:flex;align-items:center;justify-content:center;
          min-height:100vh;width:100%;
          background:linear-gradient(160deg,#d6e6f2 0%,#ebedf0 45%,#e8eef3 100%);
          padding:24px;box-sizing:border-box;
        }
        .login-card{
          width:min(400px,100%);background:#fff;border:1px solid #d5dadf;
          border-radius:16px;box-shadow:0 8px 24px rgb(0 0 0 / .08);padding:28px 24px;
        }
        .login-brand{font-size:28px;font-weight:800;color:#2980b9;letter-spacing:.04em;}
        .login-card h1{margin:8px 0 4px;font-size:22px;color:#34495e;}
        .login-card label{display:flex;flex-direction:column;gap:4px;margin:10px 0;color:#34495e;font-weight:600;}
        .login-card input{height:40px;border:1px solid #d5dadf;border-radius:8px;padding:0 10px;font-size:14px;font-weight:400;box-sizing:border-box;width:100%;}
        .password-row{display:flex;gap:6px;align-items:stretch;}
        .password-row input{flex:1;min-width:0;}
        .password-toggle{
          flex:0 0 auto;height:40px;padding:0 10px;border:1px solid #d5dadf;border-radius:8px;
          background:#f4f6f8;color:#34495e;font-size:12px;font-weight:600;cursor:pointer;
        }
        .password-toggle:disabled{opacity:.6;cursor:default;}
        .caps-hint{font-size:12px;font-weight:500;color:#9a3412;margin-top:2px;}
        .login-actions-stack{display:flex;flex-direction:column;gap:8px;margin:12px 0;}
        .login-change-org{
          align-self:flex-start;font-weight:500;text-decoration:underline;color:#7f8c8d;
          min-height:auto;padding:0.25rem 0;
        }
        .login-sign-in{width:100%;min-height:40px;font-weight:600;}
        .capture-only-link{
          margin-top:8px;width:100%;justify-content:flex-start;
          color:#7f8c8d;text-decoration:underline;min-height:auto;padding:4px 0;font-weight:500;
        }
        .muted{color:#7f8c8d;font-size:12px;margin:0 0 8px;}
        .warn{background:#fff7ed;border:1px solid #fed7aa;padding:8px;border-radius:8px;color:#9a3412;}
        .login-error{margin:4px 0 0;font-size:13px;font-weight:500;}
      `}</style>
    </div>
  );
}