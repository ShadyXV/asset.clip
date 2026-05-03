import React, { useState, useEffect } from 'react';
import { X, Download, FileArchive, ImageIcon, Loader2 } from 'lucide-react';
import type { Crop, ImageDetails } from '../types';

type Props = {
  crops: Crop[];
  imageDetails: ImageDetails;
  onClose: () => void;
  onExportZip: (selectedCropIds: string[]) => void;
};

type PreviewMetadata = {
  blobUrl: string;
  blob: Blob;
  size: number;
};

export function ExportModal({ crops, imageDetails, onClose, onExportZip }: Props) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set(crops.map(c => c.id)));
  const [previews, setPreviews] = useState<Record<string, PreviewMetadata>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchPreviews = async () => {
      setLoading(true);
      const newPreviews: Record<string, PreviewMetadata> = {};
      
      const uncompletedCrops = crops.filter(c => !previews[c.id]);
      
      await Promise.all(
        uncompletedCrops.map(async (crop) => {
          try {
            const res = await fetch('/api/preview-crop', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ imageId: imageDetails.id, crop })
            });
            if (res.ok) {
              const blob = await res.blob();
              newPreviews[crop.id] = {
                blobUrl: URL.createObjectURL(blob),
                blob,
                size: blob.size
              };
            }
          } catch (e) {
            console.error('Failed to generate preview for', crop.id, e);
          }
        })
      );
      
      if (active) {
        setPreviews(prev => ({ ...prev, ...newPreviews }));
        setLoading(false);
      }
    };
    
    fetchPreviews();
    return () => { active = false; };
  }, [crops, imageDetails]); 

  const toggleSelectAll = () => {
    if (selectedIds.size === crops.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(crops.map(c => c.id)));
    }
  };

  const toggleSelect = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const selectedCrops = crops.filter(c => selectedIds.has(c.id));
  const totalSize = selectedCrops.reduce((acc, c) => acc + (previews[c.id]?.size || 0), 0);

  const downloadIndividual = (crop: Crop) => {
    const preview = previews[crop.id];
    if (!preview) return;
    const a = document.createElement('a');
    a.href = preview.blobUrl;
    const ext = `.${crop.output.format || 'png'}`;
    const autoFilename = crop.filename ? (crop.filename.replace(/\.[a-z0-9]+$/i, ext)) : `crop_${crops.indexOf(crop)}${ext}`;
    const filename = crop.filename?.endsWith(ext) ? crop.filename : autoFilename;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const downloadAllIndividual = () => {
    selectedCrops.forEach(c => {
      downloadIndividual(c);
    });
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4">
      <div className="bg-[#161616] border border-[#2A2A2A] rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between p-4 border-b border-[#2A2A2A]">
          <h2 className="text-lg font-bold text-white tracking-wide">Export Assets</h2>
          <button onClick={onClose} className="p-1 text-[#888] hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-4 custom-scrollbar">
          {loading ? (
             <div className="flex flex-col items-center justify-center py-20 text-[#888]">
               <Loader2 className="w-8 h-8 animate-spin text-[#3B82F6] mb-4" />
               <p className="text-sm font-medium">Generating HD Previews & Metadata...</p>
             </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3 px-2 py-1 text-xs font-semibold text-[#888] uppercase tracking-wider">
                <input 
                  type="checkbox" 
                  checked={selectedIds.size === crops.length && crops.length > 0}
                  onChange={toggleSelectAll}
                  className="w-4 h-4 rounded border-[#333] bg-[#222]"
                />
                <span className="flex-1 ml-2">Preview</span>
                <span className="w-40 text-left">Filename</span>
                <span className="w-24 text-left">Dimensions</span>
                <span className="w-24 text-left">Size</span>
                <span className="w-10"></span>
              </div>
              
              {crops.map((crop, index) => {
                const preview = previews[crop.id];
                const ext = `.${crop.output.format || 'png'}`;
                const autoFilename = crop.filename ? (crop.filename.replace(/\.[a-z0-9]+$/i, ext)) : `crop_${index}${ext}`;
                const finalFilename = crop.filename?.endsWith(ext) ? crop.filename : autoFilename;
                
                return (
                  <div key={crop.id} className="flex items-center gap-3 bg-[#111] border border-[#2A2A2A] p-3 rounded-lg hover:border-[#333] transition-colors">
                    <input 
                      type="checkbox" 
                      checked={selectedIds.has(crop.id)}
                      onChange={() => toggleSelect(crop.id)}
                      className="w-4 h-4 rounded border-[#333] bg-[#222]" 
                    />
                    
                    <div className="w-32 h-16 ml-2 flex items-center justify-center bg-[#0a0a0a] rounded border border-[#222] overflow-hidden relative">
                      {preview ? (
                        <img src={preview.blobUrl} alt={crop.name} className="absolute inset-x-0 w-full h-full object-contain" />
                      ) : (
                        <ImageIcon className="w-6 h-6 text-[#333]" />
                      )}
                    </div>
                    
                    <div className="flex-1 text-sm font-medium text-gray-300 truncate ml-4" title={finalFilename}>
                      {finalFilename}
                    </div>
                    
                    <div className="w-24 text-xs text-[#888]">
                      {crop.output.width} x {crop.output.height}
                    </div>
                    
                    <div className="w-24 text-xs font-mono text-[#888]">
                      {preview ? `${(preview.size / 1024).toFixed(1)} KB` : '...'}
                    </div>

                    <button 
                      onClick={() => downloadIndividual(crop)}
                      className="w-10 h-10 flex items-center justify-center rounded bg-[#222] text-[#888] hover:text-white hover:bg-[#333] transition-colors"
                      title="Download individual file"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[#2A2A2A] bg-[#0A0A0A] flex items-center justify-between">
          <div className="text-sm text-[#888]">
            <span className="font-bold text-white">{selectedIds.size}</span> assets selected 
            {!loading && <span className="ml-2 font-mono">({(totalSize / 1024 / 1024).toFixed(2)} MB total)</span>}
          </div>
          
          <div className="flex items-center gap-3">
            <button 
              onClick={downloadAllIndividual}
              disabled={selectedIds.size === 0 || loading}
              className="px-4 py-2 bg-[#222] hover:bg-[#333] text-white text-sm font-medium rounded-lg flex items-center gap-2 disabled:opacity-50 transition-colors"
            >
              <Download className="w-4 h-4" />
              Download Individually
            </button>
            
            <button 
              onClick={() => {
                onExportZip(Array.from(selectedIds));
                onClose();
              }}
              disabled={selectedIds.size === 0 || loading}
              className="px-4 py-2 bg-[#3B82F6] hover:bg-[#2563EB] text-white text-sm font-medium rounded-lg flex items-center gap-2 disabled:opacity-50 transition-colors"
            >
              <FileArchive className="w-4 h-4" />
              Export ZIP
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
