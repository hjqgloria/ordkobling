import { useEffect, useRef, useState } from "react";
import { LETTER_SCORES } from "./rules.js";

// A dragged letter floats this many cells above the finger so it stays visible.
const TOUCH_LIFT = 1.2;
// Movement in px before a press becomes a drag instead of a tap.
const DRAG_START = 8;

function Tile({ tile, size, className = "", style }) {
  return (
    <div className={`tile ${className}`} style={{ fontSize: size * 0.5, ...style }}>
      {tile.ch}
      <small>{LETTER_SCORES[tile.ch]}</small>
    </div>
  );
}

export default function PlayArea({ state, statusOf, onMove }) {
  const areaRef = useRef(null);
  const press = useRef(null);
  const [drag, setDrag] = useState(null);
  const [selected, setSelected] = useState(null); // index of the tapped rack letter
  const [width, setWidth] = useState(350);

  // React registers touch listeners as passive, so preventDefault() is ignored
  // there. A native non-passive listener keeps a drag that starts near the
  // screen edge in the game instead of triggering Safari's swipe-back gesture.
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const block = (e) => { if (e.cancelable) e.preventDefault(); };
    el.addEventListener("touchstart", block, { passive: false });
    el.addEventListener("touchmove", block, { passive: false });
    const measure = () => setWidth(el.getBoundingClientRect().width);
    measure();
    window.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("touchstart", block);
      el.removeEventListener("touchmove", block);
      window.removeEventListener("resize", measure);
    };
  }, []);

  useEffect(() => { setSelected(null); }, [state.level]);

  const { size, board, rack, pieces, pieceOf } = state;
  const cellSize = width / size;
  const rackSize = Math.min((width - 3 * (rack.length - 1)) / rack.length, 48);

  const spotOf = (el) => {
    const drop = el?.closest?.("[data-zone]");
    return drop ? { zone: drop.dataset.zone, index: Number(drop.dataset.index) } : null;
  };
  const tileAt = (spot) => (spot.zone === "rack" ? rack[spot.index] : board[spot.index]);
  const isLocked = (spot) => spot.zone === "board" && pieces[pieceOf[spot.index]].done;

  // The letter is dropped where its floating copy is drawn, not under the finger.
  const dropPoint = (e, touch) => ({ x: e.clientX, y: e.clientY - (touch ? cellSize * TOUCH_LIFT : 0) });

  const onPointerDown = (e) => {
    const spot = spotOf(e.target);
    if (!spot) return;
    const tile = isLocked(spot) ? null : tileAt(spot);
    press.current = { spot, tile, x: e.clientX, y: e.clientY, dragging: false, touch: e.pointerType === "touch" };
    areaRef.current.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    const p = press.current;
    if (!p || !p.tile) return;
    if (!p.dragging && Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_START) return;
    p.dragging = true;
    setDrag({ tile: p.tile, from: p.spot, ...dropPoint(e, p.touch) });
  };

  const onPointerUp = (e) => {
    const p = press.current;
    press.current = null;
    setDrag(null);
    if (!p) return;

    if (p.dragging) {
      const point = dropPoint(e, p.touch);
      const target = spotOf(document.elementFromPoint(point.x, point.y));
      if (target) onMove(p.spot, target);
      setSelected(null);
      return;
    }

    // A tap: pick a letter in the rack, then tap a cell to put it there.
    // Tapping a loose letter on the board sends it back to the rack.
    if (p.spot.zone === "rack") {
      setSelected(p.tile && selected !== p.spot.index ? p.spot.index : null);
    } else if (selected !== null) {
      onMove({ zone: "rack", index: selected }, p.spot);
      setSelected(null);
    } else if (p.tile) {
      onMove(p.spot, { zone: "rack", index: null });
    }
  };

  const lifted = (zone, index) => drag && drag.from.zone === zone && drag.from.index === index;

  return (
    <div
      ref={areaRef}
      className="play-area"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { press.current = null; setDrag(null); }}
    >
      <div className="board" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
        {board.map((tile, i) => {
          const piece = pieces[pieceOf[i]];
          const status = piece.done ? "done" : statusOf(piece.id) || "";
          const differs = (n, sameLine) => !sameLine || pieceOf[n] !== piece.id;
          const edges = [
            differs(i - size, i >= size) && "edge-top",
            differs(i + 1, (i + 1) % size !== 0) && "edge-right",
            differs(i + size, i + size < board.length) && "edge-bottom",
            differs(i - 1, i % size !== 0) && "edge-left",
          ].filter(Boolean).join(" ");
          return (
            <div key={i} data-zone="board" data-index={i} className={`cell colour-${piece.colour % 7} ${edges} ${status}`}>
              {tile && <Tile tile={tile} size={cellSize} className={lifted("board", i) ? "lifted" : ""} />}
            </div>
          );
        })}
      </div>

      <div className="rack" style={{ gridTemplateColumns: `repeat(${rack.length}, ${rackSize}px)`, justifyContent: "center" }}>
        {rack.map((tile, i) => (
          <div key={i} data-zone="rack" data-index={i} className="rack-slot">
            {tile && (
              <Tile
                tile={tile}
                size={rackSize}
                className={`${selected === i ? "selected" : ""} ${lifted("rack", i) ? "lifted" : ""}`}
              />
            )}
          </div>
        ))}
      </div>

      {drag && (
        <Tile
          tile={drag.tile}
          size={cellSize}
          className="floating-tile"
          style={{ inset: "auto", left: drag.x, top: drag.y, width: cellSize, height: cellSize }}
        />
      )}
    </div>
  );
}
