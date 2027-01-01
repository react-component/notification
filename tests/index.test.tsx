import { fireEvent, render } from '@testing-library/react';
import React from 'react';
import { act } from 'react-dom/test-utils';
import type { NotificationAPI, NotificationConfig, NotificationProgressProps } from '../src';
import { Notification, useNotification } from '../src';

require('../assets/index.less');

// 🔥 Note: In latest version. We remove static function.
// This only test for hooks usage.
describe('Notification.Basic', () => {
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

  function expectContentStyle(selector: string, content: string) {
    expect((document.querySelector(selector) as HTMLElement).style.content).toBe(`"${content}"`);
  }

  it('works', () => {
    const { instance, unmount } = renderDemo();

    act(() => {
      instance.open({
        description: <p className="test">1</p>,
        duration: 0.1,
      });
    });
    expect(document.querySelector('.test')).toBeTruthy();

    act(() => {
      vi.runAllTimers();
    });
    expect(document.querySelector('.test')).toBeFalsy();

    unmount();
  });

  it('resets duration when updating a notification with the same key', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        key: 'update',
        description: <p className="test">first</p>,
        duration: 1,
      });
    });

    act(() => {
      step(800);
    });

    act(() => {
      instance.open({
        key: 'update',
        description: <p className="test">second</p>,
        duration: 1,
      });
    });

    act(() => {
      step(300);
    });

    expect(document.querySelector('.test')).toHaveTextContent('second');

    act(() => {
      step(700);
    });

    expect(document.querySelector('.test')).toBeFalsy();
  });

  it('works with custom close icon', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        description: <p className="test">1</p>,
        closable: {
          closeIcon: <span className="test-icon">test-close-icon</span>,
        },
        duration: 0,
      });
    });

    expect(document.querySelectorAll('.test')).toHaveLength(1);
    expect(document.querySelector('.test-icon').textContent).toEqual('test-close-icon');
  });

  it('works with disabled close button', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        description: <p className="test">1</p>,
        closable: false,
        duration: 0,
      });
    });

    expect(document.querySelector('.test')).toBeTruthy();
    expect(document.querySelector('.rc-notification-notice-close')).toBeFalsy();
  });

  it('works with multi instance', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        description: <p className="test">1</p>,
        duration: 0.1,
      });
    });
    act(() => {
      instance.open({
        description: <p className="test">2</p>,
        duration: 0.1,
      });
    });

    expect(document.querySelectorAll('.test')).toHaveLength(2);

    act(() => {
      vi.runAllTimers();
    });
    expect(document.querySelectorAll('.test')).toHaveLength(0);
  });

  it('destroy works', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        description: (
          <p id="test" className="test">
            222222
          </p>
        ),
        duration: 0.1,
      });
    });
    expect(document.querySelector('.test')).toBeTruthy();

    act(() => {
      instance.destroy();
    });
    expect(document.querySelector('.test')).toBeFalsy();
  });

  it('getContainer works', () => {
    const id = 'get-container-test';
    const div = document.createElement('div');
    div.id = id;
    div.innerHTML = '<span>test</span>';
    document.body.appendChild(div);

    const { instance } = renderDemo({
      getContainer: () => document.getElementById('get-container-test'),
    });

    act(() => {
      instance.open({
        description: (
          <p id="test" className="test">
            222222
          </p>
        ),
        duration: 1,
      });
    });
    expect(document.getElementById(id).children).toHaveLength(2);

    act(() => {
      instance.destroy();
    });
    expect(document.getElementById(id).children).toHaveLength(1);

    document.body.removeChild(div);
  });

  it('remove notify works', () => {
    const { instance, unmount } = renderDemo();

    const key = Math.random();
    const close = (k: React.Key) => {
      instance.close(k);
    };

    act(() => {
      instance.open({
        description: (
          <p className="test">
            <button type="button" id="closeButton" onClick={() => close(key)}>
              close
            </button>
          </p>
        ),
        key,
        duration: false,
      });
    });

    expect(document.querySelectorAll('.test')).toHaveLength(1);
    fireEvent.click(document.querySelector('#closeButton'));

    act(() => {
      vi.runAllTimers();
    });

    expect(document.querySelectorAll('.test')).toHaveLength(0);
    unmount();
  });

  it('update notification by key with multi instance', () => {
    const { instance } = renderDemo();

    const key = 'updatable';
    const value = 'value';
    const newValue = `new-${value}`;
    const notUpdatableValue = 'not-updatable-value';

    act(() => {
      instance.open({
        description: (
          <p id="not-updatable" className="not-updatable">
            {notUpdatableValue}
          </p>
        ),
        duration: false,
      });
    });

    act(() => {
      instance.open({
        description: (
          <p id="updatable" className="updatable">
            {value}
          </p>
        ),
        key,
        duration: false,
      });
    });

    expect(document.querySelectorAll('.updatable')).toHaveLength(1);
    expect(document.querySelector('.updatable').textContent).toEqual(value);

    act(() => {
      instance.open({
        description: (
          <p id="updatable" className="updatable">
            {newValue}
          </p>
        ),
        key,
        duration: 0.1,
      });
    });

    // Text updated successfully
    expect(document.querySelectorAll('.updatable')).toHaveLength(1);
    expect(document.querySelector('.updatable').textContent).toEqual(newValue);

    act(() => {
      vi.runAllTimers();
    });

    // Other notices are not affected
    expect(document.querySelectorAll('.not-updatable')).toHaveLength(1);
    expect(document.querySelector('.not-updatable').textContent).toEqual(notUpdatableValue);

    // Duration updated successfully
    expect(document.querySelectorAll('.updatable')).toHaveLength(0);
  });

  it('keeps notification open when updated from positive duration to 0', () => {
    const onClose = vi.fn();
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        key: 'keep-open',
        description: <p className="keep-open">initial</p>,
        duration: 1,
        onClose,
      });
    });

    expect(document.querySelector('.keep-open')).toHaveTextContent('initial');

    act(() => {
      instance.open({
        key: 'keep-open',
        description: <p className="keep-open">persistent</p>,
        duration: 0,
        onClose,
      });
    });

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelector('.keep-open')).toHaveTextContent('persistent');
  });

  it('freeze notification layer when mouse over', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        description: (
          <p id="freeze" className="freeze">
            freeze
          </p>
        ),
        duration: 0.3,
      });
    });

    expect(document.querySelectorAll('.freeze')).toHaveLength(1);

    // Mouse in should not remove
    fireEvent.mouseEnter(document.querySelector('.rc-notification-notice'));
    act(() => {
      vi.runAllTimers();
    });
    expect(document.querySelectorAll('.freeze')).toHaveLength(1);

    // Mouse out will remove
    fireEvent.mouseLeave(document.querySelector('.rc-notification-notice'));
    act(() => {
      vi.runAllTimers();
    });
    expect(document.querySelectorAll('.freeze')).toHaveLength(0);
  });

  it('continues auto-close while an action is focused by default', () => {
    const onClose = vi.fn();
    const { instance, getByRole } = renderDemo({ duration: 1 });
    act(() => instance.open({ actions: <button>Details</button>, onClose }));

    const action = getByRole('button', { name: 'Details' });
    act(() => step(400));
    act(() => action.focus());
    expect(document.activeElement).toBe(action);

    act(() => step(500));
    expect(onClose).not.toHaveBeenCalled();
    act(() => step(200));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('pauses across focused actions until hover and focus both end', () => {
    const onClose = vi.fn();
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const { instance } = renderDemo({ duration: 1, pauseOnFocus: true });
    act(() => {
      instance.open({
        actions: (
          <>
            <button>First</button>
            <button>Next</button>
          </>
        ),
        onClose,
        props: { onFocus, onBlur },
      });
    });
    const notice = document.querySelector('.rc-notification-notice');
    const [first, next] = Array.from(notice.querySelectorAll('button'));
    act(() => step(400));
    act(() => first.focus());
    fireEvent.mouseEnter(notice);
    fireEvent.mouseLeave(notice);
    act(() => step(1500));
    expect(onClose).not.toHaveBeenCalled();
    act(() => next.focus());
    act(() => step(1500));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseEnter(notice);
    act(() => next.blur());
    act(() => step(1500));
    expect(onClose).not.toHaveBeenCalled();
    expect(onFocus).toHaveBeenCalledTimes(2);
    expect(onBlur).toHaveBeenCalledTimes(2);
    fireEvent.mouseLeave(notice);
    act(() => step(500));
    expect(onClose).not.toHaveBeenCalled();
    act(() => step(200));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays paused when mouse leave transfers focus to an action in the same event', () => {
    const action = React.createRef<HTMLButtonElement>();
    const onClose = vi.fn();
    const { instance } = renderDemo({ duration: 1, pauseOnFocus: true });
    act(() => {
      instance.open({
        actions: <button ref={action}>Details</button>,
        onMouseLeave: () => action.current?.focus(),
        onClose,
      });
    });

    const notice = document.querySelector('.rc-notification-notice');
    act(() => step(400));
    fireEvent.mouseEnter(notice);
    fireEvent.mouseLeave(notice);
    expect(document.activeElement).toBe(action.current);
    act(() => step(1500));
    expect(onClose).not.toHaveBeenCalled();

    act(() => action.current.blur());
    act(() => step(500));
    expect(onClose).not.toHaveBeenCalled();
    act(() => step(200));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('resumes when a same-key update removes the focused action', async () => {
    const onClose = vi.fn();
    const { instance } = renderDemo({ duration: 1, pauseOnHover: false });
    const config = { key: 'job', onClose, pauseOnFocus: true };
    act(() => instance.open({ ...config, actions: <button>Cancel</button> }));
    act(() => document.querySelector<HTMLButtonElement>('.rc-notification-notice button').focus());
    act(() => step(1500));
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      instance.open({ ...config, description: 'Complete' });
    });
    act(() => step(1100));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('resumes when an action removes itself without updating the notice', async () => {
    const onClose = vi.fn();
    const Action = () => {
      const [visible, setVisible] = React.useState(true);
      return visible ? <button onClick={() => setVisible(false)}>Done</button> : null;
    };
    const { instance } = renderDemo({ duration: 1, pauseOnFocus: true });
    act(() => instance.open({ actions: <Action />, onClose }));
    const action = document.querySelector<HTMLButtonElement>('.rc-notification-notice button');
    act(() => action.focus());
    await act(async () => {
      fireEvent.click(action);
    });
    act(() => step(1100));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('lets one notice opt out of the default focus pause', () => {
    const onClose = vi.fn();
    const { instance } = renderDemo({ duration: 1, pauseOnFocus: true });
    act(() => instance.open({ pauseOnFocus: false, actions: <button>Details</button>, onClose }));
    act(() => document.querySelector<HTMLButtonElement>('.rc-notification-notice button').focus());
    act(() => step(1100));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('continue timing after hover', () => {
    const { instance } = renderDemo({
      duration: 1,
    });

    act(() => {
      instance.open({
        description: <p className="test">1</p>,
      });
    });

    expect(document.querySelector('.test')).toBeTruthy();

    // Wait for 500ms
    act(() => {
      step(500);
    });
    expect(document.querySelector('.test')).toBeTruthy();

    // Mouse in should not remove
    fireEvent.mouseEnter(document.querySelector('.rc-notification-notice'));
    act(() => {
      // Elapsed time should not advance while hovering.
      step(1000);
    });
    expect(document.querySelector('.test')).toBeTruthy();

    // Mouse out should not remove until 500ms later
    fireEvent.mouseLeave(document.querySelector('.rc-notification-notice'));
    act(() => {
      step(450);
    });
    expect(document.querySelector('.test')).toBeTruthy();

    act(() => {
      step(100);
    });
    expect(document.querySelector('.test')).toBeFalsy();
  });

  it('pauses before the next frame can close a notice during mouse enter', () => {
    const onClose = vi.fn();
    const { container } = render(
      <Notification
        prefixCls="rc-notification"
        duration={1}
        onClose={onClose}
        onMouseEnter={() => vi.advanceTimersByTime(10)}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(999);
    });
    fireEvent.mouseEnter(container.firstElementChild!);
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'handles batched mouse enter and leave with forced hovering set to %s',
    (hovering) => {
      const onClose = vi.fn();
      const { container } = render(
        <Notification
          prefixCls="rc-notification"
          duration={1}
          hovering={hovering}
          onClose={onClose}
        />,
      );
      const notice = container.firstElementChild!;

      act(() => {
        fireEvent.mouseEnter(notice);
        fireEvent.mouseLeave(notice);
      });
      act(() => step(1100));

      expect(onClose).toHaveBeenCalledTimes(hovering ? 0 : 1);
    },
  );

  it('resumes a hovered notice when pauseOnHover is disabled', () => {
    const { instance } = renderDemo();
    const notice = { key: 'upload', description: 'Uploading', duration: 1 };

    act(() => instance.open(notice));
    fireEvent.mouseEnter(document.querySelector('.rc-notification-notice'));
    act(() => instance.open({ ...notice, pauseOnHover: false }));
    act(() => step(1100));

    expect(document.querySelector('.rc-notification-notice')).toBeNull();
  });

  it('keeps a hovered notice paused when its duration changes', () => {
    const { instance } = renderDemo();
    const notice = { key: 'upload', description: 'Uploading', duration: 0 };

    act(() => instance.open(notice));
    fireEvent.mouseEnter(document.querySelector('.rc-notification-notice'));
    act(() => instance.open({ ...notice, description: 'Done', duration: 1 }));
    act(() => step(1100));

    const updated = document.querySelector('.rc-notification-notice');
    expect(updated).toHaveTextContent('Done');
    fireEvent.mouseLeave(updated);
    act(() => step(1100));
    expect(document.querySelector('.rc-notification-notice')).toBeNull();
  });

  describe('pauseOnHover is false', () => {
    it('does not freeze when pauseOnHover is false', () => {
      const { instance } = renderDemo();

      act(() => {
        instance.open({
          description: (
            <p id="not-freeze" className="not-freeze">
              not freeze
            </p>
          ),
          duration: 0.3,
          pauseOnHover: false,
        });
      });

      expect(document.querySelectorAll('.not-freeze')).toHaveLength(1);

      // Mouse in should remove
      fireEvent.mouseEnter(document.querySelector('.rc-notification-notice'));
      act(() => {
        vi.runAllTimers();
      });
      expect(document.querySelectorAll('.not-freeze')).toHaveLength(0);
    });

    it('continue timing after hover', () => {
      const { instance } = renderDemo({
        duration: 1,
        pauseOnHover: false,
      });

      act(() => {
        instance.open({
          description: <p className="test">1</p>,
        });
      });

      expect(document.querySelector('.test')).toBeTruthy();

      // Wait for 500ms
      act(() => {
        step(500);
      });
      expect(document.querySelector('.test')).toBeTruthy();

      // Mouse in should not remove
      fireEvent.mouseEnter(document.querySelector('.rc-notification-notice'));
      act(() => {
        step(200);
      });
      expect(document.querySelector('.test')).toBeTruthy();

      // Mouse out should not remove until 500ms later
      fireEvent.mouseLeave(document.querySelector('.rc-notification-notice'));
      act(() => {
        step(200);
      });
      expect(document.querySelector('.test')).toBeTruthy();

      //
      act(() => {
        step(100);
      });
      expect(document.querySelector('.test')).toBeFalsy();
    });
  });

  describe('maxCount', () => {
    it('remove work when maxCount set', () => {
      const { instance } = renderDemo({
        maxCount: 1,
      });

      // First
      act(() => {
        instance.open({
          description: <div className="max-count">bamboo</div>,
          key: 'bamboo',
          duration: 0,
        });
      });

      // Next
      act(() => {
        instance.open({
          description: <div className="max-count">bamboo</div>,
          key: 'bamboo',
          duration: 0,
        });
      });
      expect(document.querySelectorAll('.max-count')).toHaveLength(1);

      act(() => {
        instance.close('bamboo');
      });
      expect(document.querySelectorAll('.max-count')).toHaveLength(0);
    });

    it('drop first notice when items limit exceeds', () => {
      const { instance } = renderDemo({
        maxCount: 1,
      });

      const value = 'updated last';
      act(() => {
        instance.open({
          description: <span className="test-maxcount">simple show</span>,
          duration: 0,
        });
      });

      act(() => {
        instance.open({
          description: <span className="test-maxcount">simple show</span>,
          duration: 0,
        });
      });

      act(() => {
        instance.open({
          description: <span className="test-maxcount">{value}</span>,
          duration: 0,
        });
      });

      act(() => {
        vi.runAllTimers();
      });

      expect(document.querySelectorAll('.test-maxcount')).toHaveLength(1);
      expect(document.querySelector('.test-maxcount').textContent).toEqual(value);
    });

    it('duration should work', () => {
      const { instance } = renderDemo({
        maxCount: 1,
      });

      act(() => {
        instance.open({
          description: <span className="auto-remove">bamboo</span>,
          duration: 99,
        });
      });
      expect(document.querySelector('.auto-remove').textContent).toEqual('bamboo');

      act(() => {
        instance.open({
          description: <span className="auto-remove">light</span>,
          duration: 0.5,
        });
      });
      expect(document.querySelector('.auto-remove').textContent).toEqual('light');

      act(() => {
        vi.runAllTimers();
      });
      expect(document.querySelectorAll('.auto-remove')).toHaveLength(0);
    });
  });

  it('onClick trigger', () => {
    const { instance } = renderDemo();
    let clicked = 0;

    const key = Date.now();
    const close = (k: React.Key) => {
      instance.close(k);
    };

    act(() => {
      instance.open({
        description: (
          <p className="test">
            <button type="button" id="closeButton" onClick={close.bind(null, key)}>
              close
            </button>
          </p>
        ),
        key,
        duration: false,
        onClick: () => {
          clicked += 1;
        },
      });
    });

    fireEvent.click(document.querySelector('.rc-notification-notice')); // origin latest
    expect(clicked).toEqual(1);
  });

  it('Close Notification only trigger onClose', () => {
    const { instance } = renderDemo();
    let clickCount = 0;
    let closeCount = 0;

    act(() => {
      instance.open({
        description: <p className="test">1</p>,
        closable: true,
        onClick: () => {
          clickCount += 1;
        },
        onClose: () => {
          closeCount += 1;
        },
      });
    });

    fireEvent.click(document.querySelector('.rc-notification-notice-close')); // origin latest
    expect(clickCount).toEqual(0);
    expect(closeCount).toEqual(1);
  });

  it('forwards root mouse handlers without losing hover pause', () => {
    const { instance } = renderDemo();
    const props = { onMouseEnter: vi.fn(), onMouseLeave: vi.fn(), onClick: vi.fn() };
    act(() => instance.open({ description: 'Task', duration: 1, props }));
    const notice = document.querySelector('.rc-notification-notice');

    fireEvent.mouseEnter(notice);
    fireEvent.click(notice);
    act(() => step(1100));
    expect(notice).toBeInTheDocument();
    fireEvent.mouseLeave(notice);
    expect(props.onMouseEnter).toHaveBeenCalledTimes(1);
    expect(props.onClick).toHaveBeenCalledTimes(1);
    expect(props.onMouseLeave).toHaveBeenCalledTimes(1);
    act(() => step(1100));
    expect(notice).not.toBeInTheDocument();
  });

  it('prefers explicit handlers and does not send a synthetic root leave on unmount', () => {
    const onClick = vi.fn();
    const props = { onClick: vi.fn(), onMouseLeave: vi.fn() };
    const { container, unmount } = render(
      <Notification prefixCls="rc-notification" onClick={onClick} props={props} />,
    );
    const notice = container.firstElementChild!;
    fireEvent.click(notice);
    fireEvent.mouseEnter(notice);
    unmount();

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(props.onClick).not.toHaveBeenCalled();
    expect(props.onMouseLeave).not.toHaveBeenCalled();
  });

  it('merges root props with notice classes and styles', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        description: 'Notice',
        props: {
          className: 'extra',
          style: { padding: 8, margin: 4, opacity: 0.5 },
        },
        classNames: { root: 'semantic' },
        styles: { root: { margin: 12, opacity: 0.6 } },
        className: 'custom',
        style: { opacity: 0.8 },
      });
    });

    const notice = document.querySelector('.rc-notification-notice');
    expect(notice).toHaveClass('extra', 'semantic', 'custom');
    expect(notice).toHaveStyle({ padding: '8px', margin: '12px', opacity: '0.8' });
  });

  it('applies the top-level margin after a semantic marginTop', () => {
    const { instance } = renderDemo();
    act(() => {
      instance.open({
        description: 'Notice',
        props: { style: { margin: 4 } },
        styles: { root: { marginTop: 12 } },
        style: { margin: 20 },
      });
    });

    const notice = document.querySelector<HTMLElement>('.rc-notification-notice');
    expect(notice.style.marginTop).toBe('20px');
  });

  it('sets data attributes', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        description: <span className="test-data-attributes">simple show</span>,
        duration: 3,
        className: 'notice-class',
        props: {
          'data-test': 'data-test-value',
          'data-testid': 'data-testid-value',
        },
      });
    });

    const notice = document.querySelectorAll('.notice-class');
    expect(notice.length).toBe(1);

    expect(notice[0].getAttribute('data-test')).toBe('data-test-value');
    expect(notice[0].getAttribute('data-testid')).toBe('data-testid-value');
  });

  it('sets aria attributes', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        description: <span className="test-aria-attributes">simple show</span>,
        duration: 3,
        className: 'notice-class',
        props: {
          'aria-describedby': 'aria-describedby-value',
          'aria-labelledby': 'aria-labelledby-value',
        },
      });
    });

    const notice = document.querySelectorAll('.notice-class');
    expect(notice.length).toBe(1);
    expect(notice[0].getAttribute('aria-describedby')).toBe('aria-describedby-value');
    expect(notice[0].getAttribute('aria-labelledby')).toBe('aria-labelledby-value');
  });

  it('sets role attribute', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        description: <span className="test-aria-attributes">simple show</span>,
        duration: 3,
        className: 'notice-class',
        props: { role: 'alert' },
      });
    });

    const notice = document.querySelectorAll('.notice-class');
    expect(notice.length).toBe(1);
    expect(notice[0].getAttribute('role')).toBe('alert');
  });

  it('sets role attribute from notification config', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        title: 'bamboo',
        description: <span className="test-role-description">simple show</span>,
        icon: <span className="test-role-icon" />,
        actions: <button type="button">light</button>,
        role: 'status',
        closable: true,
        showProgress: true,
        duration: 3,
      });
    });

    const notice = document.querySelector('.rc-notification-notice');

    expect(notice).toHaveAttribute('role', 'status');
    expect(notice.querySelector('.rc-notification-notice-content')).toBeFalsy();
    expect(notice.querySelector('.rc-notification-notice-title')).toBeTruthy();
    expect(notice.querySelector('.rc-notification-notice-description')).toBeTruthy();
    expect(notice.querySelector('.rc-notification-notice-icon')).toBeTruthy();
    expect(notice.querySelector('.rc-notification-notice-actions')).toBeTruthy();
    expect(notice.querySelector('.rc-notification-notice-close')).toBeTruthy();
    expect(notice.querySelector('.rc-notification-notice-progress')).toBeTruthy();
  });

  it('sets default role attribute', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        description: <span className="test-default-role">simple show</span>,
      });
    });

    expect(document.querySelector('.rc-notification-notice')).toHaveAttribute('role', 'alert');
  });

  it('should style work', () => {
    const { instance } = renderDemo({
      style: () => ({
        content: '"little"',
      }),
    });

    act(() => {
      instance.open({});
    });

    expectContentStyle('.rc-notification', 'little');
  });

  it('should open style and className work', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        style: {
          content: '"little"',
        },
        className: 'bamboo',
      });
    });

    expectContentStyle('.rc-notification-notice', 'little');
    expect(document.querySelector('.rc-notification-notice')).toHaveClass('bamboo');
  });

  it('should support zero offset', () => {
    const { container, rerender } = render(
      <Notification prefixCls="rc-notification" description="little" offset={10} />,
    );

    expect(container.querySelector('.rc-notification-notice')).toHaveStyle({
      '--notification-y': '10px',
    });

    rerender(<Notification prefixCls="rc-notification" description="little" offset={0} />);

    expect(container.querySelector('.rc-notification-notice')).toHaveStyle({
      '--notification-y': '0px',
    });
  });

  it('should not render section for single content node', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        description: 'little',
      });
    });

    expect(document.querySelector('.rc-notification-notice-section')).toBeFalsy();
    expect(document.querySelector('.rc-notification-notice-description')).toBeTruthy();
  });

  it('should render section when title and description both exist', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        title: 'bamboo',
        description: 'little',
        styles: {
          section: {
            content: '"light"',
          },
        },
        classNames: {
          section: 'section-class',
        },
      });
    });

    expectContentStyle('.rc-notification-notice-section', 'light');
    expect(document.querySelector('.rc-notification-notice-section')).toHaveClass('section-class');
  });

  it('should open styles and classNames work', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        icon: <span />,
        styles: {
          wrapper: {
            content: '"little"',
          },
        },
        classNames: {
          wrapper: 'bamboo',
        },
      });
    });

    expectContentStyle('.rc-notification-notice-wrapper', 'little');
    expect(document.querySelector('.rc-notification-notice-wrapper')).toHaveClass('bamboo');
  });

  it('should keep default classNames for semantic nodes', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        title: 'bamboo',
        description: 'little',
        icon: <span />,
        actions: <button type="button">light</button>,
        closable: true,
        showProgress: true,
      });
    });

    expect(document.querySelector('.rc-notification-notice')).toBeTruthy();

    ['wrapper', 'icon', 'section', 'title', 'description', 'actions', 'close', 'progress'].forEach(
      (slot) => {
        expect(document.querySelector(`.rc-notification-notice-${slot}`)).toBeTruthy();
      },
    );
  });

  it('should support semantic content styles and classNames', () => {
    const { instance } = renderDemo({
      classNames: {
        title: 'global-title',
        description: 'global-description',
        actions: 'global-actions',
        icon: 'global-icon',
      },
      styles: {
        title: {
          content: '"global-title"',
        },
        description: {
          content: '"global-description"',
        },
        actions: {
          content: '"global-actions"',
        },
        icon: {
          content: '"global-icon"',
        },
      },
    });

    act(() => {
      instance.open({
        title: 'bamboo',
        description: 'little',
        icon: <span />,
        actions: <button type="button">light</button>,
        classNames: {
          title: 'notice-title',
          description: 'notice-description',
          actions: 'notice-actions',
          icon: 'notice-icon',
        },
        styles: {
          title: {
            marginTop: 1,
          },
          description: {
            marginRight: 2,
          },
          actions: {
            marginBottom: 3,
          },
          icon: {
            marginLeft: 4,
          },
        },
      });
    });

    expect(document.querySelector('.rc-notification-notice-title')).toHaveClass(
      'global-title',
      'notice-title',
    );
    expectContentStyle('.rc-notification-notice-title', 'global-title');
    expect(document.querySelector('.rc-notification-notice-title')).toHaveStyle({
      marginTop: '1px',
    });
    expect(document.querySelector('.rc-notification-notice-description')).toHaveClass(
      'global-description',
      'notice-description',
    );
    expectContentStyle('.rc-notification-notice-description', 'global-description');
    expect(document.querySelector('.rc-notification-notice-description')).toHaveStyle({
      marginRight: '2px',
    });
    expect(document.querySelector('.rc-notification-notice-actions')).toHaveClass(
      'global-actions',
      'notice-actions',
    );
    expectContentStyle('.rc-notification-notice-actions', 'global-actions');
    expect(document.querySelector('.rc-notification-notice-actions')).toHaveStyle({
      marginBottom: '3px',
    });
    expect(document.querySelector('.actions')).toBeFalsy();
    expect(document.querySelector('.rc-notification-notice-icon')).toHaveClass(
      'global-icon',
      'notice-icon',
    );
    expectContentStyle('.rc-notification-notice-icon', 'global-icon');
    expect(document.querySelector('.rc-notification-notice-icon')).toHaveStyle({
      marginLeft: '4px',
    });
  });

  it('should className work', () => {
    const { instance } = renderDemo({
      className: (placement) => `bamboo-${placement}`,
    });

    act(() => {
      instance.open({});
    });

    expect(document.querySelector('.bamboo-topRight')).toBeTruthy();
  });

  it('should list and listContent styles and classNames work', () => {
    const { instance } = renderDemo({
      classNames: {
        list: 'root-list',
        listContent: 'bamboo',
      },
      styles: {
        list: {
          content: '"root-list"',
        },
        listContent: {
          content: '"little"',
        },
      },
    });

    act(() => {
      instance.open({});
    });

    expectContentStyle('.rc-notification-list', 'root-list');
    expect(document.querySelector('.rc-notification-list')).toHaveClass('root-list');
    expectContentStyle('.rc-notification-list-content', 'little');
    expect(document.querySelector('.rc-notification-list-content')).toHaveClass('bamboo');
  });

  it('remeasures a notice when its content changes under the same key', () => {
    const height = vi
      .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.textContent === 'longer' ? 40 : 20;
      });
    try {
      const { instance } = renderDemo();
      act(() => {
        instance.open({ key: 'first', description: 'first', duration: false });
        instance.open({ key: 'second', description: 'short', duration: false });
      });
      const list = document.querySelector('.rc-notification-list-content');
      expect(list).toHaveStyle({ height: '40px' });

      act(() => {
        instance.open({ key: 'second', description: 'longer', duration: false });
      });
      expect(list).toHaveStyle({ height: '60px' });
      expect(list.firstElementChild).toHaveStyle({ '--notification-y': '40px' });
    } finally {
      height.mockRestore();
    }
  });

  it('should expose top notice size on listContent', () => {
    const offsetHeightSpy = vi
      .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
      .mockImplementation(function offsetHeight(this: HTMLElement) {
        if (this.classList.contains('rc-notification-notice')) {
          return this.textContent === 'second' ? 18 : 10;
        }

        return 0;
      });
    const offsetWidthSpy = vi
      .spyOn(HTMLElement.prototype, 'offsetWidth', 'get')
      .mockImplementation(function offsetWidth(this: HTMLElement) {
        if (this.classList.contains('rc-notification-notice')) {
          return this.textContent === 'second' ? 28 : 20;
        }

        return 0;
      });

    const { instance } = renderDemo();

    act(() => {
      instance.open({
        description: 'first',
        duration: false,
      });
      instance.open({
        description: 'second',
        duration: false,
      });
    });

    expect(document.querySelector('.rc-notification-list-content')).toHaveStyle({
      '--top-notificiation-height': '18px',
      '--top-notificiation-width': '28px',
    });

    offsetHeightSpy.mockRestore();
    offsetWidthSpy.mockRestore();
  });

  it('placement', () => {
    const { instance } = renderDemo();

    act(() => {
      instance.open({
        placement: 'bottomLeft',
      });
    });

    expect(document.querySelector('.rc-notification')).toHaveClass('rc-notification-bottomLeft');
  });

  it('motion as function', () => {
    const motionFn = vi.fn();

    const { instance } = renderDemo({
      motion: motionFn,
    });

    act(() => {
      instance.open({
        placement: 'bottomLeft',
      });
    });

    expect(motionFn).toHaveBeenCalledWith('bottomLeft');
  });

  it('notice when empty', () => {
    const onAllRemoved = vi.fn();

    const { instance } = renderDemo({
      onAllRemoved,
    });

    expect(onAllRemoved).not.toHaveBeenCalled();

    // Open!
    act(() => {
      instance.open({
        duration: 0.1,
      });
    });
    expect(onAllRemoved).not.toHaveBeenCalled();

    // Hide
    act(() => {
      vi.runAllTimers();
    });
    expect(onAllRemoved).toHaveBeenCalled();

    // Open again
    onAllRemoved.mockReset();

    act(() => {
      instance.open({
        duration: 0,
        key: 'first',
      });
    });

    act(() => {
      instance.open({
        duration: 0,
        key: 'second',
      });
    });

    expect(onAllRemoved).not.toHaveBeenCalled();

    // Close first
    act(() => {
      instance.close('first');
    });
    expect(onAllRemoved).not.toHaveBeenCalled();

    // Close second
    act(() => {
      instance.close('second');
    });
    expect(onAllRemoved).toHaveBeenCalled();
  });

  it('when the same key message is closing, dont open new until it closed', () => {
    const onClose = vi.fn();
    const Demo = () => {
      const [api, holder] = useNotification();
      return (
        <>
          <button
            type="button"
            onClick={() => {
              api.open({
                key: 'little',
                duration: 1,
                description: <div className="context-content">light</div>,
              });

              setTimeout(() => {
                api.open({
                  key: 'little',
                  duration: 1,
                  description: <div className="context-content">bamboo</div>,
                  onClose,
                });
              }, 1100);
            }}
          />
          {holder}
        </>
      );
    };
    const { container: demoContainer, unmount } = render(<Demo />);
    fireEvent.click(demoContainer.querySelector('button'));
    act(() => {
      vi.runAllTimers();
    });
    expect(onClose).not.toHaveBeenCalled();
    act(() => {
      vi.runAllTimers();
    });
    expect(onClose).toHaveBeenCalled();

    unmount();
  });

  describe('onClose and closable.onClose', () => {
    it('onClose', () => {
      const onClose = vi.fn();
      const Demo = () => {
        const [api, holder] = useNotification();
        return (
          <>
            <button
              type="button"
              onClick={() => {
                api.open({
                  key: 'little',
                  duration: 1,
                  description: <div className="context-content">light</div>,
                  closable: { onClose },
                });
              }}
            />
            {holder}
          </>
        );
      };

      const { container: demoContainer, unmount } = render(<Demo />);
      fireEvent.click(demoContainer.querySelector('button'));
      act(() => {
        vi.runAllTimers();
      });
      expect(onClose).toHaveBeenCalled();

      unmount();
    });
    it('Both closableOnllose and onClose are called', () => {
      const onClose = vi.fn();
      const closableOnClose = vi.fn();
      const Demo = () => {
        const [api, holder] = useNotification();
        return (
          <>
            <button
              type="button"
              onClick={() => {
                api.open({
                  key: 'little',
                  duration: 1,
                  description: <div className="context-content">light</div>,
                  onClose,
                  closable: { onClose: closableOnClose },
                });
              }}
            />
            {holder}
          </>
        );
      };

      const { container: demoContainer, unmount } = render(<Demo />);
      fireEvent.click(demoContainer.querySelector('button'));
      act(() => {
        vi.runAllTimers();
      });
      expect(closableOnClose).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();

      unmount();
    });
    it('closable.onClose (config)', () => {
      const onClose = vi.fn();
      const Demo = () => {
        const [api, holder] = useNotification({ closable: { onClose } });
        return (
          <>
            <button
              type="button"
              onClick={() => {
                api.open({
                  key: 'little',
                  duration: 1,
                  description: <div className="context-content">light</div>,
                });
              }}
            />
            {holder}
          </>
        );
      };

      const { container: demoContainer, unmount } = render(<Demo />);
      fireEvent.click(demoContainer.querySelector('button'));
      act(() => {
        vi.runAllTimers();
      });
      expect(onClose).toHaveBeenCalled();

      unmount();
    });
  });

  it('closes via close button click', () => {
    const { instance } = renderDemo();
    let closeCount = 0;

    act(() => {
      instance.open({
        description: <p className="test">1</p>,
        closable: true,
        onClose: () => {
          closeCount += 1;
        },
      });
    });

    fireEvent.click(document.querySelector('.rc-notification-notice-close')); // origin latest
    expect(closeCount).toEqual(1);
  });

  it('Support aria-* in closable', () => {
    const { instance } = renderDemo({
      closable: {
        closeIcon: 'CloseBtn',
        'aria-label': 'close',
        'aria-labelledby': 'close',
      },
    });

    act(() => {
      instance.open({
        description: <p className="test">1</p>,
        duration: 0,
      });
    });

    expect(document.querySelector('.rc-notification-notice-close').textContent).toEqual('CloseBtn');
    expect(
      document.querySelector('.rc-notification-notice-close').getAttribute('aria-label'),
    ).toEqual('close');
    expect(
      document.querySelector('.rc-notification-notice-close').getAttribute('aria-labelledby'),
    ).toEqual('close');
  });

  describe('showProgress', () => {
    it('show with progress', () => {
      const { instance } = renderDemo({
        duration: 1,
        showProgress: true,
      });

      act(() => {
        instance.open({
          description: <p className="test">1</p>,
        });
      });

      expect(document.querySelector('.rc-notification-notice-progress')).toBeTruthy();

      act(() => {
        step(500);
      });

      expect(document.querySelector('.rc-notification-notice-progress')).toBeTruthy();

      act(() => {
        step(500);
      });

      expect(document.querySelector('.rc-notification-notice-progress')).toBeFalsy();
    });

    it('supports custom progress component', () => {
      const CustomProgress: React.FC<NotificationProgressProps> = ({ className }) => (
        <span className={className} />
      );

      const { instance } = renderDemo({
        components: {
          progress: CustomProgress,
        },
        duration: 1,
        showProgress: true,
      });

      act(() => {
        instance.open({
          description: <p className="test">1</p>,
        });
      });

      expect(document.querySelector('span.rc-notification-notice-progress')).toBeTruthy();
    });
  });

  describe('Modifying properties through useState can take effect', () => {
    it('should show notification and disappear after 5 seconds', async () => {
      const Demo: React.FC = () => {
        const [duration, setDuration] = React.useState(0);
        const [api, holder] = useNotification({ duration });

        return (
          <>
            <button data-testid="change-duration" onClick={() => setDuration(5)}>
              change duration
            </button>
            <button
              data-testid="show-notification"
              onClick={() => {
                api.open({
                  description: `Test Notification`,
                });
              }}
            >
              show notification
            </button>
            {holder}
          </>
        );
      };

      const { getByTestId } = render(<Demo />);

      fireEvent.click(getByTestId('show-notification'));

      expect(document.querySelectorAll('.rc-notification-notice').length).toBe(1);
      fireEvent.click(getByTestId('change-duration'));
      fireEvent.click(getByTestId('show-notification'));
      expect(document.querySelectorAll('.rc-notification-notice').length).toBe(2);

      act(() => {
        step(5000);
      });

      expect(document.querySelectorAll('.rc-notification-notice').length).toBe(1);
    });
  });
  it('notification close node ', () => {
    const Demo = () => {
      const [duration] = React.useState(0);
      const [api, holder] = useNotification({ duration });
      return (
        <>
          <button
            data-testid="show-notification"
            onClick={() => {
              api.open({
                description: `Test Notification`,
                closable: { 'aria-label': 'xxx' },
              });
            }}
          >
            show notification
          </button>
          {holder}
        </>
      );
    };
    const { getByTestId } = render(<Demo />);
    fireEvent.click(getByTestId('show-notification'));
    expect(document.querySelector('button.rc-notification-notice-close')).toHaveAttribute(
      'aria-label',
      'xxx',
    );
    expect(document.querySelector('button.rc-notification-notice-close')).toHaveAttribute(
      'type',
      'button',
    );
  });
});
