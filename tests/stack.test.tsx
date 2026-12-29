import { readFile } from 'node:fs/promises';
import less from 'less';
import { useNotification } from '../src';
import { fireEvent, render } from '@testing-library/react';
import React from 'react';

import '../assets/index.less';

describe('stack', () => {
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

      fireEvent.mouseEnter(document.querySelector('.rc-notification-list-content'));

      expect(getComputedStyle(hiddenNotice).visibility).toBe('visible');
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

  it('keeps the close button above the stack overlay', async () => {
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
              api.open({ title: 'Notice', closable: true, duration: false });
            }}
          />
          {holder}
        </>
      );
    };

    try {
      const { container } = render(<Demo />);
      fireEvent.click(container.querySelector('button'));

      const closeButton = document.querySelector('.rc-notification-notice-close');
      expect(closeButton).toBeTruthy();
      expect(getComputedStyle(closeButton).zIndex).toBe('1');
    } finally {
      stylesheet.remove();
    }
  });
});
