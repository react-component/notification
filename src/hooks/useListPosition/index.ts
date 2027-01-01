import * as React from 'react';
import type { StackConfig } from '../useStack';
import useSizes from './useSizes';

type Gap = {
  key: string;
  newerKey: string;
  ref: React.RefObject<HTMLDivElement | null>;
  left: number;
  width: number;
  offset: number;
};

/**
 * Calculates each notification's position and the full list height.
 */
export default function useListPosition(
  configList: { key: React.Key }[],
  stack?: StackConfig,
  gap = 0,
  expanded = false,
) {
  const [sizeMap, setNodeSize, nodesRef] = useSizes(expanded);

  return React.useMemo(() => {
    let offsetY = 0;
    let nextTotalHeight = 0;
    const stackThreshold = stack?.threshold ?? 0;
    const nextNotificationPosition = new Map<string, number>();
    let nextTopNoticeHeight: number | undefined;
    let nextTopNoticeWidth: number | undefined;

    // Keep the original content hit area until every active notice has been measured.
    const sizes = expanded && configList.map(({ key }) => sizeMap[String(key)]);
    const narrow =
      sizes &&
      sizes.every((size) => size?.width && size.contentWidth) &&
      sizes.some(({ width, left, contentWidth }) => width < contentWidth || left !== 0);
    const nextGaps: Gap[] | undefined = narrow ? [] : undefined;

    configList
      .slice()
      .reverse()
      .forEach((config, index, notices) => {
        // Walk from newest to oldest so each notice can be positioned after the ones below it.
        const key = String(config.key);
        const height = sizeMap[key]?.height ?? 0;
        const y = stack && index > 0 ? offsetY + (stack.offset ?? 0) - height : offsetY;

        nextNotificationPosition.set(key, y);

        if (nextGaps && index > 0 && gap > 0) {
          const newerKey = String(notices[index - 1].key);
          const prev = sizeMap[newerKey];
          const current = sizeMap[key];
          const left = Math.max(prev.left, current.left);
          const right = Math.min(prev.left + prev.width, current.left + current.width);
          if (right > left) {
            nextGaps.push({
              key,
              newerKey,
              ref: React.createRef<HTMLDivElement>(),
              left,
              width: right - left,
              offset: y - gap,
            });
          }
        }

        if (index === 0) {
          nextTopNoticeHeight = height;
          nextTopNoticeWidth = sizeMap[key]?.width ?? 0;
        }

        if (!stack || index < stackThreshold) {
          nextTotalHeight = Math.max(nextTotalHeight, y + height);
        }

        if (stack) {
          offsetY = y + height;
        } else {
          offsetY += height + gap;
        }
      });

    return [
      nextNotificationPosition,
      setNodeSize,
      nextTotalHeight,
      nextTopNoticeHeight,
      nextTopNoticeWidth,
      nextGaps,
      nodesRef,
    ] as const;
  }, [configList, expanded, gap, setNodeSize, sizeMap, stack]);
}
