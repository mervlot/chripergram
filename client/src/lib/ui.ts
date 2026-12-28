/**
 * Chirpergram UI tokens.
 *
 * This file is the single source of truth for the glass design language and the
 * button system. Components in `components/ui/` compose these strings; nothing
 * else in the app should hand-write glass or button utilities. A global style
 * change means editing this file (or `index.css` for the browser fallback).
 *
 * Tailwind scans `src/**\/*.ts`, so every class below is generated.
 */

export type ClassValue = string | false | null | undefined;

/** Joins truthy class names. */
export function cn(...parts: ClassValue[]): string {
  return parts.filter(Boolean).join(' ');
}

/* -------------------------------------------------------------------------- */
/* Glass                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The canonical glass surface. Do not edit the utilities without a design
 * decision; `glass-surface` is a marker class that lets index.css swap in a
 * solid background where `backdrop-filter` is unsupported.
 */
export const GLASS =
  'glass-surface bg-[var(--surface-overlay)] backdrop-blur-md backdrop-saturate-125';

/**
 * Glass surfaces that are docked to a screen edge (sticky headers, the mobile
 * tab bar, composer bars) keep the canonical surface but drop the border sides
 * that touch the edge, the corner radius, and the drop shadow, so they read as
 * part of the screen instead of a floating card.
 */
export type GlassEdge = 'floating' | 'top' | 'bottom';

const EDGE: Record<GlassEdge, string> = {
  floating: 'border border-white/[0.08]',
  /** Docked to the top of the screen: hairline on the bottom only. */
  top: 'glass-edge-top rounded-none shadow-none',
  /** Docked to the bottom of the screen: hairline on the top only. */
  bottom: 'glass-edge-bottom rounded-none shadow-none',
};

export function glass(edge: GlassEdge = 'floating', ...extra: ClassValue[]): string {
  return cn(GLASS, EDGE[edge], ...extra);
}

/* -------------------------------------------------------------------------- */
/* Radius, icon sizes, motion                                                 */
/* -------------------------------------------------------------------------- */

/** Coherent corner scale: controls < cards < sheets. Pills for floating controls. */
export const RADIUS = {
  control: 'rounded-xl',
  card: 'rounded-2xl',
  popover: 'rounded-2xl',
  sheet: 'rounded-t-3xl sm:rounded-3xl',
  pill: 'rounded-full',
} as const;

/** Lucide icon sizes (px), keyed to control size. */
export const ICON_SIZE = { sm: 16, md: 20, lg: 24 } as const;
export type ControlSize = keyof typeof ICON_SIZE;

/** Restrained press feedback; `motion-reduce` removes the transform. */
export const PRESS = 'transition-[transform,background-color,color,box-shadow] duration-150 ease-out active:scale-[0.985] motion-reduce:transition-none motion-reduce:active:scale-100';

/** Visible keyboard focus that preserves the element's own shadow (glass). */
export const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--page)]';

/* -------------------------------------------------------------------------- */
/* Buttons                                                                    */
/* -------------------------------------------------------------------------- */

export type ButtonVariant = 'glass' | 'primary' | 'secondary' | 'ghost' | 'destructive' | 'transparent';

const BUTTON_BASE = cn(
  'btn no-animation shrink-0 select-none flex-nowrap whitespace-nowrap font-semibold border-0 shadow-none',
  'disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
  PRESS,
  FOCUS_RING,
);

export const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  glass: cn(GLASS, 'text-white hover:bg-white/[0.06] active:bg-white/[0.1]'),
  primary: 'btn-primary text-[#231c00] hover:brightness-95',
  secondary: 'btn-neutral bg-white/10 text-stone-100 hover:bg-white/15 active:bg-white/20',
  ghost: 'btn-ghost bg-transparent text-stone-200 hover:bg-white/10 active:bg-white/15',
  destructive: 'btn-error text-white',
  transparent: 'btn-ghost bg-transparent text-inherit hover:text-white hover:bg-transparent',
};

/** Text buttons. Touch targets are 44px (md/lg); `sm` is for dense rows. */
const BUTTON_SIZE: Record<ControlSize, string> = {
  sm: 'btn-sm min-h-9 h-9 px-3.5 text-sm',
  md: 'min-h-11 h-11 px-5 text-[15px]',
  lg: 'btn-lg min-h-12 h-12 px-6 text-base',
};

/**
 * Icon-only buttons are square. `sm` renders 36px but extends its hit area to
 * 44px (`.hit-area` in index.css), so dense toolbars stay tappable. Positioning
 * is deliberately not part of the base classes, so callers can pass `absolute`
 * or `fixed` without a utility-order conflict.
 */
const ICON_SIZE_CLASS: Record<ControlSize, string> = {
  sm: 'btn-sm btn-square h-9 min-h-9 w-9 hit-area p-0',
  md: 'btn-square h-11 min-h-11 w-11 p-0',
  lg: 'btn-lg btn-square h-12 min-h-12 w-12 p-0',
};

/** Foreground accents. `!` makes the tone win regardless of variant colour order. */
export type ButtonTone = 'default' | 'brand' | 'danger';
const TONE: Record<ButtonTone, string> = {
  default: '',
  brand: '!text-brand',
  danger: '!text-red-400',
};

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  tone?: ButtonTone;
  size?: ControlSize;
  /** Square icon-only button. */
  iconOnly?: boolean;
  /** Fully round (default for icon-only) instead of the rounded-xl control radius. */
  pill?: boolean;
  fullWidth?: boolean;
}

/** Class string for any element that should look like a button (links too). */
export function buttonClass({
  variant = 'secondary',
  tone = 'default',
  size = 'md',
  iconOnly = false,
  pill,
  fullWidth = false,
}: ButtonStyleOptions = {}): string {
  const round = (pill ?? iconOnly) ? RADIUS.pill : RADIUS.control;
  return cn(
    BUTTON_BASE,
    BUTTON_VARIANT[variant],
    TONE[tone],
    iconOnly ? cn(ICON_SIZE_CLASS[size], 'p-0') : BUTTON_SIZE[size],
    round,
    fullWidth && 'w-full',
  );
}

/** Class string for icon-only buttons rendered as other elements (e.g. router links). */
export function iconButtonClass(
  variant: ButtonVariant = 'ghost',
  size: ControlSize = 'md',
  tone: ButtonTone = 'default',
): string {
  return buttonClass({ variant, size, tone, iconOnly: true });
}

/* -------------------------------------------------------------------------- */
/* Menus                                                                      */
/* -------------------------------------------------------------------------- */

export const MENU_ITEM =
  'btn btn-ghost btn-sm no-animation h-auto min-h-11 w-full justify-start gap-2.5 rounded-lg px-3 py-2.5 text-left text-[15px] font-medium text-stone-100 hover:bg-white/10';
export const MENU_ITEM_DANGER =
  'btn btn-ghost btn-sm no-animation h-auto min-h-11 w-full justify-start gap-2.5 rounded-lg px-3 py-2.5 text-left text-[15px] font-medium text-red-400 hover:bg-red-500/15 hover:text-red-300';
