import type { CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { GalleryGroup as Group, GalleryItem } from '@/lib/piece/thumbnails';
import { galleryArrangement, galleryGroupStyle } from './galleryLayout';

/*
 * One piece on the gallery wall: a large primary and its follow-ups, set close
 * together (16 px) so they read as one unit against the wide space between
 * groups.
 *
 * Desktop (lg): the primary in a flexible column, the follow-ups stacked in a
 * narrow one beside it (`galleryLayout.ts`), sized so the stack is exactly as
 * tall as the primary at the piece's own aspect; beyond four, the rest hang in
 * full-width rows below. The group is narrowed so the
 * primary fits the viewport height and hangs centred on the wall.
 *
 * Mobile: primary full width, the follow-ups in 2 columns beneath (an odd last
 * one takes the full width).
 */

const PRIMARY_SIZES = '(min-width: 1024px) min(62vw, 760px), calc(100vw - 48px)';
/** Alone or beside a narrow stack the primary takes most of the wall. */
const WIDE_PRIMARY_SIZES = '(min-width: 1024px) min(90vw, 1120px), calc(100vw - 48px)';

const followUpSizes = (stack: number, fullWidthOnMobile: boolean) =>
  `(min-width: 1024px) ${stack === 1 ? 'min(46vw, 560px)' : 'min(31vw, 380px)'}, ${fullWidthOnMobile ? 'calc(100vw - 48px)' : 'calc(50vw - 30px)'}`;

function Frame({
  item,
  label,
  sizes,
  preload,
  className,
  style,
}: {
  item: GalleryItem;
  label: string;
  sizes: string;
  preload?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <Link href={item.href} className={`group/frame relative block overflow-hidden bg-surface ${className ?? ''}`} style={style}>
      <Image
        src={item.thumb}
        alt=""
        fill
        sizes={sizes}
        preload={preload}
        className="object-contain transition-[filter] duration-200 ease-out group-hover/frame:brightness-110 group-focus-visible/frame:brightness-110"
      />
      <span className="sr-only">{label}</span>
    </Link>
  );
}

export function GalleryGroup({ group, first = false }: { group: Group; first?: boolean }) {
  const { aspect, title, primary, followUps } = group;
  const { stack, rows } = galleryArrangement(followUps.length);
  const total = 1 + followUps.length;
  // Start of each row within followUps (the stack comes first).
  const rowStarts = rows.map((_, r) => stack + rows.slice(0, r).reduce((a, b) => a + b, 0));
  const frame = (item: GalleryItem, k: number) => {
    const oddLast = k === followUps.length - 1 && followUps.length % 2 === 1;
    return (
      <Frame
        key={item.code}
        item={item}
        label={`${title} — variation ${k + 2}`}
        sizes={followUpSizes(stack, oddLast)}
        className={`aspect-(--a) ${oddLast ? 'col-span-2 lg:col-span-1' : ''}`}
      />
    );
  };
  const headingId = `piece-${group.slug}`;

  return (
    <article aria-labelledby={headingId} className="mx-auto w-full lg:max-w-(--group-max)" style={galleryGroupStyle(aspect, followUps.length)}>
      <div className="grid grid-cols-2 items-start gap-3 lg:grid-cols-(--cols) lg:gap-4">
        <Frame
          item={primary}
          label={`${title} — featured`}
          sizes={stack === 1 || stack === 2 ? PRIMARY_SIZES : WIDE_PRIMARY_SIZES}
          preload={first}
          className="col-span-2 aspect-(--a) lg:col-span-1"
        />
        {stack > 0 && (
          <div className="contents lg:flex lg:flex-col lg:gap-4">{followUps.slice(0, stack).map(frame)}</div>
        )}
        {rows.map((count, r) => (
          <div
            key={rowStarts[r]}
            className="contents lg:col-span-full lg:grid lg:grid-cols-(--row) lg:gap-4"
            style={{ '--row': `repeat(${count}, minmax(0, 1fr))` } as CSSProperties}
          >
            {followUps.slice(rowStarts[r], rowStarts[r] + count).map((item, k) => frame(item, rowStarts[r] + k))}
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-x-4 gap-y-4 lg:mt-6 lg:grid-cols-(--caption-cols)">
        <div>
          <h2 id={headingId} className="font-serif text-[32px] leading-[1.05] tracking-[-0.005em] text-fg lg:text-[40px]">
            {title}
          </h2>
          {group.description && <p className="mt-2 max-w-[58ch] text-sm text-muted">{group.description}</p>}
        </div>
        <div className="flex items-baseline justify-between gap-4 lg:pt-3">
          <p className="font-mono text-xs tabular-nums text-faint">
            v{group.version} · {total} {total === 1 ? 'variation' : 'variations'}
          </p>
          <Link
            href={primary.href}
            className="group/open inline-flex items-baseline gap-1.5 text-[13px] text-fg transition-opacity duration-150 ease-out hover:opacity-75"
          >
            Open piece<span className="sr-only">: {title}</span>
            <span aria-hidden="true" className="transition-transform duration-150 ease-out group-hover/open:translate-x-0.5">
              →
            </span>
          </Link>
        </div>
      </div>
    </article>
  );
}
