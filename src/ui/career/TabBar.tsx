import { tab, type Tab } from '../../app/career.ts';

const TABS: [Tab, string][] = [['week', 'Week'], ['team', 'Team'], ['league', 'League'], ['me', 'You']];

export const TabBar = () => (
  <nav class="tabbar" aria-label="Career">
    {TABS.map(([id, name]) => <button type="button" key={id} aria-current={tab.value === id ? 'page' : undefined} onClick={() => { tab.value = id; }}>{name}</button>)}
  </nav>
);
