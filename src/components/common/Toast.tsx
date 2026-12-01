import { animate } from 'animejs';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { MOTION_DISTANCE_PX, MOTION_DURATION, MOTION_EASE } from '../motion/tokens';
import { setMotionFinalState } from '../motion/setMotionFinalState';
import { useAnimeScope } from '../motion/useAnimeScope';

interface Props {
  message: string;
  type?: 'success' | 'error' | 'info';
  onClose: () => void;
  duration?: number;
}

export const Toast: React.FC<Props> = ({ message, type = 'success', onClose, duration = 3000 }) => {
  const motionRef = useAnimeScope<HTMLDivElement>(({ root, reducedMotion }) => {
    if (reducedMotion) {
      setMotionFinalState(root);
      return;
    }
    try {
      animate(root, {
        opacity: [0, 1],
        y: [MOTION_DISTANCE_PX.reveal, 0],
        duration: MOTION_DURATION.normal,
        ease: MOTION_EASE.enter,
      });
    } catch {
      setMotionFinalState(root);
    }
  }, []);

  // Reading or reaching the close button must not race the timer; errors wait for the user.
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (held || type === 'error') return;
    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [onClose, duration, held, type]);

  const Icon = { success: CircleCheck, error: CircleAlert, info: Info }[type];

  return (
    <div className="ui-toast-region">
      <div
        ref={motionRef}
        data-toast-motion
        className="ui-toast"
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={event => setHeld(event.currentTarget.contains(document.activeElement))}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
      >
        <Icon size={18} aria-hidden="true" />
        <span role={type === 'error' ? 'alert' : 'status'}>{message}</span>
        <button type="button" aria-label="알림 닫기" onClick={onClose} className="ui-toast__close"><X size={18} aria-hidden="true" /></button>
      </div>
    </div>
  );
};
