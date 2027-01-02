/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/context-menu.tsx
 * Purpose: A menu that behaves as a desktop one does, from the mouse and from
 *          the keyboard alike: the menu bar's menus, and the right-click
 *          menus of the canvas and the Explorer. The keyboard path is not an afterthought,
 *          because a menu reachable only by right-click shuts out anyone who
 *          does not use a mouse. Generic over its items, so its opener says
 *          what the menu holds and nothing here knows about files.
 * Description: A fixed-position `role="menu"` of `role="menuitem"` buttons and
 *              links, and of switches with a tick, nested one level per submenu. Focus moves into the menu when it
 *              opens. ↑/↓ move (wrapping), Home/End jump, → or Enter opens a
 *              submenu, ← or Escape closes one, Escape at the top closes the
 *              menu, and Enter or a click chooses. A pointer-down anywhere
 *              outside the menu and the button that opened it, or focus
 *              leaving the window, closes it. The opener decides where focus
 *              returns, since only it knows what invoked the menu. In a menu
 *              bar ← and →, where they have nothing to do here, are the bar's:
 *              they go to the menu beside this one.
 *
 * Exports:
 * - ContextMenu:  The component (its items are `MenuItem`s, `menu-item.ts`)
 */

import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { MenuItem } from './menu-item';

/** The {@link ContextMenu}'s properties. */
interface ContextMenuProps {
  /** The menu's accessible name. */
  readonly label: string;
  /** The entries, top to bottom; an entry with `items` opens a submenu. */
  readonly items: readonly MenuItem[];
  /** A sentence under the entries, which also describes the menu to a screen reader. */
  readonly note?: string;
  /** Where the menu's top-left corner goes, in viewport pixels. */
  readonly x: number;
  readonly y: number;
  /**
   * What opened the menu, a button or a whole menu bar: a press on it is its
   * own business, so it does not count as a press outside.
   */
  readonly opener?: RefObject<HTMLElement | null>;
  /**
   * Called when the menu closes. `refocus` is true when it closed from the
   * menu itself (chosen, Escape, Tab), so focus should go back to what opened
   * it; false when dismissed by a pointer-down elsewhere or the window losing
   * focus, where the user has already put focus somewhere and taking it back
   * would undo their click.
   */
  readonly onClose: (refocus: boolean) => void;
  /** Called in place of `onClose` when an entry is chosen, before it runs. */
  readonly onChosen?: () => void;
  /** In a menu bar: goes to the menu to the left (-1) or right (1). */
  readonly onSide?: (by: -1 | 1) => void;
}

/** @brief A context menu at (x, y). */
export function ContextMenu(props: ContextMenuProps): React.JSX.Element {
  const root = useRef<HTMLDivElement>(null);
  const { onClose, opener } = props;

  // Dismissal: a pointer-down outside, or the window losing focus. Capture
  // phase, so a click that lands on something that stops propagation still
  // closes the menu first.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node;
      if (root.current !== null && !root.current.contains(target) && opener?.current?.contains(target) !== true) onClose(false);
    };
    const onBlur = (): void => onClose(false);
    window.addEventListener('pointerdown', onPointerDown, { capture: true });
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
      window.removeEventListener('blur', onBlur);
    };
  }, [onClose, opener]);

  const close = (): void => onClose(true);
  return (
    // The browser's own menu never opens over this one.
    <div ref={root} className="context-menu-layer" onContextMenu={(event) => event.preventDefault()}>
      <MenuList
        label={props.label}
        items={props.items}
        note={props.note}
        x={props.x}
        y={props.y}
        autoFocus
        onClose={close}
        onChosen={props.onChosen ?? close}
        onBack={close}
        onSide={props.onSide}
      />
    </div>
  );
}

/** One level of the menu. */
interface MenuListProps {
  readonly label: string;
  readonly items: readonly MenuItem[];
  readonly note?: string;
  readonly x: number;
  readonly y: number;
  /**
   * Whether the level takes focus: always at the top; for a submenu only when
   * opened from the keyboard, so pointing at a parent item shows its submenu
   * without taking focus from the item under the mouse.
   */
  readonly autoFocus: boolean;
  /** Closes the whole menu. */
  readonly onClose: () => void;
  /** Closes the whole menu because an entry was chosen. */
  readonly onChosen: () => void;
  /** Leaves this level: closes a submenu, or at the top the whole menu. */
  readonly onBack: () => void;
  /** Whether this is a submenu, where ← only leaves it. */
  readonly nested?: boolean;
  /** {@link ContextMenuProps.onSide}. */
  readonly onSide: ((by: -1 | 1) => void) | undefined;
}

// MenuList
// One level: its items, roving focus among them, and at most one open submenu.
function MenuList(props: MenuListProps): React.JSX.Element {
  const { items, onClose, onChosen, onBack, onSide, autoFocus } = props;
  const list = useRef<HTMLDivElement>(null);
  const noteId = useId();
  const buttons = useRef<(HTMLElement | null)[]>([]);
  const [open, setOpen] = useState<{ readonly index: number; readonly focus: boolean } | undefined>(undefined);
  const [position, setPosition] = useState({ x: props.x, y: props.y });

  // --- Step 1: Kept inside the viewport, then focused on its first item ---
  // Measured before paint, so a menu opened near an edge never flashes
  // half off screen before it moves.
  useLayoutEffect(() => {
    const box = list.current?.getBoundingClientRect();
    if (box !== undefined) {
      setPosition({
        x: Math.max(0, Math.min(props.x, window.innerWidth - box.width)),
        y: Math.max(0, Math.min(props.y, window.innerHeight - box.height)),
      });
    }
    if (autoFocus) buttons.current[0]?.focus();
  }, [props.x, props.y, autoFocus]);

  // focusAt
  // Moves focus to item `index`, wrapping at both ends.
  const focusAt = (index: number): void => {
    const count = items.length;
    buttons.current[((index % count) + count) % count]?.focus();
  };

  // choose
  // Opens an item's submenu, or closes the menu and runs its action. A link is
  // followed by the browser: from a click it already is, and from the keyboard
  // the click is made here, which comes back as one.
  const choose = (index: number, fromKeyboard: boolean): void => {
    const item = items[index];
    if (item === undefined || item.disabled === true) return;
    if (item.items !== undefined) {
      setOpen({ index, focus: fromKeyboard });
      return;
    }
    if (item.href !== undefined && fromKeyboard) {
      buttons.current[index]?.click();
      return;
    }
    onChosen();
    item.onSelect?.();
  };

  // --- Step 2: The keyboard ---
  const onKeyDown = (event: React.KeyboardEvent): void => {
    const current = buttons.current.findIndex((button) => button === document.activeElement);
    const handled = ((): boolean => {
      switch (event.key) {
        case 'ArrowDown':
          focusAt(current + 1);
          return true;
        case 'ArrowUp':
          focusAt(current < 0 ? -1 : current - 1);
          return true;
        case 'Home':
          focusAt(0);
          return true;
        case 'End':
          focusAt(items.length - 1);
          return true;
        case 'ArrowRight':
          if (current >= 0 && items[current]?.items !== undefined && items[current].disabled !== true) choose(current, true);
          else onSide?.(1);
          return true;
        case 'Enter':
        case ' ':
          if (current >= 0) choose(current, true);
          return true;
        case 'ArrowLeft':
          if (props.nested === true || onSide === undefined) onBack();
          else onSide(-1);
          return true;
        case 'Escape':
          onBack();
          return true;
        case 'Tab':
          // Tab leaves a menu, as it does a native one: the menu closes.
          onClose();
          return false;
        default:
          return false;
      }
    })();
    if (handled) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const sub = open === undefined ? undefined : items[open.index];
  // With any switch in the menu every label leaves room for a tick, so they align.
  const switches = items.some((item) => item.checked !== undefined);
  const anchor = open === undefined ? undefined : buttons.current[open.index]?.getBoundingClientRect();
  return (
    <div
      ref={list}
      role="menu"
      aria-label={props.label}
      aria-describedby={props.note === undefined ? undefined : noteId}
      className="context-menu"
      style={{ left: position.x, top: position.y }}
      onKeyDown={onKeyDown}
    >
      {items.map((item, index) => {
        const shared = {
          ref: (element: HTMLElement | null) => {
            buttons.current[index] = element;
          },
          role: item.checked === undefined ? 'menuitem' : 'menuitemcheckbox',
          'aria-checked': item.checked,
          tabIndex: -1,
          className: 'context-menu-item',
          'data-item': item.id,
          onClick: () => choose(index, false),
          onPointerEnter: () => {
            buttons.current[index]?.focus();
            setOpen(item.items !== undefined ? { index, focus: false } : undefined);
          },
        };
        return (
          <Fragment key={item.id ?? item.label}>
            {item.startsGroup === true && index > 0 && <div role="separator" className="context-menu-line" />}
            {item.href !== undefined ? (
              <a {...shared} href={item.href} target="_blank" rel="noopener noreferrer">
                {item.label}
              </a>
            ) : (
              <button
                {...shared}
                type="button"
                aria-describedby={item.hint === undefined ? undefined : `${noteId}-${index}`}
                aria-disabled={item.disabled === true ? true : undefined}
                aria-haspopup={item.items !== undefined ? 'menu' : undefined}
                aria-expanded={item.items !== undefined ? open?.index === index : undefined}
              >
                {switches && (
                  <span className="context-menu-check" aria-hidden="true">
                    {item.checked === true ? '✓' : ''}
                  </span>
                )}
                {item.hint === undefined ? (
                  item.label
                ) : (
                  <span>
                    {item.label}
                    {/* A description, so that the entry's name is its label. */}
                    <span id={`${noteId}-${index}`} className="context-menu-hint" aria-hidden="true">
                      {item.hint}
                    </span>
                  </span>
                )}
                {item.keys !== undefined && (
                  // Not part of the entry's name, which is what it does.
                  <span className="context-menu-keys" aria-hidden="true">
                    {item.keys}
                  </span>
                )}
                {item.items !== undefined && <span className="context-menu-arrow" aria-hidden="true">›</span>}
              </button>
            )}
          </Fragment>
        );
      })}
      {props.note !== undefined && (
        <p id={noteId} className="context-menu-note">
          {props.note}
        </p>
      )}
      {sub?.items !== undefined && anchor !== undefined && open !== undefined && (
        // The submenu sits inside this level's element, so its keys would
        // bubble here; it handles its own, and this wrapper stops the rest.
        <div className="context-submenu" onKeyDown={(event) => event.stopPropagation()}>
          <MenuList
            label={sub.label}
            items={sub.items}
            x={anchor.right}
            y={anchor.top}
            autoFocus={open.focus}
            onClose={onClose}
            onChosen={onChosen}
            nested
            onSide={onSide}
            onBack={() => {
              const index = open.index;
              setOpen(undefined);
              buttons.current[index]?.focus();
            }}
          />
        </div>
      )}
    </div>
  );
}
