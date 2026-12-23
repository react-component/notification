---
title: maxCount
nav:
  title: Demo
  path: /demo
---

A positive `maxCount` limits how many active notices one `useNotification` API keeps across all placements. Opening an existing key updates that notice without changing its position in the eviction order. Set `maxCount: 0` in the hook options to disable the limit.

<code src="../examples/maxCount.tsx"></code>