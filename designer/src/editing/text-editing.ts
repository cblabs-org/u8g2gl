/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/editing/text-editing.ts
 * Purpose: The Edit menu's commands on the XML editor that last had the
 *          keyboard, so Undo or Copy chosen while typing XML acts on the XML
 *          and not on the canvas (ui_spec §6).
 * Description: The editor's own keys never come here; this is for the menu,
 *              which takes the focus when it opens. It talks to Monaco's editor
 *              through {@link TextEditor}, the methods it uses. The menu's
 *              clipboard goes through the browser, which may refuse it; what
 *              was not done is then said in Output. Cut deletes only once the
 *              text is on the clipboard.
 *
 * Exports:
 * - TextCommand:   The commands an XML editor takes from the menu
 * - TextEditor:    What this needs of Monaco's editor
 * - TextHost:      What else it reads and writes
 * - TextEditing:   The commands on one editor
 *
 *     - file:        The document it edits
 *     - shown():     Whether the editor is on screen
 *     - focus():     Give it the keyboard back
 *     - can():       Whether a command would do anything now
 *     - run():       Run one
 */

import type { SystemClipboard } from './canvas-commands';

/** The commands an XML editor takes from the menu. */
export type TextCommand = 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'remove' | 'selectAll';

/** A range of a document, as Monaco numbers it. */
interface TextRange {
  readonly startLineNumber: number;
  readonly startColumn: number;
  readonly endLineNumber: number;
  readonly endColumn: number;
}

/** The part of Monaco's document this uses. */
interface TextModel {
  getValueInRange(range: TextRange): string;
  getFullModelRange(): TextRange;
  canUndo(): boolean;
  canRedo(): boolean;
}

/** The part of Monaco's `ICodeEditor` this uses. */
export interface TextEditor {
  focus(): void;
  getSelections(): readonly TextRange[] | null;
  setSelection(range: TextRange): void;
  pushUndoStop(): boolean;
  executeEdits(source: string, edits: { range: TextRange; text: string; forceMoveMarkers: boolean }[]): boolean;
  getDomNode(): HTMLElement | null;
}

/** What the commands read and write besides the editor. */
export interface TextHost {
  readonly file: string;
  readonly model: TextModel;
  /** Steps the document's one history, shared with the canvas. */
  readonly step: (direction: 'undo' | 'redo') => void;
  /** Whether the project may not be edited. */
  readonly readOnly: () => boolean;
  readonly clipboard: SystemClipboard;
  /** Says in Output what was not done. */
  readonly refused: (line: string) => void;
}

/** The Edit menu's commands on one XML editor. */
export class TextEditing {
  private readonly editor: TextEditor;
  private readonly host: TextHost;

  /**
   * @param editor The editor.
   * @param host   What else the commands read and write.
   */
  constructor(editor: TextEditor, host: TextHost) {
    this.editor = editor;
    this.host = host;
  }

  /** The document it edits. */
  get file(): string {
    return this.host.file;
  }

  /** @brief Whether the editor is on screen: a tab behind another is not. */
  shown(): boolean {
    return (this.editor.getDomNode()?.getClientRects().length ?? 0) > 0;
  }

  /** @brief Gives the editor the keyboard. */
  focus(): void {
    this.editor.focus();
  }

  /** @brief Whether a command would do anything now. */
  can(command: TextCommand): boolean {
    const editable = !this.host.readOnly();
    switch (command) {
      case 'undo':
        return editable && this.host.model.canUndo();
      case 'redo':
        return editable && this.host.model.canRedo();
      case 'copy':
        return this.ranges().length > 0;
      case 'cut':
      case 'remove':
        return editable && this.ranges().length > 0;
      case 'paste':
        return editable;
      case 'selectAll':
        return true;
    }
  }

  /** @brief Runs a command. */
  async run(command: TextCommand): Promise<void> {
    switch (command) {
      case 'undo':
      case 'redo':
        this.host.step(command);
        return;
      case 'copy':
        await this.write('copied');
        return;
      case 'cut':
        if (await this.write('cut')) this.replace('');
        return;
      case 'remove':
        this.replace('');
        return;
      case 'paste': {
        const text = await this.read();
        if (text !== undefined) this.replace(text, true);
        return;
      }
      case 'selectAll':
        this.editor.setSelection(this.host.model.getFullModelRange());
    }
  }

  // ranges
  // The selected ranges, without the empty ones.
  private ranges(): readonly TextRange[] {
    return (this.editor.getSelections() ?? []).filter((range) => range.startLineNumber !== range.endLineNumber || range.startColumn !== range.endColumn);
  }

  // replace
  // Puts a text in place of what is selected, as one undo stop.
  //   text  — the text
  //   caret — whether it also goes in at a caret with nothing selected
  private replace(text: string, caret = false): void {
    const ranges = caret ? (this.editor.getSelections() ?? []) : this.ranges();
    this.editor.pushUndoStop();
    this.editor.executeEdits(
      'menu',
      ranges.map((range) => ({ range, text, forceMoveMarkers: true })),
    );
    this.editor.pushUndoStop();
  }

  // write
  // Puts what is selected on the clipboard; whether it got there.
  //   what — what was not done, if it is refused
  private async write(what: string): Promise<boolean> {
    try {
      await this.host.clipboard.write(
        this.ranges()
          .map((range) => this.host.model.getValueInRange(range))
          .join('\n'),
      );
      return true;
    } catch {
      this.host.refused(`Not ${what}: the browser did not let the menu use the clipboard. Use the keyboard in the XML instead`);
      return false;
    }
  }

  // read
  // The clipboard's text; undefined when the browser refuses it.
  private async read(): Promise<string | undefined> {
    try {
      return await this.host.clipboard.read();
    } catch {
      this.host.refused('Not pasted: the browser did not let the menu read the clipboard. Click the XML and press ⌘V or Ctrl+V');
      return undefined;
    }
  }
}
