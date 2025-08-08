import React, { useEffect, useRef, useState } from "react";

type Pill = {
  id: number;
  x: number; // px
  y: number; // px
  width: number; // px
  height: number; // px
  color: string;
};

let pillId = 1;

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pills, setPills] = useState<Pill[]>([]);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });

  // Drawing
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);

  // Dragging
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  const MIN_PILL = 40; // initial pill min size
  const MIN_PART = 20; // min part after splitting

  const randomColor = () => `hsl(${Math.floor(Math.random() * 360)}, 70%, 60%)`;

  // Helpers to convert client coords -> container-relative coords
  const clientToLocal = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    return {
      x: clientX - (rect?.left ?? 0),
      y: clientY - (rect?.top ?? 0),
    };
  };

  // Mouse down: either start drawing or start dragging a pill
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // left-click only
    const { x: mx, y: my } = clientToLocal(e.clientX, e.clientY);
    setCursor({ x: mx, y: my });

    // Check pills top-to-bottom for click (so topmost pill is chosen)
    const hit = [...pills].reverse().find((p) => {
      return mx >= p.x && mx <= p.x + p.width && my >= p.y && my <= p.y + p.height;
    });

    if (hit) {
      // start dragging
      setDraggingId(hit.id);
      setDragOffset({ x: mx - hit.x, y: my - hit.y });

      // bring hit pill to front (move to end)
      setPills((prev) => {
        const idx = prev.findIndex((pp) => pp.id === hit.id);
        if (idx === -1) return prev;
        const copy = prev.slice();
        const [picked] = copy.splice(idx, 1);
        copy.push(picked);
        return copy;
      });
      return;
    }

    // otherwise start drawing a new pill
    setIsDrawing(true);
    setDrawStart({ x: mx, y: my });
  };

  // Mouse move: update cursor, handle dragging live
  const handleMouseMove = (e: React.MouseEvent) => {
    const { x: mx, y: my } = clientToLocal(e.clientX, e.clientY);
    setCursor({ x: mx, y: my });

    if (draggingId !== null) {
      setPills((prev) =>
        prev.map((p) =>
          p.id === draggingId
            ? { ...p, x: mx - dragOffset.x, y: my - dragOffset.y }
            : p
        )
      );
    }
  };

  // Mouse up: finish drawing or finish dragging
  const handleMouseUp = (e: React.MouseEvent) => {
    if (isDrawing && drawStart) {
      const { x: mx, y: my } = clientToLocal(e.clientX, e.clientY);
      const x = Math.min(drawStart.x, mx);
      const y = Math.min(drawStart.y, my);
      const w = Math.max(Math.abs(mx - drawStart.x), MIN_PILL);
      const h = Math.max(Math.abs(my - drawStart.y), MIN_PILL);

      const newPill: Pill = {
        id: pillId++,
        x,
        y,
        width: w,
        height: h,
        color: randomColor(),
      };

      setPills((prev) => [...prev, newPill]);
    }

    setIsDrawing(false);
    setDrawStart(null);
    setDraggingId(null);
  };

  // Click = do splitting along split-lines at cursor, except when drawing/dragging
  const handleClick = (e: React.MouseEvent) => {
    if (isDrawing || draggingId !== null) return;

    const { x: cx, y: cy } = clientToLocal(e.clientX, e.clientY);

    setPills((prev) => {
      const result: Pill[] = [];

      prev.forEach((p) => {
        const vHit = cx >= p.x && cx <= p.x + p.width;
        const hHit = cy >= p.y && cy <= p.y + p.height;

        if (!vHit && !hHit) {
          result.push(p);
          return;
        }

        // If both axes are intersecting, try to split into 4
        if (vHit && hHit) {
          const leftW = cx - p.x;
          const rightW = p.width - leftW;
          const topH = cy - p.y;
          const bottomH = p.height - topH;

          const canVertical = leftW >= MIN_PART && rightW >= MIN_PART;
          const canHorizontal = topH >= MIN_PART && bottomH >= MIN_PART;

          // 4-way only if both axes can make valid halves
          if (canVertical && canHorizontal) {
            // create 4 parts (top-left, top-right, bottom-left, bottom-right)
            const parts = [
              { x: p.x, y: p.y, width: leftW, height: topH },
              { x: cx, y: p.y, width: rightW, height: topH },
              { x: p.x, y: cy, width: leftW, height: bottomH },
              { x: cx, y: cy, width: rightW, height: bottomH },
            ];
            parts.forEach((pt) => {
              // safety: ensure min part size
              if (pt.width >= MIN_PART && pt.height >= MIN_PART) {
                result.push({
                  id: pillId++,
                  x: pt.x,
                  y: pt.y,
                  width: pt.width,
                  height: pt.height,
                  color: p.color,
                });
              }
            });
            return;
          }

          // If 4-way not possible, but vertical split alone works => do vertical split
          if (canVertical) {
            const left = { id: pillId++, x: p.x, y: p.y, width: leftW, height: p.height, color: p.color };
            const right = { id: pillId++, x: cx, y: p.y, width: rightW, height: p.height, color: p.color };
            result.push(left, right);
            return;
          }

          // If horizontal alone works => do horizontal split
          if (canHorizontal) {
            const top = { id: pillId++, x: p.x, y: p.y, width: p.width, height: topH, color: p.color };
            const bottom = { id: pillId++, x: p.x, y: cy, width: p.width, height: bottomH, color: p.color };
            result.push(top, bottom);
            return;
          }

          // Otherwise: at least one resulting part would be too small.
          // Move the whole pill to the nearest quadrant (so we avoid creating tiny fragments).
          const centerX = p.x + p.width / 2;
          const centerY = p.y + p.height / 2;
          const newX = centerX < cx ? Math.max(0, cx - p.width - 6) : cx + 6;
          const newY = centerY < cy ? Math.max(0, cy - p.height - 6) : cy + 6;
          result.push({ ...p, x: newX, y: newY });
          return;
        }

        // Vertical-only hit
        if (vHit) {
          const leftW = cx - p.x;
          const rightW = p.width - leftW;
          if (leftW >= MIN_PART && rightW >= MIN_PART) {
            // split vertical
            const left = { id: pillId++, x: p.x, y: p.y, width: leftW, height: p.height, color: p.color };
            const right = { id: pillId++, x: cx, y: p.y, width: rightW, height: p.height, color: p.color };
            result.push(left, right);
            return;
          } else {
            // cannot split: move pill fully to left or right side of the vertical line
            const centerX = p.x + p.width / 2;
            const newX = centerX < cx ? Math.max(0, cx - p.width - 6) : cx + 6;
            result.push({ ...p, x: newX });
            return;
          }
        }

        // Horizontal-only hit
        if (hHit) {
          const topH = cy - p.y;
          const bottomH = p.height - topH;
          if (topH >= MIN_PART && bottomH >= MIN_PART) {
            // split horizontal
            const top = { id: pillId++, x: p.x, y: p.y, width: p.width, height: topH, color: p.color };
            const bottom = { id: pillId++, x: p.x, y: cy, width: p.width, height: bottomH, color: p.color };
            result.push(top, bottom);
            return;
          } else {
            // cannot split: move pill fully above or below the horizontal line
            const centerY = p.y + p.height / 2;
            const newY = centerY < cy ? Math.max(0, cy - p.height - 6) : cy + 6;
            result.push({ ...p, y: newY });
            return;
          }
        }

        // fallback: keep pill as-is
        result.push(p);
      });

      return result;
    });
  };

  // ensure mouseup outside container stops draw/drag
  useEffect(() => {
    const up = () => {
      setIsDrawing(false);
      setDraggingId(null);
      setDrawStart(null);
    };
    window.addEventListener("mouseup", up);
    return () => window.removeEventListener("mouseup", up);
  }, []);

  return (
    <div
      ref={containerRef}
      style={{ position: "relative", width: "100%", height: "100vh", overflow: "hidden" }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onClick={handleClick}
    >
      {/* Pills */}
      {pills.map((pill) => {
        const isDragging = pill.id === draggingId;
        return (
          <div
            key={pill.id}
            className={`pill ${isDragging ? "dragging" : ""}`}
            style={{
              left: pill.x,
              top: pill.y,
              width: pill.width,
              height: pill.height,
              background: pill.color,
              borderRadius: 20,
              zIndex: 1000 + (isDragging ? 2 : 0),
            }}
            // prevent default pointer events on the element interfering with page click/draw
            onMouseDown={(e) => {
              // stop event from starting a new draw rectangle when clicking a pill:
              e.stopPropagation();
            }}
          />
        );
      })}

      {/* Draw preview */}
      {isDrawing && drawStart && (
        <div
          className="draw-preview"
          style={{
            left: Math.min(drawStart.x, cursor.x),
            top: Math.min(drawStart.y, cursor.y),
            width: Math.max(Math.abs(cursor.x - drawStart.x), MIN_PILL),
            height: Math.max(Math.abs(cursor.y - drawStart.y), MIN_PILL),
          }}
        />
      )}

      {/* Split lines */}
      <div className="split-line vertical" style={{ left: cursor.x }} />
      <div className="split-line horizontal" style={{ top: cursor.y }} />
    </div>
  );
}
