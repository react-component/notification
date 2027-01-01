import * as React from 'react';

export type NodeSize = {
  width: number;
  height: number;
  left: number;
  contentWidth: number;
};

export type NodeSizeMap = Record<string, NodeSize>;

/**
 * Stores measured node sizes by key and exposes a ref callback to update them.
 */
export default function useSizes(expanded: boolean) {
  const [sizeMap, setSizeMap] = React.useState<NodeSizeMap>({});
  const nodesRef = React.useRef(new Map<string, HTMLDivElement>());

  const measure = React.useCallback(
    (key: string, node: HTMLDivElement | null) => {
      if (!node) {
        setSizeMap((prevSizeMap) => {
          if (!(key in prevSizeMap)) {
            return prevSizeMap;
          }

          const nextSizeMap = { ...prevSizeMap };
          delete nextSizeMap[key];
          return nextSizeMap;
        });
        return;
      }

      const nextSize = {
        width: node.offsetWidth,
        height: node.offsetHeight,
        left: expanded ? node.offsetLeft : 0,
        contentWidth: expanded ? node.parentElement.clientWidth : 0,
      };
      setSizeMap((prevSizeMap) => {
        const prevSize = prevSizeMap[key];

        if (
          prevSize &&
          prevSize.width === nextSize.width &&
          prevSize.height === nextSize.height &&
          prevSize.left === nextSize.left &&
          prevSize.contentWidth === nextSize.contentWidth
        ) {
          return prevSizeMap;
        }

        return {
          ...prevSizeMap,
          [key]: nextSize,
        };
      });
    },
    [expanded],
  );

  const setNodeSize = React.useMemo(() => {
    if (!expanded) return measure;

    let observer: ResizeObserver;

    return (key: string, node: HTMLDivElement | null) => {
      const nodes = nodesRef.current;
      const previous = nodes.get(key);
      if (previous && previous !== node) {
        observer?.unobserve(previous);
        nodes.delete(key);
        if (!nodes.size) observer?.disconnect();
      }

      if (node && previous !== node) {
        if (!nodes.size && typeof ResizeObserver !== 'undefined') {
          // A container resize can move right-aligned notices without resizing them.
          observer = new ResizeObserver(() => {
            nodes.forEach((item, itemKey) => measure(itemKey, item));
          });
          observer.observe(node.parentElement);
        }
        nodes.set(key, node);
        observer?.observe(node);
      }
      measure(key, node);
    };
  }, [expanded, measure]);

  return [sizeMap, setNodeSize, nodesRef] as const;
}
