import { act, renderHook } from '@testing-library/react';
import useNoticeTimer from '../src/hooks/useNoticeTimer';

describe('useNoticeTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('preserves the remaining duration when paused repeatedly', () => {
    const onClose = vi.fn();
    const onUpdate = vi.fn();
    const { result, unmount } = renderHook(() => useNoticeTimer(1, undefined, onClose, onUpdate));

    act(() => vi.advanceTimersByTime(200));
    act(() => result.current[1]());
    const updateCount = onUpdate.mock.calls.length;

    for (let i = 0; i < 3; i += 1) {
      act(() => vi.advanceTimersByTime(2000));
      act(() => result.current[1]());
    }

    expect(onUpdate).toHaveBeenCalledTimes(updateCount);
    expect(onClose).not.toHaveBeenCalled();

    act(() => result.current[0]());
    expect(onUpdate).toHaveBeenLastCalledWith(0.2);
    expect(onClose).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(700));
    expect(onClose).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(200));
    expect(onUpdate).toHaveBeenLastCalledWith(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    unmount();
  });

  it.each([0, false, null] as const)(
    'does not close when duration changes from positive to %s',
    (disabledDuration) => {
      const onClose = vi.fn();
      const onUpdate = vi.fn();
      const { rerender, unmount } = renderHook(
        ({ duration }) => useNoticeTimer(duration, undefined, onClose, onUpdate),
        {
          initialProps: { duration: 1 as number | false | null },
        },
      );

      act(() => vi.advanceTimersByTime(200));
      expect(onClose).not.toHaveBeenCalled();

      rerender({ duration: disabledDuration });

      act(() => vi.advanceTimersByTime(2000));
      expect(onClose).not.toHaveBeenCalled();

      unmount();
    },
  );

  it('starts a fresh timer when duration changes from 0 back to positive', () => {
    const onClose = vi.fn();
    const onUpdate = vi.fn();
    const { rerender, unmount } = renderHook(
      ({ duration }) => useNoticeTimer(duration, undefined, onClose, onUpdate),
      {
        initialProps: { duration: 1 as number | false | null },
      },
    );

    act(() => vi.advanceTimersByTime(200));
    rerender({ duration: 0 });
    act(() => vi.advanceTimersByTime(2000));
    expect(onClose).not.toHaveBeenCalled();

    rerender({ duration: 1 });
    act(() => vi.advanceTimersByTime(500));
    expect(onClose).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(600));
    expect(onClose).toHaveBeenCalledTimes(1);

    unmount();
  });
});
