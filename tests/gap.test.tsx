import * as React from 'react';
import { render } from '@testing-library/react';
import { useNotification } from '../src';
import { vi } from 'vitest';

describe('notification list gap', () => {
  it('updates offsets and height when the gap changes while notices are visible', () => {
    const mockHeight = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
    const Demo = ({ gap, rowGap }: { gap: number; rowGap?: number }) => {
      const [api, holder] = useNotification({ styles: { listContent: { gap, rowGap } } });
      React.useEffect(() => {
        api.open({ key: 'first', title: 'First', duration: false });
        api.open({ key: 'second', title: 'Second', duration: false });
      }, [api]);
      return holder;
    };
    try {
      const { rerender } = render(<Demo gap={10} rowGap={10} />);
      const content = document.querySelector<HTMLElement>('.rc-notification-list-content')!;
      const first = document.querySelector<HTMLElement>('.rc-notification-notice')!;
      expect(first.style.getPropertyValue('--notification-y')).toBe('30px');
      expect(content.style.height).toBe('50px');
      rerender(<Demo gap={25} rowGap={25} />);
      expect(first.style.getPropertyValue('--notification-y')).toBe('45px');
      expect(content.style.height).toBe('65px');
      rerender(<Demo gap={25} rowGap={5} />);
      expect(first.style.getPropertyValue('--notification-y')).toBe('25px');
      expect(content.style.height).toBe('45px');
    } finally {
      mockHeight.mockRestore();
    }
  });
});

describe('notification list content class gap', () => {
  it('recomputes spacing when a semantic content class changes', () => {
    const mockHeight = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
    const stylesheet = document.createElement('style');
    stylesheet.textContent = '.compact { row-gap: 4px } .spacious { row-gap: 16px }';
    document.head.appendChild(stylesheet);
    const Demo = ({ className }: { className: string }) => {
      const [api, holder] = useNotification({ classNames: { listContent: className } });
      React.useEffect(() => {
        api.open({ key: 'first', title: 'First', duration: false });
        api.open({ key: 'second', title: 'Second', duration: false });
      }, [api]);
      return holder;
    };
    try {
      const { rerender } = render(<Demo className="compact" />);
      const content = document.querySelector<HTMLElement>('.rc-notification-list-content')!;
      const first = document.querySelector<HTMLElement>('.rc-notification-notice')!;
      expect(first.style.getPropertyValue('--notification-y')).toBe('24px');
      expect(content.style.height).toBe('44px');
      rerender(<Demo className="spacious" />);
      expect(first.style.getPropertyValue('--notification-y')).toBe('36px');
      expect(content.style.height).toBe('56px');
      rerender(<Demo className="compact" />);
      expect(first.style.getPropertyValue('--notification-y')).toBe('24px');
      expect(content.style.height).toBe('44px');
    } finally {
      stylesheet.remove();
      mockHeight.mockRestore();
    }
  });
});
