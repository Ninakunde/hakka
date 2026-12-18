// The outer frame of the app: PIN lock, crash protection, and choosing which screen to show.
import { Component, type ComponentChildren } from 'preact';
import { BackupButton } from './shared/Backup';
import { useState } from 'preact/hooks';
import { checkPin, clearPin, hasPin, setPin, validPin } from '../core/pin';
import { CitizenApp } from './citizen/CitizenApp';
import { NgoApp } from './ngo/NgoApp';
import { Layout } from './shared/components';
import { AppProvider, useApp, useRoute, type AppDeps } from './shared/useApp';

// From outside in: shared data, then PIN lock, then crash guard, then the screens.
export function App({ deps }: { deps: AppDeps }) {
  return (
    <AppProvider deps={deps}>
      <PinGate>
        <Guard>
          <Router />
        </Guard>
      </PinGate>
    </AppProvider>
  );
}

/** If a screen crashes, keep the app usable: show the error and a backup button instead of a blank page. */
class Guard extends Component<{ children: ComponentChildren }, { failed: boolean }> {
  state = { failed: false };
  componentDidCatch() {
    this.setState({ failed: true });
  }
  render() {
    return this.state.failed ? <Crashed onRetry={() => this.setState({ failed: false })} /> : this.props.children;
  }
}

// Shown after a crash. The backup button lets people save their cases.
function Crashed({ onRetry }: { onRetry: () => void }) {
  const app = useApp();
  return (
    <Layout title="Hakka">
      <p class="banner danger" role="alert">{app.tr('ui.crashed')}</p>
      <div class="row">
        <BackupButton />
        <a class="btn" href="#/" onClick={onRetry}>{app.tr('ui.back')}</a>
      </div>
    </Layout>
  );
}

// Picks a screen from the address: settings, NGO mode, or the citizen app.
function Router() {
  const [path, go] = useRoute();
  if (path === '/settings') return <Settings />;
  if (path.startsWith('/ngo')) return <NgoApp path={path} go={go} />;
  return <CitizenApp path={path} go={go} />;
}

// If a PIN is set, hide everything until it is entered correctly.
export function PinGate({ children }: { children: ComponentChildren }) {
  const app = useApp();
  const [open, setOpen] = useState(!hasPin(app.storage));
  const [pin, setPinText] = useState('');
  const [wrong, setWrong] = useState(false);
  if (open) return <>{children}</>;
  return (
    <Layout title="Hakka">
      <label class="field">
        <span>{app.tr('pin.enter')}</span>
        <input name="pin" inputMode="numeric" type="password" maxLength={4} value={pin} onInput={(e) => setPinText(e.currentTarget.value)} />
      </label>
      {wrong && <p class="banner danger" role="alert">{app.tr('pin.wrong')}</p>}
      <button
        class="btn primary"
        onClick={async () => {
          if (await checkPin(pin, app.storage)) setOpen(true);
          else setWrong(true);
        }}
      >
        {app.tr('pin.unlock')}
      </button>
    </Layout>
  );
}

// Set or remove the PIN.
function Settings() {
  const app = useApp();
  const [pin, setPinText] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const on = hasPin(app.storage);
  return (
    <Layout title={app.tr('settings.title')} back="/">
      <h2>{app.tr('pin.title')}</h2>
      <p class="small">{app.tr('pin.warning')}</p>
      {on ? (
        <button class="btn" onClick={() => (clearPin(app.storage), setMsg(app.tr('pin.removed')))}>{app.tr('pin.remove')}</button>
      ) : (
        <>
          <label class="field" for="newpin">{app.tr('pin.new')}</label>
          <input id="newpin" name="newpin" inputMode="numeric" type="password" maxLength={4} value={pin} onInput={(e) => setPinText(e.currentTarget.value)} />
          <button
            class="btn primary"
            onClick={async () => {
              if (!validPin(pin)) return setMsg(app.tr('pin.invalid'));
              await setPin(pin, app.storage);
              setMsg(app.tr('pin.set_done'));
            }}
          >
            {app.tr('pin.set')}
          </button>
        </>
      )}
      {msg && <p role="status">{msg}</p>}
    </Layout>
  );
}
