import * as React from 'react';
import { clsx } from 'clsx';
import useNoticeTimer from './hooks/useNoticeTimer';
import {
  isNonNullable,
  isReactRenderable,
  omit,
  useComposeRef,
  useEvent,
  useLayoutEffect,
} from '@rc-component/util';
import useClosable, { type ClosableType } from './hooks/useClosable';
import DefaultProgress from './Progress';
import type { NotificationProgressProps } from './Progress';

export interface NotificationClassNames {
  wrapper?: string;
  root?: string;
  icon?: string;
  section?: string;
  title?: string;
  description?: string;
  actions?: string;
  close?: string;
  progress?: string;
}

export interface NotificationStyles {
  wrapper?: React.CSSProperties;
  root?: React.CSSProperties;
  icon?: React.CSSProperties;
  section?: React.CSSProperties;
  title?: React.CSSProperties;
  description?: React.CSSProperties;
  actions?: React.CSSProperties;
  close?: React.CSSProperties;
  progress?: React.CSSProperties;
}

export interface ComponentsType {
  progress?: React.ComponentType<NotificationProgressProps>;
}

export interface NotificationProps {
  // Style
  prefixCls: string;
  className?: string;
  style?: React.CSSProperties;
  classNames?: NotificationClassNames;
  styles?: NotificationStyles;
  components?: ComponentsType;

  // UI
  title?: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  role?: string;
  closable?: ClosableType;
  offset?: number;
  notificationIndex?: number;
  stackInThreshold?: boolean;
  props?: React.HTMLAttributes<HTMLDivElement> & Record<string, any>;

  // Behavior
  duration?: number | false | null;
  showProgress?: boolean;
  times?: number;
  hovering?: boolean;
  pauseOnHover?: boolean;
  pauseOnFocus?: boolean;

  // Function
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  onMouseEnter?: React.MouseEventHandler<HTMLDivElement>;
  onMouseLeave?: (event?: React.MouseEvent<HTMLDivElement>) => void;
  /** @deprecated Please use `closable.onClose` instead. */
  onClose?: () => void;
}

interface InternalNotificationProps extends NotificationProps {
  /** The list keeps a removed notice mounted for its exit animation. */
  leaving?: boolean;
}

const Notification = React.forwardRef<HTMLDivElement, InternalNotificationProps>((props, ref) => {
  const {
    // Style
    prefixCls,
    className,
    style,
    classNames,
    styles,
    components,

    // UI
    title,
    description,
    icon,
    actions,
    role,
    closable,
    offset,
    notificationIndex,
    stackInThreshold,
    props: rootProps,

    // Behavior
    duration = 4.5,
    showProgress,
    times,
    hovering: forcedHovering,
    leaving,
    pauseOnHover = true,
    pauseOnFocus = false,

    // Function
    onClick,
    onMouseEnter,
    onMouseLeave,
    onClose,
  } = props;

  const [percent, setPercent] = React.useState(0);
  const noticePrefixCls = `${prefixCls}-notice`;

  // ========================= Close ==========================
  const [mergedClosable, closableConfig, closeBtnAriaProps] = useClosable(closable);
  const onInternalClose = useEvent(() => {
    closableConfig.onClose?.();
    onClose?.();
  });

  // ======================== Duration ========================
  const [hovering, setHovering] = React.useState(false);

  const [onResume, onPause] = useNoticeTimer(duration, onInternalClose, setPercent, times);

  const validPercent = 100 - Math.min(Math.max(percent * 100, 0), 100);
  const Progress = components?.progress || DefaultProgress;

  const rootRef = React.useRef<HTMLDivElement>(null);
  const mergedRef = useComposeRef(rootRef, ref);
  const [focused, setFocused] = React.useState(false);
  const focusPaused = pauseOnFocus && focused;
  const hoverPaused = pauseOnHover && (forcedHovering || hovering);

  // Replacing a focused action can remove it without a blur event.
  useLayoutEffect(() => {
    const node = rootRef.current;
    if (!pauseOnFocus || !node) return;

    const root = node.getRootNode() as Document | ShadowRoot;
    const syncFocus = () => setFocused(node.contains(root.activeElement));
    syncFocus();

    if (focused) {
      const observer = new MutationObserver(syncFocus);
      observer.observe(node, { childList: true, subtree: true });
      return () => observer.disconnect();
    }
  }, [pauseOnFocus, focused]);

  React.useEffect(() => {
    // A mouse leave can hand off to focus in the same event. Reconcile
    // each reason separately even if the combined pause stays true.
    if (hoverPaused || focusPaused) {
      onPause();
    } else {
      onResume();
    }
  }, [hoverPaused, focusPaused, onPause, onResume]);

  // ========================= Hover ==========================
  function onInternalMouseEnter(event: React.MouseEvent<HTMLDivElement>) {
    setHovering(true);
    // Stop counting time before another frame can run ahead of the effect.
    if (pauseOnHover) {
      onPause();
    }
    (onMouseEnter ?? rootProps?.onMouseEnter)?.(event);
  }

  function onInternalMouseLeave(event?: React.MouseEvent<HTMLDivElement>) {
    setHovering(false);
    // A batched enter and leave can leave the effect's paused value unchanged.
    if (pauseOnHover && !forcedHovering && !focusPaused) {
      onResume();
    }
    if (onMouseLeave) {
      onMouseLeave(event);
    } else if (event) {
      rootProps?.onMouseLeave?.(event);
    }
  }

  function onInternalCloseClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    onInternalClose();
  }

  const destroy = useEvent(() => {
    if (hovering) {
      onInternalMouseLeave();
    }
  });

  React.useEffect(() => destroy, [destroy]);

  // ======================== Position ========================
  const offsetRef = React.useRef(offset);
  if (offset !== undefined) {
    offsetRef.current = offset;
  }

  const notificationIndexRef = React.useRef(notificationIndex);
  if (notificationIndex !== undefined) {
    notificationIndexRef.current = notificationIndex;
  }

  const mergedOffset = offset ?? offsetRef.current;
  const mergedNotificationIndex = notificationIndex ?? notificationIndexRef.current ?? 0;

  // ======================== Content =========================
  const titleNode = isNonNullable(title) ? (
    <div className={clsx(`${noticePrefixCls}-title`, classNames?.title)} style={styles?.title}>
      {title}
    </div>
  ) : null;

  const descNode = isNonNullable(description) ? (
    <div
      className={clsx(`${noticePrefixCls}-description`, classNames?.description)}
      style={styles?.description}
    >
      {description}
    </div>
  ) : null;

  const hasTitle = titleNode !== null;
  const hasDescription = descNode !== null;
  let contentNode: React.ReactNode;

  if (hasTitle && hasDescription) {
    contentNode = (
      <div
        className={clsx(`${noticePrefixCls}-section`, classNames?.section)}
        style={styles?.section}
      >
        {titleNode}
        {descNode}
      </div>
    );
  } else {
    contentNode = titleNode || descNode;
  }

  if (isNonNullable(icon)) {
    contentNode = (
      <div
        className={clsx(`${noticePrefixCls}-wrapper`, classNames?.wrapper)}
        style={styles?.wrapper}
      >
        <div className={clsx(`${noticePrefixCls}-icon`, classNames?.icon)} style={styles?.icon}>
          {icon}
        </div>
        {contentNode}
      </div>
    );
  }

  const actionsNode = isReactRenderable(actions) ? (
    <div
      className={clsx(`${noticePrefixCls}-actions`, classNames?.actions)}
      style={styles?.actions}
    >
      {actions}
    </div>
  ) : null;

  // ========================= Render =========================
  // A later spread replaces a value without moving its key. Keep overridden
  // shorthands in their original layer so they follow lower-priority longhands.
  const baseStyle = rootProps?.style;
  const mergedStyle: React.CSSProperties & {
    '--notification-index'?: number;
    '--notification-y'?: string;
  } = {
    ...(baseStyle &&
      omit(baseStyle, Object.keys({ ...styles?.root, ...style }) as (keyof React.CSSProperties)[])),
    '--notification-index': mergedNotificationIndex,
    ...styles?.root,
    ...style,
  };

  if (mergedOffset !== undefined) {
    mergedStyle['--notification-y'] = `${mergedOffset}px`;
  }

  const mergedRole = role ?? rootProps?.role ?? 'alert';

  return (
    <div
      {...rootProps}
      ref={mergedRef}
      role={mergedRole}
      data-notification-index={mergedNotificationIndex}
      // Styles
      className={clsx(noticePrefixCls, rootProps?.className, className, classNames?.root, {
        [`${noticePrefixCls}-closable`]: mergedClosable,
        [`${noticePrefixCls}-stack-in-threshold`]: stackInThreshold,
      })}
      style={mergedStyle}
      // Events
      onClick={onClick ?? rootProps?.onClick}
      onMouseEnter={onInternalMouseEnter}
      onMouseLeave={onInternalMouseLeave}
      onFocusCapture={(event) => {
        if (pauseOnFocus) setFocused(event.currentTarget.contains(event.target));
        rootProps?.onFocusCapture?.(event);
      }}
      onBlurCapture={(event) => {
        if (pauseOnFocus) setFocused(false);
        rootProps?.onBlurCapture?.(event);
      }}
    >
      {contentNode}
      {actionsNode}

      {mergedClosable && (
        <button
          type="button"
          className={clsx(`${noticePrefixCls}-close`, classNames?.close)}
          aria-label="Close"
          {...closeBtnAriaProps}
          style={styles?.close}
          disabled={leaving}
          onClick={onInternalCloseClick}
        >
          {closableConfig.closeIcon}
        </button>
      )}

      {showProgress && typeof duration === 'number' && duration > 0 && (
        <Progress
          className={clsx(`${noticePrefixCls}-progress`, classNames?.progress)}
          percent={validPercent}
          style={styles?.progress}
        />
      )}
    </div>
  );
});

if (process.env.NODE_ENV !== 'production') {
  Notification.displayName = 'Notification';
}

export default Notification;
