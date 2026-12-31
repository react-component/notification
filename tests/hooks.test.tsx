import React, { ReactElement } from 'react';
import { render, fireEvent, act } from '@testing-library/react';
import { getNodeRef, useComposeRef } from '@rc-component/util';
import type { NotificationsRef } from '../src/Notifications';
import { useNotification } from '../src';
import type { NotificationAPI, NotificationConfig } from '../src';
import NotificationProvider from '../src/NotificationProvider';

import '../assets/index.less';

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

  it('flushes queued notifications when the holder mounts later', () => {
    const DelayedHolder = ({ holder }: { holder: ReactElement }) => {
      const [visible, setVisible] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setVisible(true)}>
            Mount holder
          </button>
          {visible && holder}
        </>
      );
    };

    const Demo = () => {
      const [api, holder] = useNotification({ duration: 0 });
      return (
        <>
          <button
            type="button"
            onClick={() => {
              api.open({ key: 'first', description: 'Removed notice' });
              api.close('first');
              api.open({ key: 'second', description: 'Queued notice' });
            }}
          >
            Queue notifications
          </button>
          <DelayedHolder holder={holder} />
        </>
      );
    };

    const { getByRole, queryByText, getAllByText } = render(<Demo />);
    fireEvent.click(getByRole('button', { name: 'Queue notifications' }));
    expect(queryByText('Queued notice')).toBeNull();

    fireEvent.click(getByRole('button', { name: 'Mount holder' }));
    expect(getAllByText('Queued notice')).toHaveLength(1);
    expect(queryByText('Removed notice')).toBeNull();
  });

  it('keeps queued notifications when the holder unmounts before they flush', () => {
    const Demo = () => {
      const [visible, setVisible] = React.useState(true);
      const [api, holder] = useNotification({ duration: 0 });

      return (
        <>
          <button
            type="button"
            onClick={() => {
              api.open({ description: 'Notice after remount' });
              setVisible(false);
            }}
          >
            Queue and unmount
          </button>
          <button type="button" onClick={() => setVisible(true)}>
            Remount holder
          </button>
          {visible && holder}
        </>
      );
    };

    const { getByRole, queryByText, getAllByText } = render(<Demo />);
    fireEvent.click(getByRole('button', { name: 'Queue and unmount' }));
    expect(queryByText('Notice after remount')).toBeNull();

    fireEvent.click(getByRole('button', { name: 'Remount holder' }));
    expect(getAllByText('Notice after remount')).toHaveLength(1);
  });

  it('keeps a notification batched with a holder key change', () => {
    const Demo = () => {
      const [holderKey, setHolderKey] = React.useState(0);
      const [api, holder] = useNotification({ duration: 0 });

      return (
        <>
          <button
            type="button"
            onClick={() => {
              api.open({ description: 'Notice for the new holder' });
              setHolderKey(1);
            }}
          >
            Open and replace holder
          </button>
          <React.Fragment key={holderKey}>{holder}</React.Fragment>
        </>
      );
    };

    const { getByRole, getAllByText } = render(<Demo />);
    fireEvent.click(getByRole('button', { name: 'Open and replace holder' }));
    expect(getAllByText('Notice for the new holder')).toHaveLength(1);
  });

  it('uses the new maxCount for a notification batched with the change', () => {
    const Demo = () => {
      const [maxCount, setMaxCount] = React.useState(1);
      const [api, holder] = useNotification({ duration: 0, maxCount });

      return (
        <>
          <button type="button" onClick={() => api.open({ key: 'a', description: 'Notice A' })}>
            Open A
          </button>
          <button
            type="button"
            onClick={() => {
              setMaxCount(2);
              api.open({ key: 'b', description: 'Notice B' });
            }}
          >
            Raise limit and open B
          </button>
          {holder}
        </>
      );
    };

    const { getByRole, queryByText } = render(<Demo />);
    fireEvent.click(getByRole('button', { name: 'Open A' }));
    fireEvent.click(getByRole('button', { name: 'Raise limit and open B' }));
    expect(queryByText('Notice A')).toBeTruthy();
    expect(queryByText('Notice B')).toBeTruthy();
  });

  it('runs each queued task once when maxCount changes in the same batch', () => {
    const opened = vi.fn();
    const trackHolder = (instance: NotificationsRef | null) => {
      if (instance) {
        const original = instance.open;
        vi.spyOn(instance, 'open').mockImplementation((config) => {
          opened(config.key);
          original(config);
        });
      }
    };

    const Demo = () => {
      const [maxCount, setMaxCount] = React.useState(3);
      const [api, holder] = useNotification({ duration: 0, maxCount });
      const ref = useComposeRef(getNodeRef<NotificationsRef>(holder), trackHolder);
      const open = (key: string) => api.open({ key, description: `Notice ${key}` });

      return (
        <>
          <button
            type="button"
            onClick={() => {
              open('a');
              open('b');
            }}
          >
            Open A and B
          </button>
          <button
            type="button"
            onClick={() => {
              setMaxCount(2);
              open('a');
              open('c');
            }}
          >
            Lower limit and reopen
          </button>
          {React.cloneElement(holder as ReactElement<React.RefAttributes<NotificationsRef>>, {
            ref,
          })}
        </>
      );
    };

    const { getByRole, queryByText } = render(<Demo />);
    fireEvent.click(getByRole('button', { name: 'Open A and B' }));
    fireEvent.click(getByRole('button', { name: 'Lower limit and reopen' }));
    expect(opened.mock.calls).toEqual([['a'], ['b'], ['a'], ['c']]);
    expect(queryByText('Notice b')).toBeTruthy();
    expect(queryByText('Notice c')).toBeTruthy();
    expect(queryByText('Notice a')).toBeNull();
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
});
