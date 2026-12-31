import { readFile } from 'node:fs/promises';
import less from 'less';
import { NotificationList, useNotification } from '../src';
import useSizes from '../src/hooks/useListPosition/useSizes';
import { act, fireEvent, render, renderHook } from '@testing-library/react';
import React from 'react';

import '../assets/index.less';

describe('stack', () => {
  describe('expanded hit area', () => {
    const stylesheet = document.createElement('style');
    let contentWidth: number;

    beforeAll(async () => {
      stylesheet.textContent = (
        await less.render(await readFile('assets/index.less', 'utf-8'))
      ).css;
      // jsdom leaves rowGap at "normal" instead of expanding the gap shorthand.
      stylesheet.textContent += '.rc-notification-list-content { row-gap: 8px; }';
      document.head.appendChild(stylesheet);
    });

    afterAll(() => stylesheet.remove());

    beforeEach(() => {
      // jsdom has no layout. Model the 360px list with 24px padding on each side.
      contentWidth = 312;
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => contentWidth);
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(40);
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        const { width } = this.style;
        if (!width) return contentWidth;
        return width.endsWith('%') ? (parseFloat(width) * contentWidth) / 100 : parseFloat(width);
      });
      vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.style.left ? parseFloat(this.style.left) : contentWidth - this.offsetWidth;
      });
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    it.each(['topRight', 'bottomRight'] as const)(
      'leaves empty space beside a %s notice transparent to other placements',
      (placement) => {
        const list = (width: number, left?: number) => (
          <NotificationList
            stack
            placement={placement}
            configList={[{ key: 'same', style: { width, left }, duration: false }]}
          />
        );
        const { container, rerender } = render(list(100));
        const content = container.querySelector('.rc-notification-list-content');
        const notice = container.querySelector('.rc-notification-notice');
        expect(getComputedStyle(content).pointerEvents).toBe('none');
        expect(getComputedStyle(notice).pointerEvents).toBe('auto');
        expect(notice).toHaveStyle({ width: '100px' });
        expect(content.children).toHaveLength(1);

        rerender(list(312));
        expect(getComputedStyle(content).pointerEvents).toBe('auto');
        rerender(list(312, -10));
        expect(getComputedStyle(content).pointerEvents).toBe('none');
        rerender(list(0));
        expect(getComputedStyle(content).pointerEvents).toBe('auto');
      },
    );

    it.each(['top', 'bottom'] as const)('bridges only adjacent overlaps from the %s', (edge) => {
      const onClick = vi.fn();
      const list = (left: number, stack = true) => (
        <NotificationList
          placement={edge}
          stack={stack && { threshold: 2 }}
          configList={[
            { key: 'old', style: { width: 100, left }, onClick, duration: false },
            { key: 'middle', style: { width: '50%', left: 0 }, onClick, duration: false },
            { key: 'new', onClick, duration: false },
          ]}
        />
      );
      const { container, rerender } = render(list(88));
      const content = container.querySelector('.rc-notification-list-content');
      const gaps = () => content.querySelectorAll('.rc-notification-list-gap');
      expect(gaps()).toHaveLength(0);
      fireEvent.mouseEnter(content.querySelector('[data-notification-index="0"]'));
      expect(getComputedStyle(content).pointerEvents).toBe('none');
      expect(getComputedStyle(content).gap).toBe('8px');
      expect(getComputedStyle(content.parentElement).overflowY).toBe('auto');
      expect(gaps()).toHaveLength(2);
      expect(gaps()[0]).toHaveStyle({ [edge]: '40px', left: '0px', width: '156px', height: '8px' });
      expect(gaps()[1]).toHaveStyle({ [edge]: '88px', left: '88px', width: '68px', height: '8px' });
      expect(getComputedStyle(gaps()[1]).position).toBe('absolute');
      expect(getComputedStyle(gaps()[1]).display).toBe('block');
      expect(getComputedStyle(gaps()[1]).zIndex).toBe('-1');
      expect(getComputedStyle(gaps()[1]).pointerEvents).toBe('auto');
      fireEvent.mouseOut(content.querySelector('[data-notification-index="1"]'), {
        relatedTarget: gaps()[1],
      });
      fireEvent.click(gaps()[1]);
      expect(onClick).not.toHaveBeenCalled();
      expect(content.parentElement).toHaveClass('rc-notification-list-hovered');

      rerender(list(160));
      expect(gaps()).toHaveLength(1);
      fireEvent.mouseLeave(gaps()[0]);
      expect(content.parentElement).not.toHaveClass('rc-notification-stack-expanded');
      expect(gaps()).toHaveLength(0);
      rerender(list(88, false));
      fireEvent.mouseEnter(content);
      expect(gaps()).toHaveLength(0);
    });

    function transition(
      node: Element,
      propertyName: string,
      type = 'transitionend',
      pseudoElement = '',
    ) {
      fireEvent(node, new TransitionEvent(type, { bubbles: true, propertyName, pseudoElement }));
    }

    function advanceFrame() {
      act(() => {
        vi.advanceTimersToNextFrame();
      });
    }

    it.each(['top', 'bottom'] as const)(
      'follows the visible %s gap when the middle notice leaves',
      (edge) => {
        vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
        const list = (middle: boolean) => (
          <NotificationList
            placement={edge}
            stack={{ threshold: 1 }}
            motion={{ motionName: 'fade', motionAppear: false }}
            configList={[
              { key: 'old', title: 'Old', style: { width: 100, left: 50 }, duration: false },
              ...(middle ? [{ key: 'middle', style: { width: 90, left: 60 } }] : []),
              { key: 'new', style: { width: 130, left: 0 }, duration: false },
            ]}
          />
        );
        const { container, rerender } = render(list(true));
        const content = container.querySelector('.rc-notification-list-content');
        const [old, leaving, newest] = content.children;
        fireEvent.mouseEnter(newest);
        expect(content.querySelectorAll('.rc-notification-list-gap')).toHaveLength(2);

        // The list is scaled independently on each axis. The old card is still
        // 21 local pixels away, even though its target gap is only 8px.
        const box = (left: number, offset: number, width: number) =>
          new DOMRect(
            30 + left * 2,
            100 + (edge === 'top' ? offset : 88 - offset - 40) * 1.5,
            width * 2,
            60,
          );
        vi.spyOn(content, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 100, 624, 132));
        Object.defineProperty(content, 'clientHeight', { value: 88 });
        const newestRect = vi
          .spyOn(newest, 'getBoundingClientRect')
          .mockReturnValue(box(20, 4, 120));
        const rect = vi.spyOn(old, 'getBoundingClientRect').mockReturnValue(box(80, 65, 100));
        const leavingRect = vi.spyOn(leaving, 'getBoundingClientRect');
        const running = { transitionProperty: edge, playState: 'running' };
        const animation = { ...running, playState: 'paused', pending: false };
        Object.defineProperty(old, 'getAnimations', {
          value: () => [
            animation,
            { ...running, effect: { pseudoElement: '::after' } },
            { ...running, effect: { target: old.firstElementChild } },
            { ...running, transitionProperty: 'left' },
          ],
        });
        rerender(list(false));
        expect(leaving).toHaveAttribute('data-notification-index', '1');
        expect(old).toHaveAttribute('data-notification-index', '1');
        const gap = content.querySelector('.rc-notification-list-gap');
        expect(gap).toHaveStyle({ [edge]: '44px', height: '21px', left: '80px', width: '60px' });
        expect(leavingRect).not.toHaveBeenCalled();

        // Cover both fractional edges in local pixels without widening the overlap.
        newestRect.mockReturnValueOnce(box(20, 4.75, 120));
        rect.mockReturnValueOnce(box(80.25, 54.25, 100));
        advanceFrame();
        expect(gap).toHaveStyle({
          [edge]: '44px',
          height: '11px',
          left: '80.25px',
          width: '59.75px',
        });

        // Scrub a paused transition, then reverse it before the old cancel arrives.
        rect.mockReturnValue(box(150, 60, 100));
        advanceFrame();
        expect(gap).toHaveStyle({ width: '0px' });
        rect.mockReturnValue(box(80, 39, 100));
        advanceFrame();
        expect(gap).toHaveStyle({ height: '0px' });
        animation.playState = 'idle';
        animation.pending = true;
        rect.mockReturnValue(box(80, 56, 100));
        transition(old, edge, 'transitioncancel');
        expect(gap).toHaveStyle({ height: '12px', width: '60px' });
        animation.pending = false;
        animation.playState = 'running';
        rect.mockReturnValue(box(80, 54, 100));
        advanceFrame();
        expect(gap).toHaveStyle({ height: '10px' });
        animation.playState = 'finished';
        advanceFrame();
        expect(gap).toHaveStyle({ [edge]: '40px', height: '8px', left: '50px', width: '80px' });
        rect.mockClear();
        advanceFrame();
        expect(rect).not.toHaveBeenCalled();
      },
    );

    it.each(['top', 'bottom'] as const)(
      'tracks the moving %s gap inside a scaled list with asymmetric borders',
      (edge) => {
        vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
        const { container } = render(
          <NotificationList
            placement={edge}
            stack
            styles={{ listContent: { borderStyle: 'solid', borderWidth: '2px 3px 5px 7px' } }}
            configList={[
              { key: 'old', style: { width: 100, left: 50 }, duration: false },
              { key: 'new', style: { width: 130, left: 0 }, duration: false },
            ]}
          />,
        );
        const content = container.querySelector('.rc-notification-list-content');
        const [old, newest] = content.children;
        const gap = content.querySelector('.rc-notification-list-gap');
        // Scale the 312 x 88 padding box and its borders by 1.5 horizontally and 2 vertically.
        vi.spyOn(content, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 100, 483, 190));
        const box = (left: number, offset: number, width: number) =>
          new DOMRect(
            30 + (7 + left) * 1.5,
            100 + (2 + (edge === 'top' ? offset : 88 - offset - 40)) * 2,
            width * 1.5,
            80,
          );
        vi.spyOn(newest, 'getBoundingClientRect').mockReturnValue(box(0, 0, 130));
        vi.spyOn(old, 'getBoundingClientRect').mockReturnValue(box(50.5, 53.25, 100));

        transition(old, edge, 'transitionstart');
        expect(gap).toHaveStyle({
          [edge]: '40px',
          height: '14px',
          left: '50.5px',
          width: '79.5px',
        });
        transition(old, edge);
        expect(gap).toHaveStyle({ [edge]: '40px', height: '8px', left: '50px', width: '80px' });
      },
    );

    it('shares one vertical frame and restores the latest static gap without getAnimations', () => {
      vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
      vi.stubGlobal('ResizeObserver', undefined);
      const list = (left: number, placement: 'topRight' | 'bottomRight' = 'topRight') => (
        <NotificationList
          placement={placement}
          stack={{ threshold: 1 }}
          configList={[
            { key: 'old', title: 'Old', style: { width: 110, left }, duration: false },
            { key: 'new', style: { width: 150, left: 0 }, duration: false },
          ]}
        />
      );
      const { container, rerender, unmount } = render(list(0));
      const content = container.querySelector('.rc-notification-list-content');
      const [old, newest] = content.children;
      fireEvent.mouseEnter(old);
      const gap = content.querySelector('.rc-notification-list-gap');
      vi.spyOn(content, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 312, 88));
      Object.defineProperty(content, 'clientHeight', { value: 88 });
      vi.spyOn(newest, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 150, 40));
      const rect = vi
        .spyOn(old, 'getBoundingClientRect')
        .mockReturnValue(new DOMRect(0, 61, 110, 40));
      transition(old.firstElementChild, 'top', 'transitionstart');
      transition(old, 'top', 'transitionrun', '::before');
      transition(old, 'opacity', 'transitionstart');
      expect(rect).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
      expect(gap).toHaveStyle({ height: '8px' });

      transition(old, 'top', 'transitionrun');
      expect(gap).toHaveStyle({ height: '21px' });
      transition(old, 'top', 'transitionstart');
      transition(newest, 'top', 'transitionstart');
      expect(vi.getTimerCount()).toBe(1);
      transition(newest, 'top');
      rerender(list(80));
      const readHeight = vi.fn(() => 40);
      Object.defineProperty(old, 'offsetHeight', { get: readHeight });
      rect.mockReturnValue(new DOMRect(60, 53, 110, 40));
      advanceFrame();
      expect(gap).toHaveStyle({ left: '60px', width: '90px', height: '13px' });
      transition(old, 'top', 'transitioncancel');
      expect(readHeight).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
      expect(gap).toHaveStyle({ left: '80px', width: '70px', top: '40px', height: '8px' });

      transition(old, 'top', 'transitionstart');
      expect(vi.getTimerCount()).toBe(1);
      rerender(list(80, 'bottomRight'));
      expect(vi.getTimerCount()).toBe(0);
      expect(gap).toHaveStyle({ bottom: '40px', height: '8px' });
      rerender(list(80));
      expect(vi.getTimerCount()).toBe(0);
      transition(old, 'top', 'transitionstart');
      expect(vi.getTimerCount()).toBe(1);
      fireEvent.mouseLeave(content);
      expect(vi.getTimerCount()).toBe(0);
      fireEvent.mouseEnter(content);
      expect(vi.getTimerCount()).toBe(0);
      transition(old, 'top', 'transitionstart');
      expect(vi.getTimerCount()).toBe(1);
      unmount();
      transition(old, 'top', 'transitionrun');
      expect(vi.getTimerCount()).toBe(0);
    });

    function mockResizeObserver() {
      const observed = new Set<Element>();
      const observe = vi.fn((node: Element) => observed.add(node));
      const unobserve = vi.fn((node: Element) => observed.delete(node));
      const disconnect = vi.fn(() => observed.clear());
      let resize: () => void;
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            resize = callback;
          }
          observe = observe;
          unobserve = unobserve;
          disconnect = disconnect;
        },
      );
      return { observed, observe, unobserve, disconnect, resize: () => resize() };
    }

    it.each(['topLeft', 'bottomLeft'] as const)(
      'updates the %s gap after a same-key inset transition without resizing',
      (placement) => {
        vi.stubGlobal('ResizeObserver', undefined);
        const onTransitionEnd = vi.fn();
        const onTransitionCancel = vi.fn();
        const list = (left: number) => (
          <NotificationList
            placement={placement}
            stack
            configList={[
              {
                key: 'moving',
                style: { width: 110, left },
                duration: false,
                props: { onTransitionEnd, onTransitionCancel },
              },
              { key: 'fixed', style: { width: 150, left: 0 }, duration: false },
            ]}
          />
        );
        const { container, rerender } = render(list(0));
        const notice = container.querySelector('.rc-notification-notice');
        const gap = () => container.querySelector('.rc-notification-list-gap');
        expect(gap()).toHaveStyle({ left: '0px', width: '110px' });

        // The layout effect still sees the previous position as the transition starts.
        const offsetLeft = vi.fn(() => 0);
        Object.defineProperty(notice, 'offsetLeft', { get: offsetLeft });
        rerender(list(90));
        offsetLeft.mockReturnValue(90);
        transition(notice, 'left');
        expect(gap()).toHaveStyle({ left: '90px', width: '60px' });

        rerender(list(190));
        offsetLeft.mockReturnValue(190);
        transition(notice, 'left');
        expect(gap()).toBeNull();

        rerender(list(40));
        offsetLeft.mockReturnValue(40);
        transition(notice, 'left');
        expect(gap()).toHaveStyle({ left: '40px', width: '110px' });

        rerender(list(190));
        offsetLeft.mockReturnValue(80);
        transition(notice, 'left', 'transitioncancel');
        expect(gap()).toHaveStyle({ left: '80px', width: '70px' });
        expect(onTransitionEnd).toHaveBeenCalledTimes(3);
        expect(onTransitionCancel).toHaveBeenCalledTimes(1);
      },
    );

    it.each(['top', 'bottom'] as const)('tracks the %s gap while an inset reverses', (edge) => {
      vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
      const list = (left: number) => (
        <NotificationList
          placement={edge}
          stack={{ threshold: 1 }}
          configList={[
            { key: 'moving', style: { width: 110, left }, duration: false },
            { key: 'fixed', style: { width: 150, left: 0 }, duration: false },
          ]}
        />
      );
      const { container, rerender } = render(list(0));
      const notice = container.querySelector('.rc-notification-notice');
      const gap = () => container.querySelector('.rc-notification-list-gap');
      const offsetLeft = vi.fn(() => 0);
      Object.defineProperty(notice, 'offsetLeft', { get: offsetLeft });
      fireEvent.mouseEnter(notice);
      expect(gap()).toHaveStyle({ left: '0px', width: '110px', height: '8px' });

      rerender(list(90));
      transition(notice, 'left', 'transitionstart');
      offsetLeft.mockReturnValue(60);
      advanceFrame();
      expect(gap()).toHaveStyle({ left: '60px', width: '90px' });
      offsetLeft.mockReturnValue(85);
      advanceFrame();
      expect(gap()).toHaveStyle({ left: '85px', width: '65px' });

      rerender(list(0));
      transition(notice, 'left', 'transitioncancel');
      expect(vi.getTimerCount()).toBe(0);
      transition(notice, 'left', 'transitionstart');
      offsetLeft.mockReturnValue(30);
      advanceFrame();
      expect(gap()).toHaveStyle({ left: '30px', width: '110px' });
      offsetLeft.mockReturnValue(0);
      transition(notice, 'left');
      expect(gap()).toHaveStyle({ left: '0px', width: '110px' });
      expect(vi.getTimerCount()).toBe(0);
    });

    it('measures only the expanded notice itself and releases replaced nodes', () => {
      vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
      const { observed } = mockResizeObserver();
      const list = (key: string) => (
        <NotificationList
          placement="topRight"
          stack={{ threshold: 1 }}
          configList={[
            { key, title: 'Moving', style: { width: 110 }, duration: false },
            { key: 'fixed', style: { width: 150 }, duration: false },
          ]}
        />
      );
      const { container, rerender, unmount } = render(list('first'));
      const content = container.querySelector('.rc-notification-list-content');
      const first = content.querySelector('.rc-notification-notice');
      const readHeight = vi.fn(() => 40);
      Object.defineProperty(first, 'offsetHeight', { get: readHeight });
      fireEvent.mouseEnter(content);
      readHeight.mockClear();
      transition(first.firstElementChild, 'right', 'transitionstart');
      transition(first, 'right', 'transitionstart', '::before');
      transition(first, 'top', 'transitionstart');
      expect(vi.getTimerCount()).toBe(0);
      transition(first.firstElementChild, 'right');
      transition(first, 'top');
      transition(first, 'transform', 'transitioncancel');
      expect(readHeight).not.toHaveBeenCalled();
      transition(first, 'right');
      expect(readHeight).toHaveBeenCalledTimes(1);

      transition(first, 'right', 'transitionstart');
      transition(first, 'inset-inline-start', 'transitionstart');
      expect(vi.getTimerCount()).toBe(1);
      transition(first, 'right');
      transition(first, 'inset-inline-start', 'transitioncancel', '::after');
      readHeight.mockClear();
      advanceFrame();
      expect(readHeight).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(1);
      transition(first, 'inset-inline-start', 'transitioncancel');
      expect(vi.getTimerCount()).toBe(0);

      transition(first, 'right', 'transitionstart');
      rerender(list('replacement'));
      expect(vi.getTimerCount()).toBe(0);
      const replacement = content.querySelector('.rc-notification-notice');
      expect(replacement).not.toBe(first);
      expect(observed.has(first)).toBe(false);
      expect(observed.has(replacement)).toBe(true);
      Object.defineProperty(replacement, 'offsetHeight', { get: readHeight });
      readHeight.mockClear();
      transition(first, 'right');
      expect(readHeight).not.toHaveBeenCalled();
      transition(replacement, 'right', 'transitioncancel');
      expect(readHeight).toHaveBeenCalledTimes(1);

      transition(replacement, 'inset-inline-end', 'transitionstart');
      expect(vi.getTimerCount()).toBe(1);
      fireEvent.mouseLeave(content);
      transition(replacement, 'left', 'transitionstart');
      expect(vi.getTimerCount()).toBe(0);
      readHeight.mockClear();
      transition(replacement, 'right');
      expect(readHeight).not.toHaveBeenCalled();
      fireEvent.mouseEnter(content);
      transition(replacement, 'right', 'transitionstart');
      expect(vi.getTimerCount()).toBe(1);
      unmount();
      transition(replacement, 'left', 'transitionstart');
      expect(vi.getTimerCount()).toBe(0);
      readHeight.mockClear();
      transition(replacement, 'right', 'transitioncancel');
      expect(readHeight).not.toHaveBeenCalled();
      expect(observed.size).toBe(0);
    });

    it('keeps the same size map and observer when a mounted key is cleared twice', () => {
      const { observed, observe, unobserve, disconnect } = mockResizeObserver();
      const { result, unmount } = renderHook(() => useSizes(true));
      const [, setNodeSize] = result.current;
      const firstRef = (node: HTMLDivElement | null) => setNodeSize('first', node);
      const secondRef = (node: HTMLDivElement | null) => setNodeSize('second', node);
      const cards = render(
        <>
          <div key="first" ref={firstRef} style={{ width: 110 }} />
          <div key="second" ref={secondRef} style={{ width: 150 }} />
        </>,
      );
      const [first, second] = cards.container.children;
      expect(observe).toHaveBeenCalledTimes(3);
      expect(result.current[0].first.width).toBe(110);
      const remaining = result.current[0].second;
      expect(remaining.width).toBe(150);

      cards.rerender(<div key="second" ref={secondRef} style={{ width: 150 }} />);
      const afterRemoval = result.current[0];
      expect(afterRemoval).toEqual({ second: remaining });
      act(() => firstRef(null));
      expect(result.current[0]).toBe(afterRemoval);
      expect(result.current[0].second).toBe(remaining);
      expect(observed).toEqual(new Set([cards.container, second]));
      expect(unobserve).toHaveBeenCalledTimes(1);
      expect(unobserve).toHaveBeenCalledWith(first);
      expect(disconnect).not.toHaveBeenCalled();

      cards.unmount();
      expect(result.current[0]).toEqual({});
      unmount();
      expect(observed.size).toBe(0);
      expect(unobserve).toHaveBeenCalledTimes(2);
      expect(unobserve).toHaveBeenLastCalledWith(second);
      expect(disconnect).toHaveBeenCalledTimes(1);
    });

    it('keeps gap elements out of the layout without matching stack styles', () => {
      const { container } = render(
        <NotificationList
          prefixCls="custom"
          placement="topRight"
          stack
          styles={{ listContent: { rowGap: 8 } }}
          configList={[{ key: 1, style: { width: 100 } }, { key: 2 }]}
        />,
      );
      expect(getComputedStyle(container.querySelector('.custom-list-gap')).display).toBe('none');
    });

    it('tracks percentage widths and releases the observer when unmounted', () => {
      const { observed, resize } = mockResizeObserver();
      const list = (stack: boolean) => (
        <NotificationList
          placement="topRight"
          stack={stack}
          configList={[
            { key: 1, style: { width: '50%' }, duration: false },
            { key: 2, duration: false },
          ]}
        />
      );
      const { container, rerender, unmount } = render(list(true));
      const content = container.querySelector('.rc-notification-list-content');
      expect(observed.has(content)).toBe(true);
      expect(observed.has(content.querySelector('.rc-notification-notice'))).toBe(true);
      contentWidth = 400;
      act(() => resize());
      expect(content.querySelector('.rc-notification-list-gap')).toHaveStyle({
        width: '200px',
        left: '200px',
      });
      rerender(list(false));
      expect(observed.size).toBe(0);
      expect(content.querySelector('.rc-notification-list-gap')).toBeNull();
      rerender(list(true));
      expect(observed.size).toBe(3);
      unmount();
      expect(observed.size).toBe(0);
    });
  });

  it('support stack', () => {
    const Demo = () => {
      const [api, holder] = useNotification({
        stack: { threshold: 3 },
      });
      return (
        <>
          <button
            type="button"
            onClick={() => {
              api.open({
                description: <div className="context-content">Test</div>,
                duration: false,
              });
            }}
          />
          {holder}
        </>
      );
    };

    const { container } = render(<Demo />);
    for (let i = 0; i < 3; i++) {
      fireEvent.click(container.querySelector('button'));
    }
    expect(document.querySelectorAll('.rc-notification-notice')).toHaveLength(3);
    expect(document.querySelector('.rc-notification-stack')).toBeTruthy();
    expect(document.querySelector('.rc-notification-stack-expanded')).toBeTruthy();

    for (let i = 0; i < 2; i++) {
      fireEvent.click(container.querySelector('button'));
    }
    expect(document.querySelectorAll('.rc-notification-notice')).toHaveLength(5);
    expect(document.querySelector('.rc-notification-stack-expanded')).toBeFalsy();

    fireEvent.mouseEnter(document.querySelector('.rc-notification-list'));
    expect(document.querySelector('.rc-notification-stack-expanded')).toBeFalsy();

    fireEvent.mouseEnter(document.querySelector('.rc-notification-list-content'));
    expect(document.querySelector('.rc-notification-stack-expanded')).toBeTruthy();
  });

  it('hides notices beyond the threshold until the stack expands', async () => {
    const source = await readFile('assets/index.less', 'utf-8');
    const { css } = await less.render(source);
    const stylesheet = document.createElement('style');
    stylesheet.textContent = css;
    document.head.appendChild(stylesheet);

    const Demo = () => {
      const [api, holder] = useNotification({ stack: { threshold: 3 } });

      return (
        <>
          <button
            type="button"
            onClick={() => {
              for (let i = 0; i < 5; i++) {
                api.open({ title: `Notice ${i}`, closable: true, duration: false });
              }
            }}
          />
          {holder}
        </>
      );
    };

    try {
      const { container } = render(<Demo />);
      fireEvent.click(container.querySelector('button'));

      const hiddenNotice = document.querySelector(
        '.rc-notification-notice:not(.rc-notification-notice-stack-in-threshold)',
      );
      const shownNotice = document.querySelector('.rc-notification-notice-stack-in-threshold');

      expect(getComputedStyle(hiddenNotice).visibility).toBe('hidden');
      expect(getComputedStyle(shownNotice).visibility).toBe('visible');

      const list = document.querySelector('.rc-notification-list');
      const listContent = list.querySelector('.rc-notification-list-content');
      fireEvent.mouseEnter(listContent);

      expect(getComputedStyle(hiddenNotice).visibility).toBe('visible');
      expect(getComputedStyle(list).pointerEvents).toBe('none');
      expect(getComputedStyle(listContent).pointerEvents).toBe('auto');
    } finally {
      stylesheet.remove();
    }
  });

  it('should collapse when amount is less than threshold', () => {
    const Demo = () => {
      const [api, holder] = useNotification({
        stack: { threshold: 3 },
      });
      return (
        <>
          <button
            type="button"
            onClick={() => {
              api.open({
                description: <div className="context-content">Test</div>,
                duration: false,
                closable: true,
              });
            }}
          />
          {holder}
        </>
      );
    };

    const { container } = render(<Demo />);
    for (let i = 0; i < 5; i++) {
      fireEvent.click(container.querySelector('button'));
    }
    expect(document.querySelectorAll('.rc-notification-notice')).toHaveLength(5);
    expect(document.querySelector('.rc-notification-stack')).toBeTruthy();
    expect(document.querySelector('.rc-notification-stack-expanded')).toBeFalsy();

    fireEvent.mouseEnter(document.querySelector('.rc-notification-list-content'));
    expect(document.querySelector('.rc-notification-stack-expanded')).toBeTruthy();

    fireEvent.click(document.querySelector('.rc-notification-notice-close'));
    expect(document.querySelectorAll('.rc-notification-notice')).toHaveLength(4);
    expect(document.querySelector('.rc-notification-stack-expanded')).toBeTruthy();

    fireEvent.mouseLeave(document.querySelector('.rc-notification-list-content'));
    expect(document.querySelector('.rc-notification-stack-expanded')).toBeFalsy();
  });
});
