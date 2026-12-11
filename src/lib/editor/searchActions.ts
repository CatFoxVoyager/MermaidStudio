import { activateCodePane, getSearchOpener, type SearchOpenOptions } from './codeViewRegistry';

/**
 * Lazy-safe dispatcher for opening the CodeEditor search & replace bar from
 * eager host components (Sidebar, WorkspacePanel, MobileWorkspace,
 * CommandPalette, useAppShortcuts). Returns false when no CodeEditor search
 * opener is currently registered; otherwise activates the mobile Code pane
 * first (no-op on desktop) so the bar is visible before taking focus.
 */
export function openCodeSearch(options?: SearchOpenOptions): boolean {
  const opener = getSearchOpener();
  if (!opener) {
    return false;
  }
  activateCodePane();
  opener(options);
  return true;
}
