import type { Transition, Variants } from 'framer-motion';

/**
 * Tactile Fluid Micro-interactions Spring System (60Hz–144Hz GPU-only)
 * High damping for crisp, zero-wobble tactile snap & silky deceleration.
 */
export const springCrisp: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 36,
  mass: 0.7,
};

export const springMorph: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 34,
  mass: 0.85,
};

export const springData: Transition = {
  type: 'spring',
  stiffness: 260,
  damping: 30,
  mass: 0.9,
};

export const backdropTransition: Transition = {
  duration: 0.15,
  ease: [0.22, 1, 0.36, 1],
};

export const modalPanelVariants: Variants = {
  initial: { opacity: 0, scale: 0.96, y: 10 },
  animate: { opacity: 1, scale: 1, y: 0, transition: springMorph },
  exit: { opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.14, ease: [0.4, 0, 1, 1] } },
};

export const dropdownVariants: Variants = {
  initial: { opacity: 0, scale: 0.97, y: -6 },
  animate: { opacity: 1, scale: 1, y: 0, transition: springMorph },
  exit: { opacity: 0, scale: 0.98, y: -4, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] } },
};

export const toastVariants: Variants = {
  initial: { opacity: 0, y: 14, scale: 0.95 },
  animate: { opacity: 1, y: 0, scale: 1, transition: springCrisp },
  exit: { opacity: 0, y: 10, scale: 0.96, transition: { duration: 0.14, ease: [0.4, 0, 1, 1] } },
};

export const tabEnterVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: springMorph },
  exit: { opacity: 0, y: -4, transition: { duration: 0.12 } },
};
