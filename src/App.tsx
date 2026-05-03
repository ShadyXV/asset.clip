import React, { useState, useCallback, useRef, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { CropCanvas } from './components/CropCanvas';
import { CropPreview } from './components/CropPreview';
import { ExportModal } from './components/ExportModal';
import type { Crop, ImageDetails, Preset } from './types';
import { Upload, Plus, Trash2, Download, Settings, ZoomIn, ZoomOut, Layers, Eye, MousePointer2, Hand, FileImage, FileArchive } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const PRESETS: Preset[] = [
  { id: 'icon_small', name: '128x128 Icon', width: 128, height: 128 },
  { id: 'icon_medium', name: '256x256 Icon', width: 256, height: 256 },
  { id: 'icon', name: '512x512 Icon', width: 512, height: 512 },
  { id: 'card', name: '800x500 Card Background', width: 800, height: 500 },
  { id: 'banner', name: '1400x360 Banner', width: 1400, height: 360 },
  { id: 'rail', name: '360x1000 Vertical Rail', width: 360, height: 1000 },
];

export default function App() {
  const [imageDetails, setImageDetails] = useState<ImageDetails | null>(null);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [selectedCropId, setSelectedCropId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [activePreset, setActivePreset] = useState<Preset>(PRESETS[0]);
  const [globalFormat, setGlobalFormat] = useState<'png' | 'jpeg' | 'webp'>('png');
  const [previewImages, setPreviewImages] = useState<Record<string, string>>({});
  const [loadingPreviews, setLoadingPreviews] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [tool, setTool] = useState<'select' | 'pan' | 'stamp'>('select');
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [pastUploads, setPastUploads] = useState<any[]>([]);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [sessionId] = useState(() => Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15));
  
  const prevToolRef = useRef<'select' | 'pan' | 'stamp'>('select');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchPastUploads = async () => {
    try {
      const res = await fetch(`/api/uploads?sessionId=${sessionId}`);
      if (res.ok) {
        setPastUploads(await res.json());
      }
    } catch(e) {
      console.error(e);
    }
  };

  const deleteUpload = async (id: string) => {
    try {
      await fetch(`/api/uploads/${id}?sessionId=${sessionId}`, { method: 'DELETE' });
      fetchPastUploads();
    } catch(e) {
      console.error(e);
    }
  };

  const clearAllUploads = async () => {
    try {
      await fetch(`/api/uploads?sessionId=${sessionId}`, { method: 'DELETE' });
      fetchPastUploads();
    } catch(e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (!imageDetails) {
      fetchPastUploads();
    }
  }, [imageDetails]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedCropId) {
        e.preventDefault();
        setCrops(prev => prev.filter(c => c.id !== selectedCropId));
        setSelectedCropId(null);
      }

      if (e.code === 'Space' && tool !== 'pan') {
        e.preventDefault();
        prevToolRef.current = tool;
        setTool('pan');
      }

      if (e.key.toLowerCase() === 'v') {
        setTool('select');
      }

      if (e.key.toLowerCase() === 's') {
        setTool('stamp');
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setTool(prevToolRef.current);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [selectedCropId, tool]);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    setUploading(true);
    setUploadProgress(0);
    setUploadError('');
    const file = e.target.files[0];
    
    // Compress and resize image if it's too large
    const compressImage = (file: File): Promise<Blob> => {
      return new Promise((resolve, reject) => {
        if (file.size <= 1024 * 1024) {
          resolve(file); // under 1MB, use as is
          return;
        }
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let { width, height } = img;
          const maxDim = 2048; // max 2048x2048
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(file);
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else resolve(file);
          }, 'image/jpeg', 0.85); // compress to JPEG
        };
        img.onerror = () => resolve(file);
        img.src = URL.createObjectURL(file);
      });
    };

    compressImage(file).then(blob => {
      const formData = new FormData();
      formData.append('image', blob, file.name.replace(/\.[^/.]+$/, "") + ".jpeg");

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/upload?sessionId=${sessionId}`, true);
      xhr.setRequestHeader('Accept', 'application/json');

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const percentComplete = Math.round((event.loaded / event.total) * 100);
          setUploadProgress(percentComplete);
        }
      };

      xhr.onload = () => {
        setUploading(false);
        try {
          const data = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) {
            setImageDetails(data);
            setCrops([]);
            setSelectedCropId(null);
            setViewMode('edit');
          } else {
            setUploadError(data.error || `Upload failed due to a server error (${xhr.status}).`);
          }
        } catch (err) {
          // Fallback to show actual error text 
          setUploadError(`Upload failed (${xhr.status}). Server returned: ${xhr.responseText.substring(0, 50)}...`);
        }
      };

      xhr.onerror = () => {
        setUploading(false);
        setUploadError('Network error occurred during upload.');
      };

      xhr.send(formData);
    });
  };

  const handleAddCrop = useCallback((source: Crop['source'], forcePresetSize: boolean = false) => {
    let finalSource = { ...source };
    if (forcePresetSize) {
       finalSource.width = activePreset.width;
       finalSource.height = activePreset.height;
       finalSource.x -= activePreset.width / 2;
       finalSource.y -= activePreset.height / 2;
    }
    const newCrop: Crop = {
      id: uuidv4(),
      name: `Crop ${crops.length + 1}`,
      source: finalSource,
      output: {
        width: Math.round(finalSource.width),
        height: Math.round(finalSource.height),
        fit: 'contain',
        padding: 0,
        background: 'transparent',
        format: globalFormat
      },
      filename: `asset_crop_${crops.length + 1}.${globalFormat}`
    };
    setCrops(prev => [...prev, newCrop]);
    setSelectedCropId(newCrop.id);
  }, [crops.length, activePreset]);

  const handleChangeCrop = useCallback((id: string, newSource: Crop['source']) => {
    setCrops(prev => prev.map(c => c.id === id ? { 
      ...c, 
      source: newSource,
      output: {
        ...c.output,
        width: Math.round(newSource.width),
        height: Math.round(newSource.height)
      }
    } : c));
  }, []);

  const handleUpdateCropProps = (id: string, updates: Partial<Crop>) => {
    setCrops(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  const selectedCrop = crops.find(c => c.id === selectedCropId);

  const generatePreviews = async () => {
    if (!imageDetails) return;
    setLoadingPreviews(true);
    setViewMode('preview');
    const newPreviews: Record<string, string> = {};
    for (const crop of crops) {
      try {
        const res = await fetch('/api/preview-crop', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageId: imageDetails.id, crop })
        });
        if (res.ok) {
          const blob = await res.blob();
          newPreviews[crop.id] = URL.createObjectURL(blob);
        }
      } catch (e) {
        console.error(e);
      }
    }
    setPreviewImages(newPreviews);
    setLoadingPreviews(false);
  };

  const exportSelectedCrops = async (selectedCropIds: string[]) => {
    if (!imageDetails || selectedCropIds.length === 0) return;
    setIsExporting(true);
    const selectedCrops = crops.filter(c => selectedCropIds.includes(c.id));
    try {
      const res = await fetch(`/api/export?sessionId=${sessionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageId: imageDetails.id, crops: selectedCrops })
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'export.zip';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } else {
        alert('Export failed');
      }
    } catch (e) {
      console.error(e);
      alert('Export failed');
    } finally {
      setIsExporting(false);
      fetchPastUploads();
    }
  };

  if (!imageDetails) {
    return (
      <div className="min-h-screen bg-[#0F0F0F] text-[#E0E0E0] flex items-center justify-center font-sans">
        <div className="w-full max-w-xl mx-auto p-8 bg-[#161616] rounded-2xl shadow-2xl border border-[#2A2A2A] text-center">
          <Layers className="w-16 h-16 mx-auto mb-6 text-[#3B82F6]" />
          <h1 className="text-3xl font-bold text-white mb-2 tracking-tight">ASSET.CLIP</h1>
          <p className="text-[#888] mb-8 max-w-md mx-auto">
            Upload an asset sheet to quickly crop and extract multiple standardized assets.
          </p>
          <div 
            className="border-2 border-dashed border-[#333] rounded-xl p-12 transition-colors hover:border-[#3B82F6] cursor-pointer flex flex-col items-center justify-center bg-[#0A0A0A]"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="w-8 h-8 text-[#888] mb-4" />
            <span className="text-sm font-medium text-[#E0E0E0]">Click to upload or drag and drop</span>
            <span className="text-xs text-[#666] mt-1">PNG, JPG, WebP supported</span>
          </div>
          <input
            type="file"
            className="hidden"
            ref={fileInputRef}
            accept=".jpg,.jpeg,.png,.webp"
            onChange={handleUpload}
          />
          {uploading && (
            <div className="mt-6 w-full text-left">
              <div className="flex justify-between text-xs text-[#888] mb-2">
                <span>Uploading...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full bg-[#333] rounded-full h-1.5 overflow-hidden">
                <div className="bg-[#3B82F6] h-1.5 transition-all duration-300" style={{ width: `${uploadProgress}%` }}></div>
              </div>
            </div>
          )}
          {uploadError && (
             <div className="mt-6 p-3 bg-red-500/10 border border-red-500/20 rounded text-red-500 text-sm">
               {uploadError}
             </div>
          )}

          {pastUploads.length > 0 && (
            <div className="mt-8 text-left border-t border-[#2A2A2A] pt-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xs font-bold text-[#888] uppercase tracking-wider">Session Files</h3>
                <div className="flex items-center">
                  {showClearConfirm ? (
                    <div className="flex items-center gap-3 bg-[#1A1A1A] border border-red-500/30 px-3 py-1.5 rounded-md shadow-sm">
                      <span className="text-xs text-gray-300">
                        Delete <strong className="text-white">{pastUploads.length}</strong> files (<strong className="text-white">{(pastUploads.reduce((acc, f) => acc + f.size, 0) / 1024 / 1024).toFixed(2)} MB</strong>)?
                      </span>
                      <div className="flex items-center gap-2 border-l border-[#333] pl-3">
                        <button onClick={() => { clearAllUploads(); setShowClearConfirm(false); }} className="text-[10px] uppercase tracking-wider font-bold text-red-500 hover:text-red-400 transition-colors">Yes, clear</button>
                        <button onClick={() => setShowClearConfirm(false)} className="text-[10px] uppercase tracking-wider font-bold text-[#888] hover:text-white transition-colors">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <button 
                      onClick={() => setShowClearConfirm(true)}
                      className="text-xs text-red-500 hover:text-red-400 flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> <span>Clear All</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="space-y-4 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
                {pastUploads.filter(f => f.id.includes('_export_')).length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-[10px] uppercase text-[#666] font-semibold tracking-wider">Exports</h4>
                    {pastUploads.filter(f => f.id.includes('_export_')).map(file => (
                      <div key={file.id} className="flex flex-row items-center bg-[#111] border border-[#2A2A2A] rounded p-2 text-xs gap-3">
                        <FileArchive className="w-6 h-6 text-[#3B82F6] shrink-0" />
                        <div className="flex flex-col flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-1">
                             <a 
                               href={`/api/image/${file.id}`} 
                               target="_blank" 
                               rel="noopener noreferrer" 
                               className="text-gray-300 hover:text-[#3B82F6] hover:underline truncate" 
                               title={file.id}
                             >
                               {file.id.split('_').pop()}
                             </a>
                             <div className="flex items-center gap-2 shrink-0">
                               <a href={`/api/image/${file.id}`} download={file.id} className="text-[#666] hover:text-[#3B82F6] transition-colors">
                                  <Download className="w-4 h-4" />
                               </a>
                               <button onClick={() => deleteUpload(file.id)} className="text-[#666] hover:text-red-400 transition-colors">
                                  <Trash2 className="w-4 h-4" />
                               </button>
                             </div>
                          </div>
                          <div className="flex justify-between text-[#888] text-[10px]">
                             <span>{(file.size / 1024).toFixed(1)} KB</span>
                             <span>{new Date(file.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {pastUploads.filter(f => !f.id.includes('_export_')).length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-[10px] uppercase text-[#666] font-semibold tracking-wider">Uploads</h4>
                    {pastUploads.filter(f => !f.id.includes('_export_')).map(file => (
                      <div key={file.id} className="flex flex-row items-center bg-[#111] border border-[#2A2A2A] rounded p-2 text-xs gap-3">
                        <FileImage className="w-6 h-6 text-[#10B981] shrink-0" />
                        <div className="flex flex-col flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-1">
                             <a 
                               href={`/api/image/${file.id}`} 
                               target="_blank" 
                               rel="noopener noreferrer" 
                               className="text-gray-300 hover:text-[#3B82F6] hover:underline truncate" 
                               title={file.id}
                             >
                               {file.id.split('_').slice(2).join('_') || file.id.split('_').pop()}
                             </a>
                             <div className="flex items-center gap-2 shrink-0">
                               <a href={`/api/image/${file.id}`} download={file.id} className="text-[#666] hover:text-[#3B82F6] transition-colors">
                                  <Download className="w-4 h-4" />
                               </a>
                               <button onClick={() => deleteUpload(file.id)} className="text-[#666] hover:text-red-400 transition-colors">
                                  <Trash2 className="w-4 h-4" />
                               </button>
                             </div>
                          </div>
                          <div className="flex justify-between text-[#888] text-[10px]">
                             <span>{(file.size / 1024).toFixed(1)} KB</span>
                             <span>{new Date(file.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-full flex flex-col bg-[#0F0F0F] text-[#E0E0E0] font-sans overflow-hidden">
      {/* Header */}
      <header className="h-12 border-b border-[#2A2A2A] bg-[#161616] flex items-center justify-between px-4 shrink-0 z-20">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 bg-[#3B82F6] flex items-center justify-center rounded-sm">
               <div className="w-2.5 h-2.5 border-2 border-white"></div>
            </div>
            <span className="font-bold tracking-tight text-sm text-white uppercase">ASSET.CLIP</span>
          </div>
          <div className="h-4 w-[1px] bg-[#2A2A2A]"></div>
          <button 
             className="text-xs text-[#888] hover:text-white transition-colors"
             onClick={() => setImageDetails(null)}
          >
             &larr; Back to Upload
          </button>
          <div className="h-4 w-[1px] bg-[#2A2A2A]"></div>
          <span className="text-xs text-[#888]">File: <span className="text-white">{imageDetails.filename}</span></span>
        </div>
        
        <div className="flex items-center gap-3">
          {viewMode === 'edit' ? (
            <button 
              onClick={generatePreviews}
              className="px-3 py-1.5 bg-[#2A2A2A] hover:bg-[#333] text-xs font-medium rounded transition-colors flex items-center gap-2"
            >
              <Eye className="w-3 h-3" />
              Preview Outputs
            </button>
          ) : (
             <button 
              onClick={() => setViewMode('edit')}
              className="px-3 py-1.5 bg-[#2A2A2A] hover:bg-[#333] text-xs font-medium rounded transition-colors flex items-center gap-2"
            >
              <Layers className="w-3 h-3" />
              Back to Edits
            </button>
          )}

          <button 
            onClick={() => setShowExportModal(true)}
            disabled={crops.length === 0 || isExporting}
            className="px-3 py-1.5 bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-medium rounded flex items-center gap-2 disabled:opacity-50 transition-colors"
          >
           {isExporting ? <span className="animate-pulse">Exporting...</span> : (
             <>
               <Download className="w-3 h-3" />
               Export
             </>
           )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Side: Canvas or Previews */}
        <div className="flex-1 relative flex flex-col bg-[#111] overflow-hidden">
          {viewMode === 'edit' ? (
            <>
              <CropCanvas 
                imageDetails={imageDetails}
                crops={crops}
                selectedCropId={selectedCropId}
                onSelectCrop={setSelectedCropId}
                onChangeCrop={handleChangeCrop}
                onAddCrop={handleAddCrop}
                tool={tool}
                onToolChange={setTool}
                snap={snapToGrid}
                onSnapChange={setSnapToGrid}
              />
              <div className="absolute top-4 right-4 px-4 py-2 bg-[#161616]/90 border border-[#333] rounded-full flex items-center gap-6 text-[10px] uppercase font-bold text-[#888] backdrop-blur-md pointer-events-none z-10">
                Draw rectangles to crop. Drag corners to resize.
              </div>
              <div className="h-[240px] bg-[#161616] border-t border-[#2A2A2A] flex flex-col shrink-0 overflow-hidden relative z-10">
                <div className="px-4 py-1.5 flex items-center justify-between border-b border-[#2A2A2A] bg-[#1a1a1a]">
                  <span className="text-[10px] font-bold uppercase text-[#555] tracking-widest">Live Output Preview</span>
                </div>
                <div className="flex-1 flex items-center justify-center p-4 overflow-hidden" style={{ backgroundImage: 'radial-gradient(#222 1px, transparent 0)', backgroundSize: '10px 10px', backgroundColor: '#0A0A0A' }}>
                     {selectedCrop ? (
                         <div className="shadow-[0_0_20px_rgba(0,0,0,0.5)] border border-[#333]">
                           <CropPreview imageDetails={imageDetails} crop={selectedCrop} displayHeight={160} />
                         </div>
                     ) : (
                         <span className="text-[10px] text-[#555] uppercase font-bold tracking-widest border border-[#333] border-dashed px-6 py-4 rounded bg-[#111]">Select a layer to preview</span>
                     )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-auto p-8 p-12 bg-[#0A0A0A] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 content-start h-full pb-32">
              {loadingPreviews ? (
                <div className="col-span-full h-full flex items-center justify-center text-[#888]">Generating Previews...</div>
              ) : crops.map(c => (
                <div key={c.id} className="flex flex-col gap-2 items-center">
                  <div className="text-[10px] font-bold text-[#555] tracking-widest uppercase">{c.name}</div>
                  <div className="bg-[#1a1a1a] p-4 rounded border border-[#333] shadow-lg">
                    <div 
                      className="pattern-checkerboard rounded overflow-hidden flex items-center justify-center bg-[#0A0A0A] bg-[length:20px_20px] bg-[linear-gradient(45deg,#1a1a1a_25%,transparent_25%,transparent_75%,#1a1a1a_75%,#1a1a1a),linear-gradient(45deg,#1a1a1a_25%,transparent_25%,transparent_75%,#1a1a1a_75%,#1a1a1a)] bg-[position:0_0,10px_10px] border border-[#2A2A2A]"
                      style={{ 
                        // scale the display preview down if it's too big, but keep relative ratio
                        width: '100%',
                        maxWidth: '400px',
                        aspectRatio: `${c.output.width} / ${c.output.height}`
                      }}
                    >
                      {previewImages[c.id] && <img src={previewImages[c.id]} alt="preview" className="max-w-full max-h-full object-contain shadow-sm" />}
                    </div>
                  </div>
                  <div className="text-[10px] text-[#666] mt-1">{c.output.width} x {c.output.height} px</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Side: Configuration Panel */}
        <aside className="w-72 bg-[#161616] border-l border-[#2A2A2A] flex flex-col shrink-0 z-10 shadow-2xl">
          <div className="p-4 border-b border-[#2A2A2A]">
            <h2 className="text-[10px] font-bold uppercase tracking-wider text-[#E0E0E0] mb-4">Global Output Preset</h2>
            <div className="space-y-2">
              {PRESETS.map(preset => (
                <button 
                  key={preset.id}
                  onClick={() => {
                    setActivePreset(preset);
                    if (selectedCropId) {
                      const selectedCrop = crops.find(c => c.id === selectedCropId);
                      if (selectedCrop) {
                        handleUpdateCropProps(selectedCropId, {
                          source: {
                            ...selectedCrop.source,
                            width: preset.width,
                            height: preset.height
                          },
                          output: {
                            ...selectedCrop.output,
                            width: preset.width,
                            height: preset.height
                          }
                        });
                      }
                    }
                  }}
                  className={cn(
                    "text-left inline-block w-full px-3 py-2 text-[11px] rounded border transition-colors",
                    activePreset.id === preset.id 
                      ? "border-[#3B82F6] bg-[#3B82F6]/10 text-[#3B82F6]"
                      : "border-[#333] bg-[#0A0A0A] text-[#888] hover:text-white hover:border-[#444]"
                  )}
                >
                  {preset.name}
                </button>
              ))}
            </div>

            <div className="mt-4 pt-4 border-t border-[#2A2A2A]">
              <label className="text-[10px] font-bold uppercase tracking-wider text-[#E0E0E0] mb-2 block">Global Format</label>
              <select 
                className="w-full bg-[#0A0A0A] border border-[#333] text-[11px] rounded px-2 py-1.5 outline-none text-white appearance-none focus:border-[#3B82F6]"
                value={globalFormat}
                onChange={(e) => {
                   const f = e.target.value as any;
                   setGlobalFormat(f);
                   setCrops(prev => prev.map(c => ({
                     ...c,
                     output: { ...c.output, format: f },
                     filename: c.filename.replace(/\.[a-z0-9]+$/i, '') + '.' + f
                   })));
                }}
              >
                <option value="png">PNG</option>
                <option value="jpeg">JPEG</option>
                <option value="webp">WEBP</option>
              </select>
              <div className="text-[9px] text-[#666] mt-2">Applies to all layers collectively and new layers.</div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            <div className="px-4 pt-4 pb-2 text-[10px] font-bold text-[#555] uppercase border-b border-[#2A2A2A]">Active Layers ({crops.length})</div>
            
            <div className="space-y-[1px]">
              {crops.map((crop, idx) => {
                const isSelected = selectedCropId === crop.id;
                return (
                  <div 
                    key={crop.id}
                    className={cn(
                      "px-4 py-3 flex flex-col gap-3 group transition-colors cursor-pointer",
                      isSelected 
                        ? "bg-[#1e1e1e] border-l-2 border-[#3B82F6]" 
                        : "bg-transparent hover:bg-[#1e1e1e] border-l-2 border-transparent opacity-80 hover:opacity-100"
                    )}
                    onClick={() => setSelectedCropId(crop.id)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 w-full max-w-[calc(100%-48px)]">
                        <div className={cn("w-12 h-12 shrink-0 bg-black border border-[#333] flex items-center justify-center text-[9px] relative overflow-hidden rounded", isSelected ? "border-[#3B82F6]" : "")}>
                          <CropPreview imageDetails={imageDetails} crop={crop} displayWidth={48} displayHeight={48} showOutputBackground={false} />
                          <div className={cn("absolute inset-0 flex items-center justify-center transition-opacity bg-black/60", isSelected ? "text-white opacity-100" : "text-[#777] opacity-0 group-hover:opacity-100")}>
                             {String(idx + 1).padStart(2, '0')}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={crop.name}
                          onChange={(e) => handleUpdateCropProps(crop.id, { name: e.target.value })}
                          onClick={e => e.stopPropagation()}
                          className={cn("font-medium text-xs bg-transparent border-b border-transparent focus:border-[#3B82F6] p-0 focus:ring-0 w-full outline-none placeholder-[#444]", isSelected ? "text-white" : "text-[#AAA]")}
                          placeholder="Layer name"
                        />
                      </div>
                      
                      <div className="flex shrink-0">
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            
                            let copyNum = 1;
                            let newName = `${crop.name} (Copy)`;
                            while (crops.some(c => c.name === newName)) {
                              copyNum++;
                              newName = `${crop.name} (Copy ${copyNum})`;
                            }
                            
                            const extMatch = crop.filename.match(/\.[0-9a-z]+$/i);
                            const ext = extMatch ? extMatch[0] : '.png';
                            const baseName = crop.filename.replace(ext, '');
                            let newFilename = `${baseName}_copy${ext}`;
                            copyNum = 1;
                            while (crops.some(c => c.filename === newFilename)) {
                              copyNum++;
                              newFilename = `${baseName}_copy${copyNum}${ext}`;
                            }

                            const duplicate: Crop = {
                              ...crop,
                              id: uuidv4(),
                              name: newName,
                              filename: newFilename,
                              source: {
                                ...crop.source,
                                x: crop.source.x + 20,
                                y: crop.source.y + 20
                              }
                            };
                            setCrops(prev => [...prev, duplicate]);
                            setSelectedCropId(duplicate.id);
                          }}
                          className="text-[#444] hover:text-[#3B82F6] p-1 scale-0 group-hover:scale-100 transition-all opacity-0 group-hover:opacity-100"
                          title="Duplicate"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                        </button>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setCrops(prev => prev.filter(c => c.id !== crop.id));
                            if(isSelected) setSelectedCropId(null);
                          }}
                          className="text-[#444] hover:text-rose-400 p-1 scale-0 group-hover:scale-100 transition-all opacity-0 group-hover:opacity-100"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {isSelected && (
                      <div className="pl-10 pr-1 flex flex-col gap-3 mt-1">
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <label className="text-[9px] text-[#888] uppercase block mb-1">Width</label>
                            <input 
                              type="number" 
                              className="w-full bg-[#0A0A0A] border border-[#333] text-[10px] rounded px-2 py-1 outline-none text-white focus:border-[#3B82F6]" 
                              value={Math.round(crop.output.width)}
                              onChange={(e) => {
                                 const val = parseInt(e.target.value) || 0;
                                 handleUpdateCropProps(crop.id, { 
                                   source: { ...crop.source, width: val },
                                   output: { ...crop.output, width: val } 
                                 });
                              }}
                            />
                          </div>
                          <div>
                            <label className="text-[9px] text-[#888] uppercase block mb-1">Height</label>
                            <input 
                              type="number" 
                              className="w-full bg-[#0A0A0A] border border-[#333] text-[10px] rounded px-2 py-1 outline-none text-white focus:border-[#3B82F6]" 
                              value={Math.round(crop.output.height)}
                              onChange={(e) => {
                                 const val = parseInt(e.target.value) || 0;
                                 handleUpdateCropProps(crop.id, { 
                                   source: { ...crop.source, height: val },
                                   output: { ...crop.output, height: val } 
                                 });
                              }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <label className="text-[9px] text-[#888] uppercase block mb-1">Mode</label>
                            <select 
                              className="w-full bg-[#0A0A0A] border border-[#333] text-[10px] rounded px-1.5 py-1 outline-none text-white appearance-none focus:border-[#3B82F6]"
                              value={crop.output.fit}
                              onChange={(e) => handleUpdateCropProps(crop.id, { output: { ...crop.output, fit: e.target.value as any }})}
                            >
                              <option value="contain">Contain</option>
                              <option value="cover">Cover</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[9px] text-[#888] uppercase block mb-1">Bg Color</label>
                            <select 
                              className="w-full bg-[#0A0A0A] border border-[#333] text-[10px] rounded px-1.5 py-1 outline-none text-white appearance-none focus:border-[#3B82F6]"
                              value={crop.output.background}
                              onChange={(e) => handleUpdateCropProps(crop.id, { output: { ...crop.output, background: e.target.value }})}
                            >
                              <option value="transparent">Transparent</option>
                              <option value="#ffffff">White</option>
                              <option value="#000000">Black</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <label className="text-[9px] text-[#888] uppercase block mb-1">Format</label>
                            <select 
                              className="w-full bg-[#0A0A0A] border border-[#333] text-[10px] rounded px-1.5 py-1 outline-none text-white appearance-none focus:border-[#3B82F6]"
                              value={crop.output.format || 'png'}
                              onChange={(e) => {
                                const newFormat = e.target.value;
                                const baseName = crop.filename.replace(/\.[a-z0-9]+$/i, '');
                                handleUpdateCropProps(crop.id, { 
                                  output: { ...crop.output, format: newFormat as any },
                                  filename: `${baseName}.${newFormat}`
                                })
                              }}
                            >
                              <option value="png">PNG</option>
                              <option value="jpeg">JPEG</option>
                              <option value="webp">WEBP</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[9px] text-[#888] uppercase block mb-1">Filename</label>
                            <input
                              type="text"
                              value={crop.filename}
                              onChange={(e) => handleUpdateCropProps(crop.id, { filename: e.target.value })}
                              onClick={e => e.stopPropagation()}
                              className="font-mono text-[9px] bg-[#0A0A0A] border flex-1 border-[#333] rounded px-2 py-1.5 w-full text-[#AAA] outline-none focus:border-[#3B82F6]"
                              placeholder="filename.png"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                    {!isSelected && (
                      <div className="pl-10 text-[9px] text-[#666] flex gap-2">
                        <span>{crop.output.width}x{crop.output.height}</span>
                        <span className="text-[#444]">•</span>
                        <span className="uppercase">{crop.output.format || 'png'}</span>
                        <span className="text-[#444]">•</span>
                        <span>{crop.output.fit}</span>
                      </div>
                    )}
                  </div>
                );
              })}
              {crops.length === 0 && (
                 <div className="text-[#555] text-[10px] italic p-4 text-center">
                   No layers active.
                 </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {showExportModal && (
        <ExportModal
          crops={crops}
          imageDetails={imageDetails}
          onClose={() => setShowExportModal(false)}
          onExportZip={exportSelectedCrops}
        />
      )}
    </div>
  );
}
