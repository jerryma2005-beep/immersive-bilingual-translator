import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CSSProperties,
  PointerEvent as ReactPointerEvent,
  MouseEvent as ReactMouseEvent,
} from 'react';

const BALL_SIZE = 48;
const MARGIN = 12;
const GAP = 8;
const DEFAULT_RIGHT = 20;
const DEFAULT_BOTTOM = 20;
const ESTIMATED_PANEL_HEIGHT = 360;

interface Position {
  right: number;
  bottom: number;
}

interface DragSession {
  pointerId: number;
  startX: number;
  startY: number;
  startRight: number;
  startBottom: number;
  moved: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/** 悬浮球拖拽：Pointer Capture 允许指针移出按钮后仍持续跟随。 */
export function useDraggableFab() {
  const [position, setPosition] = useState<Position>({
    right: DEFAULT_RIGHT,
    bottom: DEFAULT_BOTTOM,
  });
  const [dragging, setDragging] = useState(false);
  const [viewport, setViewport] = useState({ width: window.innerWidth, height: window.innerHeight });
  const session = useRef<DragSession | null>(null);
  const justDragged = useRef(false);

  useEffect(() => {
    const onResize = () => {
      const next = { width: window.innerWidth, height: window.innerHeight };
      setViewport(next);
      setPosition((current) => ({
        right: clamp(current.right, MARGIN, next.width - BALL_SIZE - MARGIN),
        bottom: clamp(current.bottom, MARGIN, next.height - BALL_SIZE - MARGIN),
      }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    session.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startRight: position.right,
      startBottom: position.bottom,
      moved: false,
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const active = session.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const dx = event.clientX - active.startX;
    const dy = event.clientY - active.startY;
    if (!active.moved && Math.hypot(dx, dy) < 5) return;
    active.moved = true;
    if (!dragging) setDragging(true);
    setPosition({
      right: clamp(active.startRight - dx, MARGIN, viewport.width - BALL_SIZE - MARGIN),
      bottom: clamp(active.startBottom - dy, MARGIN, viewport.height - BALL_SIZE - MARGIN),
    });
  };

  const finishDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const active = session.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (active.moved) {
      justDragged.current = true;
      window.setTimeout(() => {
        justDragged.current = false;
      }, 400);
    }
    session.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const consumeClick = useCallback((event: ReactMouseEvent<HTMLButtonElement>) => {
    if (!justDragged.current) return false;
    justDragged.current = false;
    event.preventDefault();
    return true;
  }, []);

  const panelWidth = Math.min(318, viewport.width - 40);
  const panelRight = clamp(
    position.right,
    MARGIN + GAP,
    viewport.width - panelWidth - MARGIN,
  );
  const panelBottom = Math.min(
    position.bottom + BALL_SIZE + GAP,
    Math.max(MARGIN, viewport.height - ESTIMATED_PANEL_HEIGHT),
  );
  const ballStyle: CSSProperties = { right: position.right, bottom: position.bottom };
  const panelStyle: CSSProperties = { right: panelRight, bottom: Math.max(MARGIN, panelBottom) };

  return {
    ballStyle,
    panelStyle,
    dragging,
    consumeClick,
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    },
  };
}
