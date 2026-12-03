import type { MsgKey } from '../i18n';
import { Button } from '../ui/Button';

type Banner = {
  visible: boolean;
  version?: string;
  mandatory?: boolean;
  notesAz?: string;
  notesRu?: string;
  notesEn?: string;
  status?: string;
  dot?: boolean;
};

type Props = {
  tr: (k: MsgKey) => string;
  lang: string;
  banner: Banner;
  onDismiss: () => void;
  onUpdate: () => void;
  onNotes: () => void;
};

export function UpdateBanner({ tr, lang, banner, onDismiss, onUpdate, onNotes }: Props) {
  if (!banner?.visible) return null;
  const notes =
    lang === 'ru' ? banner.notesRu : lang === 'en' ? banner.notesEn : banner.notesAz;
  return (
    <div className="update-banner" role="status">
      <span className="update-banner-ico" aria-hidden>
        ↑
      </span>
      <span className="update-banner-text">
        {tr('updateAvailable')}: v{banner.version}
        {notes ? <span className="muted"> · {notes.slice(0, 80)}</span> : null}
      </span>
      <Button type="button" variant="ghost" className="linkish" onClick={onNotes}>
        {tr('updateWhatsNew')}
      </Button>
      <Button type="button" onClick={onUpdate}>
        {tr('updateNow')}
      </Button>
      {!banner.mandatory ? (
        <Button type="button" variant="ghost" className="icon-x" onClick={onDismiss} aria-label={tr('updateDismiss')}>
          ×
        </Button>
      ) : null}
    </div>
  );
}
