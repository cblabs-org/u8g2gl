/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/schema/widget-node.ts
 * Purpose: Defines the AST node representations for visual elements, bindings,
 *          and event handlers declared inside screen `<view>` subtrees (§5.4, §6).
 * Description: Immutable models representing widget instances, positioning
 *              attributes, anchor relationships, style overrides, reactive binding
 *              slots, and input event handlers.
 *
 * Exports:
 * - CommonAttributes: Identity, anchor and style attributes every element accepts
 * - WidgetNode: Instantiated visual element in a view tree
 * - WidgetNodeChild: Union of valid child elements under a widget node
 * - BindingChild: Reactive data binding or conditional flag directive
 * - FLAG_COMPARISONS: The runtime's `bind_flag_if_*` overload set (§8.4), the one table
 * - FLAG_CONDITION_PREFIX: What every condition's tag starts with
 * - flagAlwaysSet(): Whether an element sets a flag itself, so its conditions on it do nothing
 * - ACTION_TAGS: The event elements, and the attributes each one reads
 * - EventTrigger: Input interaction trigger ('press' | 'long_press' | 'value_changed')
 * - EventChild: Action handler attached to an element
 * - StyleChild: Inline style reference child element
 * - StaticChild: A child the parent's manifest declares with `<element>` (`<column>`)
 * - staticChildrenOf(): An element's static children, in document order
 * - isElementNode(): Whether a child is an element, not a directive or static child
 * - namedStyles(): The styles an element names, in layering order
 */

import type { SubjectType } from './globals.js';
import type { OffsetRange, SourceLocation } from './source-location.js';

/**
 * Identity, anchor and style attributes every element accepts (§7.2, §10, [U-1]).
 *
 * Deliberately **not** here: `x`, `y`, `width`, `height` and `hidden`. They are
 * properties that exist only where an element's effective manifest declares
 * them (PR-04 WO3) — `<u8g2gl_line>` has no `x`, and a drawing element has no
 * literal `hidden`. Typing them as common let code read geometry off any node
 * as if it were guaranteed; they are reached through the index signature on
 * {@link WidgetNode.attributes} instead, so a reader must narrow, and the
 * resolver reads them only where the manifest declares them (PR-04 WO6). This
 * mirrors `COMMON_ATTRIBUTES` in validate-widget-props.ts.
 */
export interface CommonAttributes {
  /** Required identifier for the instance. Used as C++ variable name by the
   *  generator (§13.3) and as stable element identity for the editor.
   *  Per [U-1], every element must have a name. The parser auto-generates
   *  one from {tag}_{index} if omitted, with a warning diagnostic. */
  readonly name: string;
  /** Anchor offset from parent right edge (§7.2). */
  readonly right?: string;
  /** Anchor offset from parent bottom edge (§7.2). */
  readonly bottom?: string;
  /** Horizontally centre within parent bounds if "true" (§7.2). */
  readonly hcenter?: string;
  /** Vertically centre within parent bounds if "true" (§7.2). */
  readonly vcenter?: string;
  /** Name of a style defined in `<styles>`. */
  readonly style?: string;
  /** Style applied while this element holds focus (§12.2). */
  readonly focusStyle?: string;
}

/**
 * An instantiated widget or component element within a screen view tree.
 */
export interface WidgetNode {
  /** Element tag name (e.g. "u8g2gl_label", "u8g2gl_box", "wd_service_list"). */
  readonly tag: string;
  /** All XML attributes, combining standard common attributes and custom widget props. */
  readonly attributes: CommonAttributes & {
    readonly [key: string]: string | boolean | undefined;
  };
  /**
   * Inline style overrides matching the `style_*` attribute prefix (§10).
   * E.g. `style_invert="true"` -> `{ invert: "true" }`.
   */
  readonly styleOverrides: Readonly<Record<string, string>>;
  /** Nested visual children, data bindings, event handlers, or style tags. */
  readonly children: readonly WidgetNodeChild[];
  /** Source location where this widget node began. */
  readonly loc?: SourceLocation;
  /**
   * Offsets of the whole element in its file's text, opening '<' through the
   * end of its closing tag or '/>', as the CST reports them. The scene carries
   * it so the editor can map a canvas hit to the text without re-deriving
   * offsets from a line and column.
   */
  readonly range?: OffsetRange;
  /** Where each attribute's value is written, for a report about what it says. */
  readonly attributeLocs?: Readonly<Record<string, SourceLocation>>;
  /** Where each attribute's name is written, for a report that it should not be there. */
  readonly attributeNameLocs?: Readonly<Record<string, SourceLocation>>;
}

/**
 * Union of valid child nodes within a widget element.
 */
export type WidgetNodeChild = WidgetNode | BindingChild | EventChild | StyleChild | StaticChild;

/**
 * Reactive subject binding child element (e.g. `<bind_flag_if_eq>`, §8.4).
 */
export interface BindingChild {
  /** Discriminated kind. */
  readonly kind: 'binding';
  /** Binding type identifier (e.g. "bind_flag_if_eq", "bind_flag_if_not_eq"). */
  readonly type: string;
  /** Target subject name. */
  readonly subject: string;
  /** Reference comparison value. */
  readonly value?: string;
  /** Alias for reference comparison value matching XML ref_value attribute. */
  readonly refValue?: string;
  /** Target flag to toggle (e.g. "hidden", "disabled"). */
  readonly flag?: string;
  /** Source location where this binding was declared. */
  readonly loc?: SourceLocation;
}

/**
 * What the runtime's `bind_flag_if_*` overloads accept (`u8g2gl_obj.h`), keyed
 * by a {@link BindingChild}'s `type`, and the comparison that means "this flag
 * is clear" when a draw call reads the subject itself.
 *
 * This mirrors the runtime's overload set rather than any element: an int
 * subject compares four ways, a bool subject only for equality, and a string or
 * time subject not at all. A comparison outside this table has no C++ to call,
 * so it is a diagnostic rather than a compile error in the user's build.
 *
 * **The one table.** Pass 1 checks a directive's subject type against it, the
 * firmware screen unit and the editor registry (PR-04 WO11) generate from it,
 * so every journey accepts exactly the same directives and clears a guard with
 * the same comparison. It lives beside the directive's shape, not in the
 * emitter, so the validator need not import from the generator (PR-4R WO1).
 */
export const FLAG_COMPARISONS: Readonly<
  Record<string, { readonly clearWhen: string; readonly subjectTypes: readonly SubjectType[] }>
> = {
  bind_flag_if_eq: { clearWhen: '!=', subjectTypes: ['int', 'bool'] },
  bind_flag_if_not_eq: { clearWhen: '==', subjectTypes: ['int', 'bool'] },
  bind_flag_if_gt: { clearWhen: '<=', subjectTypes: ['int'] },
  bind_flag_if_lt: { clearWhen: '>=', subjectTypes: ['int'] },
};

/** What every condition's tag starts with; the rest names the comparison. */
export const FLAG_CONDITION_PREFIX = 'bind_flag_if_';

/**
 * @brief Whether an element sets @p flag itself, with `hidden="true"` or
 *        `disabled="true"`.
 *
 * A flag is set while any condition on it holds, and the attribute always
 * does, so a condition beside it changes nothing: validation says so and
 * generation makes no binding for it. The flags are the attributes' names.
 *
 * @param node The element.
 * @param flag A condition's `flag`.
 */
export function flagAlwaysSet(node: Pick<WidgetNode, 'attributes'>, flag: string | undefined): boolean {
  // The parser reads `hidden` into a boolean and leaves `disabled` as text.
  return flag !== undefined && String(node.attributes[flag]) === 'true';
}

/**
 * Semantic user input interaction trigger (§12.3).
 */
export type EventTrigger = 'press' | 'long_press' | 'value_changed';

/**
 * Action handler child element attached to a widget (§12.3).
 */
export interface EventChild {
  /** Discriminated kind. */
  readonly kind: 'event';
  /** Event action type: load a screen, navigate back, or call a C++ callback. */
  readonly type: 'screen_load_event' | 'screen_back_event' | 'event_cb';
  /** Trigger condition. */
  readonly trigger: EventTrigger;
  /** Target screen identifier for 'screen_load_event'. */
  readonly screen?: string;
  /** C++ callback function name for 'event_cb'. */
  readonly callback?: string;
  /** Source location where this event child was declared. */
  readonly loc?: SourceLocation;
}

/** The event elements (§12.3), and the attributes each one reads. */
export const ACTION_TAGS: Readonly<Record<EventChild['type'], readonly string[]>> = {
  screen_load_event: ['trigger', 'screen'],
  screen_back_event: ['trigger'],
  event_cb: ['trigger', 'callback'],
};

/**
 * Inline style reference child element (`<style name="..." />`, §10).
 */
export interface StyleChild {
  /** Discriminated kind. */
  readonly kind: 'style';
  /** Referenced style name. */
  readonly name: string;
  /** Source location where this style child was declared. */
  readonly loc?: SourceLocation;
}

/**
 * A child its parent's manifest declares with `<element>` (design_spec §6.5),
 * e.g. `<column width="24" align="left" />` inside `<wd_service_list>`.
 *
 * It is configuration of its parent, not an element: it has no name, no
 * geometry and no object, it never joins the element tree, and at
 * construction the parent's declared access method is called once per static
 * child in document order with its arguments (`add_column(24, …)`). The parser
 * recognises one only when told the manifests' element names
 * (`ParseOptions.staticChildren`); without them it is parsed as an element.
 */
export interface StaticChild {
  /** Discriminated kind. */
  readonly kind: 'static';
  /** The tag, which is the manifest `<element>`'s name (e.g. "column"). */
  readonly tag: string;
  /** Its attributes as written: one per `<arg>`. */
  readonly attributes: Readonly<Record<string, string>>;
  /** Where each attribute was written: its value. */
  readonly attributeLocs: Readonly<Record<string, SourceLocation>>;
  /** Where each attribute's name was written. */
  readonly attributeNameLocs: Readonly<Record<string, SourceLocation>>;
  /** Source location of the opening tag. */
  readonly loc?: SourceLocation;
  /** Offsets of the whole child in its file's text, for the designer's edits. */
  readonly range?: OffsetRange;
}

/**
 * @brief Whether a child is an element — a nested `WidgetNode` — rather than a
 *        directive, a style reference or a static child, each of which carries
 *        a `kind`.
 *
 * The one test. Testing for a `tag` instead was right until static children,
 * which have a tag too and must never be walked as elements.
 */
export function isElementNode(child: WidgetNodeChild): child is WidgetNode {
  return !('kind' in child);
}

/**
 * @brief An element's static children, in document order.
 *
 * Read by the validator, both emission targets and the designer's table, so it
 * lives with the node it reads, as {@link namedStyles} does.
 */
export function staticChildrenOf(node: WidgetNode): StaticChild[] {
  return node.children.filter((child): child is StaticChild => 'kind' in child && child.kind === 'static');
}

/**
 * @brief The styles an element names, in the order they layer: the `style`
 *        attribute, then each `<style>` child as written (§10).
 *
 * Read by Pass 1 and by both emission targets, so it lives with the node it
 * reads rather than in either layer (PR-4R WO1).
 */
export function namedStyles(node: WidgetNode): string[] {
  const names: string[] = [];
  if (typeof node.attributes.style === 'string' && node.attributes.style !== '') {
    names.push(node.attributes.style);
  }
  for (const child of node.children) {
    if ('kind' in child && child.kind === 'style' && child.name !== '') {
      names.push(child.name);
    }
  }
  return names;
}
