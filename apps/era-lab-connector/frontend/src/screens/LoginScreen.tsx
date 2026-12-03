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
}: Props) {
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
          />
        </label>
        <label>
          {tr('password')}
          <input
            type="password"
            autoComplete="current-password"
            value={loginForm.password}
            disabled={!!loading}
            onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
          />
        </label>
        <label>
          {tr('orgId')}
          <input
            value={loginForm.orgNo}
            inputMode="numeric"
            maxLength={6}
            disabled={!!loading}
            onChange={(e) => setLoginForm({ ...loginForm, orgNo: e.target.value.replace(/\D/g, '').slice(0, 6) })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onLogin();
            }}
          />
        </label>
        <div className="row login-actions">
          <Button type="button" disabled={!!loading} onClick={onClearOrg}>
            {tr('changeOrg')}
          </Button>
          <Button type="button" variant="primary" disabled={!!loading} onClick={onLogin}>
            {tr('signInBtn')}
          </Button>
        </div>
        <Button type="button" variant="ghost" className="linkish" disabled={!!loading} onClick={onCaptureOnly}>
          {tr('captureOnlyLink')}
        </Button>
        {msg ? <p className="warn">{msg}</p> : null}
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
        .login-card input{height:40px;border:1px solid #d5dadf;border-radius:8px;padding:0 10px;font-size:14px;font-weight:400;}
        .login-card button{height:36px;border-radius:8px;border:1px solid #d5dadf;background:#fff;padding:0 14px;cursor:pointer;}
        .login-card button.primary{background:#2980b9;color:#fff;border-color:#2980b9;font-weight:600;}
        .login-card button:disabled{opacity:.6;cursor:default;}
        .login-card .row{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0;}
        .login-card .login-actions{justify-content:flex-end;}
        .login-card .linkish{margin-top:8px;border:0;background:transparent;color:#7f8c8d;text-decoration:underline;height:auto;padding:4px 0;}
        .muted{color:#7f8c8d;font-size:12px;margin:0 0 8px;}
        .warn{background:#fff7ed;border:1px solid #fed7aa;padding:8px;border-radius:8px;color:#9a3412;}
      `}</style>
    </div>
  );
}
