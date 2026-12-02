import React, { ReactElement } from 'react';
import { render, fireEvent, act } from '@testing-library/react';
import { useNotification } from '../src';
import type { NotificationAPI, NotificationConfig } from '../src';
import NotificationProvider from '../src/NotificationProvider';

require('../assets/index.less');

describe('Notification.Hooks', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function renderDemo(config?: NotificationConfig) {
    let instance: NotificationAPI;

    const Demo = () => {
      const [api, holder] = useNotification(config);
      instance = api;

      return holder;
    };

    const renderResult = render(<Demo />);

    return { ...renderResult, instance };
  }

  function step(time: number, slice = 16) {
    let current = 0;

    while (current < time) {
      vi.advanceTimersByTime(slice);
      current += slice;
    }
  }

  it('works', async () => {
    const Context = React.createContext({ name: 'light' });

    const Demo = () => {
      const [api, holder] = useNotification();
      return (
        <Context.Provider value={{ name: 'bamboo' }}>
          <button
            type="button"
            onClick={() => {
              api.open({
                duration: 0.1,
                description: (
                  <Context.Consumer>
                    {({ name }) => <div className="context-content">{name}</div>}
                  </Context.Consumer>
                ),
              });
            }}
          />
          {holder}
        </Context.Provider>
      );
    };

    const { container: demoContainer, unmount } = render(<Demo />);
    fireEvent.click(demoContainer.querySelector('button'));

    expect(document.querySelector('.context-content').textContent).toEqual('bamboo');

    act(() => {
      vi.runAllTimers();
    });
    expect(document.querySelectorAll('.rc-notification-notice')).toHaveLength(0);

    unmount();
  });

  it('key replace', async () => {
    const Demo = () => {
      const [api, holder] = useNotification();
      return (
        <>
          <button
            type="button"
            onClick={() => {
              api.open({
                key: 'little',
                duration: 1000,
                description: <div className="context-content">light</div>,
              });

              setTimeout(() => {
                api.open({
                  key: 'little',
                  duration: 1000,
                  description: <div className="context-content">bamboo</div>,
                });
              }, 500);
            }}
          />
          {holder}
        </>
      );
    };

    const { container: demoContainer, unmount } = render(<Demo />);
    fireEvent.click(demoContainer.querySelector('button'));

    expect(document.querySelector('.context-content').textContent).toEqual('light');

    act(() => {
      step(500);
    });
    expect(document.querySelector('.context-content').textContent).toEqual('bamboo');

    unmount();
  });

  it('duration config', () => {
    const { instance } = renderDemo({
      duration: 0,
    });

    act(() => {
      instance.open({
        description: <div className="bamboo" />,
      });
    });

    expect(document.querySelector('.bamboo')).toBeTruthy();

    act(() => {
      vi.runAllTimers();
    });
    expect(document.querySelector('.bamboo')).toBeTruthy();

    // Can be override
    act(() => {
      instance.open({
        description: <div className="little" />,
        duration: 1,
      });
    });

    act(() => {
      vi.runAllTimers();
    });
    expect(document.querySelector('.little')).toBeFalsy();

    // Can be undefined
    act(() => {
      instance.open({
        description: <div className="light" />,
        duration: undefined,
      });
    });

    act(() => {
      vi.runAllTimers();
    });
    expect(document.querySelector('.light')).toBeTruthy();
  });

  it('support renderNotifications', () => {
    const Wrapper = ({ children }) => {
      return (
        <NotificationProvider classNames={{ notice: 'apple', list: 'banana' }}>
          {children}
        </NotificationProvider>
      );
    };

    const renderNotifications = (node: ReactElement) => {
      return <Wrapper>{node}</Wrapper>;
    };
    const { instance } = renderDemo({
      renderNotifications,
    });

    act(() => {
      instance.open({
        description: <div className="bamboo" />,
        style: { color: 'red' },
        className: 'custom-notice',
      });
    });

    expect(document.querySelector('.rc-notification')).toHaveClass('banana');
    expect(document.querySelector('.custom-notice')).toHaveClass('apple');
  });

  it('distinguishes numeric and string keys with the same string representation', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const offsetHeightSpy = vi
      .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
      .mockReturnValue(50);

    try {
      const { instance, unmount } = renderDemo();

      act(() => {
        instance.open({
          key: 1,
          duration: 0,
          description: 'Numeric 1',
        });
        instance.open({
          key: '1',
          duration: 0,
          description: 'String 1',
        });
      });

      const notices = Array.from(document.querySelectorAll<HTMLElement>('.rc-notification-notice'));
      expect(notices).toHaveLength(2);
      expect(notices.map((node) => node.textContent)).toEqual(['Numeric 1', 'String 1']);
      expect(notices.map((node) => node.getAttribute('data-notification-index'))).toEqual([
        '1',
        '0',
      ]);
      expect(notices.map((node) => node.style.getPropertyValue('--notification-y'))).toEqual([
        '50px',
        '0px',
      ]);
      expect(errorSpy).not.toHaveBeenCalled();

      act(() => {
        instance.close(1);
      });

      const remaining = Array.from(
        document.querySelectorAll<HTMLElement>('.rc-notification-notice'),
      );
      expect(remaining).toHaveLength(1);
      expect(remaining[0].textContent).toBe('String 1');

      unmount();
    } finally {
      offsetHeightSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });
});
