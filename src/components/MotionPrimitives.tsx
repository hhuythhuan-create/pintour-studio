import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Loader2 } from 'lucide-react';
import { springCrisp } from '../utils/motion';

interface RollingNumberProps {
  value: number;
  format?: (val: number) => string;
  className?: string;
  'data-testid'?: string;
}

/**
 * GPU-only vertical rolling number counter with tabular-nums (120fps safe).
 * Only animates transform (y) + opacity — zero layout width/height thrashing.
 */
export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  format = (v) => String(v),
  className = '',
  'data-testid': testId,
}) => {
  const prevRef = useRef<number>(value);
  const direction = value >= prevRef.current ? 1 : -1;

  useEffect(() => {
    prevRef.current = value;
  }, [value]);

  const formatted = format(value);

  return (
    <span
      data-testid={testId}
      className={`relative inline-flex overflow-hidden align-baseline tabular-nums ${className}`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={formatted}
          initial={{ y: direction * 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -direction * 10, opacity: 0 }}
          transition={springCrisp}
          className="inline-block will-change-transform"
        >
          {formatted}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

interface MorphTextProps {
  text: string;
  className?: string;
}

/**
 * Smooth vertical morph transition when a heading, status, or filter label updates.
 * Old text glides gently up + fades out; new text glides in from below via popLayout.
 */
export const MorphText: React.FC<MorphTextProps> = ({ text, className = '' }) => {
  return (
    <span className={`relative inline-flex overflow-hidden align-middle ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={text}
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -8, opacity: 0 }}
          transition={springCrisp}
          className="inline-block truncate will-change-transform"
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

export type MorphButtonStatus = 'idle' | 'loading' | 'done';

interface MorphActionButtonProps {
  status?: MorphButtonStatus;
  idleLabel?: React.ReactNode;
  loadingLabel?: React.ReactNode;
  doneLabel?: React.ReactNode;
  idleIcon?: React.ReactNode;
  doneIcon?: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  autoDoneMs?: number;
  className?: string;
  doneClassName?: string;
  labelClassName?: string;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  title?: string;
  'aria-label'?: string;
}

/**
 * Tactile action button that morphs icon (scale + rotate + opacity) and label smoothly
 * between idle -> loading -> done states (e.g., "+ Thêm" -> "✓ Đã thêm", "Xuất JSON" -> "✓ Đã lưu").
 */
export const MorphActionButton: React.FC<MorphActionButtonProps> = ({
  status: controlledStatus,
  idleLabel,
  loadingLabel = 'Đang xử lý...',
  doneLabel = 'Đã xong',
  idleIcon,
  doneIcon = <Check className="h-3.5 w-3.5" />,
  onClick,
  autoDoneMs,
  className = '',
  doneClassName,
  labelClassName = '',
  disabled = false,
  type = 'button',
  title,
  'aria-label': ariaLabel,
}) => {
  const [internalStatus, setInternalStatus] = useState<MorphButtonStatus>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const effectiveStatus = controlledStatus ?? internalStatus;

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(e);
    if (autoDoneMs && controlledStatus === undefined) {
      setInternalStatus('done');
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setInternalStatus('idle');
      }, autoDoneMs);
    }
  };

  const activeIcon =
    effectiveStatus === 'loading' ? (
      <Loader2 className="h-3.5 w-3.5 animate-spin" />
    ) : effectiveStatus === 'done' ? (
      doneIcon
    ) : (
      idleIcon
    );

  const activeLabel =
    effectiveStatus === 'loading'
      ? loadingLabel
      : effectiveStatus === 'done'
      ? doneLabel
      : idleLabel;

  const resolvedClass =
    effectiveStatus === 'done' && doneClassName ? doneClassName : className;

  return (
    <motion.button
      type={type}
      disabled={disabled || effectiveStatus === 'loading'}
      onClick={handleClick}
      title={title}
      aria-label={ariaLabel}
      whileHover={disabled ? undefined : { y: -1.5 }}
      whileTap={disabled ? undefined : { scale: 0.95 }}
      transition={springCrisp}
      className={`transition-colors duration-200 will-change-transform ${resolvedClass}`}
    >
      {activeIcon && (
        <span className="relative inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={effectiveStatus}
              initial={{ scale: 0.55, rotate: -35, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              exit={{ scale: 0.55, rotate: 35, opacity: 0 }}
              transition={springCrisp}
              className="inline-flex items-center justify-center will-change-transform"
            >
              {activeIcon}
            </motion.span>
          </AnimatePresence>
        </span>
      )}
      {activeLabel !== undefined && (
        <span className={`relative inline-flex overflow-hidden ${labelClassName}`}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={`${effectiveStatus}-${typeof activeLabel === 'string' ? activeLabel : 'node'}`}
              initial={{ y: 6, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -6, opacity: 0 }}
              transition={springCrisp}
              className="inline-block whitespace-nowrap will-change-transform"
            >
              {activeLabel}
            </motion.span>
          </AnimatePresence>
        </span>
      )}
    </motion.button>
  );
};
