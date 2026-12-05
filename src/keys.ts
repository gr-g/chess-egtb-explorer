export interface Shortcuts {
  editorLocked(): boolean;
  cancelPromotion(): void;
  step(delta: number): void;
  first(): void;
  last(): void;
  flip(): void;
  toggleMode(): void;
  setTurn(color: 'white' | 'black'): void;
}

export function bindKeys(actions: Shortcuts): void {
  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing) return;
    if (actions.editorLocked()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        actions.cancelPromotion();
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
      return;
    if (
      event.target instanceof Element &&
      event.target.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
      )
    )
      return;
    if (
      event.target instanceof Element &&
      event.target.closest('[role=tablist]') &&
      ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
    )
      return;
    switch (event.key.toLowerCase()) {
      case 'arrowleft':
        actions.step(-1);
        break;
      case 'arrowright':
        actions.step(1);
        break;
      case 'home':
        actions.first();
        break;
      case 'end':
        actions.last();
        break;
      case 'f':
        actions.flip();
        break;
      case 'e':
        actions.toggleMode();
        break;
      case 'w':
        actions.setTurn('white');
        break;
      case 'b':
        actions.setTurn('black');
        break;
      default:
        return;
    }
    event.preventDefault();
  });
}
