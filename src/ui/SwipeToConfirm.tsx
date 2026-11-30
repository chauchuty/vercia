import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { ArrowRight, Check } from 'lucide-react';

const HANDLE_WIDTH = 46;
const COMPLETE_AT = 85;

export default function SwipeToConfirm({
  label,
  onConfirm,
  disabled = false,
}: {
  label: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => {
      setDone(false);
      setProgress(0);
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [done]);

  function updateProgress(clientX: number) {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const max = Math.max(1, rect.width - HANDLE_WIDTH);
    const next = Math.min(100, Math.max(0, ((clientX - rect.left - HANDLE_WIDTH / 2) / max) * 100));
    setProgress(next);
    return next;
  }

  function finish() {
    if (done || disabled) return;
    setDone(true);
    setProgress(100);
    onConfirm();
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (disabled || done) return;
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    updateProgress(event.clientX);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    updateProgress(event.clientX);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    const value = updateProgress(event.clientX);
    if (value >= COMPLETE_AT) finish();
    else setProgress(0);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled || done) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = Math.min(100, progress + 20);
      setProgress(next);
      if (next >= 100) finish();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      setProgress(Math.max(0, progress - 20));
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      finish();
    }
  }

  const handleStyle = {
    left: `calc(${progress}% - ${(progress / 100) * HANDLE_WIDTH}px)`,
  } as CSSProperties;

  return (
    <div
      className={`swipe-confirm${done ? ' done' : ''}${disabled ? ' disabled' : ''}`}
      aria-disabled={disabled}
    >
      <div
        ref={trackRef}
        className="swipe-confirm-track"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
        aria-valuetext={done ? 'Ciência confirmada' : `${Math.round(progress)}% arrastado`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          setDragging(false);
          setProgress(0);
        }}
        onKeyDown={handleKeyDown}
      >
        <span className="swipe-confirm-fill" style={{ width: `${progress}%` }} />
        <span className="swipe-confirm-label">{done ? 'Ciência confirmada' : label}</span>
        <span className="swipe-confirm-handle" style={handleStyle} aria-hidden="true">
          {done ? <Check size={20} /> : <ArrowRight size={20} />}
        </span>
      </div>
    </div>
  );
}
