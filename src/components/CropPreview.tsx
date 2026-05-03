import React from 'react';
import type { Crop, ImageDetails } from '../types';

interface CropPreviewProps {
  imageDetails: ImageDetails;
  crop: Crop;
  displayWidth?: number;
  displayHeight?: number;
  className?: string;
  showOutputBackground?: boolean;
}

export const CropPreview: React.FC<CropPreviewProps> = ({ 
  imageDetails, 
  crop, 
  displayWidth, 
  displayHeight, 
  className = '',
  showOutputBackground = true
}) => {
  const sW = Math.max(1, crop.source.width);
  const sH = Math.max(1, crop.source.height);
  const oW = Math.max(1, crop.output.width);
  const oH = Math.max(1, crop.output.height);

  const sourceAspect = sW / sH;
  const outputAspect = oW / oH;
  
  // Determine outer container size
  let containerW = displayWidth;
  let containerH = displayHeight;

  if (displayWidth && !displayHeight) {
    containerH = displayWidth / outputAspect;
  } else if (displayHeight && !displayWidth) {
    containerW = displayHeight * outputAspect;
  } else if (!displayWidth && !displayHeight) {
    containerW = 100;
    containerH = 100 / outputAspect;
  }

  const fit = crop.output.fit;
  
  let cropDispW: number = containerW || Math.max(1, sW);
  let cropDispH: number = containerH || Math.max(1, sH);

  if (fit === 'contain') {
     if (sourceAspect > outputAspect) {
        cropDispW = containerW as number;
        cropDispH = (containerW as number) / sourceAspect;
     } else {
        cropDispH = containerH as number;
        cropDispW = (containerH as number) * sourceAspect;
     }
  } else {
     // cover
     if (sourceAspect > outputAspect) {
        cropDispH = containerH as number;
        cropDispW = (containerH as number) * sourceAspect;
     } else {
        cropDispW = containerW as number;
        cropDispH = (containerW as number) / sourceAspect;
     }
  }

  const scale = cropDispW / sW;

  const bgStyle = showOutputBackground ? {
    backgroundColor: crop.output.background === 'transparent' ? 'transparent' : crop.output.background,
    backgroundImage: crop.output.background === 'transparent' ? 'repeating-conic-gradient(#2A2A2A 0% 25%, #161616 0% 50%)' : 'none',
    backgroundSize: '16px 16px',
    backgroundPosition: '0 0, 8px 8px'
  } : {};

  return (
    <div 
      className={`relative overflow-hidden flex items-center justify-center shrink-0 ${className}`}
      style={{ 
        width: containerW, 
        height: containerH, 
        ...bgStyle
      }}
    >
      <div 
         style={{
           width: cropDispW,
           height: cropDispH,
           position: 'relative',
           overflow: 'hidden'
         }}
      >
        <img 
          src={imageDetails.previewUrl}
          alt={crop.name}
          style={{
            position: 'absolute',
            left: -crop.source.x * scale,
            top: -crop.source.y * scale,
            width: imageDetails.width * scale,
            height: imageDetails.height * scale,
            maxWidth: 'none',
            userSelect: 'none',
            pointerEvents: 'none'
          }}
        />
      </div>
    </div>
  )
}
