import { readFile } from 'node:fs/promises';
import less from 'less';
import { NotificationList, useNotification } from '../src';
import { act, fireEvent, render } from '@testing-library/react';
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
      const observed = new Set<Element>();
      let resize: () => void;
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            resize = callback;
          }
          observe = (node: Element) => observed.add(node);
          unobserve = (node: Element) => observed.delete(node);
          disconnect = () => observed.clear();
        },
      );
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
