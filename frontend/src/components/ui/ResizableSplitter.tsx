/**
 * ResizableSplitter.tsx
 *
 * Drag handle component for resizing panes horizontally.
 * Precision Studio aesthetic - ultra-minimal, appears on interaction.
 */

import { useRef, useState } from 'react';

interface ResizableSplitterProps {
  onDrag: (deltaX: number) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}

function ResizableSplitter({ onDrag, onDragStart, onDragEnd }: ResizableSplitterProps) {
  const splitterRef = useRef<HTMLDivElement>(null);
  const lastXRef = useRef<number>(0);
  const [isDragging, setIsDragging] = useState(false);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    lastXRef.current = e.clientX;
    setIsDragging(true);
    onDragStart?.();
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handleMouseMove = (e: MouseEvent) => {
      e.preventDefault();

      const deltaX = e.clientX - lastXRef.current;
      lastXRef.current = e.clientX;
      onDrag(deltaX);
    };

    const handleMouseUp = () => {
      lastXRef.current = 0;
      setIsDragging(false);
      onDragEnd?.();
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  return (
    <div
      ref={splitterRef}
      onMouseDown={handleMouseDown}
      className="
        w-px
        bg-border
        hover:bg-accent
        cursor-col-resize
        transition-colors duration-100
        flex-shrink-0
        relative
        group
      "
      style={{
        touchAction: 'none',
      }}
    >
      {/* Wider hit area for easier grabbing */}
      <div className="absolute inset-y-0 -left-1 -right-1 z-10" />

      {/* Accent line on hover/drag */}
      <div
        className={`
          absolute inset-y-0 left-1/2 -translate-x-1/2 w-0.5 rounded-full
          bg-accent transition-opacity duration-100
          ${isDragging ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}
        `}
      />
    </div>
  );
}

export default ResizableSplitter;
