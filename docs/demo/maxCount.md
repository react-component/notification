---
title: maxCount
nav:
  title: Demo
  path: /demo
---

On each `open` call, a positive integer `maxCount` limits how many active notices one `useNotification` API keeps across all placements. Opening an existing active key updates that notice without changing its position in the eviction order. Set `maxCount: 0` in the hook options to disable the limit.

<code src="../examples/maxCount.tsx"></code>