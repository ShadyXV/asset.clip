import React, { useRef, useState, useEffect } from 'react';
import { Stage, Layer, Image as KonvaImage, Rect, Transformer, Group, Text, Line } from 'react-konva';
import useImage from 'use-image';
import { ZoomIn, ZoomOut, MousePointer2, Hand, Grid, Plus } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
import type { Crop, ImageDetails } from '../types';

export type Guideline = {
  id: string;
  points: [number, number, number, number];
  orientation: 'V' | 'H';
};

export function getLineGuideStops(crops: Crop[], skipCropId: string) {
  const vertical: number[] = [];
  const horizontal: number[] = [];

  for (const crop of crops) {
    if (crop.id === skipCropId) continue;
    vertical.push(crop.source.x);
    vertical.push(crop.source.x + crop.source.width);
    horizontal.push(crop.source.y);
    horizontal.push(crop.source.y + crop.source.height);
  }

  return { vertical, horizontal };
}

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
  allCrops,
  isSelected, 
  onSelect, 
  onChange,
  snap,
  onGuidesChange
}: { 
  crop: Crop, 
  allCrops: Crop[],
  isSelected: boolean, 
  onSelect: () => void, 
  onChange: (newAttrs: any) => void,
  snap: boolean,
  onGuidesChange: (guides: Guideline[]) => void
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
          const node = e.target;
          let x = node.x();
          let y = node.y();
          const width = node.width() * node.scaleX();
          const height = node.height() * node.scaleY();

          let gridX = x;
          let gridY = y;
          if (snap) {
            gridX = Math.round(x / 20) * 20;
            gridY = Math.round(y / 20) * 20;
          }

          const stops = getLineGuideStops(allCrops, crop.id);
          const threshold = 5;

          const edges = {
            vertical: [
              { guide: x, offset: 0 },
              { guide: x + width, offset: width }
            ],
            horizontal: [
              { guide: y, offset: 0 },
              { guide: y + height, offset: height }
            ]
          };

          let finalX = gridX;
          let finalY = gridY;
          let minVDist = threshold + 1;
          let minHDist = threshold + 1;

          for (const edge of edges.vertical) {
            for (const stop of stops.vertical) {
              const dist = Math.abs(stop - edge.guide);
              if (dist < minVDist) {
                minVDist = dist;
                finalX = stop - edge.offset;
              }
            }
          }

          for (const edge of edges.horizontal) {
            for (const stop of stops.horizontal) {
              const dist = Math.abs(stop - edge.guide);
              if (dist < minHDist) {
                minHDist = dist;
                finalY = stop - edge.offset;
              }
            }
          }

          node.x(finalX);
          node.y(finalY);

          let newGuides: Guideline[] = [];
          const getMatch = (val: number, arr: number[]) => arr.find(stop => Math.abs(stop - val) < 0.1);

          const vLeft = getMatch(finalX, stops.vertical);
          const vRight = getMatch(finalX + width, stops.vertical);
          const hTop = getMatch(finalY, stops.horizontal);
          const hBottom = getMatch(finalY + height, stops.horizontal);

          if (vLeft !== undefined) newGuides.push({ id: `v-l`, points: [vLeft, -10000, vLeft, 10000], orientation: 'V' });
          else if (vRight !== undefined) newGuides.push({ id: `v-r`, points: [vRight, -10000, vRight, 10000], orientation: 'V' });

          if (hTop !== undefined) newGuides.push({ id: `h-t`, points: [-10000, hTop, 10000, hTop], orientation: 'H' });
          else if (hBottom !== undefined) newGuides.push({ id: `h-b`, points: [-10000, hBottom, 10000, hBottom], orientation: 'H' });

          onGuidesChange(newGuides);
        }}
        onDragEnd={(e) => {
          let x = e.target.x();
          let y = e.target.y();
          
          onChange({
            ...crop.source,
            x: x,
            y: y,
          });
          onGuidesChange([]);
        }}
        onTransform={(e) => {
          const node = shapeRef.current;
          const x = node.x();
          const y = node.y();
          const width = node.width() * node.scaleX();
          const height = node.height() * node.scaleY();

          const stops = getLineGuideStops(allCrops, crop.id);
          let newGuides: Guideline[] = [];

          const getMatch = (val: number, arr: number[]) => arr.find(stop => Math.abs(stop - val) < 0.1);

          const vLeft = getMatch(x, stops.vertical);
          const vRight = getMatch(x + width, stops.vertical);
          const hTop = getMatch(y, stops.horizontal);
          const hBottom = getMatch(y + height, stops.horizontal);

          if (vLeft !== undefined) newGuides.push({ id: 'v-l', points: [vLeft, -10000, vLeft, 10000], orientation: 'V' });
          else if (vRight !== undefined) newGuides.push({ id: 'v-r', points: [vRight, -10000, vRight, 10000], orientation: 'V' });

          if (hTop !== undefined) newGuides.push({ id: 'h-t', points: [-10000, hTop, 10000, hTop], orientation: 'H' });
          else if (hBottom !== undefined) newGuides.push({ id: 'h-b', points: [-10000, hBottom, 10000, hBottom], orientation: 'H' });

          onGuidesChange(newGuides);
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

          onChange({
            ...crop.source,
            x: x,
            y: y,
            width: w,
            height: h,
          });
          onGuidesChange([]);
        }}
      />
      {isSelected && (
        <Transformer
          ref={trRef}
          boundBoxFunc={(oldBox, newBox) => {
            if (newBox.width < 5 || newBox.height < 5) {
              return oldBox;
            }

            let finalBox = { ...newBox };

            if (snap) {
              finalBox.x = Math.round(newBox.x / 20) * 20;
              finalBox.y = Math.round(newBox.y / 20) * 20;
              finalBox.width = Math.round(newBox.width / 20) * 20;
              finalBox.height = Math.round(newBox.height / 20) * 20;
            }

            const stops = getLineGuideStops(allCrops, crop.id);
            const threshold = 5;

            const changingLeft = Math.abs(newBox.x - oldBox.x) > 0.01;
            const changingTop = Math.abs(newBox.y - oldBox.y) > 0.01;
            const changingRight = Math.abs((newBox.x + newBox.width) - (oldBox.x + oldBox.width)) > 0.01;
            const changingBottom = Math.abs((newBox.y + newBox.height) - (oldBox.y + oldBox.height)) > 0.01;

            let minVDist = threshold + 1;
            let minHDist = threshold + 1;

            if (changingLeft) {
              for (const stop of stops.vertical) {
                const dist = Math.abs(stop - newBox.x);
                if (dist < minVDist) {
                  minVDist = dist;
                  finalBox.x = stop;
                  finalBox.width = newBox.width + (newBox.x - stop);
                }
              }
            }

            if (changingRight) {
              minVDist = threshold + 1;
              for (const stop of stops.vertical) {
                const dist = Math.abs(stop - (newBox.x + newBox.width));
                if (dist < minVDist) {
                  minVDist = dist;
                  finalBox.width = stop - newBox.x;
                }
              }
            }

            if (changingTop) {
              for (const stop of stops.horizontal) {
                const dist = Math.abs(stop - newBox.y);
                if (dist < minHDist) {
                  minHDist = dist;
                  finalBox.y = stop;
                  finalBox.height = newBox.height + (newBox.y - stop);
                }
              }
            }

            if (changingBottom) {
              minHDist = threshold + 1;
              for (const stop of stops.horizontal) {
                const dist = Math.abs(stop - (newBox.y + newBox.height));
                if (dist < minHDist) {
                  minHDist = dist;
                  finalBox.height = stop - newBox.y;
                }
              }
            }

            return finalBox;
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
  const [guidelines, setGuidelines] = useState<Guideline[]>([]);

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
              allCrops={crops}
              isSelected={crop.id === selectedCropId}
              onSelect={() => onSelectCrop(crop.id)}
              onChange={(newSource) => onChangeCrop(crop.id, newSource)}
              snap={snap}
              onGuidesChange={setGuidelines}
            />
          ))}
          {guidelines.map(guide => (
            <Line
              key={guide.id}
              points={guide.points}
              stroke="#3B82F6"
              strokeWidth={1}
            />
          ))}
        </Layer>
      </Stage>
    </div>
  );
};
