export const tabs = ['moves', 'statistics', 'about'] as const;
export type Tab = (typeof tabs)[number];

export function tabForKey(tab: Tab, key: string): Tab | undefined {
  const index = tabs.indexOf(tab);
  switch (key) {
    case 'ArrowLeft':
      return tabs[(index + tabs.length - 1) % tabs.length];
    case 'ArrowRight':
      return tabs[(index + 1) % tabs.length];
    case 'Home':
      return tabs[0];
    case 'End':
      return tabs[tabs.length - 1];
  }
}
