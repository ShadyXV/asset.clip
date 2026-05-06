import React, { useRef, useState, useEffect } from 'react';
import { Stage, Layer, Image as KonvaImage, Rect, Transformer, Group, Text } from 'react-konva';
import useImage from 'use-image';
import { ZoomIn, ZoomOut, MousePointer2, Hand, Grid, Plus } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
import type { Crop, ImageDetails } from '../types';

interface CropCanvasProps {
  imageDetails: ImageDetails;
  crops: Crop[];
  selectedCropId: string | null;
  onSelectCrop: (id: string | null) => void;
  onChangeCrop: (id: string, newSource: Crop['source']) => void;
  onAddCrop: (source: Crop['source'], forcePresetSize?: boolean) => void;
  tool: 'select' | 'pan' | 'stamp';
  onToolChange: (tool: 'select' | 'pan' | 'stamp') => void;
  snap: boolean;
  onSnapChange: (snap: boolean) => void;
}

const CropRectangle = ({ 
  crop, 
  isSelected, 
  onSelect, 
  onChange,
  snap
}: { 
  crop: Crop, 
  isSelected: boolean, 
  onSelect: () => void, 
  onChange: (newAttrs: any) => void,
  snap: boolean
}) => {
  const shapeRef = useRef<any>(null);
  const trRef = useRef<any>(null);

  useEffect(() => {
    if (isSelected && trRef.current && shapeRef.current) {
      trRef.current.nodes([shapeRef.current]);
      trRef.current.getLayer().batchDraw();
    }
  }, [isSelected]);

  return (
    <React.Fragment>
      <Rect
        onClick={onSelect}
        onTap={onSelect}
        ref={shapeRef}
        x={crop.source.x}
        y={crop.source.y}
        width={crop.source.width}
        height={crop.source.height}
        fill="transparent"
        stroke={isSelected ? "#3B82F6" : "#ffffff"}
        strokeWidth={isSelected ? 2 : 1}
        dash={[10, 5]}
        draggable
        onDragMove={(e) => {
          if (snap) {
            const x = Math.round(e.target.x() / 20) * 20;
            const y = Math.round(e.target.y() / 20) * 20;
            e.target.x(x);
            e.target.y(y);
          }
        }}
        onDragEnd={(e) => {
          let x = e.target.x();
          let y = e.target.y();
          if (snap) {
            x = Math.round(x / 20) * 20;
            y = Math.round(y / 20) * 20;
          }
          onChange({
            ...crop.source,
            x: x,
            y: y,
          });
        }}
        onTransformEnd={(e) => {
          const node = shapeRef.current;
          const scaleX = node.scaleX();
          const scaleY = node.scaleY();

          node.scaleX(1);
          node.scaleY(1);

          let x = node.x();
          let y = node.y();
          let w = Math.max(5, node.width() * scaleX);
          let h = Math.max(5, node.height() * scaleY);
          
          if (snap) {
            x = Math.round(x / 20) * 20;
            y = Math.round(y / 20) * 20;
            w = Math.round(w / 20) * 20;
            h = Math.round(h / 20) * 20;
          }

          onChange({
            ...crop.source,
            x: x,
            y: y,
            width: w,
            height: h,
          });
        }}
      />
      {isSelected && (
        <Transformer
          ref={trRef}
          boundBoxFunc={(oldBox, newBox) => {
            // limit resize
            if (newBox.width < 5 || newBox.height < 5) {
              return oldBox;
            }
            if (snap) {
              newBox.x = Math.round(newBox.x / 20) * 20;
              newBox.y = Math.round(newBox.y / 20) * 20;
              newBox.width = Math.round(newBox.width / 20) * 20;
              newBox.height = Math.round(newBox.height / 20) * 20;
            }
            return newBox;
          }}
        />
      )}
    </React.Fragment>
  );
};

export const CropCanvas: React.FC<CropCanvasProps> = ({
  imageDetails,
  crops,
  selectedCropId,
  onSelectCrop,
  onChangeCrop,
  onAddCrop,
  tool,
  onToolChange,
  snap,
  onSnapChange
}) => {
  const [img] = useImage(imageDetails.previewUrl, 'anonymous');
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<any>(null);

  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        setContainerSize({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight,
        });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // ignore if we are inside inputs
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === '+' || e.key === '=') {
        zoomManual(1.2);
      } else if (e.key === '-' || e.key === '_') {
        zoomManual(1 / 1.2);
      } else if (selectedCropId && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const crop = crops.find(c => c.id === selectedCropId);
        if (crop) {
          const step = e.shiftKey ? 10 : 1;
          let dx = 0;
          let dy = 0;
          if (e.key === 'ArrowUp') dy = -step;
          if (e.key === 'ArrowDown') dy = step;
          if (e.key === 'ArrowLeft') dx = -step;
          if (e.key === 'ArrowRight') dx = step;
          
          onChangeCrop(selectedCropId, {
            ...crop.source,
            x: crop.source.x + dx,
            y: crop.source.y + dy,
          });
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [containerSize, selectedCropId, crops, onChangeCrop]);

  const checkDeselect = (e: any) => {
    const clickedOnEmpty = e.target === e.target.getStage();
    const clickedOnImage = e.target.className === 'Image';
    if (clickedOnEmpty || clickedOnImage) {
      if (tool !== 'pan') {
        onSelectCrop(null);
      }
    }
  };

  const handleMouseDown = (e: any) => {
    if (tool === 'pan') return; // do not draw if panning

    checkDeselect(e);

    // If we click on existing rects or transformers, do not start drawing
    if (e.target !== e.target.getStage() && e.target.className !== 'Image') {
      return;
    }
    
    // Convert pointer to stage coords
    const stage = stageRef.current;
    if (!stage) return;
    const stageContainer = stage.container();
    const pointerPosition = stage.getPointerPosition();
    if (!pointerPosition) return;
    
    // apply zoom transform logic
    const scale = stage.scaleX();
    const stagePos = stage.position();
    const realX = (pointerPosition.x - stagePos.x) / scale;
    const realY = (pointerPosition.y - stagePos.y) / scale;

    if (tool === 'stamp') {
      let x = realX;
      let y = realY;
      if (snap) {
         x = Math.round(x / 20) * 20;
         y = Math.round(y / 20) * 20;
      }
      onAddCrop({ x, y, width: 0, height: 0 }, true);
      onToolChange('select');
      return;
    }
  };

  const handleMouseMove = (e: any) => {
    // Left intentional
  };

  const handleMouseUp = () => {
    // Left intentional
  };

  const handleWheel = (e: any) => {
    e.evt.preventDefault();
    const scaleBy = 1.1;
    const stage = e.target.getStage();
    const oldScale = stage.scaleX();
    const mousePointTo = {
      x: stage.getPointerPosition().x / oldScale - stage.x() / oldScale,
      y: stage.getPointerPosition().y / oldScale - stage.y() / oldScale,
    };

    const newScale = e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy;
    
    // Zoom limit
    if (newScale < 0.1 || newScale > 10) return;

    stage.scale({ x: newScale, y: newScale });

    const newPos = {
      x: -(mousePointTo.x - stage.getPointerPosition().x / newScale) * newScale,
      y: -(mousePointTo.y - stage.getPointerPosition().y / newScale) * newScale,
    };
    stage.position(newPos);
  };

  const zoomManual = (factor: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const oldScale = stage.scaleX();
    const newScale = oldScale * factor;
    if (newScale < 0.1 || newScale > 10) return;

    const center = {
      x: containerSize.width / 2,
      y: containerSize.height / 2,
    };
    
    const mousePointTo = {
      x: center.x / oldScale - stage.x() / oldScale,
      y: center.y / oldScale - stage.y() / oldScale,
    };

    stage.scale({ x: newScale, y: newScale });
    
    const newPos = {
      x: -(mousePointTo.x - center.x / newScale) * newScale,
      y: -(mousePointTo.y - center.y / newScale) * newScale,
    };
    stage.position(newPos);
  };

  return (
    <div ref={containerRef} className="w-full h-full overflow-hidden select-none touch-none relative" style={{ backgroundImage: 'radial-gradient(#222 1px, transparent 0)', backgroundSize: '20px 20px', backgroundColor: '#111' }}>
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
         <div className="bg-[#161616] rounded-md shadow-sm border border-[#2A2A2A] p-1 flex flex-col gap-1">
           <button 
             onClick={() => onToolChange('select')} 
             className={cn("p-2 rounded transition-colors", tool === 'select' ? "bg-[#3B82F6]/10 text-[#3B82F6] border border-[#3B82F6]/20" : "text-[#888] hover:text-white border border-transparent")} 
             title="Select / Move (V)"
           >
             <MousePointer2 className="w-4 h-4"/>
           </button>
           <button 
             onClick={() => onToolChange('pan')} 
             className={cn("p-2 rounded transition-colors", tool === 'pan' ? "bg-[#3B82F6]/10 text-[#3B82F6] border border-[#3B82F6]/20" : "text-[#888] hover:text-white border border-transparent")} 
             title="Pan Canvas (Space)"
           >
             <Hand className="w-4 h-4"/>
           </button>
           <button 
             onClick={() => onToolChange('stamp')} 
             className={cn("p-2 rounded transition-colors", tool === 'stamp' ? "bg-[#3B82F6]/10 text-[#3B82F6] border border-[#3B82F6]/20" : "text-[#888] hover:text-white border border-transparent")} 
             title="Stamp Preset (S)"
           >
             <Plus className="w-4 h-4"/>
           </button>
         </div>
         <div className="bg-[#161616] rounded-md shadow-sm border border-[#2A2A2A] p-1 flex flex-col gap-1">
           <button onClick={() => zoomManual(1.2)} className="p-2 text-[#888] hover:text-white rounded border border-transparent" title="Zoom In"><ZoomIn className="w-4 h-4"/></button>
           <button onClick={() => zoomManual(1/1.2)} className="p-2 text-[#888] hover:text-white rounded border border-transparent" title="Zoom Out"><ZoomOut className="w-4 h-4"/></button>
         </div>
         <div className="bg-[#161616] rounded-md shadow-sm border border-[#2A2A2A] p-1 flex flex-col gap-1 mt-2">
           <button 
             onClick={() => onSnapChange(!snap)} 
             className={cn("p-2 rounded transition-colors", snap ? "bg-[#3B82F6]/10 text-[#3B82F6] border border-[#3B82F6]/20" : "text-[#888] hover:text-white border border-transparent")} 
             title="Grid Snap"
           >
             <Grid className="w-4 h-4"/>
           </button>
         </div>
      </div>
      <Stage
        ref={stageRef}
        width={containerSize.width}
        height={containerSize.height}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onTouchStart={handleMouseDown}
        onTouchMove={handleMouseMove}
        onTouchEnd={handleMouseUp}
        onWheel={handleWheel}
        draggable={tool === 'pan'}
      >
        <Layer>
          {img && (
            <Group>
              <KonvaImage
                image={img}
                width={imageDetails.width}
                height={imageDetails.height}
                opacity={0.8}
              />
              <Rect 
                x={0} 
                y={-20} 
                width={Math.max(100, `${imageDetails.width} x ${imageDetails.height}`.length * 7 + 10)} 
                height={20} 
                fill="rgba(0,0,0,0.6)" 
              />
              <Text 
                x={5} 
                y={-15} 
                text={`${imageDetails.width} x ${imageDetails.height}`} 
                fill="#ffffff" 
                fontSize={12} 
                fontFamily="sans-serif"
              />
            </Group>
          )}
          {crops.map((crop) => (
            <CropRectangle
              key={crop.id}
              crop={crop}
              isSelected={crop.id === selectedCropId}
              onSelect={() => onSelectCrop(crop.id)}
              onChange={(newSource) => onChangeCrop(crop.id, newSource)}
              snap={snap}
            />
          ))}
        </Layer>
      </Stage>
    </div>
  );
};
