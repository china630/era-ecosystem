import type { Lang, MsgKey } from '../i18n';
import { Button } from '../ui/Button';

type Props = {
  tr: (k: MsgKey) => string;
  lang: Lang;
  search: string;
  setSearch: (v: string) => void;
  dateYmd: string;
  setDateYmd: (v: string) => void;
  todayYmd: string;
  onRefresh: () => void;
};

function shiftYmd(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split('-').map((x) => Number(x));
  if (!y || !m || !d) return ymd;
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export function Toolbar({ tr, lang, search, setSearch, dateYmd, setDateYmd, todayYmd, onRefresh }: Props) {
  return (
    <div className="shell-toolbar desk-toolbar">
      <input
        className="shell-toolbar__input shell-toolbar__input--search search"
        type="search"
        value={search}
        placeholder={tr('searchPh')}
        onChange={(e) => setSearch(e.target.value)}
        aria-label={tr('searchPh')}
      />
      <div className="shell-toolbar__group shell-toolbar__group--date">
        <label className="shell-toolbar__field">
          <span className="shell-toolbar__label">{tr('toolbar.date' as MsgKey)}</span>
          <input
            className="shell-toolbar__input shell-toolbar__input--date"
            type="date"
            lang={lang}
            value={dateYmd}
            onChange={(e) => setDateYmd(e.target.value)}
            aria-label={tr('toolbar.date' as MsgKey)}
          />
        </label>
        <Button type="button" variant="secondary" className="shell-toolbar__today" onClick={() => setDateYmd(todayYmd)}>
          {tr('toolbar.today' as MsgKey)}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="shell-toolbar__nav"
          aria-label="◀"
          onClick={() => setDateYmd(shiftYmd(dateYmd, -1))}
        >
          ◀
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="shell-toolbar__nav"
          aria-label="▶"
          onClick={() => setDateYmd(shiftYmd(dateYmd, 1))}
        >
          ▶
        </Button>
        <Button type="button" className="shell-toolbar__refresh" onClick={onRefresh} title={tr('refresh')} aria-label={tr('refresh')}>
          ⟳
        </Button>
      </div>
    </div>
  );
}