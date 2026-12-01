import { CircleHelp } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import './info-tip.css';

export interface InfoTipProps {
  /** Subject of the help, read as `{label} 도움말`. */
  label: string;
  /** Set when another control should also be described by this help. */
  id?: string;
  children: ReactNode;
}

const GAP = 4;
const GUTTER = 16;

/**
 * Secondary help behind a `?`. Pointer hover and keyboard focus preview it; a press pins it.
 * Errors, disclosure scope and destructive effects stay in the visible copy.
 */
export function InfoTip({ label, id: providedId, children }: InfoTipProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const bubbleRef = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hovered || focused || pinned;

  function close() {
    setHovered(false);
    setFocused(false);
    setPinned(false);
  }

  useLayoutEffect(() => {
    const bubble = bubbleRef.current;
    if (!open || bubble === null) return;
    // The top layer keeps the bubble above a modal sheet and outside its scroll clipping.
    bubble.showPopover?.();
    const place = () => {
      const button = buttonRef.current;
      if (button === null) return;
      const anchor = button.getBoundingClientRect();
      const { width, height } = bubble.getBoundingClientRect();
      const left = Math.min(anchor.left + anchor.width / 2 - width / 2, window.innerWidth - GUTTER - width);
      const below = anchor.bottom + GAP;
      const top = below + height > window.innerHeight - GUTTER ? anchor.top - GAP - height : below;
      bubble.style.left = `${Math.max(GUTTER, left)}px`;
      bubble.style.top = `${Math.max(GUTTER, top)}px`;
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      if (bubble.isConnected) bubble.hidePopover?.();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Close only the help, not the dialog that contains it.
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!buttonRef.current?.contains(target) && !bubbleRef.current?.contains(target)) close();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open]);

  return <span className="info-tip"
    onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true); }}
    onPointerLeave={() => setHovered(false)}>
    <button ref={buttonRef} type="button" className="info-tip__button" aria-label={`${label} 도움말`}
      aria-describedby={id} aria-expanded={open}
      onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setFocused(true); }}
      onBlur={close}
      onClick={() => { if (pinned) close(); else setPinned(true); }}>
      <CircleHelp size={16} aria-hidden="true" />
    </button>
    <span ref={bubbleRef} id={id} role="tooltip" popover="manual" hidden={!open} className="info-tip__bubble">{children}</span>
  </span>;
}
